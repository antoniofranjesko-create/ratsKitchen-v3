// Why do players get knocked out early? node ko.js N P  (env overrides on top of live defaults)
const RK = require('path').join(__dirname, '..', '..');
const src = require('fs').readFileSync(RK + '/server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/); const LD = eval('(' + m[1] + ')');
for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
const E = require(RK + '/game/engine'), A = require(RK + '/game/actions');
const N = +process.argv[2] || 150, P = +process.argv[3] || 6;
global.__v5 = {}; global.__rc = { dish: 0, faceup: 0, blind: 0 }; global.__sn = { self: 0, aimed: 0 };
let cur = null; // current game ctx
const loss = {}; // source -> stars lost in rounds 1-6 (all players)
const lossAll = {};
const add = (srcName, d) => { if (d <= 0 || !cur) return; const r = cur.g._round || 0; lossAll[srcName] = (lossAll[srcName] || 0) + d; if (r <= 6) loss[srcName] = (loss[srcName] || 0) + d; };
const wrap = (name, label) => { const f = E[name]; E[name] = function (g, owner, t, ...rest) { const b = t.stars; const out = f.call(this, g, owner, t, ...rest); add(label(owner, t), b - t.stars); return out; }; };
wrap('fireScheduled', (o, t) => o === t ? 'Snap Inspection (own draw)' : 'Health Inspection (aimed)');
wrap('fireMole', (o, t) => o === t ? 'Snap or Mole (own draw)' : 'Mole (aimed)');
const dmg = E.damage; E.damage = function (g, t, d, s) { const b = t.stars; dmg.call(this, g, t, d, s); add('Scrap Fight and other', b - t.stars); };
let G = 0, ko6 = 0, first = [], rounds = [], heal6 = 0, turns6 = 0, aimedInsp6 = 0, rats4 = [], heat4 = [], w4 = [], starsR6 = [], attacks6 = 0, turnsAll = 0;
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  cur = { g }; let gu = 0, deadAt = {}, seen4 = false, seen6 = false;
  while (!g.over && gu++ < 3000) {
    const p = g.players[g.active]; A.startTurn(g); if (g.over) break;
    const r = g._round || 0;
    if (r === 4 && !seen4) { seen4 = true; for (const q of g.players) if (q.alive) { rats4.push(q.rats.length); heat4.push(q.rats.reduce((s, x) => s + (x.heat || 0) + (x._disease || 0), 0)); w4.push(E.weight(q)); } }
    if (r === 7 && !seen6) { seen6 = true; for (const q of g.players) starsR6.push(q.alive ? q.stars : 0); }
    const before = JSON.stringify(global.__v5);
    if (p.alive && r <= 6) turns6++;
    A.botTurn(g); if (g.over) break; A.endTurn(g);
    for (const q of g.players) if (!q.alive && deadAt[q.id] == null) deadAt[q.id] = g._round || 0;
  }
  if (!g.over) continue;
  G++; rounds.push(g._round || 0);
  const d = Object.values(deadAt); if (d.some(r => r <= 6)) ko6++; if (d.length) first.push(Math.min(...d));
}
const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : '-'; }, mean = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-';
const per = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v / G / P).toFixed(2)]));
const v = global.__v5;
console.log(JSON.stringify({ P, G, rounds: med(rounds), koByRound6: (100 * ko6 / G).toFixed(0) + '%', firstKO: med(first), firstKOasShareOfGame: (100 * med(first) / med(rounds)).toFixed(0) + '%',
  starsLostPerPlayerRounds1to6: per(loss), starsLostPerPlayerWholeGame: per(lossAll), starsAtEndOfRound6: mean(starsR6),
  atRound4: { rats: mean(rats4), heat: mean(heat4), weight: mean(w4) },
  playsPerGame: Object.fromEntries(Object.entries(v).filter(([k, x]) => k.startsWith('act_') && x / G >= 1).sort((a, b) => b[1] - a[1]).map(([k, x]) => [k.slice(4), (x / G).toFixed(1)])), turns6 }));
