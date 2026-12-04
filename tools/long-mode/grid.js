// Balance grid for one setting (env levers), 3–6 players.
// Usage: LABEL=x [levers…] node tools/long-mode/grid.js [games per player count]
// Prints one JSON line: per player count, last-standing %, rounds (mean / median / 90th centile),
// ends before round 6, over 15 rounds, triples (share of players who ever hold 3 of one breed,
// and of players still in at round 8), and how often the test cards fire.
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);
if (m && !process.env.NODEFAULTS) { const LD = eval('(' + m[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v; }
const E = require('../../game/engine'), A = require('../../game/actions');
const N = +process.argv[2] || 400;
const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : NaN; };
const res = { label: process.env.LABEL || '', n: N, by: {} };
for (const P of (process.env.PCOUNTS || '3,4,5,6').split(',').map(Number)) {
  const held = {}, won = {}; let ptTurns = 0, ptTri = 0;
  let G = 0, last = 0, early = 0, over15 = 0, stale = 0, tri = 0, triLate = 0, late = 0, players = 0;
  const R = [], triRound = [];
  global.__v5 = {};
  for (let n = 0; n < N; n++) {
    const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
    const got = {}, cols = {}; let gu = 0;
    const look = () => { for (const pl of g.players) if (pl.alive && !got[pl.id]) { const c = {}; for (const r of pl.rats) if (r.col) c[r.col] = (c[r.col] || 0) + 1; if (Object.values(c).some(v => v >= 3)) got[pl.id] = g.turn / P; } for (const pl of g.players) if (pl.alive) { const c = {}; for (const r of pl.rats) if (r.col) c[r.col] = (c[r.col] || 0) + 1; for (const k in c) if (c[k] >= 3) (cols[pl.id] = cols[pl.id] || new Set()).add(k); } };
    let inAt8 = null;
    while (!g.over && gu++ < 1500) {
      A.startTurn(g); if (g.over) break; { const pl = g.players[g.active]; if (pl.alive) { ptTurns++; const c = {}; for (const r of pl.rats) if (r.col) c[r.col] = (c[r.col] || 0) + 1; if (Object.values(c).some(v => v >= 3)) ptTri++; } } A.botTurn(g); look(); if (g.over) break; A.endTurn(g);
      if (inAt8 == null && g.turn / P >= 8) inAt8 = g.players.filter(x => x.alive).map(x => x.id);
    }
    if (!g.over || !g.winner) { stale++; continue; }
    G++; const r = g.turn / P; R.push(r);
    const w = g.players.find(x => x.id === g.winner);
    if (E.weight(w) < E.THRESHOLD) last++;
    if (r < 6) early++; if (r > 15) over15++;
    for (const pid in cols) for (const c of cols[pid]) { held[c] = (held[c] || 0) + 1; if (pid === g.winner) won[c] = (won[c] || 0) + 1; }
    players += P; tri += Object.keys(got).length; for (const k in got) triRound.push(got[k]);
    if (inAt8) { late += inAt8.length; triLate += inAt8.filter(id => got[id] != null).length; }
  }
  const S = global.__v5, per = k => +((S[k] || 0) / Math.max(1, G)).toFixed(2);
  res.by[P] = {
    stars: E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true }))).players[0].stars,
    last: Math.round(100 * last / G), mean: +(R.reduce((a, b) => a + b, 0) / G).toFixed(1), med: +q(R, .5).toFixed(1), p90: +q(R, .9).toFixed(1),
    early: Math.round(100 * early / G), over15: Math.round(100 * over15 / G), stale,
    tri: Math.round(100 * tri / players), triLate: late ? Math.round(100 * triLate / late) : null, triRound: +q(triRound, .5).toFixed(1), triTime: Math.round(100 * ptTri / Math.max(1, ptTurns)),
    winIfTri: Object.fromEntries(Object.keys(held).sort().map(c => [c, Math.round(100 * (won[c] || 0) / held[c])])), fair: Math.round(100 / P),
    heal: per('heal'), healStars: per('healStars'), swap: per('swap'), snatch: per('snatch'), tollSnap: per('tollSnap'), tribA: per('tribA'),
  };
}
console.log(JSON.stringify(res));
