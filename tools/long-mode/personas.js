// Who wins by bot personality: random personas each game. Usage: node personas.js [games] [players]
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);
if (m) { const LD = eval('(' + m[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v; }
if (process.env.NOPERSONA) delete process.env.PERSONAS; else process.env.PERSONAS = '1';
const E = require('../../game/engine'), A = require('../../game/actions');
const N = +process.argv[2] || 400, P = +process.argv[3] || 4;
const seats = {}, wins = {}, how = {}; let rounds = 0, last = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  let gu = 0; while (!g.over && gu++ < 1500) { A.startTurn(g); if (g.over) break; A.botTurn(g); if (g.over) break; A.endTurn(g); }
  for (const p of g.players) { p.persona = p.persona || 'plain'; } for (const p of g.players) seats[p.persona] = (seats[p.persona] || 0) + 1;
  const w = g.players.find(x => x.id === g.winner); if (!w) continue;
  wins[w.persona] = (wins[w.persona] || 0) + 1;
  const k = E.weight(w) >= E.THRESHOLD ? 'king' : 'last'; how[w.persona + ':' + k] = (how[w.persona + ':' + k] || 0) + 1;
  rounds += g.turn / P; if (k === 'last') last++;
}
const out = { P, N, meanRounds: +(rounds / N).toFixed(1), last: Math.round(100 * last / N), winShare: {} };
for (const k in seats) out.winShare[k] = { winPct: Math.round(100 * (wins[k] || 0) / seats[k]), fair: Math.round(100 / P), king: how[k + ':king'] || 0, last: how[k + ':last'] || 0 };
console.log(JSON.stringify(out));
