// Dominant-line test: one random seat plays a fixed strategy against plain bots. env ... node strat.js STRATEGY N P
//  plain   = an ordinary bot (baseline: fair share)
//  hermit  = go to market every turn with the best Food pick, cook when possible, never keep or take a rat, never play a card
//  hermit2 = hermit, but when a rival is one spoon from winning and on Rat King weight it plays one card that takes weight off them
//  king    = take a rat every turn there is room (else the bot's own turn); never cooks
//  bully   = never goes to market or takes a rat while it holds a card it can aim at a rival (else the bot's own turn)
//  cookplay / ratplay (draw then play only) = always market / always the rat, cook when possible, then play cards like a bot
//  human   = cooks and races: market when 1 short or with <2 useful Food, stops a near-winner, otherwise the bot's own turn
const RK = require('path').join(__dirname, '..', '..');
const src = require('fs').readFileSync(RK + '/server.js', 'utf8');
const LD = eval('(' + src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
for (const k of Object.keys(process.env)) if (process.env[k] === 'OFF') delete process.env[k];
const E = require(RK + '/game/engine'), A = require(RK + '/game/actions');
let S = process.argv[2] || 'hermit'; const ARG = S.split('+'); const N = +process.argv[3] || 300, P = +process.argv[4] || 4, WIN = +(process.env.CROWNS || 3);
const have = p => { const h = {}; p.hand.forEach(c => { if (c.card === 'food') h[c.ing] = (h[c.ing] || 0) + 1; }); return h; };
const short = (r, h) => { const l = { ...h }; let m = 0; r.forEach(x => { if (l[x] > 0) l[x]--; else m++; }); return m; };
const cook = (g, p) => { const a = A.legalActions(g, p).find(x => x.type === 'cook'); if (a) A.apply(g, p, a); };
// value of holding h: the chance the next Food finishes something, then how near the best recipe is
const val = (g, h) => { const s = g._recipes.map(r => short(r, h)), best = Math.min(...s); if (best === 0) return 100; const outs = [0, 1, 2, 3, 4, 5].filter(i => { const k = { ...h, [i]: (h[i] || 0) + 1 }; return g._recipes.some(r => short(r, k) === best - 1); }).length; return (3 - best) * 10 + outs; };
function market(g, p) {
  const ms = A.legalActions(g, p).filter(a => a.type === 'v5card'); if (!ms.length) return false;
  if (process.env.QUEUE || process.env.ONEDISH) { A.apply(g, p, ms[0]); return true; }   // the bot's own pick weighs the queue
  const h = have(p), row = g._frow || []; let bi = -1, bv = val(g, h) + 0.6;   // a blind Food is worth about half an out more than nothing
  const blind = [0, 1, 2, 3, 4].reduce((s, i) => s + val(g, { ...h, [i]: (h[i] || 0) + 1 }), 0) / 5; bv = blind;
  row.forEach((f, i) => { const v = val(g, { ...h, [f.ing]: (h[f.ing] || 0) + 1 }); if (v > bv) { bv = v; bi = i; } });
  const a = { ...ms[0], food: bi }; const wasBot = p.bot; p.bot = false; A.apply(g, p, a); p.bot = wasBot; return true;
}
function stopKing(g, p) {
  const t = g.players.find(q => q !== p && q.alive && (q._badges || 0) >= WIN - 1 && E.weight(q) >= E.THRESHOLD); if (!t) return false;
  const acts = A.legalActions(g, p);
  for (const ty of ['chilli', 'pill', 'poach']) { const a = acts.find(x => x.type === ty && x.targets && x.targets.includes(t.id)); if (a) { const need = ty === 'poach' ? r => r.w <= 1 : () => true; const r = t.rats.filter(need).sort((x, y) => y.w - x.w)[0]; if (r) { A.apply(g, p, a, t.id, r.id); return true; } } }
  return false;
}
const AIM = ['poach', 'chilli', 'pill', 'klepto', 'hotratato', 'play_ratato', 'muzzle', 'disease', 'territorial', 'inherit', 'fight', 'sched1', 'sched2'];
function turn(g, p) {
  if (S === 'plain') return A.botTurn(g);
  if (S === 'hermit') { cook(g, p); if (!g.over) market(g, p); if (!g.over) cook(g, p); return; }
  if (S === 'hermit2') { cook(g, p); if (g.over) return; if (!stopKing(g, p)) market(g, p); if (!g.over) cook(g, p); return; }
  if (S === 'king') { const a = A.legalActions(g, p).find(x => x.type === 'v5rat'); if (a && E.weight(p) < E.THRESHOLD + 1) { A.apply(g, p, a); return; } p._cookedTurn = g.turn; return A.botTurn(g); }
  if (S === 'bully') { const b = process.env.BOTRAT; process.env.BOTRAT = '0'; try { return A.botTurn(g); } finally { if (b === undefined) delete process.env.BOTRAT; else process.env.BOTRAT = b; } }
  if (S === 'cookplay') { cook(g, p); if (g.over) return; market(g, p); if (g.over) return; cook(g, p); if (g.over) return; return A.botTurn(g); }   // draw then play: market every turn, then the bot plays its cards
  if (S === 'ratplay') { cook(g, p); if (g.over) return; const a = A.legalActions(g, p).find(x => x.type === 'v5rat'); if (a) A.apply(g, p, a); else market(g, p); if (g.over) return; cook(g, p); if (g.over) return; return A.botTurn(g); }
  if (S === 'human') { cook(g, p); if (g.over) return; if (stopKing(g, p)) { return A.botTurn(g); } const s = Math.min(...g._recipes.map(r => short(r, have(p)))); if (s === 1 && market(g, p)) { if (!g.over) cook(g, p); return; } return A.botTurn(g); }
}
if (ARG.length > 1) {   // a+b+c+d: one strategy per seat (seats shuffled each game); prints each strategy's wins
  const W = {}, C = {}, KO = [], RR = []; let G = 0, dish = 0, sp = 0; for (let n = 0; n < N; n++) {
    const st = ARG.slice().sort(() => Math.random() - 0.5), g = E.newGame(st.map((_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true }))); let k = 0;
    while (!g.over && k++ < 3000) { A.startTurn(g); if (g.over) break; const i = g.active, p = g.players[i]; S = st[+p.id.slice(1)]; if (p.alive) turn(g, p); if (g.over) break; A.endTurn(g); }
    if (!g.over || !g.winner) continue; G++; RR.push(g._round); KO.push(g.players.filter(p => !p.alive).length); st.forEach(x => C[x] = (C[x] || 0) + 1); const w = st[+g.winner.slice(1)]; W[w] = (W[w] || 0) + 1; const wp = g.players.find(p => p.id === g.winner); dish += wp._dishes || 0; sp += wp._badges || 0;
  }
  console.log(JSON.stringify({ table: ARG.join('+'), G, winPerSeat: Object.fromEntries(Object.keys(C).map(x => [x, Math.round(100 * (W[x] || 0) / C[x])])), fair: Math.round(100 / ARG.length), rounds: RR.sort((a, b) => a - b)[RR.length >> 1], knockedOutPerGame: +(KO.reduce((a, b) => a + b, 0) / G).toFixed(2), winnersDishShare: Math.round(100 * dish / sp) }));
  process.exit();
}
let win = 0, dish = 0, G = 0, out = 0, R = [], wr = [], peak = [], empty = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true }))); const me = 'p' + Math.floor(Math.random() * P); let k = 0, mx = 0;
  while (!g.over && k++ < 3000) { A.startTurn(g); if (g.over) break; const p = g.players[g.active]; if (p.id === me && p.alive) turn(g, p); else A.botTurn(g); if (g.over) break; A.endTurn(g); if (E.foodLeft) { const l = E.foodLeft(g).reduce((a, b) => a + b, 0); mx = Math.max(mx, 35 - l); if (!l) empty++; } }
  if (!g.over || !g.winner) continue; G++; R.push(g._round); peak.push(mx); const m = g.players.find(p => p.id === me);
  if (!m.alive) out++; if (g.winner === me) { win++; wr.push(g._round); dish += (m._dishes || 0); }
}
const med = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log(JSON.stringify({ S, P, G, win: Math.round(100 * win / G), fair: Math.round(100 / P), shut: Math.round(100 * out / G), rounds: med(R), winRound: med(wr), dishesPerWin: win ? +(dish / win).toFixed(1) : null, foodInPlayPeakMedian: med(peak), peakMax: Math.max(...peak), turnsPileEmpty: empty }));
