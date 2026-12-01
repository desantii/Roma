// Batch simulation with statistics: node tools/batch.js [games] [players] [fourthCiv]
// Turn order is shuffled every game. Prints JSON stats to stdout.
const path = require('path');
require(path.join(__dirname, '../game/mapdata.js'));
require(path.join(__dirname, '../game/rules.js'));
// ROUTE_PATCH="Caralis|Roma|sea|6|1" changes one route (len, peril) before the engine builds distances.
if (process.env.ROUTE_PATCH) {
  const M = globalThis.ROMA_MAP; const nm = n => M.nodes[n].name;
  for (const spec of process.env.ROUTE_PATCH.split(';')) {
    const [x, y, kind, len, peril] = spec.split('|');
    const r = M.routes.find(r => r.sea === (kind === 'sea') && [nm(r.a), nm(r.b)].sort().join() === [x, y].sort().join());
    if (!r) throw new Error('No route ' + spec);
    r.len = +len; r.peril = peril === '1';
  }
}
const E = require(path.join(__dirname, '../game/engine.js'));
const AI = require(path.join(__dirname, '../game/ai.js'));
const io = { choose: async (pid, req) => req.best };
// Optional experiment: ROME_FREE=aqueduct node tools/batch.js ...
if (process.env.ROME_FREE) E.RULES.CIVS.rome.freeBuilding = process.env.ROME_FREE;
// GAUL_PAST=2 / CARTH_PAST=3 set the Population a city must grow past for their free Infantry.
if (process.env.GAUL_PAST) E.RULES.CIVS.gaul.milestones.growPast = +process.env.GAUL_PAST;
if (process.env.CARTH_PAST) E.RULES.CIVS.carthage.milestones.growPast = +process.env.CARTH_PAST;
// ROME_FREE_AQ=capital|all gives Rome a free Aqueduct in its capital, or in every city it founds.
if (process.env.ROME_FREE_AQ) E.RULES.CIVS.rome.freeAqueduct = process.env.ROME_FREE_AQ;
// EXPAND_ALL=3 sets the home-city threshold for settling outside the territory for every nation.
if (process.env.EXPAND_ALL) for (const c of Object.values(E.RULES.CIVS)) c.expandAfter = +process.env.EXPAND_ALL;
// GAUL_FASTCOL=1 gives Gallic Colonists (moving alone) double movement; GAUL_FASTCOL=home only inside Gallia.
if (process.env.GAUL_FASTCOL) E.RULES.CIVS.gaul.fastColonists = process.env.GAUL_FASTCOL === 'home' ? 'home' : true;
// OF_CITIES=10 makes Overwhelming Force also require that many cities.
if (process.env.OF_CITIES) E.RULES.OF_MIN_CITIES = +process.env.OF_CITIES;
// CARTH_FREEPORT=0 turns off Carthago's free Port in every founded city (for comparison).
if (process.env.CARTH_FREEPORT === '0') E.RULES.CIVS.carthage.freePort = null;
// CARTH_AQ=3,3,3,3 sets Carthago's Aqueduct cost (P,W,O,G); CARTH_ELE_P=2 sets the Elephant's Population cost.
if (process.env.CARTH_AQ) { const [P, W, O, G] = process.env.CARTH_AQ.split(',').map(Number); E.RULES.CIVS.carthage.costs.aqueduct = { P, W, O, G }; }
if (process.env.CARTH_ELE_P) E.RULES.CIVS.carthage.costs.elite = { ...E.RULES.CIVS.carthage.costs.elite, P: +process.env.CARTH_ELE_P };
// GAUL_COLONY=2,3,3,3 sets Gallia's Colonist cost (P,W,O,G).
if (process.env.GAUL_COLONY) { const [P, W, O, G] = process.env.GAUL_COLONY.split(',').map(Number); E.RULES.CIVS.gaul.costs.colony = { P, W, O, G }; }
// GREECE_AQ=4,4,4,4 sets Greece's Aqueduct cost (P,W,O,G).
if (process.env.GREECE_AQ) { const [P, W, O, G] = process.env.GREECE_AQ.split(',').map(Number); E.RULES.CIVS.greece.costs.aqueduct = { P, W, O, G }; }
// GREECE_COLONY=2,3,3,3 sets Greece's Colonist cost (P,W,O,G); GREECE_MS=4,6,9,12 sets its Phalanx milestones.
if (process.env.GREECE_COLONY) { const [P, W, O, G] = process.env.GREECE_COLONY.split(',').map(Number); E.RULES.CIVS.greece.costs.colony = { P, W, O, G }; }
if (process.env.GREECE_MS) E.RULES.CIVS.greece.milestones.at = process.env.GREECE_MS.split(',').map(Number);
// AGGRO=rome,gaul makes those civilizations play aggressively.
// GROW=rome makes those civilizations focus on growing big cities.
if (process.env.GROW) for (const c of process.env.GROW.split(',')) AI.growers.add(c);
// ROME_GROWTH=noInfra,noBigCityCost,maxPop20 removes Rome's growth limits for testing.
if (process.env.ROME_GROWTH) { const o = {}; for (const k of process.env.ROME_GROWTH.split(',')) { if (k.startsWith('maxPop')) o.maxPop = +k.slice(6); else o[k] = true; } E.RULES.CIVS.rome.growth = o; }
if (process.env.AGGRO) for (const c of process.env.AGGRO.split(',')) AI.aggressive.add(c);
const games = +process.argv[2] || 100, np = +process.argv[3] || 5, fourth = process.argv[4] || 'carthage';
const base = np === 3 ? ['rome', 'greece', 'gaul'] : np === 4 ? ['rome', 'greece', 'gaul', fourth] : ['rome', 'greece', 'gaul', 'carthage', 'egypt'];

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function victoryType(reason) {
  if (/Long Road/.test(reason)) return 'Long Road';
  if (/Conquest/.test(reason)) return 'Conquest';
  if (/Overwhelming/.test(reason)) return 'Overwhelming Force';
  if (/Pax/.test(reason)) return 'Pax Mediterranea';
  if (/Master of Knowledge/.test(reason)) return 'Master of Knowledge';
  if (/last civilization/.test(reason)) return 'Last standing';
  return 'Other';
}

