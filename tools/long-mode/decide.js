// Decision battery: pacing, balance, skill (a plain bot vs random players), tension (spoon-lead changes, comebacks), downtime, choices per turn.
// Usage: env ... node decide.js N P   (MODE=skill makes every seat but seat 0 play at random)
const RK = require('path').join(__dirname, '..', '..');
const src = require('fs').readFileSync(RK + '/server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/); const LD = eval('(' + m[1] + ')');
for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
for (const k of Object.keys(process.env)) if (process.env[k] === 'OFF') delete process.env[k];
global.__v5 = {}; global.__rc = { dish: 0, faceup: 0, blind: 0 }; global.__sn = { self: 0, aimed: 0 };
const E = require(RK + '/game/engine'), A = require(RK + '/game/actions');
const N = +process.argv[2] || 150, P = +process.argv[3] || 4, SKILL = process.env.MODE === 'skill';
const pick = a => a[Math.floor(Math.random() * a.length)];
function randomTurn(g, p) {
  let guard = 0;
  while (!g.over && p.alive && guard++ < 10) {
    const acts = A.legalActions(g, p).filter(a => a.type !== 'end' && !a.disabled);
    if (!acts.length || Math.random() < 0.25) break;
    const a = pick(acts); const t = a.targets && a.targets.length ? pick(a.targets) : undefined;
    try { A.apply(g, p, a, t, a.ratId); } catch (e) { break; }
  }
}
const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
let allDish = 0, noDish = 0, koPlayers = 0, waitTurns = 0, lastStall = 0, G = 0, stale = 0, seat0 = 0, ko6 = 0, halfLeadWins = 0, halfN = 0, dishSp = 0, allSp = 0; const R = [], chg = [], sitShare = [], sitT = [], choices = [];
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  let gu = 0, leader = null, changes = 0, tcount = 0; const leadAt = {}, outAt = {}, outT = {};
  while (!g.over && gu++ < 3000) {
    A.startTurn(g); if (g.over) break;
    const p = g.players[g.active];
    if (!SKILL && p.alive) choices.push(A.legalActions(g, p).filter(a => a.type !== 'end' && !a.disabled).length);
    if (SKILL && p.id !== 'p0') randomTurn(g, p); else A.botTurn(g);
    if (g.over) break; A.endTurn(g);
    const round = g._round || Math.floor(g.turn / P);
    const alive = g.players.filter(x => x.alive); const sp = alive.map(x => x._badges || 0); const mx = Math.max(...sp);
    const top = alive.filter(x => (x._badges || 0) === mx);
    if (mx > 0 && top.length === 1 && top[0].id !== leader) { if (leader) changes++; leader = top[0].id; }
    leadAt[round] = mx > 0 && top.length === 1 ? top[0].id : null;
    tcount++; for (const x of g.players) if (!x.alive && outAt[x.id] == null) { outAt[x.id] = round; outT[x.id] = tcount; }
  }
  if (!g.over || !g.winner) { stale++; continue; }
  G++; const rr = g._round || Math.floor(g.turn / P); R.push(rr); chg.push(changes);
  if (g.winner === 'p0') seat0++;
  const half = leadAt[Math.floor(rr / 2)]; if (half) { halfN++; if (half === g.winner) halfLeadWins++; }
  if (Object.values(outAt).some(r => r <= 6)) ko6++;
  for (const o of Object.values(outAt)) sitShare.push((rr - o) / rr); for (const o of Object.values(outT)) { sitT.push((tcount - o) / tcount); waitTurns += (tcount - o) / tcount; } koPlayers += Object.keys(outT).length; if (g.players.filter(x => x.alive).length === 1 && !(g.players.find(x => x.id === g.winner) || {})._badges) lastStall++;
  const w = g.players.find(x => x.id === g.winner); if (w) { dishSp += (w._dishes || 0); allSp += (w._badges || 0); if ((w._badges || 0) && (w._dishes || 0) === (w._badges || 0)) allDish++; if (!(w._dishes || 0)) noDish++; }
}
const pct = x => Math.round(100 * x);
console.log(JSON.stringify(SKILL ? { P, G, stale, skillWin: pct(seat0 / G), fair: pct(1 / P) } : {
  P, G, stale, rounds: med(R), koByR6: pct(ko6 / G), leadChanges: +mean(chg).toFixed(1), halfTimeLeaderWins: halfN ? pct(halfLeadWins / halfN) : null,
  sitOutShare: sitShare.length ? pct(mean(sitShare)) : 0, sitOutShareOfTurns: sitT.length ? pct(mean(sitT)) : 0, knockedOutPerGame: +(koPlayers / G).toFixed(2), avgWaitPerPlayer: pct(waitTurns / (G * P)), roundsSatOut: sitShare.length ? +(mean(sitShare.map((x, i) => x * R[R.length - 1]))).toFixed(1) : 0, dishShare: allSp ? pct(dishSp / allSp) : 0, winnersAllDish: pct(allDish / G), winnersNoDish: pct(noDish / G), kitPlays: Object.fromEntries(['offmenu', 'askvendor', 'swapshop', 'sniff', 'cook', 'fatten', 'reopen', 'cardfood', 'v5card', 'v5rat'].map(k => [k, +((global.__v5['act_' + k] || global.__v5[k] || 0) / G).toFixed(2)])), choicesPerTurn: +mean(choices).toFixed(1) }));
