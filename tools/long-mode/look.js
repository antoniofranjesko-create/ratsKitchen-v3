// Look-ahead bot in one seat vs plain bots. Usage: node look.js [games] [players] [samples]
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);
const LD = eval('(' + m[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
const N = +process.argv[2] || 100, P = +process.argv[3] || 4; process.env.LOOKN = process.argv[4] || '8';
const E = require('../../game/engine'), A = require('../../game/actions');
let wins = 0, king = 0, rounds = 0, ms = 0, turns = 0;
for (let n = 0; n < N; n++) {
  const seat = n % P; process.env.LOOKSEAT = String(seat);
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  let gu = 0;
  while (!g.over && gu++ < 1500) {
    A.startTurn(g); if (g.over) break;
    const t = Date.now(), me = g.players[g.active].seat === seat; A.botTurn(g); if (me) { ms += Date.now() - t; turns++; }
    if (g.over) break; A.endTurn(g);
  }
  const w = g.players.find(x => x.id === g.winner);
  if (w && w.seat === seat) { wins++; if (E.weight(w) >= E.THRESHOLD) king++; }
  rounds += g.turn / P;
}
console.log(JSON.stringify({ P, N, samples: +process.env.LOOKN, lookWin: Math.round(100 * wins / N), fair: Math.round(100 / P), kingWins: king, meanRounds: +(rounds / N).toFixed(1), msPerTurn: Math.round(ms / Math.max(1, turns)) }));