(async () => {
  const civStats = {}; for (const c of base) civStats[c] = { games: 0, wins: 0, byType: {}, seatWins: {}, score: 0, cities: 0, units: 0, pop: 0, eliminated: 0, masterpiece: 0, heroes: 0, capitalLost: 0 };
  const types = {}, turns = [], seatWins = {}, cardsCount = { battles: 0, conquests: 0, razed: 0, seaMonsters: 0, volcano: 0 };
  const t0 = Date.now();
  for (let i = 0; i < games; i++) {
    const r = rng(7919 * (i + 1));
    const order = base.slice(); for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    const g = new E.Game({ seed: 100000 + i, players: order.map(c => ({ civ: c })), lastPickBonus: order.length - 1 }, io);
    let guard = 0;
    while (g.s.winner == null && guard++ < 10000) {
      await g.beginTurn(); if (g.s.winner != null) break;
      await AI.act(g); if (g.s.winner != null) break;
      await g.endTurn();
      if (g.s.cur === 0 && g.s.turn % 10 === 0) for (const p of g.s.players) { const cs = civStats[p.civ]; cs.popAt = cs.popAt || {}; cs.popAt[g.s.turn] = (cs.popAt[g.s.turn] || 0) + g.citiesOf(p.id).reduce((t, c) => t + c.pop, 0); }
    }
    const s = g.s, w = s.players[s.winner];
    const vt = victoryType(s.winReason);
    types[vt] = (types[vt] || 0) + 1;
    turns.push(Math.min(s.turn, 50));
    seatWins[s.winner + 1] = (seatWins[s.winner + 1] || 0) + 1;
    for (const p of s.players) {
      const cs = civStats[p.civ]; cs.games++;
      cs.score += g.score(p.id); cs.cities += g.citiesOf(p.id).length; cs.units += g.totalUnits(p.id);
      cs.pop += g.citiesOf(p.id).reduce((t, c) => t + c.pop, 0);
      if (!p.alive) cs.eliminated++;
      if (p.masterpiece != null && p.masterpiece >= 0) cs.masterpiece++;
      cs.heroes += p.heroes.length;
      const capNode = E.MAP.nodes.find(n => n.capital === p.civ).id;
      if (!s.cities[capNode] || s.cities[capNode].owner !== p.id) cs.capitalLost++;
    }
    const cw = civStats[w.civ]; cw.wins++; cw.byType[vt] = (cw.byType[vt] || 0) + 1; cw.seatWins[s.winner + 1] = (cw.seatWins[s.winner + 1] || 0) + 1;
    for (const l of s.log) {
      if (/^Battle at/.test(l.m)) cardsCount.battles++;
      if (/ takes .* from /.test(l.m)) cardsCount.conquests++;
      if (/sacks/.test(l.m)) cardsCount.razed++;
      if (/Sea Monster destroys/.test(l.m)) cardsCount.seaMonsters++;
      if (/destroyed by the volcano/.test(l.m)) cardsCount.volcano++;
    }
    if ((i + 1) % 100 === 0) process.stderr.write(`${i + 1} games, ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
  }
  turns.sort((a, b) => a - b);
  console.log(JSON.stringify({ games, players: np, types, seatWins, avgTurn: turns.reduce((a, b) => a + b, 0) / games, medianTurn: turns[Math.floor(games / 2)], events: cardsCount, civStats }, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
