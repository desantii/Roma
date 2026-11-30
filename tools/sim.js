// Headless all-AI games to test the engine: node tools/sim.js [games] [players]
const path = require('path');
require(path.join(__dirname, '../game/mapdata.js'));
require(path.join(__dirname, '../game/rules.js'));
const E = require(path.join(__dirname, '../game/engine.js'));
const AI = require(path.join(__dirname, '../game/ai.js'));
const io = { choose: async (pid, req) => req.best };
const games = +process.argv[2] || 5, np = +process.argv[3] || 5;
const civs = ['rome', 'greece', 'gaul', 'carthage', 'egypt'].slice(0, np === 4 ? 4 : np);
(async () => {
  const tally = {};
  for (let i = 0; i < games; i++) {
    const g = new E.Game({ seed: 1000 + i, players: civs.map(c => ({ civ: c })) }, io);
    let guard = 0;
    while (g.s.winner == null && guard++ < 5000) {
      await g.beginTurn();
      if (g.s.winner != null) break;
      await AI.act(g);
      if (g.s.winner != null) break;
      await g.endTurn();
      // invariants
      for (const a of g.s.armies) {
        for (const k of ['inf', 'elite', 'col']) if (a.u[k] < 0 || !Number.isInteger(a.u[k])) throw new Error('bad unit count ' + JSON.stringify(a));
        if (g.unitCount(a) + a.u.col === 0) throw new Error('empty army ' + JSON.stringify(a));
      }
      for (const c of Object.values(g.s.cities)) for (const k of ['W', 'O', 'G']) if (c.silo[k] < 0) throw new Error('negative silo ' + JSON.stringify(c));
    }
    const s = g.s;
    const summary = s.players.map(p => `${p.civ}:${g.citiesOf(p.id).length}c/${g.totalUnits(p.id)}u/${g.score(p.id)}pts${p.alive ? '' : '✝'}`).join(' ');
    console.log(`game ${i}: turn ${s.turn} — ${s.winReason}\n   ${summary}`);
    const w = s.players[s.winner].civ; tally[w] = (tally[w] || 0) + 1;
  }
  console.log('wins', tally);
})().catch(e => { console.error(e); process.exit(1); });
