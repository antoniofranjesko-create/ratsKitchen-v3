// Food ledger (8 Dec): where Food comes from and where it goes, per game, by bots. Tracks every Food card in play
// (hands, the triple counter, trap baits, Food tucked under Hogs) before and after each start of turn, action and end of turn.
// Usage: node foodledger.js [games] [players]
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const LD = eval('(' + src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
global.__v5 = {};
const E = require('../../game/engine'), A = require('../../game/actions');
const N = +process.argv[2] || 300, P = +process.argv[3] || 4;
const foodOf = q => q.hand.filter(c => c.card === 'food').length + (q.food || 0) + (q.traps || []).filter(t => t.bait && t.bait.card === 'food').length
  + q.rats.filter(r => r.kind === 'hog').reduce((s, r) => s + Math.max(0, (r.w || 1) - 1), 0);
const inn = {}, out = {}, add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
let leftAlive = 0, leftClosed = 0, healStars = 0, turns = 0, rounds = 0, kingWins = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  const snap = () => g.players.map(foodOf);
  const diff = (before, label) => { const after = snap(); let up = 0, dn = 0; after.forEach((a, i) => { const d = a - before[i]; if (d > 0) up += d; else dn -= d; }); if (up) add(inn, label, up); if (dn) add(out, label, dn); return [up, dn]; };
  let actUp = 0, actDn = 0;
  global.__applyHook = { pre: (gg, p, act) => ({ b: snap(), type: act.type, p, s0: p.stars }),
    post: hk => { if (hk.type === 'food_heal') healStars += Math.max(0, hk.p.stars - hk.s0); const [u, d] = diff(hk.b, hk.type); actUp += u; actDn += d; } };
  let gu = 0;
  while (!g.over && gu++ < 1500) {
    let b = snap(); A.startTurn(g); diff(b, 'start of turn: Market Day + each-turn rats'); if (g.over) break;
    turns++; b = snap(); actUp = 0; actDn = 0; A.botTurn(g);
    { const after = snap(); let up = 0, dn = 0; after.forEach((a, i) => { const d = a - b[i]; if (d > 0) up += d; else dn -= d; });
      if (up - actUp > 0) add(inn, 'rat arrivals (Food conditions)', up - actUp); if (dn - actDn > 0) add(out, 'other (blocked plays, eliminations)', dn - actDn); }
    if (g.over) break;
    b = snap(); A.endTurn(g); diff(b, 'end of turn');
  }
  global.__applyHook = null;
  rounds += g.turn / P; const w = g.players.find(x => x.id === g.winner); if (w && E.weight(w) >= E.THRESHOLD) kingWins++;
  for (const q of g.players) { const f = foodOf(q); if (q.alive) leftAlive += f; else leftClosed += f; }
}
const per = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / N).toFixed(2)]));
const S = global.__v5;
console.log(JSON.stringify({ players: P, games: N, roundsAvg: +(rounds / N).toFixed(1), ratKingWins: Math.round(100 * kingWins / N) + '%',
  foodIn: per(inn), foodOut: per(out), forageByCondition: Object.fromEntries(Object.keys(S).filter(k => k.startsWith('fg_')).map(k => [k.slice(3), +(S[k] / N).toFixed(2)])),
  starsHealedByFood: +(healStars / N).toFixed(2), leftUnspentAtEnd_alive: +(leftAlive / N).toFixed(2), leftInClosedStalls: +(leftClosed / N).toFixed(2) }, null, 1));
