// Food in each player's hand at the start of their turn (10 Dec): mean, median, 90th and 99th percentile, share of turns above 4 and 5,
// and the single highest hand. Usage: node foodhand.js [games] [players]
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const LD = eval('(' + src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
global.__v5 = {};
const E = require('../../game/engine'), A = require('../../game/actions');
const N = +process.argv[2] || 300, P = +process.argv[3] || 4;
const xs = []; let rounds = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  let gu = 0;
  while (!g.over && gu++ < 1500) {
    A.startTurn(g); if (g.over) break;
    const p = g.players[g.active]; xs.push(p.hand.filter(c => c.card === 'food').length + (p.food || 0));
    A.botTurn(g); if (g.over) break; A.endTurn(g);
  }
  rounds += g.turn / P;
}
xs.sort((a, b) => a - b); const q = f => xs[Math.min(xs.length - 1, Math.floor(xs.length * f))], over = k => +(100 * xs.filter(x => x > k).length / xs.length).toFixed(1);
console.log(JSON.stringify({ P, rounds: +(rounds / N).toFixed(1), mean: +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2), median: q(.5), p90: q(.9), p99: q(.99), max: xs[xs.length - 1], pctOver4: over(4), pctOver5: over(5), capped: +((global.__v5.capped || 0) / N).toFixed(2) }));
