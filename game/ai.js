// Computer opponents for ROMA. Heuristic: grow cities, settle the home territory, build
// infrastructure on time, keep garrisons, and strike enemy cities it can beat.
(function () {
  const E = globalThis.ROMA_ENGINE || require('./engine.js');
  const { MAP, DIST, RES, isCitySite } = E;

  function strength(g, armies, pid, role, pos) { return armies.length ? g.cp(armies, pid, role, pos).cp : 0; }

  function defenseAt(g, n, attacker) {
    const c = g.s.cities[n];
    const def = g.s.armies.filter(a => a.pos.n === n && a.owner !== attacker);
    if (!def.length) return 0;
    const owner = def[0].owner;
    return strength(g, def, owner, 'defend', { n });
  }

  // Enemy strength that could reach node n soon. An army resting in its own city only counts when it is
  // very close (within 2 segments); marching or field armies count within `radius`.
  function threatNear(g, pid, n, radius) {
    let t = 0;
    for (const a of g.s.armies) {
      if (a.owner === pid) continue;
      const d = g.nodeDist(a.pos, n);
      const home = a.pos.n != null && g.s.cities[a.pos.n] && g.s.cities[a.pos.n].owner === a.owner && !a.path.length;
      if (d <= (home ? 2 : radius)) t += g.cp([a], a.owner, 'attack', { n }).cp;
    }
    return t;
  }

  function freeSites(g, pid) {
    const claimed = new Set(g.armiesOf(pid).filter(a => a.u.col && a.dest != null).map(a => a.dest));
    return MAP.nodes.filter(n => isCitySite(n.id) && !g.s.cities[n.id] && !claimed.has(n.id) &&
      !g.s.armies.some(a => a.owner !== pid && a.pos.n === n.id) && canFoundAt(g, pid, n.id));
  }
  function canFoundAt(g, pid, n) {
    const p = g.P(pid), terr = MAP.nodes[n].terr;
    return terr === p.civ || p.conqTerr.includes(terr) || (p.stats.foundedHome || 0) >= (E.RULES.CIVS[p.civ].expandAfter ?? 5);
  }

  async function moveColonists(g, pid) {
    for (const a of g.armiesOf(pid).slice()) {
      if (!a.u.col || !g.s.armies.includes(a)) continue;
      if (!g.foundWhyNot(a)) { g.found(a); continue; }
      if (a.fresh || !g.canMove(a)) continue;
      // detach the colonist from a garrison so the garrison stays home
      let col = a;
      if (g.unitCount(a) > 0) { try { col = g.split(a, { col: a.u.col }); } catch (e) { col = a; } }
      if (col.dest != null && col.path.length) continue;
      // Prefer the home territory: a foreign site counts as 6 turns further away than it is.
      const myCiv = g.P(pid).civ;
      const sites = freeSites(g, pid).map(n => ({ n: n.id, t: g.turnsTo(col, n.id), home: n.terr === myCiv })).filter(x => x.t < Infinity)
        .sort((x, y) => (x.t + (x.home ? 0 : 6)) - (y.t + (y.home ? 0 : 6)));
      if (!sites.length) continue;
      // avoid walking into danger
      const pick = sites.find(s => threatNear(g, pid, s.n, 2) === 0) || sites[0];
      await g.order(col, pick.n);
      if (g.s.armies.includes(col) && !g.foundWhyNot(col)) g.found(col);
    }
  }

  function garrisonNeed(g, pid, c) {
    const turn = g.s.turn, cap = g.capitalOf(pid);
    let need = turn < 8 ? 0 : 1;
    if (cap && cap.id === c.id) need += turn < 8 ? 1 : 2;
    const t = threatNear(g, pid, c.id, 6);
    return Math.max(need, Math.ceil(t * 1.1));
  }

  // Civilizations listed here play an aggressive style (set via AI.aggressive, e.g. from tools/batch.js).
  const aggressive = new Set();
  const isAggro = (g, pid) => aggressive.has(g.P(pid).civ);
  // Civilizations listed here focus on growing big cities: infrastructure early, few troops.
  const growers = new Set();
  const isGrower = (g, pid) => growers.has(g.P(pid).civ);

  async function military(g, pid) {
    const p = g.P(pid);
    const ag = isAggro(g, pid);
    // 1. defend threatened cities with nearby field armies
    for (const c of g.citiesOf(pid)) {
      const t = threatNear(g, pid, c.id, 4);
      if (!t) continue;
      const here = g.s.armies.filter(a => a.owner === pid && a.pos.n === c.id);
      if (strength(g, here, pid, 'defend', { n: c.id }) >= t) continue;
      for (const a of g.armiesOf(pid)) {
        if (a.pos.n === c.id || !g.canMove(a) || a.u.col || !g.s.armies.includes(a)) continue;
        if (g.nodeDist(a.pos, c.id) <= 6 && (a.pos.n == null || !g.s.cities[a.pos.n] || g.s.cities[a.pos.n].owner !== pid || threatNear(g, pid, a.pos.n, 4) === 0)) {
          try { await g.order(a, c.id); } catch (e) { }
        }
      }
    }
    if (g.s.paxUntil >= g.s.turn) return;
    // 1b. re-check marches on enemy cities: call off the attack if the target has become too strong
    for (const a of g.armiesOf(pid)) {
      if (a.dest == null || !a.path.length || a.u.col) continue;
      const tc = g.s.cities[a.dest]; if (!tc || tc.owner === pid) continue;
      const myCP = strength(g, [a], pid, 'attack', { n: a.dest });
      const def = defenseAt(g, a.dest, pid) + (g.citiesOf(tc.owner).some(x => x.b.walls && DIST[x.id][a.dest] <= 3) ? 5 : 0);
      if (myCP <= def * (ag ? 1.05 : 1.15)) {
        a.path = []; a.dest = null;
        const home = g.citiesOf(pid).map(c => ({ c, t: g.turnsTo(a, c.id) })).sort((x, y) => x.t - y.t)[0];
        if (home && home.t < Infinity) { try { await g.order(a, home.c.id); } catch (e) { } }
      }
    }
    // 2. armies already marching keep going (handled by beginTurn); pick new targets for idle forces
    const idle = g.armiesOf(pid).filter(a => g.s.armies.includes(a) && !a.path.length && g.canMove(a) && !a.u.col && g.unitCount(a) > 0 && a.pos.n != null);
    for (const a of idle) {
      if (!g.s.armies.includes(a)) continue;
      const home = g.s.cities[a.pos.n];
      let force = a;
      if (home && home.owner === pid) {
        const need = garrisonNeed(g, pid, home);
        const spareInf = a.u.inf, spareEl = a.u.elite;
        const total = spareInf + spareEl + a.heroes.length;
        if (total <= need) continue;
        // send what exceeds the garrison
        let keep = need, kInf = Math.min(spareInf, keep); keep -= kInf; let kEl = Math.min(spareEl, keep);
        const send = { inf: spareInf - kInf, elite: spareEl - kEl, heroes: kInf + kEl >= need ? a.heroes.map(h => h.name) : [] };
        if (send.inf + send.elite + send.heroes.length === 0) continue;
        if (kInf + kEl > 0 || send.heroes.length < a.heroes.length) { try { force = g.split(a, send); } catch (e) { continue; } }
      }
      const myCP = strength(g, [force], pid, 'attack', force.pos);
      if (g.unitCount(force) < (ag ? 2 : g.s.turn < 12 ? 4 : 3)) { if (force !== a) g.mergeAt(force); continue; }
      // targets: enemy cities and lone enemy armies at nodes
      let best = null;
      for (const c of Object.values(g.s.cities)) {
        if (c.owner === pid) continue;
        const t = g.turnsTo(force, c.id); if (t === Infinity || t > (ag ? 10 : 14)) continue;
        const def = defenseAt(g, c.id, pid) + (g.citiesOf(c.owner).some(x => x.b.walls && DIST[x.id][c.id] <= 3) ? 5 : 0);
        if (ag ? myCP <= def * 1.05 : myCP <= def * 1.25 + 1) continue;
        const value = 10 + c.pop * 2 + (c.capitalOf ? 15 : 0) + (c.b.masterpiece ? 20 : 0);
        const score = value - t * 1.5 - def;
        if (!best || score > best.score) best = { n: c.id, score };
      }
      if (best) { try { await g.order(force, best.n); } catch (e) { } }
      else if (force !== a && g.s.armies.includes(force)) g.mergeAt(force);
    }
  }

  function affordable(g, c, item, keepWog) {
    if (g.whyNot(c, item)) return false;
    if (!keepWog || item === 'masterpiece') return true;
    const cost = g.cost(c.owner, item);
    return RES.every(k => c.silo[k] - cost[k] >= 1);
  }

  // A Port is worth it when one of the city's long (5+) sea routes lands near an open site.
  function usefulPort(g, pid, c, sites) {
    if (c.b.port) return false;
    return E.adj[c.id].some(r => r.sea && r.len >= 5 && sites.some(n => DIST[E.other(r, c.id)][n.id] <= 6));
  }
  async function purchases(g, pid) {
    const p = g.P(pid), civ = g.civ(pid);
    let colonistsBought = 0;
    const colonistsNow = () => g.armiesOf(pid).reduce((t, a) => t + a.u.col, 0);
    const siteList = freeSites(g, pid), sites = siteList.length;
    const maxCol = civ.waterDouble ? 3 : 2;
    // Rome (cheap Aqueduct, Legions at 4 and 6): grow each city to 6 before it sends settlers.
    const gr = isGrower(g, pid);
    const colonyPop = gr ? 5 : 4; // tested: making Rome wait until 6 slowed its expansion and lost more cities
    for (const c of g.citiesOf(pid).sort((a, b) => b.pop - a.pop)) {
      for (let i = 0; i < 4; i++) {
        const grow = g.canGrowInfra(c);
        const threat = threatNear(g, pid, c.id, 8);
        const here0 = g.s.armies.filter(a => a.owner === pid && a.pos.n === c.id);
        const isCap = c.capitalOf === p.civ;
        const guards = here0.reduce((t, a) => t + g.unitCount(a), 0);
        const capGuard = isCap && g.s.turn >= 8 && guards < 2;
        const here = g.s.armies.filter(a => a.owner === pid && a.pos.n === c.id);
        const garrison = strength(g, here, pid, 'defend', { n: c.id });
        let item = null;
        const boughtUnit = c.bought.some(b => b === 'inf' || b === 'elite');
        const ag = isAggro(g, pid);
        const early = g.s.turn < (ag ? 5 : 10);
        const unitPop = ag ? 4 : gr ? 9 : 6;
        // an Aqueduct that costs 3+ Population waits until the home territory is settled
        const costlyAq = g.cost(pid, 'aqueduct').P >= 3 && sites > 0 && g.citiesOf(pid).length < 6;
        const needInfra = !g.growthRules(c).noInfra;
        if (needInfra && !g.growthRules(c).noAqueduct5 && c.pop >= 5 && c.b.aqueduct < 1 && !costlyAq && affordable(g, c, 'aqueduct', false)) item = 'aqueduct';
        else if (needInfra && c.pop >= (gr || g.growthRules(c).noAqueduct5 ? 8 : 10) && c.b.aqueduct < 2 && affordable(g, c, 'aqueduct', false)) item = 'aqueduct';
        else if (needInfra && c.pop >= (gr || g.growthRules(c).noAqueduct5 ? 8 : 10) && !c.b.colosseum && affordable(g, c, 'colosseum', false)) item = 'colosseum';
        else if (threat > garrison && (!boughtUnit || threatNear(g, pid, c.id, 2) > garrison) && (c.pop >= 5 || threatNear(g, pid, c.id, 2) > garrison) && affordable(g, c, 'elite', false)) item = 'elite';
        else if (threat > garrison && (!boughtUnit || threatNear(g, pid, c.id, 2) > garrison) && (c.pop >= 4 || threatNear(g, pid, c.id, 2) > garrison) && affordable(g, c, 'inf', false)) item = 'inf';
        else if (capGuard && c.pop >= 3 && affordable(g, c, 'elite', false)) item = 'elite';
        else if (capGuard && c.pop >= 3 && affordable(g, c, 'inf', false)) item = 'inf';
        else if (p.masterpiece == null && g.s.turn >= 12 && !g.whyNot(c, 'masterpiece')) item = 'masterpiece';
        else if (civ.waterDouble && c.pop >= 3 && usefulPort(g, pid, c, siteList) && affordable(g, c, 'port', false)) item = 'port';
        else if (sites > colonistsNow() && colonistsNow() < maxCol && !(isCap && g.s.turn >= 10 && c.pop - g.cost(pid, 'colony').P < 3) && c.pop >= (c.b.aqueduct || g.cost(pid, 'aqueduct').P >= 3 ? colonyPop : Math.min(colonyPop, 5)) && g.citiesOf(pid).length < 14 && affordable(g, c, 'colony', grow)) { item = 'colony'; }
        else if (c.capitalOf === p.civ && c.pop >= 6 && !c.b.walls && g.s.turn >= 15 && affordable(g, c, 'walls', grow)) item = 'walls';
        else if (civ.waterDouble && c.pop >= 4 && !g.citiesOf(pid).some(x => x.b.port) && affordable(g, c, 'port', grow)) item = 'port';
        else if (!boughtUnit && !early && (c.pop >= unitPop || !grow) && affordable(g, c, 'elite', grow)) item = 'elite';
        else if (!boughtUnit && !early && (c.pop >= unitPop || !grow) && affordable(g, c, 'inf', grow)) item = 'inf';
        else if (!civ.noRoads && !c.bought.includes('road') && c.pop >= 6 && g.s.turn >= 10 && affordable(g, c, 'road', grow)) item = 'road';
        if (!item) break;
        await g.buy(c, item);
        if (item === 'colony') colonistsBought++;
      }
    }
  }

  async function act(g) {
    const pid = g.s.cur;
    await moveColonists(g, pid);
    if (g.s.winner != null) return;
    await military(g, pid);
    if (g.s.winner != null) return;
    for (const c of g.citiesOf(pid)) if (g.canProduce(c)) g.produce(c);
    if (g.s.winner != null) return;
    await purchases(g, pid);
    for (const c of g.citiesOf(pid)) if (c.mil && !g.demobilizeWhyNot(c) && threatNear(g, pid, c.id, 4) === 0) g.demobilize(c);
    // militarize as a last resort when the capital is about to fall
    const cap = g.capitalOf(pid);
    if (cap && cap.pop >= 6 && !cap.mil) {
      const t = threatNear(g, pid, cap.id, 2);
      const here = g.s.armies.filter(a => a.owner === pid && a.pos.n === cap.id);
      if (t > strength(g, here, pid, 'defend', { n: cap.id }) + cap.pop) g.militarize(cap);
    }
  }

  const AI = { act, aggressive, growers };
  globalThis.ROMA_AI = AI;
  if (typeof module !== 'undefined') module.exports = AI;
})();
