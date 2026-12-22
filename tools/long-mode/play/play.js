// Text-mode table for Claude to play Rat's Kitchen (long-mode defaults) against persona bots.
// Commands are appended to /tmp/rk/cmd.txt; output goes to stdout (redirected to /tmp/rk/out.txt).
//   new [players]                 start a new game
//   do <type> [t=pid] [r=ratId] [c=cols]   take the first legal action of that type
//   a <n> [t=..] [r=..] [c=..]    take legal action n
//   end                           end the turn (bots play until it's my turn)
//   s                             show the state again
//   stats                         per-game stats so far
const fs = require('fs');
const ROOT = '/home/claude/ratskitchen-v3';
const src = fs.readFileSync(ROOT + '/server.js', 'utf8');
const LD = eval('(' + src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v;
const E = require(ROOT + '/game/engine'), A = require(ROOT + '/game/actions');
const BR = { red: 'Rex', blue: 'Hairless', green: 'Dumbo' };
let g = null, gameNo = 0;
const LOG = [];
const out = s => process.stdout.write(s + '\n');
const me = () => g.players.find(p => p.id === 'me');
// per-game stats
let ST = null;
function newStats() { return { myTurns: 0, optionCounts: [], botTurnsBetween: [], botsSince: 0, leaderSeq: [], round: 0 }; }
function noteLeader() { const alive = g.players.filter(p => p.alive); if (!alive.length) return; const w = Math.max(...alive.map(p => E.weight(p))); const L = alive.filter(p => E.weight(p) === w).map(p => p.id).sort().join('+'); if (ST.leaderSeq[ST.leaderSeq.length - 1] !== L) ST.leaderSeq.push(L); }
const ratS = r => `${r.id.slice(0,3)}:${(r.name || r.kind).replace(/ Rat$/, '')}${r.col ? '/' + BR[r.col] : ''} w${r.w} h${r.heat} T${r.teeth||0}${r._pouch ? ' [pouch:' + r._pouch.name + ']' : ''}${r._chilliBy ? ' CHILLI' : ''}${r._muzzled ? ' MUZZLED' : ''}${r._dis ? ' +DISEASE' : ''}${r._stink ? ' STINK' : ''}${r._tag ? ' TAG' : ''}${r._catShield ? ' CAT' : ''}${r._pillFrom != null ? ' PILL(was w' + r._pillFrom + ')' : ''}`;
function show() {
  const p = me();
  out(`\n===== Game ${gameNo} · Round ${g._round || 0} · Market Day: ${g.market ? g.market.name : '-'} =====`);
  for (const q of g.players) {
    const f = q.hand.filter(c => c.card === 'food').length;
    out(`${q.id === 'me' ? '>>' : '  '} ${q.name} 🥄${q._badges || 0}${q.persona ? ' (' + q.persona + ')' : ''}: ${q.alive ? '' : 'SHUT · '}★${q.stars}/${q.maxStars} · weight ${E.weight(q)}/${E.THRESHOLD}${q.territorial > 0 ? ' · TERRITORIAL' : ''}${q.boardup > 0 ? ' · BOARDED' : ''} · hand ${q.hand.length}${q.id === 'me' ? ' (Food ' + f + ')' : ''}${(q.traps || []).length ? ' · traps ' + q.traps.map(t => t.bait ? 'baited' + (t.bait.col ? '/' + BR[t.bait.col] : '') : 'empty').join(',') : ''}${q.armed ? ' · ARMED ' + (q.armed.cols || []).map(c => BR[c]).join('/') : ''}`);
    if (q.rats.length) out('      ' + q.rats.map(ratS).join(' | '));
  }
  out('My hand: ' + p.hand.map(c => c.card === 'food' ? `Food/${c.ing != null ? E.INGREDIENTS[c.ing] : (BR[c.col] || '?')}` : ((E.CARDS[c.card] || {}).name || c.card || (c.ratcard ? 'Hot Ratato' : '?')) + (c.cols ? '[' + c.cols.map(x => BR[x]).join('/') + ']' : '')).join(', '));
  if (g._recipes) out('Recipes: ' + g._recipes.map(r => r.map(i => E.INGREDIENTS[i]).join('+')).join(' | ') + ' · Face-up Food: ' + (g._frow || []).map(f => E.INGREDIENTS[f.ing] + ((f.on || []).length ? '(+' + f.on.map(c => c.card === 'food' ? E.INGREDIENTS[c.ing] : c.card || 'hotrat').join(',') + ')' : '')).join(' > '));
  if (p._peek) out('PEEK: ' + JSON.stringify(p._peek));
  if (p._look3) out('LOOK3: ' + JSON.stringify(p._look3));
  if (g.over) { const w = g.players.find(x => x.id === g.winner); out(`*** GAME OVER (round ${g._round}): ${w ? w.name + ((w._badges||0) >= +(process.env.CROWNS||3) ? ` — ${w._badges} spoons (crown ${w._bCrown||0})` : ' — last stall standing') : 'no winner'} ***`); out('STATS ' + statLine()); return; }
  const acts = A.legalActions(g, p);
  const R = r => ({ t: r }); out('ACT ' + acts.map((a, i) => `${i}:${a.type}${a.type === 'v5card' || a.type === 'cook' ? '(' + (a.label || '').replace('Go to market: draw 1 card and take the ', '').replace(' of the pile', '').replace(/ \(3 Food.*/, '') + ')' : ''}${a.cols ? '[' + a.cols.map(c => BR[c]).join('/') + ']' : ''}${a.targets ? '>' + a.targets.join(',') : ''}`).join(' | '));
}
function statLine() {
  const oc = ST.optionCounts, bt = ST.botTurnsBetween;
  return JSON.stringify({ rounds: g._round, myTurns: ST.myTurns, meanDistinctOptions: oc.length ? +(oc.reduce((a, b) => a + b, 0) / oc.length).toFixed(1) : 0, meanBotTurnsBetweenMine: bt.length ? +(bt.reduce((a, b) => a + b, 0) / bt.length).toFixed(1) : 0, leaderChanges: ST.leaderSeq.length - 1 });
}
function flushLog() { const l = LOG.splice(0); if (l.length) out(l.map(x => '  · ' + x).join('\n')); }
function myTurnStarted() { if (!me().alive) return; ST.myTurns++; ST.botTurnsBetween.push(ST.botsSince); ST.botsSince = 0; const acts = A.legalActions(g, me()); ST.optionCounts.push(new Set(acts.filter(a => a.type !== 'end').map(a => a.type + (a.cols ? a.cols.join() : ''))).size); }
function finishIfOut() { let k = 0; while (!g.over && k++ < 3000) { const q = g.players[g.active]; if (q.alive && q.bot) { A.botTurn(g); ST.botsSince++; } if (g.over) break; A.endTurn(g); noteLeader(); if (g.over) break; A.startTurn(g); } }
function botsUntilMe() {
  let guard = 0;
  if (!me().alive) finishIfOut();
  while (!g.over && guard++ < 300) {
    if (g.players[g.active].id === 'me') { if (!me().alive) { finishIfOut(); break; } myTurnStarted(); break; }
    A.botTurn(g); ST.botsSince++; if (g.over) break; A.endTurn(g); noteLeader(); if (g.over) break;
    A.startTurn(g);
  }
  flushLog(); show();
}
function newGame(n = 4) {
  gameNo++; ST = newStats();
  g = E.newGame([{ id: 'me', name: 'Claude', bot: false }, ...Array.from({ length: n - 1 }, (_, i) => ({ id: 'b' + (i + 1), name: 'Bot' + (i + 1), bot: true }))]);
  const ks = ['builder', 'bully', 'turtle', 'schemer'].sort(() => Math.random() - .5); g.players.filter(p => p.bot).forEach((p, i) => { p.persona = ks[i % ks.length]; });
  LOG.length = 0; g.log.forEach(x => LOG.push(x)); g.log.push = function (x) { LOG.push(x); return Array.prototype.push.call(this, x); };
  A.startTurn(g);
  if (g.players[g.active].id === 'me') { myTurnStarted(); flushLog(); show(); } else botsUntilMe();
}
function act(act, kv) {
  const p = me();
  if (kv.c) act.cols = kv.c.split(',');
  if (kv.pay) { const used = []; act.pay = kv.pay.split(',').map(n => { const c = p.hand.find(c => !used.includes(c.id) && (c.card === n || (c.card === 'food' && E.INGREDIENTS[c.ing] === n))); if (c) used.push(c.id); return c && c.id; }).filter(Boolean); }
  { if (kv.r) { const f = g.players.flatMap(q => q.rats).find(r => r.id.startsWith(kv.r)); if (f) kv.r = f.id; } A.apply(g, p, act, kv.t, kv.r); }; flushLog(); noteLeader();
  if (g.over) return show();
  if (g.players[g.active].id !== 'me') return botsUntilMe();
  return show();
}
function cmd(line) {
  const [c, ...rest] = line.trim().split(/\s+/); if (!c) return;
  out(`\n> ${line.trim()}`);
  try {
    if (c === 'new') return newGame(+rest[0] || 4);
    if (!g) return out('no game');
    if (c === 's') return show();
    if (c === 'stats') return out('STATS ' + statLine());
    if (c === 'end') { const p = me(); const e = A.legalActions(g, p).find(a => a.type === 'end'); if (e) A.apply(g, p, e); A.endTurn(g); noteLeader(); if (!g.over) A.startTurn(g); return botsUntilMe(); }
    const kv = Object.fromEntries(rest.slice(1).map(x => x.split('=')));
    if (c === 'do') { const a = A.legalActions(g, me()).find(x => x.type === rest[0]); if (!a) return out('no legal ' + rest[0]); return act(a, kv); }
    if (c === 'a') { const a = A.legalActions(g, me())[+rest[0]]; if (!a) return out('no such action'); return act(a, kv); }
    if (c === 'x') { out(String(eval(rest.join(' ')))); return; }
    out('unknown command');
  } catch (e) { out('ERROR ' + e.message + '\n' + e.stack.split('\n').slice(1, 3).join('\n')); }
}
let pos = 0; const F = '/tmp/rk/cmd.txt'; if (!fs.existsSync(F)) fs.writeFileSync(F, '');
setInterval(() => { const s = fs.readFileSync(F, 'utf8'); if (s.length > pos) { const chunk = s.slice(pos); pos = s.length; chunk.split('\n').filter(Boolean).forEach(cmd); } }, 200);
out('ready');
