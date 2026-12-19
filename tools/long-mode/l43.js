// L4.3 lever sweep: node l43.js N P  (env overrides on top of the live defaults)
const RK = '/home/claude/ratskitchen-v3';
const src = require('fs').readFileSync(RK + '/server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/); const LD = eval('(' + m[1] + ')');
for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
const E = require(RK + '/game/engine'), A = require(RK + '/game/actions');
const N = +process.argv[2] || 300, P = +process.argv[3] || 4;
global.__v5 = {}; global.__rc = { dish: 0, faceup: 0, blind: 0 }; global.__sn = { self: 0, aimed: 0 };
let G = 0, wD = 0, wC = 0, allDish = 0, noDish = 0, rounds = [], win = { dish: 0, crown: 0, last: 0, none: 0 }, shutBy8 = 0, anyBy6 = 0, firstElim = [], handC = [], handF = [], turns = 0, stalled = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  let gu = 0, deadAt = {};
  while (!g.over && gu++ < 3000) {
    const p = g.players[g.active]; A.startTurn(g); if (g.over) break;
    if (p.alive) { turns++; handC.push(p.hand.filter(c => c.card !== 'food').length); handF.push(p.hand.filter(c => c.card === 'food').length); }
    A.botTurn(g); if (g.over) break; A.endTurn(g);
    for (const q of g.players) if (!q.alive && deadAt[q.id] == null) deadAt[q.id] = g._round || 0;
  }
  for (const q of g.players) if (!q.alive && deadAt[q.id] == null) deadAt[q.id] = g._round || 0;
  if (!g.over) { stalled++; continue; }
  G++; rounds.push(g._round || 0);
  const w = g.players.find(q => q.id === g.winner);
  if (w && (w._badges || 0) >= +(process.env.CROWNS || 3)) { const d = w._dishes || 0, c = (w._badges || 0) - d; wD += d; wC += c; if (!c) allDish++; if (!d) noDish++; }
  if (!w) win.none++; else if (g._winBy === 'dish') win.dish++; else if ((w._badges || 0) >= +(process.env.CROWNS || 3)) win.crown++; else win.last++;
  const d = Object.values(deadAt); shutBy8 += d.filter(r => r <= 8).length; if (d.some(r => r <= 6)) anyBy6++;
  if (d.length) firstElim.push(Math.min(...d));
}
const pct = x => (100 * x / G).toFixed(0) + '%', med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : '-'; }, mean = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-';
const v = global.__v5, pg = x => ((x || 0) / G).toFixed(1);
const cardsPlayed = Object.entries(v).filter(([k]) => k.startsWith('act_') && !['act_end', 'act_fire', 'act_feed', 'act_v5rat', 'act_v5card', 'act_place', 'act_cook', 'act_breed', 'act_lookout', 'act_keep2', 'act_bait', 'act_baitfood', 'act_paytrap', 'act_pouch'].includes(k)).reduce((s, [, x]) => s + x, 0);
const out = {
  P, G, stalled, rounds: med(rounds),
  last: pct(win.last), crown: pct(win.crown), dish: pct(win.dish),
  shutBy8: pg(shutBy8), anyBy6: pct(anyBy6), firstElim: med(firstElim),
  selfSnap: ((global.__sn.self) / G / P).toFixed(2), aimed: pg(global.__sn.aimed),
  hand: mean(handC), food: mean(handF), cardsPerTurn: (cardsPlayed / turns).toFixed(2),
  draws: { rat: ((v.act_v5rat || 0) / turns * 100).toFixed(0) + '%', market: ((v.act_v5card || 0) / turns * 100).toFixed(0) + '%' },
  winnerSpoons: `dish ${(wD / G).toFixed(1)} + crown ${(wC / G).toFixed(1)}; all-dish ${pct(allDish)}, no-dish ${pct(noDish)}`,
  grow: pg(v.grow), pill: pg(v.pill), placed: pg(v.placed), dishes: pg(global.__rc.dish),
};
console.log(JSON.stringify(out));
