// ROMA game engine. Pure logic, no DOM: runs in the browser and in Node (see tools/sim.js).
// Every decision a player makes inside a rule (pick a city, use a Prayer token...) goes through
// io.choose(pid, request). Each request carries `best`, the engine's own recommendation, which
// computer players use directly.
(function () {
  const MAP = globalThis.ROMA_MAP || require('./mapdata.js');
  const R = globalThis.ROMA_RULES || require('./rules.js');
  const { CIVS, DECKS, CARD_TEXT, GODS, MASTERPIECE_COST, MAX_POP, TURN_LIMIT } = R;
  const RES = ['W', 'O', 'G'];
  const RES_NAME = { W: 'Wine', O: 'Oil', G: 'Grain' };
  const N = MAP.nodes.length;

  // ---------- static map helpers ----------
  const adj = MAP.nodes.map(() => []);
  for (const r of MAP.routes) { adj[r.a].push(r); adj[r.b].push(r); }
  const other = (r, n) => (r.a === n ? r.b : r.a);
  const isCitySite = n => !!MAP.nodes[n].name;
  // all-pairs segment distance (Floyd), used for auras, retreats and AI planning
  const DIST = [];
  for (let i = 0; i < N; i++) { DIST.push(new Array(N).fill(Infinity)); DIST[i][i] = 0; }
  for (const r of MAP.routes) { DIST[r.a][r.b] = Math.min(DIST[r.a][r.b], r.len); DIST[r.b][r.a] = DIST[r.a][r.b]; }
  for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const dik = DIST[i][k]; if (dik === Infinity) continue; for (let j = 0; j < N; j++) { const d = dik + DIST[k][j]; if (d < DIST[i][j]) DIST[i][j] = d; } }

  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  class Game {
    constructor(setup, io, saved) {
      this.io = io || {};
      if (saved) { this.s = saved; } else {
        const seed = setup.seed ?? Math.floor(Math.random() * 1e9);
        this.s = {
          turn: 1, cur: 0, phase: 'gods', seed, rngCalls: 0, paxUntil: 0, winner: null, winReason: null,
          players: setup.players.map((p, i) => ({
            id: i, civ: p.civ, name: p.name || CIVS[p.civ].name, human: !!p.human, prayers: 4, prayerTurn: -1, riteUsed: false,
            stats: { kills: 0, aqueducts: 0, founded: 0, ports: 0, elitesBuilt: 0, battlesWon: 0 },
            heroes: [], conqTerr: [], effects: { haste: 0, hermes: 0, mud: 0, festival: 0 }, extraGods: 0, oracle: false,
            masterpiece: null, alive: true,
          })),
          cities: {}, roads: {}, armies: [], nextArmy: 1, log: [],
        };
        this.setup(setup);
      }
      this.rng = mulberry(this.s.seed);
      for (let i = 0; i < this.s.rngCalls; i++) this.rng();
    }
    rand() { this.s.rngCalls++; return this.rng(); }
    log(msg, pid) { this.s.log.push({ t: this.s.turn, p: pid ?? this.s.cur, m: msg }); if (this.s.log.length > 400) this.s.log.shift(); this.io.log && this.io.log(msg, pid); }
    get cur() { return this.s.players[this.s.cur]; }
    P(pid) { return this.s.players[pid]; }
    civ(pid) { return CIVS[this.s.players[pid].civ]; }
    nodeName(n) { return MAP.nodes[n].name || 'open sea'; }

    setup(setup) {
      const s = this.s;
      for (const r of MAP.routes) if (r.greekRoad && s.players.some(p => CIVS[p.civ].greekRoads)) s.roads[r.id] = r.len;
      for (const p of s.players) {
        const cap = MAP.nodes.find(n => n.capital === p.civ);
        const c = this.newCity(cap.id, p.id, 1);
        c.silo = { W: 1, O: 1, G: 0 };
        c.capitalOf = p.civ;
        const fb = CIVS[p.civ].freeBuilding; if (fb) c.b[fb] = 1;
        // Optional: civ.freeAqueduct = 'capital' | 'all' (every city it founds starts with an Aqueduct)
        if (CIVS[p.civ].freeAqueduct) c.b.aqueduct = Math.max(c.b.aqueduct, 1);
        if (setup.lastPickBonus === p.id) c.silo.G += 1;
      }
      this.log('The Mediterranean awaits. Turn 1 begins.', 0);
    }
    newCity(n, owner, pop) {
      const c = { id: n, owner, pop, silo: { W: 0, O: 0, G: 0 }, b: { aqueduct: 0, colosseum: 0, port: 0, walls: 0, masterpiece: null },
        ms: [], suspended: 0, fresh: false, dbl: { W: 0, O: 0, G: 0 }, famine: { W: 0, O: 0, G: 0 }, mil: 0, produced: false, bought: [] };
      this.s.cities[n] = c; return c;
    }

    // ---------- queries ----------
    citiesOf(pid) { return Object.values(this.s.cities).filter(c => c.owner === pid); }
    armiesOf(pid) { return this.s.armies.filter(a => a.owner === pid); }
    unitCount(a) { return a.u.inf + a.u.elite + a.heroes.length; }
    totalUnits(pid) { return this.armiesOf(pid).reduce((t, a) => t + this.unitCount(a), 0); }
    capitalOf(pid) {
      const p = this.P(pid); const capNode = MAP.nodes.find(n => n.capital === p.civ).id;
      const c = this.s.cities[capNode]; if (c && c.owner === pid) return c;
      const own = this.citiesOf(pid).sort((a, b) => b.pop - a.pop); return own[0] || null;
    }
    posKey(pos) { return pos.n != null ? 'n' + pos.n : 'r' + pos.r + ':' + pos.k; }
    armiesAt(pos) { const k = this.posKey(pos); return this.s.armies.filter(a => this.posKey(a.pos) === k); }
    nodeDist(pos, n) { if (pos.n != null) return DIST[pos.n][n]; const r = MAP.routes[pos.r]; return Math.min(pos.k + DIST[r.a][n], r.len - pos.k + DIST[r.b][n]); }
    roadFull(r) { return !r.sea && (this.s.roads[r.id] || 0) >= r.len; }
    // Optional per-civilization growth rules (civ.growth): { noInfra, noBigCityCost, maxPop }.
    growthRules(c) { return this.civ(c.owner).growth || {}; }
    maxPop(c) { return this.growthRules(c).maxPop || MAX_POP; }
    canGrowInfra(c) {
      if (c.pop >= this.maxPop(c)) return false;
      if (this.growthRules(c).noInfra) return true;
      if (c.pop >= 10) return c.b.aqueduct >= 2 && c.b.colosseum >= 1;
      if (c.pop >= 5) return c.b.aqueduct >= 1 || !!this.growthRules(c).noAqueduct5;
      return true;
    }
    growthBlockReason(c) {
      if (c.pop >= this.maxPop(c)) return 'Maximum Population';
      if (this.growthRules(c).noInfra) return null;
      if (c.pop >= 10 && !(c.b.aqueduct >= 2 && c.b.colosseum >= 1)) return 'Needs 2 Aqueducts + 1 Colosseum';
      if (c.pop >= 5 && c.pop < 10 && c.b.aqueduct < 1 && !this.growthRules(c).noAqueduct5) return 'Needs an Aqueduct';
      return null;
    }

    // ---------- costs & purchases ----------
    cost(pid, item) { return item === 'masterpiece' ? MASTERPIECE_COST : this.civ(pid).costs[item]; }
    itemName(pid, item) {
      return { colony: 'Colonist', road: 'Road', aqueduct: 'Aqueduct', colosseum: 'Colosseum', port: 'Port', walls: 'Walls', inf: 'Infantry',
        elite: this.civ(pid).elite.name, masterpiece: this.civ(pid).masterpiece }[item];
    }
    // returns null when allowed, or a short reason
    whyNot(c, item) {
      const pid = c.owner, civ = this.civ(pid), cost = this.cost(pid, item);
      if (!cost) return 'Not available to ' + civ.name;
      if (c.mil) return 'City is militarized';
      if (c.suspended) return 'Production suspended';
      if (item === 'aqueduct' && c.b.aqueduct >= 2) return 'Already has 2 Aqueducts';
      if (item === 'colosseum' && c.b.colosseum >= 1) return 'Already has a Colosseum';
      if (item === 'port' && c.b.port) return 'Already has a Port';
      if (item === 'walls' && c.b.walls) return 'Already has Walls';
      if (item === 'port' && !adj[c.id].some(r => r.sea)) return 'Not a coastal city';
      if (item === 'road' && !this.roadOptions(c).length) return 'No unfinished road next to this city';
      if (item === 'masterpiece') {
        const p = this.P(pid);
        if (p.masterpiece != null) return 'Already built';
        if (MAP.nodes[c.id].terr !== p.civ) return 'Must be in your starting territory';
        if (c.pop - cost.P < 1) return 'Needs ' + cost.P + ' Population to spare';
        const tot = this.poolTotals(pid);
        for (const k of RES) if (tot[k] < cost[k]) return 'Needs ' + cost[k] + ' ' + RES_NAME[k] + ' across your cities';
        return null;
      }
      if (['colony', 'inf', 'elite'].includes(item) && this.armyCountWith(pid, c.id) > R.ARMY_TOKENS) return 'No army tokens left';
      if (c.pop - cost.P < 1) return 'Needs ' + (cost.P + 1) + ' Population';
      for (const k of RES) if (c.silo[k] < cost[k]) return 'Needs ' + cost[k] + ' ' + RES_NAME[k];
      return null;
    }
    armyCountWith(pid, n) { const here = this.armiesAt({ n }).some(a => a.owner === pid); return this.armiesOf(pid).length + (here ? 0 : 1); }
    poolTotals(pid) { const t = { W: 0, O: 0, G: 0 }; for (const c of this.citiesOf(pid)) for (const k of RES) t[k] += c.silo[k]; return t; }
    roadOptions(c) { return adj[c.id].filter(r => !r.sea && (this.s.roads[r.id] || 0) < r.len); }

    async buy(c, item, opts = {}) {
      const why = this.whyNot(c, item); if (why) throw new Error(why);
      const pid = c.owner, p = this.P(pid), cost = this.cost(pid, item);
      c.pop -= cost.P;
      if (item === 'masterpiece') {
        // pooled: take from the richest silos first
        for (const k of RES) {
          let need = cost[k];
          for (const cc of this.citiesOf(pid).sort((a, b) => b.silo[k] - a.silo[k])) { const t = Math.min(need, cc.silo[k]); cc.silo[k] -= t; need -= t; if (!need) break; }
        }
        c.b.masterpiece = p.civ; p.masterpiece = c.id;
        this.log(`${p.name} completes ${this.civ(pid).masterpiece} in ${this.nodeName(c.id)}!`, pid);
        this.checkVictory(); return;
      }
      for (const k of RES) c.silo[k] -= cost[k];
      c.bought.push(item);
      if (item === 'road') {
        const opt = this.roadOptions(c);
        const rid = opts.route ?? await this.io.choose(pid, { kind: 'route', title: 'Build a Road', text: 'Choose the route to improve.',
          options: opt.map(r => ({ value: r.id, label: `${this.nodeName(c.id)} → ${this.nodeName(other(r, c.id))} (${(this.s.roads[r.id] || 0) + 1}/${r.len})` })),
          best: this.bestRoad(pid, opt).id });
        this.s.roads[rid] = (this.s.roads[rid] || 0) + 1;
        const r = MAP.routes[rid];
        this.log(`${p.name} builds a road toward ${this.nodeName(other(r, c.id))} (${this.s.roads[rid]}/${r.len}${this.roadFull(r) ? ', complete' : ''}).`, pid);
      } else if (['aqueduct', 'colosseum', 'port', 'walls'].includes(item)) {
        c.b[item] += 1;
        if (item === 'aqueduct') p.stats.aqueducts++;
        if (item === 'port') p.stats.ports++;
        this.log(`${p.name} builds ${item === 'aqueduct' ? 'an Aqueduct' : 'a ' + this.itemName(pid, item)} in ${this.nodeName(c.id)}.`, pid);
      } else {
        const u = { inf: 0, elite: 0, col: 0 };
        if (item === 'colony') u.col = 1; else u[item] = 1;
        if (item === 'elite') p.stats.elitesBuilt++;
        const a = this.addUnits(pid, c.id, u); a.fresh = true;
        this.log(`${p.name} raises ${item === 'colony' ? 'a Colonist' : 'a' + (item === 'inf' ? 'n Infantry unit' : ' ' + this.itemName(pid, item))} in ${this.nodeName(c.id)}.`, pid);
      }
      this.checkHeroes(pid);
    }
    bestRoad(pid, opts) {
      const capN = this.capitalOf(pid)?.id ?? opts[0].a;
      return opts.slice().sort((x, y) => ((this.s.roads[y.id] || 0) / y.len - (this.s.roads[x.id] || 0) / x.len) || (Math.min(DIST[capN][x.a], DIST[capN][x.b]) - Math.min(DIST[capN][y.a], DIST[capN][y.b])))[0];
    }

    addUnits(pid, n, u, heroes) {
      let a = this.s.armies.find(a => a.owner === pid && a.pos.n === n && !a.path.length);
      if (!a) { a = { id: this.s.nextArmy++, owner: pid, u: { inf: 0, elite: 0, col: 0 }, heroes: [], pos: { n }, path: [], moves: 0, fresh: false, winds: null, dest: null }; this.s.armies.push(a); }
      for (const k of ['inf', 'elite', 'col']) a.u[k] += u[k] || 0;
      if (heroes) a.heroes.push(...heroes);
      return a;
    }
    removeArmy(a) { this.s.armies = this.s.armies.filter(x => x !== a); }

    checkHeroes(pid) {
      const p = this.P(pid);
      for (const h of this.civ(pid).heroes) {
        if (p.heroes.includes(h.name) || !h.test(p, this.s)) continue;
        const cap = this.capitalOf(pid); if (!cap) continue;
        p.heroes.push(h.name);
        this.addUnits(pid, cap.id, {}, [{ name: h.name, cp: h.cp }]);
        this.log(`${h.name} joins ${p.name} in ${this.nodeName(cap.id)} (+${h.cp} CP). Unlocked: ${h.req}.`, pid);
        this.io.event && this.io.event({ type: 'hero', pid, hero: h });
      }
    }

    // ---------- production ----------
    prodAmount(c) {
      const p = this.P(c.owner);
      return c.pop + (c.b.masterpiece ? 3 : 0) + (p.effects.festival ? 1 : 0);
    }
    canProduce(c) { return !c.produced && !c.suspended && !c.mil && !c.fresh && c.pop > 0; }
    // Fill the scarcest resource first so a full WOG set forms as early as possible.
    defaultAlloc(c) {
      const n = this.prodAmount(c), a = { W: 0, O: 0, G: 0 };
      const allowed = RES.filter(k => !c.famine[k]); if (!allowed.length) return a;
      const sim = { ...c.silo };
      for (let i = 0; i < n; i++) {
        const k = allowed.slice().sort((x, y) => (sim[x] - sim[y]) || (c.dbl[y] - c.dbl[x]))[0];
        a[k]++; sim[k] += c.dbl[k] ? 2 : 1;
      }
      return a;
    }
    produce(c, alloc) {
      if (!this.canProduce(c)) return null;
      alloc = alloc || this.defaultAlloc(c);
      const n = this.prodAmount(c), p = this.P(c.owner);
      if (RES.reduce((t, k) => t + alloc[k], 0) !== n) throw new Error('Allocate exactly ' + n + ' resources');
      for (const k of RES) { if (alloc[k] && c.famine[k]) throw new Error('Famine: no ' + RES_NAME[k]); c.silo[k] += alloc[k] * (c.dbl[k] ? 2 : 1); }
      c.produced = true;
      const out = { grew: false, milestone: null };
      const wog = RES.every(k => c.silo[k] >= 1);
      if (wog && this.canGrowInfra(c)) {
        let ok = true;
        if (c.pop >= 8 && !this.growthRules(c).noBigCityCost) {
          const spare = RES.reduce((t, k) => t + c.silo[k] - 1, 0);
          if (spare >= 3) { for (let i = 0; i < 3; i++) { const k = RES.slice().sort((x, y) => c.silo[y] - c.silo[x])[0]; c.silo[k]--; } }
          else ok = false;
        }
        if (ok) { c.pop++; out.grew = true; this.milestone(c); }
      }
      if (!out.grew && !this.canGrowInfra(c)) for (const k of RES) c.silo[k] = Math.min(c.silo[k], c.pop);
      this.checkHeroes(c.owner);
      this.checkVictory();
      return out;
    }
    milestone(c) {
      const pid = c.owner, civ = this.civ(pid), m = civ.milestones;
      let unit = null;
      if (m.at) { if (m.at.includes(c.pop) && !c.ms.includes(c.pop)) { c.ms.push(c.pop); unit = m.unit; } }
      // Rulebook 3.3: each milestone is claimed once per city, even if Population is lost and regained.
      else if (c.pop > m.growPast && !c.ms.includes(c.pop)) { c.ms.push(c.pop); unit = m.unit; }
      if (!unit) return;
      this.addUnits(pid, c.id, unit === 'elite' ? { elite: 1 } : { inf: 1 });
      this.log(`${this.nodeName(c.id)} grows to ${c.pop}: a free ${unit === 'elite' ? civ.elite.name : 'Infantry unit'} joins.`, pid);
    }
    militarize(c) {
      if (c.mil) throw new Error('Already militarized');
      if (c.pop < 2) throw new Error('Needs at least 2 Population');
      const inf = Math.floor(c.pop / 2);
      const a = this.addUnits(c.owner, c.id, { inf }); a.fresh = true;
      c.pop = 0; c.mil = 10; c.produced = true;
      this.log(`${this.nodeName(c.id)} is militarized: ${inf} Infantry raised. They must return within 10 turns.`, c.owner);
    }

    // ---------- cards ----------
    drawRaw(deck) {
      const list = DECKS[deck]; const total = list.reduce((t, x) => t + x[1], 0);
      let r = Math.floor(this.rand() * total);
      for (const [id, n] of list) { if (r < n) return id; r -= n; }
    }
    // draw with optional Prayer-token redraw; `bad` = how much the drawer dislikes this card (0..1)
    async draw(pid, deck, badness, context) {
      let card = this.drawRaw(deck);
      if (deck === 'peril' && this.P(pid).oracle) {
        this.P(pid).oracle = false;
        const three = [card, this.drawRaw(deck), this.drawRaw(deck)];
        card = three.sort((a, b) => badness(a) - badness(b))[0];
        this.log(`The Oracle's Prophecy guides ${this.P(pid).name}: best of three Sea Peril cards.`, pid);
      }
      card = await this.offerPrayer(pid, card, () => this.drawRaw(deck), badness, deck, context);
      return card;
    }
    async offerPrayer(pid, card, redraw, badness, deck, context) {
      const p = this.P(pid);
      const show = c => (deck === 'gods' ? GODS.find(g => g.id === c) : { title: CARD_TEXT[c][0], text: CARD_TEXT[c][1] });
      await (this.io.card && this.io.card(pid, deck, show(card), context));
      if (p.prayers > 0 && p.prayerTurn !== this.s.turn && badness(card) >= 0.5) {
        const use = await this.io.choose(pid, { kind: 'prayer', title: 'Spend a Prayer token?', text: `You drew ${show(card).title}. Spend 1 of your ${p.prayers} Prayer tokens to redraw? (One per turn.)`,
          options: [{ value: true, label: 'Pray and redraw' }, { value: false, label: 'Accept fate' }], best: badness(card) >= 0.8 });
        if (use) {
          p.prayers--; p.prayerTurn = this.s.turn;
          card = redraw();
          this.log(`${p.name} spends a Prayer token and redraws: ${show(card).title}.`, pid);
          await (this.io.card && this.io.card(pid, deck, show(card), context));
        }
      }
      return card;
    }

    // ---------- movement ----------
    isDouble(a, r) {
      const p = this.P(a.owner), civ = CIVS[p.civ];
      if (p.effects.haste || p.effects.hermes) return true;
      if (a.winds === r.id) return true;
      if (r.sea && civ.waterDouble) return true;
      if (!r.sea && this.roadFull(r)) return true;
      // Optional: civ.fastColonists gives a group made only of Colonists double movement:
      // true = on every route, 'home' = only on routes with both ends in the civilization's own territory.
      if (civ.fastColonists && a.u.col > 0 && a.u.inf === 0 && a.u.elite === 0 && !a.heroes.length &&
          (civ.fastColonists !== 'home' || (MAP.nodes[r.a].terr === p.civ && MAP.nodes[r.b].terr === p.civ))) return true;
      if (civ.elite.bonus === 'doublemove' && a.u.elite > 0 && a.u.inf === 0 && a.u.col === 0) return true;
      return false;
    }
    canEnterRoute(a, r, fromNode) {
      if (r.sea && r.len >= 5) { const c = this.s.cities[fromNode]; if (!c || c.owner !== a.owner || !c.b.port) return false; }
      return true;
    }
    // Dijkstra over nodes in half-segment time units. Returns list of {r, to} steps, or null.
    findPath(a, dest) {
      const start = a.pos.n != null ? [{ n: a.pos.n, d: 0, first: null }] : (() => {
        const r = MAP.routes[a.pos.r], h = this.isDouble(a, r) ? 1 : 2;
        return [{ n: r.a, d: a.pos.k * h, first: { r: r.id, to: r.a } }, { n: r.b, d: (r.len - a.pos.k) * h, first: { r: r.id, to: r.b } }];
      })();
      const dist = new Array(N).fill(Infinity), prev = new Array(N).fill(null);
      const q = [];
      for (const st of start) { if (st.d < dist[st.n]) { dist[st.n] = st.d; prev[st.n] = st.first ? { step: st.first, from: -1 } : null; q.push(st.n); } }
      const done = new Set();
      while (q.length) {
        q.sort((x, y) => dist[x] - dist[y]); const u = q.shift(); if (done.has(u)) continue; done.add(u);
        if (u === dest) break;
        const cu = this.s.cities[u];
        if (u !== a.pos.n && cu && cu.owner !== a.owner && dist[u] > 0) continue; // cannot pass through an enemy city
        for (const r of adj[u]) {
          if (!this.canEnterRoute(a, r, u)) continue;
          const v = other(r, u), w = r.len * (this.isDouble(a, r) ? 1 : 2);
          if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = { step: { r: r.id, to: v }, from: u }; q.push(v); }
        }
      }
      if (dist[dest] === Infinity) return null;
      const steps = []; let v = dest;
      while (prev[v]) { steps.unshift(prev[v].step); if (prev[v].from === -1) break; v = prev[v].from; }
      return steps;
    }
    turnsTo(a, dest) { const p = this.findPath(a, dest); if (!p) return Infinity; let h = 0, pos = { ...a.pos }; for (const st of p) { const r = MAP.routes[st.r]; const segs = pos.n != null ? r.len : (st.to === r.a ? pos.k : r.len - pos.k); h += segs * (this.isDouble(a, r) ? 1 : 2); pos = { n: st.to }; } return Math.ceil(h / 2); }
    movesPerTurn() { return 2; }
    canMove(a) { const p = this.P(a.owner); return !a.fresh && !p.effects.mud; }

    // Give an army orders; it moves immediately as far as it can this turn.
    async order(a, dest) {
      if (a.owner !== this.s.cur) throw new Error('Not your army');
      const path = this.findPath(a, dest); if (!path) throw new Error('No route there');
      a.path = path; a.dest = dest;
      return this.advance(a);
    }
    // move along a.path using remaining half-moves. Returns an event summary.
    async advance(a) {
      if (!this.canMove(a)) return { stopped: 'cannot move' };
      while (a.path.length && a.moves > 0 && this.s.armies.includes(a)) {
        const st = a.path[0], r = MAP.routes[st.r];
        if (a.pos.n != null) {
          // entering a new route
          if (!this.canEnterRoute(a, r, a.pos.n)) { a.path = []; return { stopped: 'needs a Port' }; }
          if (r.peril && a.perilRoute !== r.id) {
            a.perilRoute = r.id;
            const res = await this.seaPeril(a, r); if (!this.s.armies.includes(a)) return { destroyed: true };
            if (res === 'stop') return {};
          }
        }
        const half = this.isDouble(a, r) ? 1 : 2;
        if (a.moves < half) break;
        // next position
        const fromA = st.to === r.b; // moving a → b
        let k = a.pos.n != null ? (fromA ? 0 : r.len) : a.pos.k;
        k += fromA ? 1 : -1;
        const next = (k <= 0) ? { n: r.a } : (k >= r.len) ? { n: r.b } : { r: r.id, k };
        // enemy?
        const enemies = this.armiesAt(next).filter(x => x.owner !== a.owner);
        const ec = next.n != null ? this.s.cities[next.n] : null;
        const enemyCity = ec && ec.owner !== a.owner;
        if (enemies.length || enemyCity) {
          if (this.s.paxUntil >= this.s.turn) { a.path = []; this.log('Pax Deorum: the gods forbid the attack.', a.owner); return { stopped: 'pax' }; }
          a.moves -= half;
          const won = await this.battle(a, next, enemies, enemyCity ? ec : null);
          a.path = []; a.moves = 0;
          return { battle: true, won };
        }
        a.moves -= half; a.pos = next;
        if (next.n != null) {
          a.path.shift(); a.perilRoute = null; if (a.winds != null) a.winds = null;
          this.arrive(a, next.n);
          if (!this.s.armies.includes(a)) return {};
        }
      }
      if (!a.path.length) { a.dest = null; if (a.pos.n != null) this.mergeAt(a); }
      return {};
    }
    arrive(a, n) {
      const c = this.s.cities[n];
      if (c && c.owner === a.owner && c.mil && a.u.inf > 0) {
        c.pop = Math.min(MAX_POP, a.u.inf * 2); c.mil = 0;
        this.log(`${a.u.inf} Infantry return to ${this.nodeName(n)}. Population restored to ${c.pop}.`, a.owner);
        a.u.inf = 0; if (!this.unitCount(a) && !a.u.col) this.removeArmy(a);
      }
    }
    // Infantry standing in a militarized city (from a later turn) can be stood down to restore it.
    demobilizeWhyNot(c) {
      if (!c.mil) return 'City is not militarized';
      if (c.mil >= 10) return 'Soldiers were raised this turn';
      if (!this.s.armies.some(a => a.owner === c.owner && a.pos.n === c.id && a.u.inf > 0)) return 'No Infantry in the city';
      return null;
    }
    demobilize(c) {
      const why = this.demobilizeWhyNot(c); if (why) throw new Error(why);
      const a = this.s.armies.find(a => a.owner === c.owner && a.pos.n === c.id && a.u.inf > 0);
      this.arrive(a, c.id);
    }
    mergeAt(a) {
      const others = this.s.armies.filter(x => x !== a && x.owner === a.owner && x.pos.n === a.pos.n && !x.path.length);
      for (const o of others) { for (const k of ['inf', 'elite', 'col']) a.u[k] += o.u[k]; a.heroes.push(...o.heroes); a.fresh = a.fresh && o.fresh; a.moves = Math.min(a.moves, o.moves); this.removeArmy(o); }
    }
    split(a, take) {
      if (this.armiesOf(a.owner).length >= R.ARMY_TOKENS) throw new Error('All 20 army tokens are in use');
      const t = { inf: take.inf || 0, elite: take.elite || 0, col: take.col || 0 }, h = take.heroes || [];
      for (const k in t) if (t[k] > a.u[k] || t[k] < 0) throw new Error('Not enough units');
      const total = t.inf + t.elite + t.col + h.length;
      if (!total || total === this.unitCount(a) + a.u.col) throw new Error('Choose some, but not all, units');
      const b = { id: this.s.nextArmy++, owner: a.owner, u: t, heroes: a.heroes.filter(x => h.includes(x.name)), pos: { ...a.pos }, path: [], moves: a.moves, fresh: a.fresh, winds: null, dest: null };
      for (const k in t) a.u[k] -= t[k];
      a.heroes = a.heroes.filter(x => !h.includes(x.name));
      this.s.armies.push(b); return b;
    }

    async seaPeril(a, r) {
      const p = this.P(a.owner);
      const bad = c => ({ monster: 1, storm: 0.7, safe: 0, winds: 0 })[c];
      const card = await this.draw(a.owner, 'peril', bad, { army: a.id, route: r.id });
      const n = this.unitCount(a) + a.u.col;
      if (card === 'monster') { this.log(`A Sea Monster destroys ${p.name}'s fleet (${n} units)!`, a.owner); this.removeArmy(a); return 'stop'; }
      if (card === 'storm') { const lose = Math.ceil(n / 2); this.loseUnits(a, lose, true); this.log(`A Massive Storm sinks ${lose} of ${p.name}'s units.`, a.owner); if (!this.unitCount(a) && !a.u.col) { this.removeArmy(a); return 'stop'; } }
      if (card === 'winds') {
        if (this.isDouble(a, r)) { a.moves += 1; this.log(`Favorable Winds speed ${p.name}'s fleet.`, a.owner); } else { a.winds = r.id; this.log(`Favorable Winds: ${p.name}'s fleet gains double movement on this route.`, a.owner); }
      }
      if (card === 'safe') this.log(`${p.name}'s fleet finds Safe Passage.`, a.owner);
      return 'go';
    }
    // remove n units, cheapest first; heroes only if includeHeroes
    loseUnits(a, n, includeHeroes) {
      let lost = 0;
      for (const k of ['col', 'inf', 'elite']) { const t = Math.min(n - lost, a.u[k]); a.u[k] -= t; lost += t; }
      if (includeHeroes) while (lost < n && a.heroes.length) { a.heroes.pop(); lost++; }
      return lost;
    }

    // ---------- combat ----------
    cp(armies, pid, role, pos) {
      const civ = this.civ(pid);
      let inf = 0, el = 0, heroes = 0;
      for (const a of armies) { inf += a.u.inf; el += a.u.elite; heroes += a.heroes.reduce((t, h) => t + h.cp, 0); }
      let cp = inf * civ.inf.cp + el * civ.elite.cp + heroes;
      const parts = [`${inf} Infantry ×${civ.inf.cp}`, `${el} ${civ.elite.name} ×${civ.elite.cp}`];
      if (heroes) parts.push(`heroes +${heroes}`);
      if (civ.elite.bonus === role && el) { const b = Math.min(el, civ.elite.max); cp += b; parts.push(`${civ.elite.name} ${role} +${b}`); }
      if (role === 'attack' && civ.inf.attackBonus && inf) { const b = Math.min(inf * civ.inf.attackBonus, civ.inf.max); cp += b; parts.push(`Infantry charge +${b}`); }
      const own = this.citiesOf(pid);
      if (own.some(c => c.b.walls && this.nodeDist(pos, c.id) <= 3)) { cp += 5; parts.push('Walls +5'); }
      if (own.some(c => c.b.masterpiece && this.nodeDist(pos, c.id) <= 5)) { cp += 3; parts.push('Masterpiece +3'); }
      return { cp, parts };
    }
    async battle(att, pos, defArmies, city) {
      const s = this.s, ap = this.P(att.owner);
      const dpid = defArmies.length ? defArmies[0].owner : city.owner, dp = this.P(dpid);
      const where = pos.n != null ? this.nodeName(pos.n) : 'the field';
      let attackerWon = true;
      if (defArmies.length) {
        const A = this.cp([att], att.owner, 'attack', pos), D = this.cp(defArmies, dpid, 'defend', pos);
        attackerWon = A.cp > D.cp;
        const loserPid = attackerWon ? dpid : att.owner;
        const bad = c => ({ obliteration: 1, rout: 0.6, lucky: 0 })[c];
        this.log(`Battle at ${where}: ${ap.name} ${A.cp} CP vs ${dp.name} ${D.cp} CP. ${attackerWon ? ap.name : dp.name} wins.`, att.owner);
        await (this.io.event && this.io.event({ type: 'battle', pos, att: att.owner, def: dpid, A, D, attackerWon }));
        const card = await this.draw(loserPid, 'combat', bad, { battle: true });
        const losers = attackerWon ? defArmies : [att];
        const winnerPid = attackerWon ? att.owner : dpid;
        this.P(winnerPid).stats.battlesWon++;
        let killed = 0;
        const retreatFrom = attackerWon ? pos : att.pos;
        for (const L of losers) {
          const n = this.unitCount(L) + L.u.col;
          if (card === 'obliteration') { killed += n; this.removeArmy(L); continue; }
          if (card === 'rout') killed += this.loseUnits(L, Math.ceil((L.u.inf + L.u.elite + L.u.col) / 2), false);
          if (!this.unitCount(L) && !L.u.col) { this.removeArmy(L); continue; }
          this.retreat(L, retreatFrom, pos);
        }
        this.P(winnerPid).stats.kills += killed;
        this.log(`${this.P(loserPid).name} suffers ${CARD_TEXT[card][0]}${killed ? ` (${killed} units lost)` : ''}.`, loserPid);
        this.checkHeroes(winnerPid);
        if (!attackerWon) { this.checkVictory(); return false; }
      }
      // attacker takes the position
      att.pos = { ...pos }; att.perilRoute = null;
      if (city) await this.conquer(att, city);
      else if (pos.n != null) this.mergeAt(att);
      this.checkVictory();
      return true;
    }
    retreat(L, from, battlePos) {
      const pid = L.owner;
      const hostile = n => { const c = this.s.cities[n]; return (c && c.owner !== pid) || this.s.armies.some(x => x.owner !== pid && x.pos.n === n); };
      const cand = [];
      for (let n = 0; n < N; n++) {
        const d = this.nodeDist(from, n);
        if (d > 5 || hostile(n)) continue;
        if (battlePos.n === n) continue;
        const c = this.s.cities[n];
        cand.push({ n, d, own: c && c.owner === pid });
      }
      cand.sort((x, y) => (y.own - x.own) || (x.d - y.d));
      if (!cand.length) { this.log(`${this.P(pid).name}'s army has nowhere to retreat and is destroyed.`, pid); this.removeArmy(L); return; }
      L.pos = { n: cand[0].n }; L.path = []; L.moves = 0; L.dest = null;
      this.log(`${this.P(pid).name}'s army retreats to ${this.nodeName(cand[0].n)}.`, pid);
      this.mergeAt(L);
    }
    async conquer(att, c) {
      const ap = this.P(att.owner), dpid = c.owner, dp = this.P(dpid), name = this.nodeName(c.id);
      if (c.pop <= 1) {
        delete this.s.cities[c.id];
        if (dp.masterpiece === c.id) dp.masterpiece = -1;
        this.log(`${ap.name} sacks ${name}. The city is razed.`, att.owner);
      } else {
        const bad = x => ({ anarchy: 0.6, conquest: 0.3, assimilation: 0 })[x];
        const card = await this.draw(att.owner, 'conquest', bad, { city: c.id });
        if (card === 'assimilation') { for (const k of RES) c.silo[k] -= Math.ceil(c.silo[k] / 2); }
        else { c.pop -= Math.ceil(c.pop / 2); c.silo = { W: 0, O: 0, G: 0 }; }
        if (c.pop < 1) c.pop = 1;
        c.suspended = card === 'anarchy' ? 5 : 0;
        c.owner = att.owner; c.fresh = true; c.mil = 0;
        ap.conqTerr.push(MAP.nodes[c.id].terr);
        this.log(`${ap.name} takes ${name} from ${dp.name}: ${CARD_TEXT[card][0]} Population now ${c.pop}.`, att.owner);
      }
      this.mergeAt(att);
      this.checkHeroes(att.owner);
      this.checkElimination(dpid);
    }

    // ---------- founding ----------
    foundWhyNot(a) {
      if (!a.u.col) return 'Needs a Colonist';
      if (a.pos.n == null || !isCitySite(a.pos.n)) return 'Move the Colonist to an empty city site';
      if (this.s.cities[a.pos.n]) return 'Site is occupied';
      const p = this.P(a.owner), terr = MAP.nodes[a.pos.n].terr;
      if (terr === p.civ) return null;
      if (p.conqTerr.includes(terr)) return null;
      const need = CIVS[p.civ].expandAfter ?? 5; // home cities needed before settling elsewhere (Rulebook 2.1: 5)
      if ((p.stats.foundedHome || 0) >= need) return null;
      return `Outside your territory: conquer a city there or found ${need} at home first`;
    }
    found(a, silo) {
      const why = this.foundWhyNot(a); if (why) throw new Error(why);
      const p = this.P(a.owner);
      a.u.col--;
      const c = this.newCity(a.pos.n, a.owner, 1);
      c.silo = silo || { W: 1, O: 1, G: 0 };
      if (this.civ(a.owner).freeAqueduct === 'all') c.b.aqueduct = 1;
      if (this.civ(a.owner).freePort === 'all' && adj[c.id].some(r => r.sea)) c.b.port = 1;
      c.fresh = true;
      p.stats.founded++; if (MAP.nodes[a.pos.n].terr === p.civ) p.stats.foundedHome = (p.stats.foundedHome || 0) + 1;
      this.log(`${p.name} founds ${this.nodeName(a.pos.n)}.`, a.owner);
      if (!this.unitCount(a) && !a.u.col) this.removeArmy(a);
      this.checkHeroes(a.owner); this.checkVictory();
      return c;
    }

    // ---------- turn flow ----------
    async beginTurn() {
      const s = this.s, p = this.cur;
      if (!p.alive) return this.endTurn();
      p.effects.hermes = 0; p.effects.festival = 0;
      for (const k of ['haste', 'mud']) if (p.effects[k]) p.effects[k]--;
      for (const c of this.citiesOf(p.id)) {
        c.produced = false; c.bought = [];
        if (c.fresh) c.fresh = false; else if (c.suspended) c.suspended--;
        for (const k of RES) { if (c.dbl[k]) c.dbl[k]--; if (c.famine[k]) c.famine[k]--; }
        if (c.mil) { c.mil--; if (!c.mil) { delete this.s.cities[c.id]; this.log(`No soldiers returned: ${this.nodeName(c.id)} is abandoned.`, p.id); } else if (c.mil > 0 && c.pop === 0) c.mil = c.mil; }
      }
      for (const a of this.armiesOf(p.id)) { a.moves = 2; a.fresh = false; }
      this.checkElimination(p.id);
      if (!p.alive) return this.endTurn();
      s.phase = 'gods';
      if (s.turn % 5 === 0) {
        const n = 1 + p.extraGods; p.extraGods = 0;
        for (let i = 0; i < n; i++) await this.willOfTheGods(p.id, i > 0);
        if (s.winner) return;
      }
      s.phase = 'move';
      // armies with standing orders continue their march
      for (const a of this.armiesOf(p.id)) if (a.path.length && this.s.armies.includes(a)) { await this.advance(a); if (s.winner) return; }
    }
    startProduction() { this.s.phase = 'prod'; }
    async endTurn() {
      const s = this.s;
      if (s.winner) return;
      for (const c of this.citiesOf(s.cur)) if (this.canProduce(c)) this.produce(c);
      this.checkVictory(); if (s.winner) return;
      let next = s.cur;
      do {
        next = (next + 1) % s.players.length;
        if (next === 0) {
          s.turn++;
          if (s.turn > TURN_LIMIT) return this.finalScore('The Long Road: 50 turns have passed.');
          this.log(`— Turn ${s.turn}${s.turn % 5 === 0 ? ' (Risk turn: the gods stir)' : ''} —`, 0);
        }
      } while (!s.players[next].alive && s.players.some(p => p.alive));
      s.cur = next;
    }

    // ---------- victory ----------
    score(pid) {
      let pts = 0;
      for (const a of this.armiesOf(pid)) pts += a.u.inf + 2 * a.u.elite + 2 * a.heroes.length;
      for (const c of this.citiesOf(pid)) pts += 10 + c.pop;
      return pts;
    }
    finalScore(reason) {
      const alive = this.s.players.filter(p => p.alive);
      const ranked = alive.map(p => ({ p, sc: this.score(p.id), cities: this.citiesOf(p.id).length, pop: this.citiesOf(p.id).reduce((t, c) => t + c.pop, 0) }))
        .sort((a, b) => (b.sc - a.sc) || (b.cities - a.cities) || (b.pop - a.pop));
      this.win(ranked[0].p.id, reason + ` ${ranked[0].p.name} wins with ${ranked[0].sc} points.`);
    }
    win(pid, reason) { if (this.s.winner != null) return; this.s.winner = pid; this.s.winReason = reason; this.s.phase = 'over'; this.log(reason, pid); this.io.event && this.io.event({ type: 'win', pid, reason }); }
    checkElimination(pid) {
      const p = this.P(pid);
      if (p.alive && !this.citiesOf(pid).length && !this.armiesOf(pid).length) { p.alive = false; this.log(`${p.name} has fallen.`, pid); }
    }
    checkVictory() {
      const s = this.s; if (s.winner != null) return;
      const alive = s.players.filter(p => p.alive);
      if (alive.length === 1) return this.win(alive[0].id, `${alive[0].name} is the last civilization standing.`);
      const totalCities = Object.keys(s.cities).length;
      for (const p of alive) {
        const opp = alive.filter(o => o !== p);
        const caps = Object.values(s.cities).filter(c => c.owner === p.id && c.capitalOf && c.capitalOf !== p.civ).length;
        const need = s.players.length === 3 ? 2 : 3;
        if (caps >= need) return this.win(p.id, `Conquest Victory: ${p.name} holds ${caps} enemy capitals.`);
        const units = this.totalUnits(p.id);
        if (units >= 50 && this.citiesOf(p.id).length >= (R.OF_MIN_CITIES || 0) && opp.every(o => units > 2 * this.totalUnits(o.id))) return this.win(p.id, `Overwhelming Force: ${p.name} fields ${units} units across ${this.citiesOf(p.id).length} cities.`);
        const mine = this.citiesOf(p.id).length;
        if (mine >= 15 && opp.every(o => mine > 2 * this.citiesOf(o.id).length)) return this.win(p.id, `Pax Mediterranea: ${p.name} controls ${mine} cities, more than double every rival.`);
        if (mine >= 15 && mine * 3 >= totalCities * 2) return this.win(p.id, `Pax Mediterranea: ${p.name} controls two-thirds of all cities.`);
        const mps = Object.values(s.cities).filter(c => c.owner === p.id && c.b.masterpiece).map(c => c.b.masterpiece);
        if (mps.length >= 3 && mps.includes(p.civ)) return this.win(p.id, `Master of Knowledge: ${p.name} controls 3 Masterpieces.`);
      }
    }

    // ---------- Will of the Gods ----------
    async willOfTheGods(pid, extra) {
      const p = this.P(pid);
      const good = id => GODS.find(g => g.id === id).good;
      const badness = id => this.godsBadness(pid, id);
      let id = GODS[Math.floor(this.rand() * GODS.length)].id;
      id = await this.offerPrayer(pid, id, () => GODS[Math.floor(this.rand() * GODS.length)].id, badness, 'gods', { extra });
      const g = GODS.find(x => x.id === id);
      if (extra) {
        const keep = await this.io.choose(pid, { kind: 'census', title: 'The Great Census', text: `Extra card: ${g.title}. ${g.text}`, options: [{ value: true, label: 'Resolve it' }, { value: false, label: 'Discard it' }], best: badness(id) < 0.5 });
        if (!keep) { this.log(`${p.name} discards ${g.title}.`, pid); return; }
      }
      // Rite of Appeasement
      if (!good(id) && good(id) !== null && p.prayers === 0 && !p.riteUsed) {
        const tot = this.poolTotals(pid);
        if (tot.W + tot.O + tot.G >= 7) {
          const rite = await this.io.choose(pid, { kind: 'rite', title: 'Rite of Appeasement', text: `Spend 7 resources to cancel ${g.title}? You can do this once per game.`, options: [{ value: true, label: 'Perform the rite' }, { value: false, label: 'Endure it' }], best: badness(id) >= 0.8 });
          if (rite) { this.takePooled(pid, 7); p.riteUsed = true; this.log(`${p.name} performs the Rite of Appeasement and cancels ${g.title}.`, pid); return; }
        }
      }
      this.log(`Will of the Gods (${p.name}): ${g.title}. ${g.text}`, pid);
      await this.resolveGods(pid, id);
      this.checkVictory();
    }
    godsBadness(pid, id) {
      const g = GODS.find(x => x.id === id);
      if (id === 'volcano') return 1;
      if (['rebellion', 'pretender', 'rains', 'rogue', 'plague'].includes(id)) return 0.7;
      if (g.good === false) return 0.5;
      if (id === 'ares' || id === 'trial') { const mine = this.totalUnits(pid); const max = Math.max(...this.s.players.map(p => this.totalUnits(p.id))); return mine === max ? 0.6 : 0; }
      return 0;
    }
    takePooled(pid, n) {
      for (let i = 0; i < n; i++) {
        let best = null, bk = null;
        for (const c of this.citiesOf(pid)) for (const k of RES) if (c.silo[k] > 0 && (!best || c.silo[k] > best.silo[bk])) { best = c; bk = k; }
        if (!best) return; best.silo[bk]--;
      }
    }
    async pickCity(pid, title, list, score) {
      if (!list.length) return null;
      const sorted = list.slice().sort((a, b) => score(b) - score(a));
      if (list.length === 1) return list[0];
      const v = await this.io.choose(pid, { kind: 'city', title, options: sorted.map(c => ({ value: c.id, label: `${this.nodeName(c.id)} (Pop ${c.pop})` })), best: sorted[0].id });
      return this.s.cities[v];
    }
    async pickRes(pid, title, c) {
      const sorted = RES.filter(k => !c || !c.famine[k]).sort((a, b) => (c ? c.silo[a] - c.silo[b] : 0));
      return this.io.choose(pid, { kind: 'res', title, options: sorted.map(k => ({ value: k, label: RES_NAME[k] })), best: sorted[0] });
    }
    async giveResources(pid, n, title) {
      for (let i = 0; i < n; i++) {
        const c = await this.pickCity(pid, `${title}: choose a city (${i + 1}/${n})`, this.citiesOf(pid), c => -Math.min(...RES.map(k => c.silo[k])) * 10 + c.pop);
        if (!c) return;
        const k = await this.pickRes(pid, `${title}: choose a resource for ${this.nodeName(c.id)}`, c);
        c.silo[k]++;
      }
    }
    async loseArmyUnits(pid, n) {
      for (let i = 0; i < n; i++) {
        const armies = this.armiesOf(pid).filter(a => a.u.inf + a.u.elite > 0);
        if (!armies.length) return;
        const opts = [];
        for (const a of armies) for (const k of ['inf', 'elite']) if (a.u[k]) opts.push({ value: a.id + ':' + k, label: `${k === 'inf' ? 'Infantry' : this.civ(pid).elite.name} at ${this.posLabel(a.pos)}`, k, a });
        opts.sort((x, y) => (x.k === 'inf' ? 0 : 1) - (y.k === 'inf' ? 0 : 1) || this.unitCount(y.a) - this.unitCount(x.a));
        const v = await this.io.choose(pid, { kind: 'unit', title: `Disband a unit (${i + 1}/${n})`, options: opts.map(o => ({ value: o.value, label: o.label })), best: opts[0].value });
        const [aid, k] = v.split(':'); const a = this.s.armies.find(x => x.id === +aid);
        a.u[k]--; if (!this.unitCount(a) && !a.u.col) this.removeArmy(a);
      }
      this.checkElimination(pid);
    }
    posLabel(pos) { if (pos.n != null) return this.nodeName(pos.n); const r = MAP.routes[pos.r]; return `${this.nodeName(r.a)}–${this.nodeName(r.b)} route`; }
    async resolveGods(pid, id) {
      const s = this.s, p = this.P(pid), civ = this.civ(pid), cap = this.capitalOf(pid);
      const all = s.players.filter(x => x.alive);
      const anyCity = (title, score) => this.pickCity(pid, title, this.citiesOf(pid), score);
      switch (id) {
        case 'olympus': return this.giveResources(pid, 1, 'Gift from Olympus');
        case 'juno': return this.giveResources(pid, 2, "Juno's Bounty");
        case 'smile': p.prayers++; return;
        case 'colonist': if (cap) this.addUnits(pid, cap.id, { col: 1 }); return;
        case 'vines': case 'olives': case 'fields': {
          const k = { vines: 'W', olives: 'O', fields: 'G' }[id];
          const c = await anyCity(`Double ${RES_NAME[k]} for 5 turns: choose a city`, c => c.pop); if (c) c.dbl[k] = 5; return;
        }
        case 'hephaestus': {
          if (civ.noRoads) return this.giveResources(pid, 3, "Hephaestion's Blessing");
          const opts = []; for (const c of this.citiesOf(pid)) for (const r of this.roadOptions(c)) if (!opts.includes(r)) opts.push(r);
          if (!opts.length) return;
          const best = this.bestRoad(pid, opts);
          const rid = await this.io.choose(pid, { kind: 'route', title: 'Add a road', options: opts.map(r => ({ value: r.id, label: `${this.nodeName(r.a)} – ${this.nodeName(r.b)} (${this.s.roads[r.id] || 0}/${r.len})` })), best: best.id });
          s.roads[rid] = (s.roads[rid] || 0) + 1; return;
        }
        case 'agrippa': { const c = await this.pickCity(pid, 'Add an Aqueduct', this.citiesOf(pid).filter(c => c.b.aqueduct < 2), c => c.pop * 2 - c.b.aqueduct * 10); if (c) { c.b.aqueduct++; p.stats.aqueducts++; this.checkHeroes(pid); } return; }
        case 'mars': {
          if (!cap) return;
          const k = await this.io.choose(pid, { kind: 'unit', title: 'The Blessing of Mars', options: [{ value: 'elite', label: civ.elite.name }, { value: 'inf', label: 'Infantry' }], best: 'elite' });
          this.addUnits(pid, cap.id, { [k]: 1 }); return;
        }
        case 'bacchus': { const c = await anyCity('Add 1 Population', c => (this.canGrowInfra(c) ? 10 : 0) + c.pop); if (c && c.pop < this.maxPop(c)) { c.pop++; this.milestone(c); } return; }
        case 'village': {
          const homes = this.citiesOf(pid).filter(c => MAP.nodes[c.id].terr === p.civ);
          const sites = MAP.nodes.filter(n => n.name && !s.cities[n.id] && homes.some(c => DIST[c.id][n.id] <= 10) && !s.armies.some(a => a.owner !== pid && a.pos.n === n.id));
          if (!sites.length) { this.log('No free site lies within reach.', pid); return; }
          sites.sort((a, b) => (b.terr === p.civ) - (a.terr === p.civ) || Math.min(...homes.map(c => DIST[c.id][a.id])) - Math.min(...homes.map(c => DIST[c.id][b.id])));
          const n = await this.io.choose(pid, { kind: 'site', title: 'Found a new city', options: sites.map(n => ({ value: n.id, label: n.name })), best: sites[0].id });
          const c = this.newCity(n, pid, 1); c.silo = { W: 1, O: 1, G: 0 }; c.fresh = true; p.stats.founded++;
          if (civ.freeAqueduct === 'all') c.b.aqueduct = 1;
          if (civ.freePort === 'all' && adj[c.id].some(r => r.sea)) c.b.port = 1;
          if (MAP.nodes[n].terr === p.civ) p.stats.foundedHome = (p.stats.foundedHome || 0) + 1;
          this.log(`${p.name} founds ${this.nodeName(n)}.`, pid); this.checkHeroes(pid); return;
        }
        case 'haste': if (p.effects.haste) return this.willOfTheGods(pid, false); p.effects.haste = 3; return;
        case 'hermes': if (p.effects.haste) return this.willOfTheGods(pid, false); p.effects.hermes = 1; return;
        case 'plague': if (cap && cap.pop > 1) cap.pop--; return;
        case 'famineW': case 'famineG': case 'famineO': {
          const k = id.slice(-1); const c = await anyCity(`No ${RES_NAME[k]} for 5 turns: choose a city`, c => -c.pop); if (c) c.famine[k] = 5; return;
        }
        case 'volcano': {
          const c = await anyCity('Volcano: choose the city to lose', c => -(c.pop * 10 + (c.capitalOf === p.civ ? 100 : 0) + (c.b.masterpiece ? 200 : 0)));
          if (c) { delete s.cities[c.id]; this.log(`${this.nodeName(c.id)} is destroyed by the volcano.`, pid); this.checkElimination(pid); }
          return;
        }
        case 'rebellion': { const c = await anyCity('Rebellion: choose a city to lose 3 Population', c => c.pop); if (c) c.pop = Math.max(1, c.pop - 3); return; }
        case 'uprising': return this.loseArmyUnits(pid, 1);
        case 'pretender': return this.loseArmyUnits(pid, 2);
        case 'earthquake': {
          const list = this.citiesOf(pid).filter(c => c.b.aqueduct || c.b.colosseum || c.b.port || c.b.walls);
          const c = await this.pickCity(pid, 'Earthquake: choose a city', list, c => -c.pop); if (!c) return;
          const kinds = ['port', 'walls', 'colosseum', 'aqueduct'].filter(k => c.b[k]);
          const k = await this.io.choose(pid, { kind: 'building', title: 'Earthquake: choose a building to lose', options: kinds.map(k => ({ value: k, label: this.itemName(pid, k) })), best: kinds[0] });
          c.b[k]--; return;
        }
        case 'rains': p.effects.mud = 2; return;
        case 'rogue': {
          const left = s.players[(pid + 1) % s.players.length];
          const mine = this.citiesOf(pid); if (!mine.length || !left.alive || left.id === pid) return;
          let best = null;
          for (const n of MAP.nodes) {
            if (s.cities[n.id] || s.armies.some(a => a.pos.n === n.id)) continue;
            const d = Math.min(...mine.map(c => DIST[c.id][n.id]));
            const score = Math.abs(d - 10);
            if (!best || score < best.score) best = { n: n.id, score };
          }
          if (best) { this.addUnits(left.id, best.n, { inf: 3 }); this.log(`Rogue legions (3 Infantry) appear at ${this.nodeName(best.n)} under ${left.name}'s command.`, pid); }
          return;
        }
        case 'poseidon': {
          for (const a of s.armies.slice()) {
            if (a.pos.r == null || !MAP.routes[a.pos.r].sea) continue;
            const n = this.unitCount(a) + a.u.col; this.loseUnits(a, Math.ceil(n / 2), true);
            if (!this.unitCount(a) && !a.u.col) this.removeArmy(a);
          }
          return;
        }
        case 'apollo': for (const c of Object.values(s.cities)) if (c.pop >= 5) c.pop -= 2; return;
        case 'ares': { const top = all.slice().sort((a, b) => this.totalUnits(b.id) - this.totalUnits(a.id))[0]; this.log(`${top.name} must disband 3 units.`, pid); return this.loseArmyUnits(top.id, 3); }
        case 'demeter': for (const c of Object.values(s.cities)) c.silo.G -= Math.ceil(c.silo.G / 2); return;
        case 'athena': for (const x of all) x.prayers++; return;
        case 'festival': p.effects.festival = 1; return;
        case 'bounty': for (const x of all) for (const c of this.citiesOf(x.id)) c.silo.W++; return;
        case 'trial': {
          const top = all.slice().sort((a, b) => this.totalUnits(b.id) - this.totalUnits(a.id) || a.id - b.id).slice(0, 2);
          for (const t of top) await this.loseArmyUnits(t.id, 2); return;
        }
        case 'oracle': p.oracle = true; return;
        case 'jealousy': {
          const pop = x => this.citiesOf(x.id).reduce((t, c) => t + c.pop, 0);
          const sorted = all.slice().sort((a, b) => pop(b) - pop(a));
          const hi = this.citiesOf(sorted[0].id).sort((a, b) => b.pop - a.pop)[0]; if (hi && hi.pop > 1) hi.pop--;
          const lo = this.citiesOf(sorted[sorted.length - 1].id).sort((a, b) => a.pop - b.pop)[0]; if (lo && lo.pop < this.maxPop(lo)) lo.pop++;
          return;
        }
        case 'gambit': {
          const t = this.poolTotals(pid); const bestK = RES.slice().sort((a, b) => t[b] - t[a])[0];
          const k = await this.io.choose(pid, { kind: 'res', title: "Hermes' Gambit: choose the resource to double", options: RES.map(k => ({ value: k, label: RES_NAME[k] })), best: bestK });
          for (const c of Object.values(s.cities)) for (const r of RES) c.silo[r] = r === k ? c.silo[r] * 2 : c.silo[r] - Math.floor(c.silo[r] / 2);
          return;
        }
        case 'judgment': {
          const sorted = all.slice().sort((a, b) => this.totalUnits(a.id) - this.totalUnits(b.id));
          sorted[0].prayers++; const top = sorted[sorted.length - 1]; if (top.prayers) top.prayers--; return;
        }
        case 'pax': s.paxUntil = s.turn + 2; return;
        case 'triumph': {
          const winners = all.filter(x => x.stats.battlesWon > 0);
          if (!winners.length) return this.willOfTheGods(pid, false);
          for (const x of winners) { const c = this.capitalOf(x.id); if (c) this.addUnits(x.id, c.id, { elite: 1 }); }
          return;
        }
        case 'conscription': for (const x of all) { const c = this.capitalOf(x.id); if (c) this.addUnits(x.id, c.id, { inf: 1 }); } return;
        case 'golden': for (const x of all) {
          const c = await this.pickCity(x.id, 'Golden Age: add 1 Population', this.citiesOf(x.id).filter(c => c.pop < this.maxPop(c)), c => (this.canGrowInfra(c) ? 10 : 0) + c.pop);
          if (c) { c.pop++; this.milestone(c); }
        } return;
        case 'census': for (const x of all) x.extraGods = 1; return;
        case 'nostrum': for (const x of all) for (const c of this.citiesOf(x.id)) if (c.b.port) { const k = RES.slice().sort((a, b) => c.silo[a] - c.silo[b])[0]; c.silo[k]++; } return;
      }
    }
  }

  const ENGINE = { Game, MAP, RULES: R, DIST, adj, other, RES, RES_NAME, isCitySite };
  globalThis.ROMA_ENGINE = ENGINE;
  if (typeof module !== 'undefined') module.exports = ENGINE;
})();
