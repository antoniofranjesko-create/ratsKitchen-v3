// Food flow per player per round: held, share of turns with none, sources and sinks. Usage: node foodflow.js [games] [players]
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const LD = eval('(' + src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
global.__v5 = {};
const E = require('../../game/engine'), A = require('../../game/actions');
const N = +process.argv[2] || 200, P = +process.argv[3] || 4;
let turns = 0, held = 0, zero = 0, rounds = 0, last = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  let gu = 0;
  while (!g.over && gu++ < 1500) {
    A.startTurn(g); if (g.over) break;
    const p = g.players[g.active], f = p.hand.filter(c => c.card === 'food').length + (p.food || 0);
    turns++; held += f; if (!f) zero++;
    A.botTurn(g); if (g.over) break; A.endTurn(g);
  }
  rounds += g.turn / P; const w = g.players.find(x => x.id === g.winner); if (w && E.weight(w) < E.THRESHOLD) last++;
}
const S = global.__v5, pg = k => +((S[k] || 0) / N).toFixed(2);
console.log(JSON.stringify({ P, foodHeldAtTurnStart: +(held / turns).toFixed(2), turnsWithNoFood: Math.round(100 * zero / turns) + '%', takeFood: pg('food'), megaFed: pg('megaFed'), megaLost: pg('megaWander'), giantIn: pg('giantIn'), giantBack: pg('giantOut'), floorFood: pg('floorFood'), forage: pg('forage'), mdFood: pg('mdFood'), fg: Object.fromEntries(Object.keys(global.__v5 || {}).filter(k => k.startsWith('fg_')).map(k => [k.slice(3), pg(k)])), lastStanding: Math.round(100 * last / N) + '%', meanRounds: +(rounds / N).toFixed(1) }));
