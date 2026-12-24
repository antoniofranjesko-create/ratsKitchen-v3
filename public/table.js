// Rat's Kitchen — table client. Renders the game as a table and animates every move
// from the server's move events, so play reads on the board rather than in a log.
'use strict';
const socket = io();
const $ = id => document.getElementById(id);
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
const TOKEN = (() => { let t = store.get('rk_token'); if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('rk_token', t); } return t; })();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPEEDS = [0.2, 0.5, 1, 2];
let RUSH = false, PENDING = null, PENDING_TAP = null, HAND_DOWN = null;
// A tap while the table is still animating: hurry the animations, then repeat the tap on the caught-up table.
const deferTap = sel => { PENDING_TAP = sel; RUSH = true; };
// Press-and-release that ends on a different element (things moved under the pointer: hover lifts, a redraw)
// makes the browser click their common parent, so nothing happens. Send the click to what was pressed instead.
const TAPPABLE = 'button, .card[data-cid], .rat[data-rid], .seat[data-pid], #mine';
const tapKey = el => el.id ? '#' + el.id : el.dataset.cid ? `.card[data-cid="${el.dataset.cid}"]` : el.dataset.rid ? `.rat[data-rid="${el.dataset.rid}"]` : el.dataset.pid ? `.seat[data-pid="${el.dataset.pid}"]` : null;
let DOWN = null;
document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest(TAPPABLE); DOWN = el ? { el, key: tapKey(el), inOv: !!el.closest('#overlay'), t: Date.now() } : null; }, true);
document.addEventListener('click', e => {
  const d = DOWN; DOWN = null;
  if (!e.isTrusted || !d || Date.now() - d.t > 1200) return;
  const hit = e.target.closest && e.target.closest(TAPPABLE);
  if (hit === d.el) return;
  if (hit && hit.contains(d.el)) return;   // e.g. a rat inside your kitchen: the kitchen's own handler sorts it out
  let el = d.el.isConnected ? d.el : (d.key && document.querySelector((d.inOv ? '#overlay ' : '') + d.key));
  if (!el || el.disabled) return;
  e.stopPropagation(); e.preventDefault();
  el.click();
}, true);
const animMul = () => { if (RUSH) return 0.05; const v = (S && S.speed) || 0.5; return v >= 1 ? 1 / v : Math.min(3, 1 / v); };

let YOU = null, S = null, NEXT = null, lastSeq = null, LOBBY = null;
let MODE = null;          // targeting: {kind:'target'|'myrat', act, then, msg, eligible}
const QUEUE = []; let busy = false;
let ART = { cards: {}, days: {}, rats: {} };
fetch('/cardart.json').then(r => r.json()).then(a => { ART = a; if (S) render(); }).catch(() => {});

// ---------- card and rat words (as printed) ----------
const SEATCOL = ['#d9553f', '#e0b13a', '#3fa37a', '#4a8fc9', '#9a5bb5', '#e98a6b', '#9cc23d', '#d96f9a'];
const BREED = { red: 'Rex', blue: 'Hairless', green: 'Dumbo' };
// breeds are told apart by symbol (curl, egg, filled ear), not by colour — matches the print set
const BSYM = {
  red: '<svg viewBox="0 0 24 24"><path d="M12 12m-1.2 0a1.2 1.2 0 1 0 2.4 0a3.4 3.4 0 1 0-6.8 0a5.6 5.6 0 1 0 11.2 0a7.8 7.8 0 1 0-15.6 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  blue: '<svg viewBox="0 0 24 24"><path d="M12 2.8c4.6 0 7.4 6.2 7.4 10.4a7.4 7.4 0 0 1-14.8 0C4.6 9 7.4 2.8 12 2.8z" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M8.8 8.6c.8-1.7 1.9-2.6 3.2-2.8" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>',
  green: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.4a9.6 9.6 0 1 0 0 19.2a9.6 9.6 0 1 0 0-19.2zM13.4 6.6a4.6 4.6 0 1 1 0 9.2a4.6 4.6 0 1 1 0-9.2z" fill="currentColor"/></svg>',
  none: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.3" stroke-dasharray="3 2.4"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.6v.6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="17" r="1.2" fill="currentColor"/></svg>',
};
const bsym = c => `<i class="bsym">${BSYM[c || 'none']}</i>`;
const breedName = c => c ? BREED[c] : 'Undiscovered';
const SIDE = { att: 'Attack', def: 'Defend', either: 'Attack or Defend', react: 'Reaction · free', snap: 'Fires when drawn', food: 'Food', day: 'Market Day' };
const SIDEOF = {};
for (const [s, ks] of Object.entries({
  att: ['pill', 'mole', 'sched1', 'sched2', 'poach', 'fight', 'klepto', 'hotratato', 'hotrat', 'ratato_rat', 'muzzle', 'disease', 'stink', 'eartag', 'chilli', 'territorial', 'inherit', 'fire'],
  def: ['boardup', 'lastresort', 'cat', 'backdoor', 'deepclean'], either: ['delivery'], react: ['grease', 'wok'], food: ['food'], snap: ['wd_snap', 'wd_snap2', 'wd_mole'],
})) for (const k of ks) SIDEOF[k] = s;
const T = {
  mole: ['Health Inspection', 'A rival loses <b>1 star</b>, whatever their rats.'],
  sched1: ['Scheduled Inspection', '<b>Arm it</b> in front of you. On your <b>next</b> turn, fire it at a rival for free: they lose stars equal to the total heat of their rats of this breed. Not fired that turn → it expires. One armed at a time.'],
  sched2: ['Scheduled Inspection', '<b>Arm it</b> in front of you. On your <b>next</b> turn, fire it at a rival for free and <b>pick one</b> of its two breeds: they lose stars equal to the heat of their rats of that breed. Expires if not fired.'],
  fire: ['Scheduled Inspection', 'Fired at a rival: they lose stars equal to the heat of their rats of the breed.'],
  wd_snap: ['Snap Inspection', 'Fires on <b>you</b> the moment you draw it: if you have any rat of this breed, lose <b>1 star</b>. Then discard it.'],
  wd_snap2: ['Snap Inspection', 'Fires on <b>you</b> the moment you draw it: if you have any rat of this breed, lose <b>1 star</b>. Then discard it.'],
  wd_mole: ['Snap Inspection', 'Fires on <b>you</b> the moment you draw it: if you have any rats, lose <b>1 star</b> (no rats: you\'re lucky). Then discard it.'],
  poach: ['Poach', 'Steal a <b>weight-1</b> rat from a rival\'s kitchen. You choose which.'],
  fight: ['Scrap Fight', 'Challenge a rival (you both need a rat). Each secretly chooses one of their own rats; reveal together. <b>Longer Teeth wins</b>; the <b>losing</b> rat goes back into the rat deck. No star is lost.'],
  klepto: ['Kleptomaniac', 'Take a random card from a rival\'s hand.'],
  hotratato: ['Ratata Quente', 'Dump one of <b>your</b> rats into a rival\'s kitchen (not into a full kitchen).'],
  hotrat: ['Hot Ratato', 'Throw this junk rat into a rival\'s kitchen (not into a full kitchen), where it stays as a rat (weight 0, heat 1).'],
  ratato_rat: ['Hot Ratato', 'Throw this junk rat into a rival\'s kitchen (not into a full kitchen), where it stays as a rat (weight 0, heat 1).'],
  muzzle: ['Muzzle', 'Tuck under a rival\'s rat: it <b>loses its ability</b> while the Muzzle stays.'],
  pill: ['Diet Pill', 'Tuck under a rival\'s rat that weighs 2 or more: it drops to <b>weight 1</b> while the pill stays. The pill goes when the rat goes back into the rat deck.'],
  stink: ['Stink Bomb', 'Tuck under a rival\'s rat. It stays with the rat wherever it goes. On <b>Stink Inspection</b>, its owner loses <b>1 star</b>.'],
  eartag: ['Ear Tag', 'Clip onto a rival\'s rat. It stays with the rat wherever it goes. On <b>Pest Control</b>, the rat goes back into the rat deck.'],
  disease: ['Disease', 'Tuck under a rival\'s rat: <b>+1 heat</b>.'],
  chilli: ['Hot Chilli', 'Place on a rival\'s rat. At the start of <b>their</b> next turn, <b>before their Rat King check</b>, it goes off: the rat goes back into the rat deck.'],
  territorial: ['Territorial', 'Place on a rival\'s kitchen: it <b>can\'t receive rats</b> until the end of their next turn. They discard it then.'],
  inherit: ['Inheritance', 'Place on a rival. If they\'re shut down, <b>take 2 of their cards</b> first.'],
  boardup: ['Board Up', 'Your kitchen <b>can\'t be attacked</b> until your next turn.'],
  lastresort: ['Last Resort', 'A dish so good it wins customers back: <b>eat one of your rats</b> (it goes back into the rat deck) and <b>regain stars equal to its weight</b>, up to your starting stars. A weight-0 rat gives none.'],
  backdoor: ['Back Door', 'Shuffle one of your rats (and anything tucked under it) back into the rat deck, then <b>take the top rat</b>. Not while a Territorial is on you.'],
  cat: ['Cat', 'Place on one of your rats: it\'s <b>shielded</b> from the next card aimed at it.'],
  deepclean: ['Deep Clean', 'Discard <b>every card rivals have put</b> on your rats and kitchen: Muzzle, Disease, Diet Pill, Hot Chilli, Territorial.'],
  delivery: ['Special Delivery', 'Put the top rat of the rat deck into <b>any</b> kitchen (not into a full kitchen). Counts as Attack or Defend, by where it goes.'],
  grease: ['Grease the Palm', 'On another player\'s turn: <b>cancel one inspection</b> aimed at you. Played for you automatically.'],
  wok: ['Wok Block', 'On another player\'s turn: <b>cancel any other attack</b> aimed at you. Played for you automatically.'],
  food9: ['Food', 'Cook the Food a recipe asks for to earn a <b>Golden Spoon</b> (tap the recipes at the top). Or spend Food on a <b>Feed</b> ability (Hog, Runner: 1 each, once a turn; Breeder: 2), the <b>Giant\'s arrival</b> (1), an <b>Alpha Rat</b> stopping a Poach (1) or sending a <b>Rat Trap</b> away (1). With 3 Dumbo rats, 1 Food heals 1 star. Food comes from rats\' <b>Food</b> conditions, <b>All You Can Eat</b> and going to market.'],
  food: ['Food', 'Spend it on: a <b>Feed</b> ability (only rats that say Feed: Hog, Runner, Breeder, Scavenger; each once a turn), the Alpha Rat\'s guard, or <b>healing: 1 Food = 1 star</b> (never above 5).'],
};
const DAY = {
  stink: 'Every player loses <b>1 star</b> for each Stink Bomb on their rats. The bombs stay.',
  pest: 'Every rat wearing an <b>Ear Tag</b> goes back into the rat deck; discard the tag.',
  pied_piper: 'Everyone passes one of their own rats to the player on their left, at once.',
  roulette: 'Everyone puts in 1 card; the spare Mole is shuffled in and one card is dealt back to each player. Whoever gets the Mole is inspected (−1 star).',
  day_off: 'No inspection can be armed this round. Already-armed ones still fire.',
  food1: 'Everyone takes <b>1 Food</b> from the Food pile.',
  food2: 'Everyone takes <b>2 Food</b> from the Food pile.',
};
const title = k => (T[k] && T[k][0]) || k;
const sideOf = k => SIDEOF[k] || 'att';

// ---------- small helpers ----------
const P = id => S && S.players.find(p => p.id === id);
const me = () => P(YOU);
const nameOf = id => (id === YOU ? 'You' : (P(id) || {}).name || '?');
const colOf = id => { const i = S ? S.players.findIndex(p => p.id === id) : -1; return SEATCOL[(i < 0 ? 0 : i) % SEATCOL.length]; };
const myTurn = () => S && !S.over && S.active === YOU;
const ratArt = r => ART.rats[(r.kind || 'plain') + '_' + (r.col || 'none')] || ART.rats['plain_' + (r.col || 'none')] || '';
const lamps = (n, max) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? '' : 'out'}"></i>`).join('');
const awning = c => `<div class="awning" style="--c:${c}"></div>`;

const FOODPIC = { Carb: '🍞', Protein: '🐟', Veg: '🥕', Dairy: '🧀', Spice: '🌶️', Cheese: '🧀', Bread: '🍞', Chilli: '🌶️', Garlic: '🧄', Noodles: '🍜', Fish: '🐟', 'Mystery Meat': '❓' };
// L5.0, the slim game: every card shows its course on the band, and that band stays in sight when the card lies under a rat
const slim = () => S && S.menu;
const courseIcon = i => `<i class="cico">${(S.menu.look[i] || {}).icon || ''}</i>`;
const cname = i => S.menu.courses[i];
function slimCard(c, cls) {
  const k = { fire: 'sched1' }[c.card || c.key] || c.card || c.key, d = S.menu.text[k] || { t: title(k), c: null, x: esc(c.desc || '') };
  const nests = (c.cols || []).length ? `<div class="nests">${c.cols.map(x => `<i>${bsym(x)}${BREED[x] || x}</i>`).join('')}</div>` : '';
  return `<div class="card ${d.c == null ? 's-snap' : 's-c' + d.c} ${cls}" data-cid="${esc(c.id || '')}">
    <div class="bd">${d.c == null ? 'Fires when drawn' : courseIcon(d.c) + cname(d.c)}</div><div class="tt">${esc(d.t)}</div>${nests}
    <div class="ar">${ART.cards[k] || ''}</div><div class="tx">${d.x}</div></div>`;
}
function cardHTML(c, cls = '') {
  if (slim() && S.menu.text[{ fire: 'sched1' }[c.card || c.key] || c.card || c.key]) return slimCard(c, cls);
  const k = c.card || c.key;
  const s = sideOf(k);
  const fd = k === 'food' && /^Food: /.test(c.name || '') ? c.name.slice(6) : null;   // recipe Food: the card's title is its category, and it has no breed
  const nests = !fd && (c.cols || []).length ? `<div class="nests">${c.cols.map(x => `<i>${bsym(x)}${BREED[x] || x}</i>`).join('')}</div>` : '';
  return `<div class="card s-${s} ${cls}" data-cid="${esc(c.id || '')}">
    <div class="bd">${SIDE[s]}</div><div class="tt">${esc(fd || title(k))}</div>${nests}
    <div class="ar">${fd && FOODPIC[fd] ? `<span class="foodemo">${FOODPIC[fd]}</span>` : ART.cards[k] || ''}</div><div class="tx">${((k === 'klepto' && S && S.rules && S.rules.pantry && 'Take 1 Food from a rival\'s pantry, or a random card from their hand.') || (T[k === 'food' && S && S.rules && S.rules.noHeal ? 'food9' : k] && T[k === 'food' && S && S.rules && S.rules.noHeal ? 'food9' : k][1]) || esc(c.desc || '')) + (S && S.rules && S.rules.ratEat && ['hotratato', 'hotrat', 'ratato_rat', 'delivery'].includes(k) ? (k === 'delivery' ? ' A rat sent to a rival eats 1 Food from their pantry.' : ' The rat eats 1 Food from their pantry.') : '')}</div></div>`;
}
// ROWS trial: the Food in front of a stall and its dishes in progress
function menuHTML(p) { if (!p.alive || !p.courses) return ''; return `<div class="courses" title="Courses on their rats">${p.courses.map((n, i) => `<span class="cs c${i}${n ? ' on' : ''}" title="${cname(i)}${n ? '' : ': missing'}">${courseIcon(i)}</span>`).join('')}${p.courses.every(n => n) && p.id === YOU ? '<b>Full menu</b>' : ''}</div>`; }
function dishesHTML(p) {
  if (slim()) return menuHTML(p);
  if (S.rules && S.rules.oneDish) {   // one recipe at a time: the recipe with the Food on it (safe), then the pantry (rivals can reach it)
    const on = {}; ((p.dish || {}).on || []).forEach(x => { on[x] = (on[x] || 0) + 1; });
    const rec = p.dish ? p.dish.recipe.map(x => on[x] > 0 ? (on[x]--, `<b>${esc(x)} ✓</b>`) : esc(x)).join(' + ') : 'none yet';
    return p.alive ? `<div class="dishes"><span class="dish">Recipe: ${rec}</span> <span class="food">Pantry: ${(p.pantry || []).map(esc).join(', ') || 'empty'}</span></div>` : '';
  }
  if (!S.rows) return '';
  const food = (p.pantry || []).length ? (p.pantry || []).map(esc).join(', ') : 'none';
  const rows = (p.dishRows || []).map((r, i) => `<span class="dish">Dish ${i + 1}: ${r.map(esc).join(' + ')}</span>`).join(' ');
  return `<div class="dishes"><span class="food">Food: ${food}</span>${rows ? ' ' + rows : ''}</div>`;
}
function marks(r) {
  const m = [];
  if (r.shielded) m.push('🐱'); if (r.chilli) m.push('🌶️'); if (r.muzzled) m.push('🤐'); if (r.pilled != null) m.push('💊'); if (r.diseased) m.push('🦠'); if (r.stink) m.push('💨'); if (r.tagged) m.push('🏷️'); if (r.hungry) m.push('🍽️');
  return m;
}
const plates = (r, big) => { const l = r.menu.map(x => S.menu.courses.indexOf(x)); return `<div class="plates">${l.map(i => `<span class="cs on c${i}">${courseIcon(i)}${big ? cname(i) : ''}</span>`).join('')}${l.length ? '' : `<span class="cs none">${big ? 'Hungry' : '–'}</span>`}</div>`; };
function slimRat(r, cls) {
  const mk = marks(r), fed = r.menu.length > 0, w = r.w + (r.kind === 'hog' ? Math.max(0, r.menu.length - 1) : 0);
  return `<div class="rat slim ${cls}${fed ? '' : ' starving'}" data-rid="${esc(r.id || '')}"${HOVER ? '' : ` title="${esc(r.name)} · ${breedName(r.col)}${fed ? '' : ' · hungry'}"`}>
    <div class="ra">${ratArt(r)}</div><span class="w">${w}</span><span class="h">${r.heat}</span>
    ${mk.length ? `<div class="mk">${mk.join('')}</div>` : ''}${r.pouch ? `<span class="joey" title="In the pouch: ${esc(r.pouch.name)}">+${r.pouch.menu && r.pouch.menu.length ? r.pouch.w : 0}</span>` : ''}${plates(r, /big/.test(cls))}<div class="rb">${bsym(r.col)}${esc((r.name || '').replace(/ Rat$/, ''))}</div></div>`;
}
function ratHTML(r, cls = '') {
  if (slim() && r.menu) return slimRat(r, cls);
  const mk = marks(r);
  return `<div class="rat ${cls}${r.hungry ? ' hungry' : ''}" data-rid="${esc(r.id || '')}"${HOVER ? '' : ` title="${esc(r.name)} · ${breedName(r.col)}"`}>
    <div class="ra">${ratArt(r)}</div><span class="w">${r.w}</span><span class="h">${r.heat}</span>
    ${mk.length ? `<div class="mk">${mk.join('')}</div>` : ''}${r.pouch ? `<span class="joey" title="In the pouch: ${esc(r.pouch.name)}">+${r.pouch.w}</span>` : ''}<div class="rb">${bsym(r.col)}${esc((r.name || '').replace(/ Rat$/, ''))}</div></div>`;
}

// ---------- lobby ----------
socket.on('connect', () => { const c = store.get('rk_room'); if (c) socket.emit('rejoin', { code: c, token: TOKEN }); });
socket.on('rejoinFail', () => store.del('rk_room'));
try { const q = new URLSearchParams(location.search).get('table'); if (q) $('code').value = q.toUpperCase(); } catch (e) {}
$('name').value = store.get('rk_name') || '';
const nm = () => { const v = $('name').value.trim(); store.set('rk_name', v); return v; };
$('btnCreate').onclick = () => socket.emit('create', { name: nm(), token: TOKEN });
$('btnJoin').onclick = () => socket.emit('join', { code: $('code').value.trim().toUpperCase(), name: nm(), token: TOKEN });
$('roundTxt').onclick = () => { if (S) showLog(); }; $('roundTxt').title = 'Table log';
$('btnBot').onclick = () => socket.emit('addBot');
$('btnBotHard').onclick = () => socket.emit('addBot', 'hard');
$('btnStart').onclick = () => socket.emit('start');
$('trRecipe').onchange = e => socket.emit('setTrial', { key: 'recipe', on: e.target.checked });
$('btnLobbyLeave').onclick = () => leaveTable();
$('btnCopy').onclick = async () => {
  const link = location.origin + '/?table=' + (LOBBY && LOBBY.code);
  try { await navigator.clipboard.writeText(link); $('btnCopy').textContent = 'Link copied'; } catch (e) { prompt('Invite link', link); }
  setTimeout(() => { $('btnCopy').textContent = 'Copy invite link'; }, 2000);
};
socket.on('room', r => {
  if (r.you) YOU = r.you;
  LOBBY = Object.assign(LOBBY || {}, r);
  $('joinForms').hidden = true; $('roomBox').hidden = false;
  if (r.code) { $('roomCode').textContent = r.code; store.set('rk_room', r.code); }
  if (LOBBY.trial) $('trRecipe').checked = !!LOBBY.trial.recipe;
  if (LOBBY.host) $('trRecipe').disabled = LOBBY.host !== YOU;
  $('roomPlayers').innerHTML = r.players.map((p, i) => `<li><span class="sw" style="--c:${SEATCOL[i % 8]}"></span>${esc(p.name)}<span class="tag">${p.bot ? 'Bot' : p.id === YOU ? 'You' : p.connected === false ? 'Offline' : ''}</span></li>`).join('');
});
socket.on('err', m => { $('errBox').textContent = m; setTimeout(() => { $('errBox').textContent = ''; }, 4000); });
socket.on('begin', () => { $('lobby').hidden = true; $('game').hidden = false; lastSeq = null; closeOverlay(); });
socket.on('left', () => { location.href = '/'; });
function leaveTable() { store.del('rk_room'); socket.emit('leave'); setTimeout(() => { location.href = '/'; }, 900); }

// ---------- state and the animation queue ----------
socket.on('state', s => {
  NEXT = s;
  if (lastSeq == null || !S) { lastSeq = s.evSeq || 0; S = s; render(); socket.emit('idle', { seq: lastSeq }); return; }
  for (const e of s.events || []) if (e.seq > lastSeq) QUEUE.push(e);
  lastSeq = Math.max(lastSeq, s.evSeq || 0);
  pump();
});
async function pump() {
  if (busy) return; busy = true;
  if (QUEUE.length) $('game').classList.add('busy');
  try {
    while (QUEUE.length) { const e = QUEUE.shift(); try { await animateEvent(e, QUEUE.length); } catch (err) { console.warn(err); } }
  } finally { busy = false; }
  S = NEXT; if (MODE && !myTurn()) MODE = null;
  $('game').classList.remove('busy');
  RUSH = false;
  render();
  socket.emit('idle', { seq: lastSeq });
  // A button tapped while the table was still animating: replay it now on the fresh state, if it is still legal.
  if (PENDING) {
    const q = PENDING; PENDING = null;
    const a = myTurn() && (S.yourActions || []).find(x => x.type === q.a.type && (x.id || null) === (q.a.id || null)
      && (q.extra && q.extra.food != null ? x.food === q.extra.food : true) && (q.extra && q.extra.recipe != null ? x.recipe === q.extra.recipe : true)
      && (x.ratId != null && q.ratId ? x.ratId === q.ratId : true)
      && (q.extra && q.extra.row != null ? x.row === q.extra.row : true));
    if (a) send(a, q.target, q.ratId, q.extra);
  }
  if (PENDING_TAP) { const sel = PENDING_TAP; PENDING_TAP = null; const el = document.querySelector(sel); if (el) el.click(); }
}

// ---------- render ----------
function render() {
  if (!S) return;
  renderTop(); renderSeats(); renderCentre(); renderMine(); renderHand(); renderBar();
  if (S.over) showWinner();
  else { showRoulette(); showPeek(); }
}
let rrOpen = false;
function showRoulette() {
  const rr = S.roulette, mine = rr && rr.waiting.includes(YOU);
  if (!mine) { if (rrOpen) { rrOpen = false; closeOverlay(); } return; }
  if (rrOpen) return;
  rrOpen = true;
  const hand = (me() || {}).hand || [];
  showOverlay(`<div class="sheet rr" role="dialog"><h2>Russian Roulette</h2>
    <p class="hint">Market Day is Russian Roulette. Pick one card to put in. Everyone's cards and the spare Mole are shuffled and one card is dealt back to each player; whoever gets the Mole loses 1 star.</p>
    <div class="cards">${hand.map(c => cardHTML(c)).join('')}</div>
    <p class="small" style="margin-top:10px">If you don't pick within 30 seconds, a random card goes in.</p></div>`, ov => {
    ov.onclick = null;
    ov.querySelectorAll('.cards .card').forEach(el => el.onclick = () => {
      el.classList.add('sel'); socket.emit('roulettePick', { cardId: el.dataset.cid });
      ov.querySelector('.hint').textContent = 'Card in. Waiting for the others…';
    });
  });
}
function renderTop() {
  const m = S.market;
  const trialTag = S.trial && S.trial.recipe ? '<small class="trialtag">Older Recipe mode (L4.8)</small>' : '';
  $('game').classList.toggle('slimgame', !!slim());
  if (slim()) $('mdChip').innerHTML = `<span class="t">How to play<small>${S.spoonsToWin} spoons win · tap for the rules</small></span>`;
  else $('mdChip').innerHTML = S.recipes ? `<span class="t">${S.recipes.length} recipes · tap to see<small>Food: ${foodLine()} · ${S.spoonsToWin || 3} spoons win</small>${trialTag}</span>`
    : m ? `<span class="mdart">${ART.days[m.event] || ''}</span><span class="t">${esc(m.name)}<small>Market Day · tap to read</small></span>` : '<span class="t">No Market Day yet</span>';
  $('roundTxt').textContent = 'Round ' + (S.round || 1);
  $('speedBtn').innerHTML = `${S.speed || 0.5}×<small>bots</small>`;
}
$('speedBtn').onclick = () => { const v = (S && S.speed) || 0.5; socket.emit('setSpeed', { speed: SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length] }); };
function rivals() {
  const i = S.players.findIndex(p => p.id === YOU);
  const list = i < 0 ? S.players.slice() : S.players.slice(i + 1).concat(S.players.slice(0, i));
  return list;
}
function seatHTML(p) {
  const cls = ['seat'];
  if (p.id === S.active && !S.over) cls.push('active');
  if (!p.alive) cls.push('dead');
  $('game').classList.toggle('spot', !!S.active && !S.over); $('game').classList.toggle('theirs', !!S.active && S.active !== YOU && !S.over);
  if (MODE && MODE.kind === 'target') cls.push(MODE.act.targets.includes(p.id) ? 'target' : 'dim');
  const flags = [];
  if ((p.kitchenCards || []).some(k => k.key === 'hit')) flags.push('<span class="flag hit" title="Attacked this round">Attacked</span>');
  if (p.alive && p.weight >= S.threshold) flags.push('<span class="flag king" title="Rat King next turn">King next</span>');
  if (slim() && p.alive && p.courses && p.courses.every(n => n)) flags.push('<span class="flag king" title="Serves a full menu next turn">Menu next</span>');
  if (p.armed) flags.push(slim() ? `<span class="flag arm">Inspector${(p.armed.cols || []).length ? ': ' + p.armed.cols.map(c => BREED[c]).join('/') : ''}</span>` : `<span class="flag arm">${p.armed.ready ? 'Inspector ready' : 'Arming'}</span>`);
  for (const k of p.kitchenCards || []) if (k.key !== 'hit') flags.push(`<span class="flag">${esc(k.name)}</span>`);
  if (!p.bot && p.connected === false) flags.push('<span class="flag">Offline</span>');
  const wide = $('table').clientWidth >= 900;
  const tr = p.traps || 0;
  const chips = wide ? p.rats.map(r => ratHTML(r, 'mini')).join('') + trapsHTML(p, 'mini')
    : p.rats.map(r => slim() ? `<span class="chip sl ${r.chilli ? 'nerf hot' : ''}${r.menu.length ? '' : ' starving'}" data-rid="${esc(r.id)}" title="${breedName(r.col)}">${bsym(r.col)}<b>${r.w + (r.kind === 'hog' ? Math.max(0, r.menu.length - 1) : 0)}</b><i class="dots">${r.menu.map(x => `<em class="c${S.menu.courses.indexOf(x)}"></em>`).join('')}</i></span>` : `<span class="chip ${r.chilli || r.stink || r.tagged ? 'nerf hot' : (r.muzzled || r.diseased) ? 'nerf' : ''}" data-rid="${esc(r.id)}" title="${breedName(r.col)}">${bsym(r.col)}<b>${r.w}</b></span>`).join('') + `<span class="chip trapchip" title="Rat Trap">${TRAPSVG}</span>`.repeat(tr);
  return `<button class="${cls.join(' ')}" data-pid="${p.id}" aria-label="${esc(p.name)}'s kitchen">${awning(colOf(p.id))}
    <div class="nm">${esc(p.name)}${p.bot ? '<i>bot</i>' : ''}<span class="hc" data-hand="${p.id}">${p.handCount}</span></div>
    <div class="lamps">${lamps(p.stars, p.maxStars || S.maxStars)}${S.spoonsToWin && !slim() ? ` <span class="spoons" title="Golden Spoons">🥄${p.spoons || 0}/${S.spoonsToWin}</span>` : ''}</div>
    ${slim() ? `<div class="wt slimwt" title="Golden Spoons, and fed rat weight"><span>🥄${p.spoons || 0}/${S.spoonsToWin}</span><span>⚖${p.weight}/${S.threshold}</span></div>` : ''}<div class="wt oldwt">${p.weight}/${S.threshold}<span class="wbar"><i style="width:${Math.min(100, p.weight / S.threshold * 100)}%"></i></span></div>
    <div class="chips">${chips}</div>${dishesHTML(p)}${flags.length ? `<div class="flags">${flags.join('')}</div>` : ''}</button>`;
}
function renderSeats() {
  const box = $('seats'), tb = $('table');
  const list = rivals();
  box.innerHTML = list.map(seatHTML).join('');
  const W = tb.clientWidth, H = tb.clientHeight, n = list.length;
  box.classList.toggle('tight', n >= 4 && W < 700);
  const seats = [...box.children];
  const sw = seats[0] ? seats[0].offsetWidth : 110, sh = Math.max(...seats.map(s => s.offsetHeight), 80);
  const rx = W / 2 - sw / 2 - 2, ry = H / 2 - sh / 2 - 2;
  const a0 = n <= 1 ? 270 : n <= 3 ? 200 : n === 4 ? 180 : 150, a1 = n <= 1 ? 270 : n <= 3 ? 340 : n === 4 ? 360 : 390;
  seats.forEach((el, i) => {
    const a = (n <= 1 ? 270 : a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180;
    el.style.left = (W / 2 + rx * Math.cos(a)) + 'px';
    el.style.top = (H / 2 + ry * Math.sin(a)) + 'px';
    el.onclick = () => busy ? deferTap(`#seats [data-pid="${el.dataset.pid}"]`) : onSeat(el.dataset.pid);
  });
}
function renderCentre() {
  $('deckN').textContent = S.deckLeft;
  $('ratsN').textContent = S.binsRats;
  const d = (S.lastDiscards || []).slice(-1)[0];
  $('discardTop').innerHTML = d ? cardHTML({ card: d.card }) : '';
  const m = S.market;
  $('dayTop').innerHTML = m ? `${S.rules && S.rules.die && DIEFACE[m.event] ? `<div class="dieface" title="Rolled ${DIEFACE[m.event]}">${pipsHTML(DIEFACE[m.event])}</div>` : ''}<div class="card s-day"><div class="bd">Market Day</div><div class="tt">${esc(m.name)}</div><div class="ar">${ART.days[m.event] || ''}</div></div>` : '';
}
function renderMine() {
  const p = me(), box = $('mine');
  if (!p) { box.innerHTML = '<p class="small">You are watching this table.</p>'; return; }
  box.className = 'mine' + (p.id === S.active && !S.over ? ' active' : '') + (MODE && MODE.kind === 'target' && MODE.act.targets.includes(YOU) ? ' target' : '');
  if (!p.alive) { box.innerHTML = awning(colOf(YOU)) + '<p class="small">Your stall is shut down. You are watching.</p>'; return; }
  const flags = [];
  if (p.weight >= S.threshold) flags.push('<span class="flag king">Hold on: Rat King at the start of your turn</span>');
  if (slim() && p.courses && p.courses.every(n => n)) flags.push('<span class="flag king">Hold on: you serve this menu at the start of your turn</span>');
  if (p.armed) flags.push(`<span class="flag arm">Your inspector ${p.armed.ready ? 'is ready: send him this turn' : slim() ? 'comes next turn' : 'is arming'}${(p.armed.cols || []).length ? ' · ' + p.armed.cols.map(c => BREED[c]).join(' or ') : ''}</span>`);
  { const n = {}; for (const r of p.rats) if (r.col) n[r.col] = (n[r.col] || 0) + 1;
    const TB = { a: 'Draw a card: look at 3, keep 2', b: '1 Food heals 1 star', c: 'can\'t be stolen or nerfed', d: 'inspections count your 2 hottest' };
    for (const [c, l] of Object.entries((S.rules && S.rules.trib) || {})) if ((n[c] || 0) >= 3) flags.push(`<span class="flag tri">${bsym(c)}${BREED[c]} triple: ${l === 'c' ? BREED[c] + ' rats ' : ''}${TB[l] || l}</span>`); }
  for (const k of p.kitchenCards || []) flags.push(`<span class="flag ${k.key === 'hit' ? 'hit' : ''}">${esc(k.name)}</span>`);
  const used = S.kcap ? placesUsed(p.rats, p.traps || 0) : null;
  const pick = MODE && MODE.kind === 'myrat' ? MODE.eligible : null;
  box.innerHTML = `${awning(colOf(YOU))}
    <div class="row"><span class="who">${esc(p.name)}</span><span class="lamps">${lamps(p.stars, p.maxStars || S.maxStars)}</span>${S.spoonsToWin ? `<span class="spoons">🥄${p.spoons || 0}/${S.spoonsToWin}</span>` : ''}
      <span class="wtbig">${p.weight}<small>/${S.threshold}</small></span></div>
    <div class="row"><span class="places">${used != null ? `Kitchen ${used}/${S.kcap} places · heat ${p.heat}` : 'Heat ' + p.heat}</span>${slim() ? menuHTML(p) : ''}</div>
    <div class="myrats">${p.rats.length ? p.rats.map(r => ratHTML(r, pick ? (pick.includes(r.id) ? 'pick' : 'dim') : '')).join('') : (p.traps ? '' : '<span class="empty">No rats yet. Bring one in from the rat deck.</span>')}${trapsHTML(p, pick ? 'dim' : '')}</div>
    ${slim() ? '' : dishesHTML(p)}${flags.length ? `<div class="flags">${flags.join('')}</div>` : ''}`;
  box.onclick = e => {
    if (busy) { const r0 = e.target.closest('.rat'); return deferTap(r0 && r0.dataset.rid ? `#mine [data-rid="${r0.dataset.rid}"]` : '#mine'); }
    if (e.target.closest('.rat.trap') && !(MODE && MODE.kind === 'target')) { const b = (S.yourActions || []).find(x => x.type === 'bait'); return b ? startBait(b) : showTrapInfo(); }
    const rEl = e.target.closest('.rat');
    // Picking a kitchen: a tap anywhere on your stall picks it, rats and traps included.
    if (MODE && MODE.kind === 'target') {
      if (MODE.act.targets.includes(YOU)) return pickTarget(YOU);
      if (MODE.act.type === 'delivery') return banner(ownBlocked(), 2600);
    }
    if (!rEl) return;
    const r = p.rats.find(x => x.id === rEl.dataset.rid); if (!r) return;
    if (pick) { if (pick.includes(r.id)) finishMyRat(r.id); return; }
    showRat(r, YOU);
  };
}
function placesUsed(rats, traps = 0) {
  if (!S.kset) return rats.length + traps;
  const by = {}; for (const r of rats) if (r.col) by[r.col] = (by[r.col] || 0) + 1;
  let n = rats.length + traps; for (const c in by) n -= Math.floor(by[c] / 3);
  return n;
}
function cardActs(c) { return (S.yourActions || []).filter(a => a.id === c.id && !a.disabled); }
const feedActs = c => slim() && c.course != null ? (S.yourActions || []).filter(a => a.type === 'menufeed' && a.ing === c.course) : [];
const trapAct = () => slim() && (S.yourActions || []).find(a => a.type === 'paytrap');
function renderHand() {
  unpeek();
  const p = me(), box = $('hand');
  const hand = (p && p.hand) || [];
  if (!hand.length) { box.innerHTML = '<div class="empty">No cards in hand</div>'; return; }
  const mt = myTurn() && !MODE;
  box.innerHTML = hand.map(c => cardHTML(c, mt ? (cardActs(c).length || feedActs(c).length ? 'can' : 'no') : '')).join('');
  // Tap a card: remember the card under the press, because the hover lift can move cards between press and release
  // (then the browser sends the click to the hand itself and a per-card handler never fires).
  box.onpointerdown = e => { const c = e.target.closest('.card[data-cid]'); HAND_DOWN = c ? c.dataset.cid : null; };
  box.onclick = e => {
    const c = e.target.closest('.card[data-cid]'), cid = (c && c.dataset.cid) || HAND_DOWN; HAND_DOWN = null;
    const card = cid && ((me() || {}).hand || []).find(x => x.id === cid); if (!card) return;
    unpeek(); if (busy) return deferTap(`#hand [data-cid="${cid}"]`); openCard(card);
  };
  const W = box.clientWidth, cw = box.firstElementChild.offsetWidth, n = hand.length;
  const step = n > 1 ? Math.min(cw * 0.86, (W - cw - 36) / (n - 1)) : 0;
  const span = step * (n - 1);
  [...box.children].forEach((el, i) => {
    const off = i - (n - 1) / 2, rot = n > 1 ? off * Math.min(4, 16 / n) : 0;
    const x = -span / 2 + i * step - cw / 2, y = Math.abs(off) * Math.abs(off) * (n > 6 ? 0.9 : 2.2) + 4;
    el.style.transform = `translate(${x}px,${y}px) rotate(${rot}deg)`;
    el.style.zIndex = i + 1;

    if (HOVER) {
      const base = el.style.transform;
      el.onmouseenter = () => { el.style.transform = `translate(${x}px,${y - 22}px) rotate(0deg) scale(1.12)`; el.style.zIndex = 200; peek(cardHTML(hand[i], 'lg'), el); };
      if (!REDUCED) el.onmousemove = ev => { const r = el.getBoundingClientRect(), dx = (ev.clientX - r.left) / r.width - .5, dy = (ev.clientY - r.top) / r.height - .5;
        el.style.rotate = `${-dy} ${dx} 0 ${Math.round(Math.hypot(dx, dy) * 26)}deg`; el.style.setProperty('--gx', (dx + .5) * 100 + '%'); el.style.setProperty('--gy', (dy + .5) * 100 + '%'); el.classList.add('tilt'); };
      el.onmouseleave = () => { el.style.transform = base; el.style.zIndex = i + 1; el.style.rotate = ''; el.classList.remove('tilt'); unpeek(); };
    }
  });
}

// ---------- sound: made on the fly with Web Audio, no files ----------
const SFX = (() => {
  let ctx = null, on = true;
  try { on = localStorage.getItem('rk_sound') !== 'off'; } catch (e) {}
  const ac = () => { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  addEventListener('pointerdown', () => { if (on) ac(); }, { once: true });
  const env = (g, t, a, d, peak) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  function tone(type, f0, f1, dur, vol, at = 0) {
    const c = ac(); if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.008, dur, vol); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, hp, lp, at = 0) {
    const c = ac(); if (!c) return; const t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), g = c.createGain(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter();
    src.buffer = b; f1.type = 'highpass'; f1.frequency.value = hp; f2.type = 'lowpass'; f2.frequency.value = lp;
    env(g, t, 0.004, dur, vol); src.connect(f1).connect(f2).connect(g).connect(c.destination); src.start(t);
  }
  const fx = {
    flick: () => noise(0.07, 0.18, 1800, 9000),
    slide: () => noise(0.16, 0.08, 600, 3000),
    squeak: () => { tone('sine', 1700, 2600, 0.07, 0.07); tone('sine', 2300, 1500, 0.06, 0.05, 0.08); },
    whistle: () => { tone('square', 1250, 1250, 0.14, 0.035); tone('square', 950, 950, 0.22, 0.035, 0.16); },
    thud: () => { tone('sine', 140, 50, 0.22, 0.35); noise(0.08, 0.15, 200, 1500); },
    clink: () => { tone('triangle', 1568, 0, 0.35, 0.08); tone('sine', 2350, 0, 0.25, 0.04, 0.01); },
    sparkle: () => [0, 0.06, 0.12].forEach((a, i) => tone('triangle', [1318, 1568, 2093][i], 0, 0.25, 0.05, a)),
    snap: () => { noise(0.05, 0.4, 900, 7000); tone('square', 220, 90, 0.08, 0.08); },
    chime: () => { tone('sine', 880, 0, 0.35, 0.06); tone('sine', 1320, 0, 0.4, 0.04, 0.09); },
    flip: () => noise(0.12, 0.12, 1200, 6000),
    fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0, 0.32, 0.08, i * 0.13)),
    knock: () => { tone('sine', 90, 60, 0.3, 0.4); tone('sine', 70, 40, 0.4, 0.3, 0.18); },
    dice: () => { [0, 0.05, 0.11].forEach((t, i) => { noise(0.035, 0.22 - i * 0.05, 1400, 8000, t); tone('triangle', 900 + Math.random() * 500, 0, 0.04, 0.03, t); }); },
  };
  return {
    play(name) { if (!on || REDUCED_SOUND) return; try { fx[name] && fx[name](); } catch (e) {} },
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem('rk_sound', on ? 'on' : 'off'); } catch (e) {} if (on) { ac(); fx.chime(); } return on; },
  };
})();
const REDUCED_SOUND = false;
$('muteBtn').onclick = () => { SFX.toggle(); drawMute(); };
function drawMute() {
  const b = $('muteBtn'); if (!b) return;
  b.innerHTML = SFX.on
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="#f6e7c4" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#f6e7c4"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="#a8997e" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#a8997e"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  b.setAttribute('aria-pressed', SFX.on ? 'true' : 'false');
}
// a red INSPECTED-style stamp over a stall, a shake, and stars flying off
drawMute();
// the inspector's magnifying glass passes over a stall
async function sweep(r, D) {
  if (REDUCED) return;
  const g = document.createElement('div'); g.className = 'magnifier'; $('fx').appendChild(g);
  g.innerHTML = '<svg viewBox="0 0 64 64" width="56" height="56"><circle cx="26" cy="26" r="17" fill="rgba(200,230,255,.35)" stroke="#2a1d14" stroke-width="5"/><circle cx="20" cy="20" r="5" fill="#fff" opacity=".7"/><path d="M38 38 L58 58" stroke="#2a1d14" stroke-width="9" stroke-linecap="round"/><path d="M38 38 L58 58" stroke="#8a5a32" stroke-width="5" stroke-linecap="round"/></svg>';
  const y = r.top + r.height * .25, a = g.animate([
    { transform: `translate(${r.left - 20}px,${y + 10}px) rotate(-12deg)`, opacity: 0 },
    { transform: `translate(${r.left + r.width * .2}px,${y - 6}px) rotate(-4deg)`, opacity: 1, offset: .2 },
    { transform: `translate(${r.left + r.width * .55}px,${y + 12}px) rotate(6deg)`, offset: .6 },
    { transform: `translate(${r.left + r.width - 30}px,${y - 4}px) rotate(12deg)`, opacity: 1, offset: .9 },
    { transform: `translate(${r.left + r.width}px,${y}px) rotate(14deg)`, opacity: 0 }], { duration: D(650), easing: 'ease-in-out', fill: 'forwards' });
  await a.finished; g.remove();
}
// confetti for the winner
function confetti(n = 70) {
  if (REDUCED) return;
  const cols = ['#f0a43a', '#e0503c', '#6fb3d9', '#8fc46a', '#f3e0b5'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'confetti'; c.style.background = cols[i % cols.length]; $('fx').appendChild(c);
    const x0 = innerWidth / 2 + (Math.random() - .5) * 120, x1 = x0 + (Math.random() - .5) * innerWidth * .9, y1 = innerHeight * (.55 + Math.random() * .45);
    c.animate([{ transform: `translate(${x0}px,${innerHeight * .3}px) rotate(0)`, opacity: 1 }, { transform: `translate(${(x0 + x1) / 2}px,${innerHeight * .05 + Math.random() * 80}px) rotate(${Math.random() * 360}deg)`, offset: .3 },
      { transform: `translate(${x1}px,${y1}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1800 + Math.random() * 1200, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' }).finished.then(() => c.remove());
  }
}
function stampAt(r, text) {
  if (REDUCED) return;
  const s = document.createElement('div'); s.className = 'stamp'; s.textContent = text;
  document.body.appendChild(s);
  s.style.left = (r.left + r.width / 2 - s.offsetWidth / 2) + 'px'; s.style.top = (r.top + r.height / 2 - s.offsetHeight / 2) + 'px';
  setTimeout(() => s.remove(), 1400);
}
function quake() { if (REDUCED) return; const g = $('game'); g.classList.remove('quake'); void g.offsetWidth; g.classList.add('quake'); }
function starBurst(r, n) {
  if (REDUCED) return;
  for (let i = 0; i < Math.min(8, 3 * n); i++) {
    const s = document.createElement('div'); s.className = 'starpop'; s.textContent = '★';
    s.style.left = (r.left + r.width / 2) + 'px'; s.style.top = (r.top + r.height / 3) + 'px';
    const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 40;
    s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', (Math.sin(a) * d + 20) + 'px'); s.style.setProperty('--rot', (Math.random() * 360) + 'deg');
    document.body.appendChild(s); setTimeout(() => s.remove(), 1000);
  }
}

// ---------- hover to read (mouse only; phones keep tap-to-zoom) ----------
const HOVER = !!(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches);
let PEEK = null;
function peek(html, el) {
  if (!PEEK) { PEEK = document.createElement('div'); PEEK.className = 'peek'; document.body.appendChild(PEEK); }
  PEEK.innerHTML = html; PEEK.style.display = 'block';
  const r = el.getBoundingClientRect(), pw = PEEK.offsetWidth, ph = PEEK.offsetHeight, vw = innerWidth, vh = innerHeight, g = 12;
  let left = r.left + r.width / 2 - pw / 2, top = r.top - ph - g;                 // above (hand cards)
  if (top < 8) { top = r.top + r.height / 2 - ph / 2; left = r.right + g; if (left + pw > vw - 8) left = r.left - pw - g; }   // else beside
  PEEK.style.left = Math.max(8, Math.min(vw - pw - 8, left)) + 'px';
  PEEK.style.top = Math.max(8, Math.min(vh - ph - 8, top)) + 'px';
}
function unpeek() { if (PEEK) PEEK.style.display = 'none'; }
function ratById(id) { for (const p of (S && S.players) || []) for (const r of p.rats || []) if (r.id === id) return r; return null; }
if (HOVER) {
  document.addEventListener('mouseover', e => {
    if (e.target.closest('.hand, .peek, .sheet')) return;
    const rt = e.target.closest('.rat[data-rid]');
    if (rt) { const r = ratById(rt.dataset.rid); if (r) return peek(`<div class="ratinfo">${ratHTML(r, 'big')}<div>${ratText(r)}</div></div>`, rt); }
    const dy = e.target.closest('#dayTop .card');
    if (dy && S && S.market) { const m = S.market; return peek(`<div class="card s-day lg"><div class="bd">Market Day</div><div class="tt">${esc(m.name)}</div><div class="ar">${ART.days[m.event] || ''}</div><div class="tx">${DAY[m.event] || esc(m.desc)}</div></div>`, dy); }
    if (!e.target.closest('.hand')) unpeek();
  });
  document.addEventListener('mousedown', unpeek);
}
// ---------- Rat Trap and Lookout Rat ----------
const TRAPSVG = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><rect x="2" y="13" width="20" height="7" rx="1.5" fill="#8a6a43" stroke="#2b2622" stroke-width="1.2"/><path d="M5 13 V9 a7 4 0 0 1 14 0 V13" fill="none" stroke="#2b2622" stroke-width="1.8"/><circle cx="12" cy="16.5" r="1.6" fill="#f3d36b" stroke="#2b2622" stroke-width=".8"/></svg>';
function trapHTML(cls, bait) { return `<div class="rat trap ${cls || ''}${bait ? ' baited' : ''}" title="Rat Trap${bait ? ' baited with ' + (BREED[bait] || '') + ' Food' : ''}"><div class="rn">Rat Trap</div><div class="ti">${TRAPSVG}</div><div class="rs">${bait ? `${bait !== 'any' ? bsym(bait) : ''}${BREED[bait] || ''} Food bait` : 'takes a place'}</div></div>`; }
const trapsHTML = (p, cls) => { const b = p.trapBaits || []; let h = ''; for (let i = 0; i < (p.traps || 0); i++) h += trapHTML(cls, b[i]); return h; };
function showTrapInfo() { if (slim()) return showSheet('<h2>Rat Trap</h2><p>Not a rat. It takes one of your places. On your turn, get rid of it: send one of your rats back with it, or discard 1 card.</p>'); showSheet(`<h2>Rat Trap</h2><p>Not a rat: no weight, heat or breed. It takes one of your kitchen places.</p><p><b>On your turn</b> (free), bait it with one of your rats: the rat and the trap both go back into the rat deck.</p>${S.rules && S.rules.trapPay ? '<p><b>Or pay 1 Food</b> (free, on your turn): the trap goes back into the rat deck.</p>' : ''}${S.rules && S.rules.trapFood ? '<p><b>Or bait it with 1 Food</b> (free). The next rat of that Food\'s breed that a rival takes from the rat deck comes to your trap instead: you keep the rat, the trap goes, and that rival gets the Food. If two traps match, the one baited first gets it.</p>' : ''}`); }
function startBait(a) {
  const p = me(); if (!a || !p) return;
  MODE = { kind: 'myrat', act: a, eligible: p.rats.map(r => r.id), msg: slim() ? 'Send which rat back with the trap? Tap it.' : 'Bait the trap with which rat? Tap it: the rat and the trap go back into the rat deck.' }; render();
}
let LOOKED = false, PEEKSEEN = null;
function showPeek() {
  const p = me(); const k = p && p.peek; if (!k || !LOOKED) return;
  const key = JSON.stringify(k); if (key === PEEKSEEN) return; PEEKSEEN = key; LOOKED = false;
  let body;
  if (k.none) body = '<p>That deck is empty.</p>';
  else if (k.deck === 'rat') body = k.kind === 'trap' ? `<div class="ratgrid">${trapHTML('big')}</div><p><b>A Rat Trap is on top.</b> Taking a rat now springs it.</p>` : `<div class="ratgrid">${ratHTML({ id: '', kind: k.kind, name: k.name, w: k.w, heat: k.heat, col: k.col }, 'big')}</div><p>The next rat is a <b>${esc(k.name)}</b>.</p>`;
  else body = k.card ? `<div class="ratgrid">${cardHTML({ card: k.card, id: 'peek' }, 'lg')}</div><p>The next market card is <b>${esc(k.name)}</b>.</p>` : `<p>The next market card is <b>${esc(k.name)}</b>.</p>`;
  showSheet(`<h2>Lookout: ${k.deck === 'rat' ? 'rat deck' : 'market deck'}</h2>${body}<p class="small">Only you can see this.</p>`);
}
function freeActs() { return (S.yourActions || []).filter(a => !a.id); }
function renderBar() {
  const bar = $('bar');
  if (MODE) {
    bar.innerHTML = `<div class="msg"><b>${esc(MODE.msg)}</b></div><div class="btns"><button class="btn" id="mCancel">Cancel</button></div>`;
    $('mCancel').onclick = () => { MODE = null; render(); };
    return;
  }
  if (S.over) { bar.innerHTML = '<div class="msg">Game over.</div>'; return; }
  if (S.roulette) {
    bar.innerHTML = `<div class="msg"><b>Russian Roulette:</b> waiting for ${S.roulette.waiting.map(id => id === YOU ? "you" : esc(nameOf(id))).join(', ')} to put a card in.</div>`;
    return;
  }
  if (!myTurn()) {
    const a = P(S.active);
    bar.innerHTML = `<div class="msg">${a ? `<b>${esc(a.name)}</b> is playing.` : ''} ${slim() ? 'Wok Block plays for you automatically.' : 'Grease the Palm and Wok Block play for you automatically.'}</div>
      ${S.awaitingStep ? '<div class="btns"><button class="btn primary" id="bStep">Next player</button></div>' : ''}`;
    if ($('bStep')) $('bStep').onclick = () => socket.emit('stepBot');
    return;
  }
  const acts = freeActs(), u = (S.youActed && S.youActed.v5) || {};
  const by = t => acts.find(a => a.type === t && !a.disabled);
  const fire = by('fire'), feeds = acts.filter(a => a.type === 'feed');
  const msg = [];
  const k2 = acts.filter(a => a.type === 'keep2');
  if (k2.length) {
    bar.innerHTML = `<div class="msg"><b>Hairless triple:</b> keep 2 of these 3 market cards. Tap the one to put on the bottom of the deck.</div><div class="k2">${k2.map(a => `<div class="k2c">${cardHTML({ id: a.id, card: a.card })}<button class="btn" data-k="${esc(a.id)}">Put back</button></div>`).join('')}</div>`;
    bar.querySelectorAll('[data-k]').forEach(b => b.onclick = () => send(k2.find(a => a.id === b.dataset.k)));
    return;
  }
  if (slim()) return slimBar(bar, acts, by, u, fire);
  if (fire) msg.push('<span class="warn">Your inspection is ready. Fire it this turn or it expires.</span>');
  if (S.rules && S.rules.simple) msg.push(u.drew ? '<b>Now play:</b> tap any lit card, cook or feed if you can, then end your turn.' : S.rules.oneDish && acts.some(a => a.type === 'pickrec') ? '<b>Your turn.</b> Pick your next recipe.' : S.rules.oneDish && by('commit') ? '<b>Your turn.</b> First put Food on your recipe: once you take Food or a rat, it waits until next turn.' : '<b>Your turn.</b> Take 1 Food or take a rat. Then play cards.');
  else if (u.drew) msg.push('Done for this turn. Fire or feed if you can, then end your turn.');
  else if (u.total) msg.push(`You've played ${u.total} card${u.total > 1 ? 's' : ''}. Play more, or end your turn.${S.kround ? ' Each rival kitchen can be attacked once a round.' : ''}`);
  else msg.push(S.rules && S.rules.noHeal ? (S.rules.market ? '<b>Your turn.</b> Tap a lit card to play it, or take a rat, or go to market (a card and 1 Food).' : '<b>Your turn.</b> Tap a lit card to play it, or take a rat, draw a card, or take Food.') : '<b>Your turn.</b> Tap a lit card to play it, or take a rat, draw a card, or take Food. Healing (1 Food = 1 star) counts as playing cards.');
  const hungry = (me().rats || []).filter(r => r.hungry);
  if (hungry.length && !acts.some(a => a.type === 'feedmega')) msg.push(`<span class="warn">Your Mega Fat Rat${hungry.length > 1 ? 's are' : ' is'} hungry and you have no Food: ${hungry.length > 1 ? 'they go' : 'it goes'} back into the rat deck when you end your turn.</span>`);
  else if (hungry.length) msg.push(`<span class="warn">Feed your Mega Fat Rat${hungry.length > 1 ? 's' : ''} 1 Food each, or ${hungry.length > 1 ? 'they go' : 'it goes'} back into the rat deck when you end your turn.</span>`);
  const btn = (id, label, cls = '') => `<button class="btn ${cls}" id="${id}">${label}</button>`;
  let h = '';
  if (fire) h += btn('bFire', 'Fire inspection', 'primary');
  if (by('v5rat')) h += btn('bRat', 'Take a rat');
  const swaps = acts.filter(a => a.type === 'beltswap'), mkts = acts.filter(a => a.type === 'v5card'), cooks = acts.filter(a => a.type === 'cook'), places = acts.filter(a => a.type === 'place');
  places.forEach((a, i) => { h += btn('bPlace' + i, a.row >= 0 ? `Dish ${a.row + 1}: add ${esc(a.label.split(' ')[1])}` : `New dish: ${esc(a.label.split('with ')[1] || '')}`, ''); });
  const recs = acts.filter(a => a.type === 'pickrec'), com = by('commit');
  if (recs.length) h += btn('bRec', 'Pick a recipe', 'primary');
  if (com) h += btn('bCommit', esc(com.label), 'primary');
  cooks.forEach((a, i) => { h += btn('bCook' + i, 'Cook ' + esc((a.recipe === 'claim' ? ((me().dish || {}).recipe || []) : S.recipes && S.recipes[a.recipe] || []).join(' + ')) + ' → 🥄', 'primary'); });
  if (mkts.length > 1) mkts.forEach((a, i) => { h += btn('bCard' + i, (S.rules && S.rules.noCard ? 'Take ' : 'Market: card + ') + (a.food >= 0 ? esc((S.foodRow || [])[a.food] || 'Food') : 'top Food') + (S.foodQueue ? (S.rules.belt ? '' : queueNote(a.food)) : '')); });
  else if (mkts.length && S.rules && S.rules.belt) h += btn('bCard0', 'Take ' + esc((S.foodRow || [])[0] || 'Food'));
  else if (by('v5card')) h += btn('bCard', S.rules && S.rules.market ? 'Go to market: card + Food' : 'Draw a card');
  if (swaps.length) h += btn('bSwap', 'Swap on the belt', 'quiet');
  if (by('sweep')) h += btn('bSweep', (S.foodRow || []).length > 2 ? 'Swap all the Food for new ones' : 'Swap both Food for new ones', 'quiet');
  if (by('v5food')) h += btn('bFood', 'Take Food');
  if (by('food_heal')) h += btn('bHeal', S.rules && S.rules.noHeal ? 'Dumbo triple: 1 Food → 1 ★' : 'Heal: 1 Food → 1 ★');
  if (feeds.length) h += btn('bFeed', 'Feed a rat');
  if (by('breed')) h += btn('bBreed', `Breeder: ${(by('breed').label.match(/pay (\d+)/) || [0, 2])[1]} Food → rat`);
  if (acts.some(a => a.type === 'feedmega')) h += btn('bMega', 'Feed Mega Fat: 1 Food', 'primary');
  if (by('bait')) h += btn('bBait', 'Bait the trap');
  if (acts.some(a => a.type === 'baitfood')) h += btn('bBaitFood', 'Bait the trap with Food');
  if (acts.some(a => a.type === 'paytrap')) h += btn('bPayTrap', 'Pay 1 Food: trap goes');
  if (by('pouch')) h += btn('bPouch', 'Pouch a rat');
  if (acts.some(a => a.type === 'lookout')) h += btn('bLook', 'Lookout: peek');
  if (by('end')) h += btn('bEnd', 'End turn', fire || u.total || (u.drew && !(S.rules && S.rules.simple)) ? '' : 'quiet');
  bar.innerHTML = `<div class="msg">${msg.join(' ')}</div><div class="btns">${h}</div>`;
  const on = (id, f) => { if ($(id)) $(id).onclick = ev => busy ? deferTap('#' + id) : f(ev); };
  on('bFire', () => choose(fire));
  on('bRat', () => send(by('v5rat'))); on('bCard', () => send(by('v5card'))); on('bFood', () => send(by('v5food'))); on('bHeal', () => send(by('food_heal')));
  on('bEnd', () => send(by('end'))); on('bSweep', () => send(by('sweep')));
  mkts.forEach((a, i) => on('bCard' + i, () => S.foodQueue && a.food > 0 ? payQueue(a) : send(a, null, null, { food: a.food }))); cooks.forEach((a, i) => on('bCook' + i, () => send(a, null, null, { recipe: a.recipe }))); places.forEach((a, i) => on('bPlace' + i, () => send(a, null, null, { food: a.food, row: a.row })));
  on('bSwap', () => beltSwap(swaps));
  on('bRec', () => { const have = me().pantry || []; showSheet(`<h2>Pick your recipe</h2><p>You cook one at a time. Food in your pantry is bold.</p><div class="menu">${recs.map((a, i) => { const l = have.slice(); return `<button class="btn" data-r="${i}">${S.recipes[a.recipe].map(x => { const k = l.indexOf(x); if (k < 0) return esc(x); l.splice(k, 1); return `<b>${esc(x)} ✓</b>`; }).join(' + ')}</button>`; }).join('')}</div>`, sh => sh.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const a = recs[+b.dataset.r]; send(a, null, null, { recipe: a.recipe }); })); }); on('bCommit', () => send(com));
  on('bBreed', () => send(by('breed')));
  on('bBait', () => startBait(by('bait')));
  on('bMega', () => {
    const fm = acts.filter(a => a.type === 'feedmega');
    if (fm.length === 1) return send(fm[0], null, fm[0].ratId);
    MODE = { kind: 'myrat', act: { type: 'feedmega' }, feeds: fm, eligible: fm.map(f => f.ratId), msg: 'Feed which Mega Fat Rat? Tap it (1 Food).' }; render();
  });
  on('bPayTrap', () => send(by('paytrap')));
  on('bBaitFood', () => {
    const bf = acts.filter(a => a.type === 'baitfood');
    showSheet(`<h2>Bait the Rat Trap with Food</h2><p>The next rat of that breed that a rival takes from the rat deck comes to your trap instead. You keep the rat, the trap goes, and the rival gets the Food.</p><div class="menu">${bf.map(a => `<button class="btn" data-c="${a.col}">${bsym(a.col)}${BREED[a.col] || a.col} Food</button>`).join('')}</div>`, sh => {
      sh.querySelectorAll('[data-c]').forEach(b => b.onclick = () => send(bf.find(a => a.col === b.dataset.c), null, null, { col: b.dataset.c }));
    });
  });
  on('bPouch', () => { const a = by('pouch'), p = me(); MODE = { kind: 'myrat', act: a, eligible: p.rats.filter(r => r.id !== a.mamaId && r.w === 1 && r.prop !== 'pouch' && r.kind !== 'hog').map(r => r.id), msg: 'Which weight-1 rat goes in the pouch? It stops taking a place, and its heat stops counting.' }; render(); });
  on('bLook', () => showSheet(`<h2>Lookout Rat</h2><p>Look at the top card of one deck. Only you see it.</p><div class="menu"><button class="btn" data-d="market">Top market card</button><button class="btn" data-d="rat">Top of the rat deck</button></div>`, sh => sh.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { LOOKED = true; send({ type: 'lookout' }, null, null, { deck: b.dataset.d }); })));
  on('bFeed', () => {
    if (feeds.length === 1) return send(feeds[0], null, feeds[0].ratId);
    MODE = { kind: 'myrat', act: { type: 'feed' }, feeds, eligible: feeds.map(f => f.ratId), msg: 'Feed which rat? Tap it (1 Food).' }; render();
  });
}

// ---------- the slim game's bar ----------
const ratBtns = (as, id, p, btn) => as.map((a, i) => { const r = p.rats.find(x => x.id === a.ratId) || {}; return btn(id + i, `${esc((r.name || '').replace(/ Rat$/, ''))}${r.col && BREED[r.col] ? ', ' + BREED[r.col] : ''}${r.menu && r.menu.length ? ' (' + r.menu.join(', ') + ')' : ' (hungry)'}`); }).join('');
function slimBar(bar, acts, by, u, fire) {
  const p = me(), btn = (id, label, cls = '') => `<button class="btn ${cls}" id="${id}">${label}</button>`;
  const on = (id, f) => { if ($(id)) $(id).onclick = ev => busy ? deferTap('#' + id) : f(ev); };
  const cl = acts.filter(a => a.type === 'claim'), gu = acts.filter(a => a.type === 'giveup');
  if (cl.length && cl[0].ratId) {
    bar.innerHTML = `<div class="msg"><b>You're Rat King: take a Golden Spoon.</b> Two rats tie as your heaviest. Which one leaves, with its Food?</div><div class="btns">${ratBtns(cl, 'cl', p, btn)}</div>`;
    cl.forEach((a, i) => on('cl' + i, () => send(a, null, a.ratId, { pick: 'crown' }))); return;
  }
  if (cl.length) {
    bar.innerHTML = `<div class="msg"><b>You have both. Take one Golden Spoon:</b> serve the menu (those 3 Food go, your rats stay), or be Rat King (your heaviest rat leaves with its Food).</div><div class="btns">${btn('cMenu', 'Serve the menu 🥄', 'primary')}${btn('cCrown', 'Rat King 🥄', 'primary')}</div>`;
    on('cMenu', () => send(cl.find(a => a.pick === 'menu'), null, null, { pick: 'menu' })); on('cCrown', () => send(cl.find(a => a.pick === 'crown'), null, null, { pick: 'crown' })); return;
  }
  if (gu.length) {
    bar.innerHTML = `<div class="msg"><b>The inspector takes one of these rats.</b> Which one do you give up?</div><div class="btns">${ratBtns(gu, 'gu', p, btn)}</div>`;
    gu.forEach((a, i) => on('gu' + i, () => send(a, null, a.ratId))); return;
  }
  const hungry = p.rats.some(r => r.menu && r.menu.length < r.cap), msg = [];
  if (fire) msg.push('<span class="warn">Your inspector is ready. Send him this turn or lose him.</span>');
  if (!u.drew) msg.push('<b>Your turn.</b> Take 1 more card or bring in 1 rat.');
  else msg.push(`<b>Now play:</b> tap a lit card to play it${hungry && p.feedsLeft ? ` or feed it to a rat (${p.feedsLeft} left)` : ''}. Then end your turn.`);
  let h = '';
  if (fire) h += btn('bFire', 'Send the inspector', 'primary');
  if (by('v5rat')) h += btn('bRat', 'Bring in a rat', u.drew ? '' : 'primary');
  if (by('v5card')) h += btn('bCard', 'Draw a card', u.drew ? '' : 'primary');
  if (by('breed')) h += btn('bBreed', 'Breeder: bring in a rat too');
  if (by('bait')) h += btn('bBait', 'Rat Trap: send a rat back with it');
  if (by('paytrap')) h += btn('bPayTrap', 'Rat Trap: discard 1 card');
  if (by('pouch')) h += btn('bPouch', 'Pouch a rat');
  if (acts.some(a => a.type === 'lookout')) h += btn('bLook', 'Lookout: peek');
  if (by('end') && (u.drew || !(by('v5rat') || by('v5card')))) h += btn('bEnd', 'End turn');   // first take a card or a rat
  bar.innerHTML = `<div class="msg">${msg.join(' ')}</div><div class="btns">${h}</div>`;
  on('bFire', () => choose(fire)); on('bRat', () => send(by('v5rat'))); on('bCard', () => send(by('v5card'))); on('bBreed', () => send(by('breed'))); on('bEnd', () => send(by('end')));
  on('bBait', () => startBait(by('bait')));
  on('bPayTrap', () => { const a = by('paytrap'); showSheet(`<h2>Get rid of the Rat Trap</h2><p>Which card do you throw away?</p><div class="menu two">${(p.hand || []).filter(c => c.course != null).map(c => `<button class="btn" data-c="${esc(c.id)}">${esc(S.menu.text[c.card].t)}</button>`).join('')}</div>`, sh => sh.querySelectorAll('[data-c]').forEach(b => b.onclick = () => send(a, null, null, { cardId: b.dataset.c }))); });
  on('bPouch', () => { const a = by('pouch'); MODE = { kind: 'myrat', act: a, eligible: p.rats.filter(r => r.id !== a.mamaId && r.w === 1 && r.kind !== 'pouch' && r.kind !== 'hog').map(r => r.id), msg: 'Which weight-1 rat goes in the pouch? It stops taking a place, and its heat stops counting.' }; render(); });
  on('bLook', () => showSheet(`<h2>Lookout Rat</h2><p>Look at the top card of one deck. Only you see it.</p><div class="menu"><button class="btn" data-d="market">Top market card</button><button class="btn" data-d="rat">Top of the rat deck</button></div>`, sh => sh.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { LOOKED = true; send({ type: 'lookout' }, null, null, { deck: b.dataset.d }); })));
}
// feed a card to one of your rats
function startFeed(c) {
  const fs = feedActs(c); if (!fs.length) return;
  if (fs.length === 1) return send(fs[0], null, fs[0].ratId, { ing: c.course, cardId: c.id });
  MODE = { kind: 'myrat', act: { type: 'menufeed' }, feeds: fs, extra: { ing: c.course, cardId: c.id }, eligible: fs.map(f => f.ratId), msg: `Feed the ${cname(c.course)} to which rat? Tap it.` }; render();
}
// the rat a rival's rat eats from, and the rat the inspector takes
function pickBite(a, pid, rid) {
  const k = P(pid), xs = k.rats.filter(r => (r.menu || []).length); if (xs.length < 2) return send(a, pid, rid, xs.length ? { foodId: xs[0].id } : {});
  showSheet(`<h2>${esc(k.name)}'s kitchen</h2><p class="pickhint">Your rat arrives hungry. Which rat's Food does it eat?</p><div class="ratgrid">${xs.map(r => ratHTML(r, 'big pick')).join('')}</div>`, sh => sh.querySelectorAll('.rat.pick').forEach(e => e.onclick = () => send(a, pid, rid, { foodId: e.dataset.rid })));
}
function pickTaken(a, pid) {
  const k = P(pid), cols = ((me().armed || {}).cols) || [], xs = k.rats.filter(r => cols.includes(r.col)), n = xs.reduce((s, r) => s + r.heat, 0);
  if (xs.length < 2) return send(a, pid, null, xs.length ? { takeId: xs[0].id } : {});
  showSheet(`<h2>Inspect ${esc(k.name)}</h2><p class="pickhint">They lose ${n} star${n === 1 ? '' : 's'}. Which rat does the inspector take away?</p><div class="ratgrid">${xs.map(r => ratHTML(r, 'big pick')).join('')}</div>`, sh => sh.querySelectorAll('.rat.pick').forEach(e => e.onclick = () => send(a, pid, null, { takeId: e.dataset.rid })));
}

// ---------- the Food queue ----------
const foodLine = () => (S.foodRow || []).map((f, i) => esc(f) + (((S.foodOn || [])[i] || []).length ? ` +${S.foodOn[i].length}` : '')).join(S.foodQueue ? ' › ' : ', ') || '–';
const queueNote = i => { const n = ((S.foodOn || [])[i] || []).length; return `${n ? ` +${n} card${n > 1 ? 's' : ''}` : ''}${i ? ` · leave ${i}` : ''}`; };
// The belt: swap 1 Food from your pantry for any Food on it (once, before you take the one at the end)
function beltSwap(swaps) {
  const p = me(), pan = p.pantry || []; if (!pan.length) return;
  showSheet(`<h2>Swap on the belt</h2><p>${pan.length > 1 ? 'Which Food do you put down?' : `You put down your ${esc(pan[0])}. Which Food do you want?`}</p>${pan.length > 1 ? `<div class="menu two" id="bsGive">${pan.map((f, i) => `<button class="btn" data-g="${i}" aria-pressed="false">${esc(f)}</button>`).join('')}</div><p>Which Food do you want?</p>` : ''}<div class="menu two">${swaps.map((a, i) => `<button class="btn" data-w="${i}"${pan.length > 1 ? ' disabled' : ''}>${esc(S.foodRow[a.food])}</button>`).join('')}</div>`, sh => {
    let g = pan.length > 1 ? null : 0;
    sh.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { g = +b.dataset.g; sh.querySelectorAll('[data-g]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); sh.querySelectorAll('[data-w]').forEach(x => { x.disabled = false; }); });
    sh.querySelectorAll('[data-w]').forEach(b => b.onclick = () => g != null && send(swaps[+b.dataset.w], null, null, { food: swaps[+b.dataset.w].food, pay: [p.pantryIds[g]] }));
  });
}
// Which Food in a rival's pantry a thief takes, or a rat you send eats
const RAIDERS = { klepto: 1, hotratato: 1, play_ratato: 1, delivery: 1 };
function pickFood(a, pid, rid) {
  const k = P(pid), pan = k.pantry || [], kl = a.type === 'klepto';
  if (!(S.rules && S.rules.pantry) || pid === YOU || !RAIDERS[a.type] || (!kl && !S.rules.ratEat) || !pan.length) return send(a, pid, rid);
  if (pan.length === 1 && !(kl && k.handCount)) return send(a, pid, rid, { foodId: k.pantryIds[0] });
  showSheet(`<h2>${esc(k.name)}'s pantry</h2><p>${kl ? 'What do you take?' : S.rules.ratEat === 'take' ? 'Which Food does the rat send back to you?' : 'Which Food does the rat eat?'}</p><div class="menu two">${pan.map((f, i) => `<button class="btn" data-f="${esc(k.pantryIds[i])}">${esc(f)}</button>`).join('')}${kl && k.handCount ? '<button class="btn quiet" data-f="hand">A random card from their hand</button>' : ''}</div>`, sh => sh.querySelectorAll('[data-f]').forEach(b => b.onclick = () => send(a, pid, rid, { foodId: b.dataset.f })));
}
// Skipping along the queue: choose which cards to leave, one on each Food you skip
function payQueue(a) {
  const n = a.food, hand = me().hand || [], pick = new Set();
  if (hand.length <= n) return send(a, null, null, { food: n, pay: hand.map(c => c.id) });
  const name = c => String(c.name || c.card || 'Card').replace(/^Food: /, '');
  showSheet(`<h2>Take ${esc(S.foodRow[n])}</h2><p>${n > 1 ? `Leave ${n} cards from your hand, face up, one on each Food you skip.` : 'Tap the card to leave, face up, on the Food you skip.'} Whoever takes that Food gets the card.</p><div class="menu two">${hand.map(c => `<button class="btn" data-c="${esc(c.id)}" aria-pressed="false">${esc(name(c))}</button>`).join('')}</div>${n > 1 ? `<button class="btn primary wide" id="qGo" disabled>Take ${esc(S.foodRow[n])} for these ${n} cards</button>` : ''}`, sh => {
    const go = sh.querySelector('#qGo');
    if (!go) { sh.querySelectorAll('[data-c]').forEach(b => b.onclick = () => send(a, null, null, { food: n, pay: [b.dataset.c] })); return; }   // leaving one card: tap it
    sh.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const id = b.dataset.c; if (pick.has(id)) pick.delete(id); else if (pick.size < n) pick.add(id); b.classList.toggle('on', pick.has(id)); b.setAttribute('aria-pressed', pick.has(id)); go.disabled = pick.size !== n; });
    go.onclick = () => send(a, null, null, { food: n, pay: [...pick] });
  });
}
// ---------- playing a card ----------
function send(a, target, ratId, extra) {
  if (!a) return;
  // Still animating: don't drop the tap. Hurry the animations and send it once the table has caught up.
  if (busy) { PENDING = { a, target, ratId, extra }; RUSH = true; MODE = null; closeOverlay(); return; }
  MODE = null; closeOverlay(); if (!busy) render();
  socket.emit('act', Object.assign({ type: a.type, id: a.id, target: target || null, ratId: ratId || null }, extra || {}));
}
const SLIMVERB = { sched1: 'Call the inspector for next turn', hotratato: 'Throw one of your rats at a rival', chilli: 'Put it on a rival\'s rat', territorial: 'Put it on a rival\'s kitchen', poach: 'Steal a rat', cat: 'Put it on one of your rats', boardup: 'Board up your kitchen', eat_lastresort: 'Eat a rat for stars', klepto: 'Take a card from a rival', delivery: 'Deliver a rat' };
const VERB = { fire: 'Send the inspector', mole: 'Inspect a rival', sched1: 'Arm the inspection', sched2: 'Arm the inspection', poach: 'Poach a rat', fight: 'Start a Scrap Fight', klepto: 'Steal from a rival',
  hotratato: 'Dump one of your rats on a rival', play_ratato: 'Throw it into a rival kitchen', muzzle: 'Muzzle a rival rat', pill: 'Give a rival rat a Diet Pill', disease: 'Infect a rival rat', stink: 'Stink-bomb a rival rat', eartag: 'Ear-tag a rival rat',
  chilli: 'Plant it on a rival rat', territorial: 'Place it on a rival kitchen', inherit: 'Place it on a rival', boardup: 'Board up your kitchen', eat_lastresort: 'Trade a rat for stars (1 per weight)',
  cat: 'Shield one of your rats', backdoor: 'Swap one of your rats', deepclean: 'Clean your kitchen', delivery: 'Deliver a rat to a kitchen' };
function openCard(c) {
  const acts = myTurn() ? cardActs(c) : [], feeds = myTurn() ? feedActs(c) : [];
  let foot = '';
  if (feeds.length) foot = (acts.length ? acts.map((a, i) => `<button class="btn primary" data-i="${i}">${esc(SLIMVERB[a.type] || VERB[a.type] || a.label)}</button>`).join('') : '') + `<button class="btn feed c${c.course}" data-feed="1">${courseIcon(c.course)}Feed it to a rat</button>` + (acts.length ? '' : `<p class="why">${esc(whyNot(c))}</p>`);
  else if (acts.length) foot = acts.map((a, i) => `<button class="btn primary" data-i="${i}">${esc((slim() && SLIMVERB[a.type]) || VERB[a.type] || a.label)}</button>`).join('');
  else foot = `<p class="why">${esc(whyNot(c))}</p>`;
  showOverlay(`<div class="zoom">${cardHTML(c, 'lg')}<div class="acts">${foot}<button class="btn" data-x="1">Close</button></div></div>`, ov => {
    ov.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { closeOverlay(); choose(acts[+b.dataset.i]); });
    ov.querySelectorAll('[data-feed]').forEach(b => b.onclick = () => { closeOverlay(); startFeed(c); });
  });
}
function whyNot(c) {
  const k = c.card, u = (S.youActed && S.youActed.v5) || {};
  if (slim()) {
    if (k === 'wok') return 'It plays for you automatically when a rival aims a card or an inspection at you.';
    if (!myTurn()) return 'You can play or feed this on your turn.';
    if (!u.drew) return 'First take 1 more card or bring in 1 rat. Then you can play cards.';
    const w = { poach: 'No rival has a weight-1 or weight-0 rat you can steal, or you have no room.', cat: 'You have no rat without a Cat.', lastresort: 'You need a rat to eat.', sched1: 'You already have an inspector waiting.', delivery: 'No kitchen can take a rat right now.', hotratato: 'You need a rat to throw, and a rival with room you haven\'t hit this turn.' };
    return w[k] || 'No rival to play it on: you can hit each rival once a turn, and Board Up keeps cards out.';
  }
  if (k === 'grease' || k === 'wok') return 'A reaction: it plays for you automatically when a rival attacks you.';
  if (k === 'food') return S.recipes ? 'Food is for cooking a recipe (a Cook button shows when you hold what it asks for), feeding a rat or sending a Rat Trap away.' : 'Spend Food by feeding a rat: use Feed a rat on your turn.';
  if (!myTurn()) return 'You can play this on your turn.';
  if (S.rules && S.rules.simple) { if (!u.drew) return 'Take 1 Food or a rat first. Then you can play cards.'; }
  else if (u.drew) return 'You took a rat, Food or a card this turn, so no cards can be played.';
  if (/^wd_/.test(k)) return 'This fires when drawn.';
  const m = { poach: 'No rival has a weight-1 rat you can poach, or you already attacked those kitchens this turn.', cat: 'None of your rats can take a Cat.', lastresort: 'You need a rat to eat.',
    backdoor: 'You need a rat, and no Territorial on your kitchen.', sched1: 'You already have an inspection armed, or it\'s Inspector\'s Day Off.', sched2: 'You already have an inspection armed, or it\'s Inspector\'s Day Off.',
    deepclean: 'Nothing on your rats or kitchen to clean.', delivery: 'No kitchen can take a rat right now.', hotratato: 'You need a rat to dump, and a rival kitchen you have not attacked this turn.' };
  return m[k] || 'No legal target right now: each rival kitchen can be attacked once a round, and Board Up blocks attacks.';
}
const THEIR = { pill: 1, poach: 1, chilli: 1, muzzle: 1, disease: 1, stink: 1, eartag: 1 };
const MYRAT_AFTER = { fight: 'Send which rat to fight? Longer Teeth wins.', hotratato: 'Throw which of your rats? Any Food under it goes with it.' };
function choose(a) {
  if (!a) return;
  if (a.type === 'cat' || a.type === 'eat_lastresort' || a.type === 'backdoor') {
    const mine = (me() || {}).rats || [];
    const el = mine.filter(r => a.type !== 'cat' || (!r.shielded && r.kind !== 'alpha')).map(r => r.id);
    MODE = { kind: 'myrat', act: a, eligible: el, msg: a.type === 'cat' ? (slim() ? 'Put the Cat on which rat? Tap it.' : 'Shield which rat? Tap it.') : a.type === 'backdoor' ? 'Swap which rat? Tap it; the top rat of the rat deck comes in.' : 'Which rat? You regain 1 star per point of its weight.' };
    return render();
  }
  if (a.needsTarget) {
    const msg = { fire: slim() ? 'Send the inspector to which rival? Tap a lit stall.' : 'Fire at which kitchen? Tap a lit stall.', delivery: a.targets.includes(YOU) ? 'Deliver to which kitchen? Tap a lit stall, or your own kitchen.' : 'Deliver to which rival kitchen? Tap a lit stall. ' + ownBlocked() }[a.type] || `${title(cardKeyOf(a))}: tap a lit rival stall.`;
    MODE = { kind: 'target', act: a, msg }; return render();
  }
  send(a);
}
function ownBlocked() {
  const p = me() || {}, u = S.youActed || {};
  if (S.rules && S.rules.ownOnce && u.ownDone) return "Not your own kitchen: you've already played a card on it this turn.";
  if (p.territorial > 0) return "Not your own kitchen: it's Territorial.";
  return 'Not your own kitchen: it has no room.';
}
function cardKeyOf(a) { const c = ((me() || {}).hand || []).find(x => x.id === a.id); return c ? c.card : a.type; }
function pickTarget(pid) {
  const a = MODE.act; MODE = null;
  if (THEIR[a.type]) return pickTheirRat(a, pid);
  if (MYRAT_AFTER[a.type]) {
    const mine = (me() || {}).rats || [];
    MODE = { kind: 'myrat', act: a, target: pid, eligible: mine.map(r => r.id), msg: MYRAT_AFTER[a.type] }; return render();
  }
  if (a.type === 'fire' && slim()) return pickTaken(a, pid);
  if (slim() && a.type === 'delivery' && pid !== YOU) return pickBite(a, pid, null);
  if (a.type === 'fire' && a.pickOneCol) return pickColour(a, pid);
  pickFood(a, pid, null);
}
function finishMyRat(rid) {
  const m = MODE; MODE = null;
  if (m.act.type === 'menufeed') return send(m.feeds.find(x => x.ratId === rid), null, rid, m.extra);
  if (slim() && m.act.type === 'hotratato') return pickBite(m.act, m.target, rid);
  if (m.act.type === 'feed' || m.act.type === 'feedmega') { const f = m.feeds.find(x => x.ratId === rid); return send(f, null, rid); }
  if (m.target) return pickFood(m.act, m.target, rid);
  send(m.act, null, rid);
}
function eligibleTheirs(a, k) {
  let rats = (k && k.rats) || [];
  const f = { chilli: r => r.prop !== 'no_explode' && r.prop !== 'no_move' && !r.chilli, poach: r => r.prop !== 'no_steal' && r.prop !== 'no_move' && r.w <= 1,
    pill: r => r.prop !== 'no_explode' && r.w > 1 && r.pilled == null,
    muzzle: r => r.prop && r.prop !== 'no_explode' && !r.muzzled, disease: r => r.prop !== 'no_explode' && !r.diseased,
    stink: r => r.prop !== 'no_explode' && !r.stink, eartag: r => r.prop !== 'no_explode' && r.prop !== 'no_move' && !r.tagged }[a.type];
  if (f) rats = rats.filter(f);
  // Rex triple: those rats can't be stolen or nerfed, so they can't be picked
  return f ? rats.filter(r => !r.guarded) : rats;
}
function pickTheirRat(a, pid) {
  const k = P(pid), el = eligibleTheirs(a, k);
  if (!el.length) { render(); return; }
  if (el.length === 1) return send(a, pid, el[0].id);
  showSheet(`<h2>${esc(k.name)}'s kitchen</h2><p class="pickhint">${esc(title(cardKeyOf(a)))}: tap a lit rat.</p>
    <div class="ratgrid">${k.rats.map(r => ratHTML(r, 'big ' + (el.some(x => x.id === r.id) ? 'pick' : 'dim'))).join('')}</div>`, sh => {
    sh.querySelectorAll('.rat.pick').forEach(e => e.onclick = () => send(a, pid, e.dataset.rid));
  });
}
function pickColour(a, pid) {
  const k = P(pid);
  showSheet(`<h2>Inspect ${esc(k.name)}</h2><p class="pickhint">Pick one breed. They lose stars equal to its heat.</p><div class="menu">${a.pickOneCol.map(c => {
    const n = k.rats.filter(r => r.col === c).reduce((s, r) => s + r.heat, 0);
    return `<button class="btn" data-c="${c}">${BREED[c]}: −${n} star${n === 1 ? '' : 's'}</button>`; }).join('')}</div>`, sh => {
    sh.querySelectorAll('[data-c]').forEach(b => b.onclick = () => send(a, pid, null, { cols: [b.dataset.c] }));
  });
}
function onSeat(pid) {
  if (MODE && MODE.kind === 'target') { if (MODE.act.targets.includes(pid)) pickTarget(pid); return; }
  showKitchen(pid);
}

// ---------- sheets ----------
function showOverlay(html, wire) {
  const ov = $('overlay'); ov.innerHTML = html; ov.hidden = false;
  ov.onclick = e => { if (e.target === ov || e.target.dataset.x) closeOverlay(); };
  if (wire) wire(ov);
}
function closeOverlay() { const ov = $('overlay'); ov.hidden = true; ov.innerHTML = ''; }
function showSheet(html, wire) {
  showOverlay(`<div class="sheet" role="dialog">${html}<button class="btn small close" data-x="1">Close</button></div>`, ov => wire && wire(ov.firstElementChild));
}
function showKitchen(pid) {
  const p = P(pid); if (!p) return;
  const fl = (p.kitchenCards || []).map(k => `<p>${esc(k.name)}${k.by ? ` <span class="small">(${esc(k.by)})</span>` : ''}</p>`).join('');
  showSheet(`${awning(colOf(pid))}<h2>${esc(p.name)}${p.bot ? ' <span class="small">bot</span>' : ''}</h2>
    <p>${p.stars} of ${p.maxStars || S.maxStars} stars · weight ${p.weight}/${S.threshold} · heat ${p.heat} · ${p.handCount} cards in hand${S.kcap ? ` · ${placesUsed(p.rats, p.traps || 0)}/${S.kcap} places` : ''}</p>${p.traps ? `<p><b>${p.traps} Rat Trap${p.traps > 1 ? 's' : ''}</b> taking ${p.traps > 1 ? 'places' : 'a place'}.</p>` : ''}
    ${p.armed ? `<p>Inspector ${p.armed.ready ? 'ready to fire' : 'arming'}.</p>` : ''}${fl}
    <h3>Rats</h3><div class="ratgrid">${p.rats.map(r => ratHTML(r, 'big')).join('') || '<p class="small">No rats.</p>'}</div><div id="ratDesc"></div>
    <div class="menu"><button class="btn small" id="bKLog">Kitchen log</button></div>
    ${(!p.bot && p.connected === false && p.alive) ? '<div class="menu"><button class="btn" id="bBotify">Hand this seat to a bot</button></div>' : ''}`, sh => {
    sh.querySelector('#bKLog').onclick = () => showLog(pid);
    sh.querySelectorAll('.rat').forEach(e => e.onclick = () => { const r = p.rats.find(x => x.id === e.dataset.rid); sh.querySelector('#ratDesc').innerHTML = ratText(r); });
    const b = sh.querySelector('#bBotify'); if (b) b.onclick = () => { socket.emit('botify', { playerId: pid }); closeOverlay(); };
  });
}
function ratText(r) {
  if (slim() && r.menu) {
    const on = [r.shielded && 'A Cat protects it', r.chilli && 'Hot Chilli: it goes back into the rat deck at the start of its owner\'s next turn'].filter(Boolean);
    return `<h3>${esc(r.name)}</h3><p>Weight ${r.w} · heat ${r.heat} · ${breedName(r.col)} ${bsym(r.col)}</p><p>${esc(r.desc)}</p><p class="foodline"><b>${r.menu.length ? 'Fed: ' + r.menu.map(esc).join(', ') : 'Hungry: it doesn\'t count for Rat King until it is fed'}</b></p>${r.pouch ? `<p><b>In its pouch:</b> ${esc(r.pouch.name)}${r.pouch.menu.length ? ', fed ' + r.pouch.menu.map(esc).join(', ') : ', hungry'}.</p>` : ''}${on.map(x => `<p class="small">${esc(x)}</p>`).join('')}`;
  }
  const m = { pilled: 'Diet Pill: weight 1 while the pill stays', shielded: 'Shielded by a Cat', chilli: 'Hot Chilli: goes off at the start of its owner\'s turn', muzzled: 'Muzzled: ability off', diseased: 'Diseased: +1 heat', stink: 'Stink Bomb: costs a star on Stink Inspection', tagged: 'Ear Tag: goes on Pest Control' };
  const on = Object.keys(m).filter(k => r[k]).map(k => m[k]);
  return `<h3>${esc(r.name)}</h3><p>Weight ${r.w} · heat ${r.heat}${r.teeth ? ` · teeth ${r.teeth}` : ''} · ${breedName(r.col)} ${bsym(r.col)}</p><p>${esc(r.desc || 'No ability.')}</p>${r.food ? `<p class="foodline"><b>${esc(r.food)}</b></p>` : ''}${r.pouch ? `<p><b>In its pouch:</b> ${esc(r.pouch.name)} (weight ${r.pouch.w} counts; its heat doesn't).</p>` : ''}${on.map(x => `<p class="small">${esc(x)}</p>`).join('')}`;
}
function showRat(r) { showSheet(`<div class="ratinfo">${ratHTML(r, 'big')}<div>${ratText(r)}</div></div>`); }
function recipesHTML() {
  const mine = me() || {}; const held = [...(mine.hand || []).filter(c => c.card === 'food').map(c => String(c.name).replace(/^Food: /, '')), ...(mine.pantry || [])];
  const have = {}; held.forEach(x => { have[x] = (have[x] || 0) + 1; });
  return `<h2>Recipes</h2><p class="small">${S.rules && S.rules.oneDish ? 'Pick your next recipe from these. You cook one recipe at a time.' : 'Cook any of these for a Golden Spoon.'} Food you hold is bold.</p><ul class="recipes">${S.recipes.map(r => { const left = { ...have }; return `<li>${r.map(x => left[x] ? (left[x]--, `<b>${esc(x)}</b>`) : esc(x)).join(' + ')}</li>`; }).join('')}</ul>${S.foodQueue ? `<h3>${S.rules.belt ? 'Food belt (the first is the end of the belt)' : 'Food queue'}</h3><ol class="recipes">${(S.foodRow || []).map((f, i) => `<li>${have[f] ? `<b>${esc(f)}</b>` : esc(f)}${((S.foodOn || [])[i] || []).length ? ` <span class="small">with ${S.foodOn[i].map(esc).join(', ')} on it</span>` : ''}</li>`).join('')}</ol>` : `<p class="small">Face-up Food: ${foodLine()}</p>`}`;
}
$('mdChip').onclick = () => {
  const m = S && S.market; if (slim()) return showRules();
  if (S && S.recipes && !m) { showSheet(recipesHTML()); return; }
  if (!m) return;
  showSheet(`${S && S.recipes ? recipesHTML() : ''}<h2>Market Day</h2><div class="zoom" style="margin-top:10px"><div class="card s-day lg"><div class="bd">Market Day · round ${S.round}</div><div class="tt">${esc(m.name)}</div><div class="ar">${ART.days[m.event] || ''}</div><div class="tx">${DAY[m.event] || esc(m.desc)}</div></div></div>`);
};
$('pileDay').onclick = () => $('mdChip').click();
$('pileDiscard').onclick = () => { const d = (S.lastDiscards || []).slice(-1)[0]; if (d) showOverlay(`<div class="zoom">${cardHTML({ card: d.card }, 'lg')}<div class="acts"><button class="btn" data-x="1">Close</button></div></div>`); };
$('menuBtn').onclick = () => {
  showSheet(`<h2>Menu</h2><div class="menu">
    <button class="btn" id="mRules">How a turn works</button><button class="btn" id="mLog">Table log</button>
    <button class="btn" id="mSpeed">Bot speed: ${S.speed || 0.5}× (tap to change)</button>
    <button class="btn" id="mStep">${S.stepMode ? 'Bots: wait for Next player' : 'Bots: play on their own'}</button>
    <button class="btn" id="mLeave">Leave table</button></div>`, sh => {
    sh.querySelector('#mRules').onclick = showRules;
    sh.querySelector('#mLog').onclick = showLog;
    sh.querySelector('#mSpeed').onclick = () => { $('speedBtn').click(); closeOverlay(); };
    sh.querySelector('#mStep').onclick = () => { socket.emit('setStep', { on: !S.stepMode }); closeOverlay(); };
    const lv = sh.querySelector('#mLeave'); lv.onclick = () => { if (lv.dataset.sure) return leaveTable(); lv.dataset.sure = 1; lv.textContent = 'Tap again to leave'; };
  });
};
// Recipe mode (L4.x): the short rules, matching the printed booklet
function showRecipeRules() {
  const turn = !!(S.rules && S.rules.simple), n = S.spoonsToWin || 3, w = S.threshold, k = S.kcap || 5;
  const od = S.rules && S.rules.oneDish, belt = S.rules && S.rules.belt;
  const cook = od ? 'You cook <b>one recipe at a time</b>: take one of the recipes on the table and turn up a new one. Food that comes in waits face up in your <b>pantry</b> until your next turn. At the start of your turn, before you take anything, you can put Food from your pantry on your recipe: there it is safe, and it stays. When the recipe is complete, take a Golden Spoon and pick your next one. <b>Kleptomaniac</b> can take 1 Food from a pantry instead of a card. <b>A rat you send</b> into a rival\'s kitchen eats 1 Food from their pantry; you choose which.' : S.rows ? 'Once a turn, put 1 Food into a dish. A dish that matches a recipe is cooked at once: take a Golden Spoon.' : 'Cook one recipe a turn: spend the Food it asks for, take a Golden Spoon. The recipe stays on the table.';
  showSheet(`<h2>How to win</h2>
    <p>First to <b>${n} Golden Spoons</b>. Two ways to earn one:</p>
    <p><b>Rat King:</b> start your turn with ${w} or more rat weight.${S.rules && S.rules.crownPay ? ' Then your heaviest rat goes back into the rat deck.' : ''}<br><b>Cook:</b> make ${od ? 'your recipe' : `one of the ${S.recipes.length} recipes on the table`}.</p>
    <p>You also win if every other stall is shut down.</p>
    <h2>Your turn</h2>
    <p>1. Cards on your rats resolve (a Hot Chilli goes off). Then the Rat King check. Then Food from rats whose <b>Food</b> condition holds.</p>
    ${turn ? '<p>2. <b>Draw</b> 1 market card. A Snap Inspection fires on you; a Market Day fires for everyone and you draw again.</p><p>3. <b>Take</b> 1 Food or the top rat of the rat deck.</p><p>4. <b>Play</b> any cards you like.</p>' : '<p>2. Draw 1 market card. A Snap Inspection fires on you; a Market Day fires for everyone and you draw again.</p><p>3. Make one choice: <b>play cards</b>, <b>take a rat</b>, or <b>go to market</b> (1 market card and 1 Food).</p>'}
    <p>When you play cards: attack each rival kitchen once a turn, and play one card on your own kitchen.</p>${belt ? '<p><b>The Food belt:</b> 4 Food lie in a line. When you take Food, first you may swap 1 Food from your pantry for any on the belt. Then take the one at the end; the line closes up and a new Food joins the back.</p>' : S.foodQueue ? '<p><b>Taking Food:</b> 4 Food lie in a line. Take the first, or leave 1 card from your hand on each Food you skip. You also get any cards on the Food you take. Food from rats and All You Can Eat is the first in the line.</p>' : S.rules && S.rules.sweep ? '<p><b>Taking Food:</b> take one of the 2 face-up Food and turn up another. If you want neither, first swap both for 2 new ones.</p>' : ''}
    <p><b>Free any time on your turn:</b> ${od ? '' : S.rows ? 'add to a dish; ' : 'cook; '} fire an inspection you armed last turn; feed rats (each once); send a Rat Trap away (bait it with a rat, or pay 1 Food).</p>
    <h3>Food</h3><p>${cook} ${S.rows ? '' : 'Food comes in 5 categories: Carb, Protein, Veg, Dairy and Spice. '}${od ? '' : S.rows ? 'Your Food lies face up in front of you.' : 'Your Food is secret.'}</p>
    <h3>Inspections</h3><p>An inspection names a breed. You lose stars equal to the heat of your rats of that breed. No stars left: your stall is shut down.</p>
    <h3>Kitchen</h3><p>${k} places; 3 rats of one breed take 2. A full kitchen can't take in a rat. If Pied Piper leaves you over ${k}, send rats back to the rat deck.</p>
    <h3>Triples</h3><p>While you hold 3 rats of one breed: <b>Rex</b> rats can't be stolen or nerfed; <b>Hairless</b>: ${S.rules && S.rules.noCard ? 'when you take Food, also draw 1 market card' : 'going to market, look at the top 3 cards, keep 2'}; <b>Dumbo</b>: 1 Food heals 1 star.</p>
    <h3>Winning stars back</h3><p><b>Last Resort:</b> eat a rat, regain stars equal to its weight (never above your starting stars).</p>
    <h3>Reactions</h3><p>Grease the Palm cancels an inspection aimed at you; Wok Block cancels any other attack. They play for you automatically.</p>`);
}
function slimRules() {
  const c = i => `<b class="ctx c${i}">${courseIcon(i)}${cname(i)}</b>`, w = S.threshold, look = S.menu.look;
  showSheet(`<h2>How to win</h2><p>First to <b>${S.spoonsToWin} Golden Spoons</b>. At the start of your turn, take one if you can:</p>
    <p><b>Serve a full menu:</b> your rats hold a ${c(0)}, a ${c(1)} and a ${c(2)}. Those 3 Food go to the discard pile. The rats stay, hungry.</p>
    <p><b>Be Rat King:</b> your fed rats weigh ${w} or more. Your heaviest fed rat goes back into the rat deck with its Food.</p>
    <p>Both ready? Take one. The last stall open also wins.</p>
    <h2>Your turn</h2>
    <p>1. <b>Score</b> a spoon if you can. (A Hot Chilli goes off first.)</p>
    <p>2. <b>Draw</b> 1 card, plus 1 for each rat that says so.</p>
    <p>3. <b>Take</b> 1 more card <b>or</b> bring in the top rat.</p>
    <p>4. <b>Play and feed</b>, in any order. Play any cards you like, but hit each rival only once a turn. Feed up to ${S.menu.feeds} cards to your rats.</p>
    <h3>Feeding</h3><p>Every card can be played <b>or</b> fed. To feed, tuck it under a rat so its course shows: ${look.map((l, i) => `${c(i)} (${l.kind.toLowerCase()})`).join(', ')}. A rat holds 1 Food, the Hog 3. A hungry rat doesn't count for Rat King.</p>
    <h3>Inspections</h3><p>An inspection names a breed. You lose stars equal to the heat of your rats of that breed, fed or hungry, and one of them goes back into the rat deck. No stars left: your stall shuts.</p>
    <h3>Kitchen</h3><p>${S.kcap} places. Each rat or Rat Trap takes one. No room, no new rat.</p>`);
}
function showRules() {
  if (slim()) return slimRules();
  if (S.recipes) return showRecipeRules();
  showSheet(`<h2>Your turn</h2>
    <p>1. Cards on your rats resolve (a Hot Chilli goes off). Then the Rat King check: 8+ rat weight, you win.${S.rules && S.rules.foodFloor ? ' No Food in hand? Take 1 from the Food pile.' : ''}</p><p>2. Draw 1 market card. A Snap Inspection fires on you.</p>
    <p>3. Make one choice: <b>play cards</b> (as many as you like; you can attack each rival kitchen once per turn${S.rules && S.rules.ownOnce ? ', and play one card on your own kitchen' : ''}), or <b>take a rat</b>, ${S.rules && S.rules.market ? 'or <b>go to market</b>: draw 1 market card and take 1 Food' : 'or <b>draw another card</b>, or <b>take 1 Food</b>'}.</p>
    <p>Free any time on your turn: fire an inspection you armed last turn; feed rats (each once).${S.rules && S.rules.forage ? ' Rats with a <b>Food</b> condition give Food: some once on each of your turns while it holds, some when they come into your kitchen, some when something happens (see each rat). The Sewer Rat counts as every breed for these.' : ''}${S.rules && S.rules.megaHunger ? ' <b>Feed each Mega Fat Rat 1 Food</b>, or it goes back into the rat deck when you end your turn.' : ''}${S.rules && S.rules.trapFood ? ' Bait a Rat Trap with a rat or with Food.' : ''}</p>${S.rules && S.rules.giant ? '<p><b>Giant Rat</b> (weight 4): whoever takes it from the rat deck pays 1 Food, or it goes back into the rat deck.</p>' : ''}
    ${S.rules && Object.keys(S.rules.trib || {}).length ? `<h3>Triples</h3><p>While you hold 3 rats of one breed: ${Object.entries(S.rules.trib).map(([c, l]) => `<b>${BREED[c]}:</b> ${({ a: S.rules.triba3 ? (S.rules.market ? 'going to market, look at the top 3 market cards, keep 2, put 1 on the bottom' : 'draw another card = look at the top 3, keep 2, put 1 on the bottom') : 'draw another card draws 2', b: '1 Food heals 1 star (never above your starting stars)', c: `your ${BREED[c]} rats can't be stolen or nerfed`, d: 'an inspection of that breed counts only your 2 hottest' })[l] || l}`).join(' · ')}.</p>` : ''}
    <h3>Market Day</h3><p>${S.rules && S.rules.mdDrawn ? 'Market Day cards are in the market deck. Whoever draws one sets it off for everyone, it leaves the game, and they draw again: ' : S.rules && S.rules.die ? 'At the start of each round, roll the die (any face can come up again): ' : 'At the start of each round, flip the next card: '}Stink Inspection, Pest Control, Pied Piper, Russian Roulette, Inspector's Day Off, All You Can Eat (everyone takes ${(S.rules && S.rules.mdFoodN) || 1} Food). Tap the Market Day chip to read today's.</p>
    <h3>Kitchen</h3><p>${S.kcap ? `6 places; 3 rats of one breed take 2. A full kitchen can't take in a rat: no taking one, and nobody can deliver or dump one into it. If Pied Piper leaves you over 6, your least useful rat goes back to the rat deck.` : 'No limit.'}</p>
    <h3>Winning</h3><p>Start your turn with ${S.threshold} rat weight to be Rat King, or be the last stall standing. ${S.rules && S.rules.noHeal ? '<b>Last Resort</b> wins stars back: eat a rat, regain stars equal to its weight (never above your starting stars). A Dumbo triple also lets 1 Food heal 1 star.' : '<b>Healing: 1 Food restores 1 star</b> (counts as playing cards; never above your starting stars). Last Resort also wins stars back.'}</p>
    <h3>Reactions</h3><p>Grease the Palm cancels an inspection aimed at you; Wok Block cancels any other attack. They play for you automatically.</p>`);
}
function showLog(only) {
  const names = (S.players || []).map(p => ({ id: p.id, name: p.name }));
  const who = only ? names.find(n => n.id === only) : null;
  const src = (S.log || []).filter(l => !who || String(l).includes(who.name) || String(l).startsWith('─') || (who.id === YOU && /\bYou\b|\byou\b/.test(String(l))));
  const chips = `<div class="logf"><button class="btn small${!only ? ' on' : ''}" data-f="">Everyone</button>${names.map(n => `<button class="btn small${only === n.id ? ' on' : ''}" data-f="${esc(n.id)}">${esc(n.id === YOU ? 'My kitchen' : n.name)}</button>`).join('')}</div>`;
  const lines = src.map(l => {
    const t = String(l).replace(/\bred\b/gi, 'Rex').replace(/\bblue\b/gi, 'Hairless').replace(/\bgreen\b/gi, 'Dumbo');
    if (t.startsWith('▸')) return `<div class="lt">${esc(t.slice(1).trim())}</div>`;
    if (t.startsWith('─')) return `<div class="lm">${esc(t.replace(/^─+\s*/, ''))}</div>`;
    return `<div>${esc(t)}</div>`;
  }).join('');
  showSheet(`<h2>${who ? esc(who.id === YOU ? 'My kitchen' : who.name + "'s kitchen") + ' log' : 'Table log'}</h2>${chips}<div class="log" id="logBox">${lines || '<p class="small">Nothing yet.</p>'}</div>`, sh => {
    const b = sh.querySelector('#logBox'); b.scrollTop = b.scrollHeight;
    sh.querySelectorAll('.logf [data-f]').forEach(x => x.onclick = () => showLog(x.dataset.f || null));
  });
}
let WON_SOUNDED = false;
function showWinner() {
  const w = P(S.winner);
  if (!WON_SOUNDED) { WON_SOUNDED = true; SFX.play(w && w.id === YOU ? 'fanfare' : 'knock'); }
  const how = w && S.spoonsToWin && w.spoons >= S.spoonsToWin ? `${w.spoons} Golden Spoons: ${w.dishes} from menus, ${w.spoons - w.dishes} as Rat King` : w ? (w.weight >= S.threshold ? `Rat King with ${w.weight} weight` : 'Last stall standing') : 'Nobody is left standing';
  const king = w && w.weight >= S.threshold; if (w) setTimeout(() => confetti(king ? 90 : 60), 250);
  showOverlay(`<div class="sheet winner">${w ? awning(colOf(w.id)) : ''}${king ? '<div class="crown" aria-hidden="true">👑</div>' : ''}<p>The alley has a new king</p><h2>${esc(w ? (w.id === YOU ? 'You win' : w.name) : 'No winner')}</h2><p>${how}</p>
    <div class="menu"><button class="btn primary" id="wAgain">Play again</button><button class="btn" id="wExit">Leave table</button></div></div>`, ov => {
    ov.onclick = null;
    $('wAgain').onclick = () => { WON_SOUNDED = false; closeOverlay(); socket.emit('restart'); };
    $('wExit').onclick = leaveTable;
  });
}

// ---------- animation ----------
function rectOf(place, rid) {
  const fallback = $('table').getBoundingClientRect();
  let el = null;
  if (rid) el = document.querySelector(`#mine .rat[data-rid="${rid}"], #seats [data-rid="${rid}"]`);
  if (!el && place) {
    if (place === 'deck') el = $('pileDeck').querySelector('.cardback');
    else if (place === 'discard' || place === 'gone') el = $('discardTop');
    else if (place === 'ratdeck') el = $('pileRats').querySelector('.ratback');
    else if (place === 'food') el = $('pileFood').querySelector('.bowl');
    else if (place === 'day') el = $('dayTop');
    else {
      const [kind, pid] = place.split(':');
      if (pid === YOU) el = kind === 'h' ? $('hand') : $('mine').querySelector('.myrats');
      else el = document.querySelector(`#seats [data-pid="${pid}"]`);
    }
  }
  const r = (el || $('table')).getBoundingClientRect();
  return r.width ? r : fallback;
}
function ratRect(rid) { const el = document.querySelector(`#mine .rat[data-rid="${rid}"], #seats [data-rid="${rid}"]`); return el ? el.getBoundingClientRect() : null; }
function flyer(html) { const d = document.createElement('div'); d.innerHTML = html; const n = d.firstElementChild; $('fx').appendChild(n); return n; }
function place(n, r, scale = 1, rot = 0) {
  const w = n.offsetWidth, h = n.offsetHeight;
  const s = Math.min(r.width / w, r.height / h) * scale;
  return `translate(${r.left + r.width / 2 - w / 2}px,${r.top + r.height / 2 - h / 2}px) scale(${s}) rotate(${rot}deg)`;
}
function fly(n, from, to, d, opt = {}) {
  const k = [{ transform: place(n, from, opt.s0 || 1, opt.r0 || 0) }];
  if (opt.lift) k.push({ transform: place(n, { left: (from.left + to.left) / 2, top: Math.min(from.top, to.top) - 30, width: (from.width + to.width) / 2, height: (from.height + to.height) / 2 }, 1.15, 0), offset: .5 });
  k.push({ transform: place(n, to, opt.s1 || 1, opt.r1 || 0) });
  if (REDUCED) d = 1;
  return n.animate(k, { duration: d, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished;
}
// a rat scurrying: three little hops with a squash on each landing
function hop(n, from, to, d) {
  if (REDUCED) return fly(n, from, to, 1);
  const k = [], H = 3, lerp = (a, b, t) => a + (b - a) * t, dir = to.left < from.left ? -1 : 1;
  for (let i = 0; i <= H * 2; i++) {
    const t = i / (H * 2), up = i % 2 === 1;
    const r = { left: lerp(from.left, to.left, t), top: lerp(from.top, to.top, t) - (up ? 22 : 0), width: lerp(from.width, to.width, t), height: lerp(from.height, to.height, t) };
    k.push({ transform: place(n, r, up ? 1.06 : 1, up ? -8 * dir : 0) + (up ? '' : ' scaleY(.9)'), offset: t });
  }
  k[k.length - 1].transform = place(n, to);
  return n.animate(k, { duration: d, easing: 'linear', fill: 'forwards' }).finished;
}
// the Market Day die: tumbles in from the edge of the table and lands on today's face (faces as printed: 1 Stink Inspection,
// 2 Pest Control, 3 Pied Piper, 4 Russian Roulette, 5 Inspector's Day Off, 6 All You Can Eat)
const DIEFACE = { stink: 1, pest: 2, pied_piper: 3, roulette: 4, day_off: 5, food1: 6, food2: 6 };
function pipsHTML(n) { const P = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }; return Array.from({ length: 9 }, (_, i) => `<i${P[n].includes(i + 1) ? ' class="on"' : ''}></i>`).join(''); }
async function rollDie(face, D) {
  const w = document.createElement('div'); w.className = 'die3d';
  w.innerHTML = `<div class="cube">${[[1, 'fr'], [6, 'bk'], [3, 'rt'], [4, 'lf'], [5, 'tp'], [2, 'bt']].map(([n, c]) => `<div class="f f${c}">${pipsHTML(n)}</div>`).join('')}</div>`;
  $('fx').appendChild(w);
  const t = $('table').getBoundingClientRect(), s = 64, side = Math.random() < .5 ? -1 : 1;
  const x0 = t.left + t.width / 2 + side * t.width * .55, y0 = t.top + t.height * .78, x1 = t.left + t.width / 2 - s / 2, y1 = t.top + t.height * .4 - s / 2;
  const R = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] }[face];
  const ax = R[0] + 720 * (Math.random() < .5 ? 1 : -1), ay = R[1] + 1080 * side;
  const tr = (x, y) => `translate(${x}px,${y}px)`, L = (a, b, f) => a + (b - a) * f;
  const dur = D(1250);
  const p1 = w.animate([
    { transform: tr(x0, y0) },
    { transform: tr(L(x0, x1, .45), L(y0, y1, .45) - 70), offset: .3 },
    { transform: tr(L(x0, x1, .75), L(y0, y1, .75)), offset: .55 },
    { transform: tr(L(x0, x1, .9), L(y0, y1, .9) - 22), offset: .72 },
    { transform: tr(x1, y1), offset: .86 },
    { transform: tr(x1, y1) },
  ], { duration: dur, easing: 'ease-out', fill: 'forwards' });
  const p2 = w.firstChild.animate([
    { transform: 'rotateX(0deg) rotateY(0deg)' },
    { transform: `rotateX(${ax * .8}deg) rotateY(${ay * .8}deg)`, offset: .55 },
    { transform: `rotateX(${ax}deg) rotateY(${ay}deg)`, offset: .86 },
    { transform: `rotateX(${ax}deg) rotateY(${ay}deg)` },
  ], { duration: dur, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'forwards' });
  SFX.play('dice'); setTimeout(() => SFX.play('dice'), dur * .55); setTimeout(() => SFX.play('dice'), dur * .86);
  await Promise.all([p1.finished, p2.finished]); await sleep(D(450));
  w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: D(250), fill: 'forwards' }).finished.then(() => w.remove());
}
function bigRect(r, k = 1.5) { const w = r.width * k, h = r.height * k; return { left: r.left + r.width / 2 - w / 2, top: r.top + r.height / 2 - h / 2, width: w, height: h }; }
function cardRect() { const c = document.querySelector('#hand .card') || document.createElement('div'); const r = c.getBoundingClientRect(); return { w: r.width || 74, h: r.height || 104 }; }
function centreStage() { const t = $('table').getBoundingClientRect(), c = cardRect(); return { left: t.left + t.width / 2 - c.w * .75, top: t.top + t.height * .28 - c.h * .75, width: c.w * 1.5, height: c.h * 1.5 }; }
let bannerTimer = null;
function banner(html, ms) {
  const b = $('banner'); b.innerHTML = `<span class="act">${html}</span><span class="res"></span>`; b.classList.add('on');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('on'), ms || 2600);
}
function floatAt(r, text, cls) {
  const f = document.createElement('div'); f.className = 'float ' + cls; f.textContent = text; $('fx').appendChild(f);
  f.style.left = (r.left + r.width / 2 - 20) + 'px'; f.style.top = (r.top + r.height / 3) + 'px';
  f.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.15)', opacity: 1, offset: .25 }, { transform: 'translateY(-44px) scale(1)', opacity: 0 }], { duration: 1400, easing: 'ease-out' }).finished.then(() => f.remove());
}
const vb = (id, v) => id === YOU ? ({ loses: 'lose', gains: 'gain', gets: 'get', takes: 'take', draws: 'draw', feeds: 'feed', fires: 'fire', arms: 'arm', plays: 'play', tucks: 'tuck', peeks: 'peek', baits: 'bait', spends: 'spend', wins: 'win', goes: 'go' }[v] || v) : v;
function ratName(rid) {
  for (const p of (S && S.players) || []) { const r = p.rats.find(x => x.id === rid); if (r) return { name: r.name, owner: p.id }; }
  return null;
}
const ratLabel = r => esc((r && r.name) || 'rat');
const an = w => (/^[aeiou]/i.test(String(w).replace(/<[^>]+>/g, '')) ? 'an ' : 'a ') + w;
// The result line under a play: what actually moved, in words.
function results(e) {
  const out = [];
  for (const m of e.moves) {
    if (m.t === 'rat') {
      const n = ratLabel(m.rat), f = m.from, t = m.to;
      if (f === 'ratdeck' && t.startsWith('k:')) out.push(`${who(t.slice(2))} ${vb(t.slice(2), 'gets')} ${an(n)} from the rat deck`);
      else if (t === 'ratdeck' && f.startsWith('k:')) out.push(`${whose(f.slice(2))} ${n} goes back into the rat deck`);
      else if (f.startsWith('k:') && t.startsWith('k:')) out.push(`${n} moves from ${whoL(f.slice(2))} to ${whoL(t.slice(2))}`);
    } else if (m.t === 'card' && m.from.startsWith('h:') && m.to.startsWith('h:') && e.k === 'play') {
      out.push(`${who(m.to.slice(2))} ${vb(m.to.slice(2), 'takes')} a card from ${whoL(m.from.slice(2))}`);
    } else if (m.t === 'stars') {
      out.push(`${who(m.pid)} ${m.d < 0 ? vb(m.pid, 'loses') + ' ' + -m.d : vb(m.pid, 'gains') + ' ' + m.d} star${Math.abs(m.d) === 1 ? '' : 's'}`);
    }
  }
  return out;
}
const whoL = id => id === YOU ? '<span class="who">you</span>' : who(id);
const who = id => `<span class="who">${esc(nameOf(id))}</span>`;
const whose = id => id === YOU ? '<span class="who">Your</span>' : `<span class="who">${esc(nameOf(id))}'s</span>`;
const whose_ = id => id === YOU ? '<span class="who">your</span>' : `<span class="who">${esc(nameOf(id))}'s</span>`;
function describe(e) {
  const k = e.key, t = e.target && e.target !== e.by ? ` on ${whoL(e.target)}` : '';
  const greased = e.moves.some(m => m.t === 'card' && m.key === 'grease' && e.target && m.from === 'h:' + e.target);
  switch (e.k) {
    case 'play': {
      if (e.type === 'v5rat') return `${who(e.by)} ${vb(e.by,'takes')} a rat from the rat deck`;
      if (e.type === 'v5card') return slim() ? `${who(e.by)} ${vb(e.by,'draws')} another card` : S.rules && S.rules.noCard ? `${who(e.by)} ${vb(e.by,'takes')} 1 Food` : S.rules && S.rules.market ? `${who(e.by)} ${vb(e.by,'goes')} to market: a card and 1 Food` : `${who(e.by)} ${vb(e.by,'draws')} another card`;
      if (e.type === 'menufeed') { const r = ratName(e.ratId); return `${who(e.by)} ${vb(e.by, 'feeds')} the ${esc((r && r.name) || 'rat')} a <b>${esc(e.course)}</b>`; }
      if (e.type === 'paytrap') return `${who(e.by)} ${vb(e.by, 'gets')} rid of a Rat Trap`;
      if (e.type === 'breed') return `${whose(e.by)} Breeder Rat brings in another rat`;
      if (e.type === 'pouch') return `${who(e.by)} ${vb(e.by,'tucks')} a rat into the Pouch Rat's pouch`;
      if (e.type === 'bait') return `${who(e.by)} ${vb(e.by,'baits')} the Rat Trap: a rat and the trap go back into the rat deck`;
      if (e.type === 'lookout') return `${who(e.by)} ${vb(e.by,'peeks')} at a deck with the Lookout Rat`;
      if (e.type === 'food_heal') return `${who(e.by)} ${vb(e.by,'spends')} 1 Food and ${vb(e.by,'wins')} back 1 star`;
      if (e.type === 'v5food') return `${who(e.by)} ${vb(e.by,'takes')} 1 Food`;
      if (e.type === 'feed') return `${who(e.by)} ${vb(e.by,'feeds')} a rat`;
      if (e.type === 'end') return null;
      if (e.type === 'fire') return `${who(e.by)} ${vb(e.by,'fires')} an inspection at ${whoL(e.target)}${greased ? ': Grease the Palm cancels it' : ''}`;
      if (e.type === 'sched1' || e.type === 'sched2') return `${who(e.by)} ${vb(e.by,'arms')} a Scheduled Inspection`;
      const tr = e.ratId ? ratName(e.ratId) : null;
      const on = tr && e.target && tr.owner === e.target ? ` on ${whose_(e.target)} ${esc(tr.name)}` : t;
      return `${who(e.by)} ${vb(e.by,'plays')} <b>${esc(title(k || e.type))}</b>${on}${greased ? ': Grease the Palm cancels it' : ''}`;
    }
    case 'spoon': return e.how === 'menu' ? `${who(e.p)} ${e.p === YOU ? 'serve' : 'serves'} a full menu: <b>Golden Spoon ${e.n}</b>` : `${who(e.p)} ${e.p === YOU ? 'are' : 'is'} Rat King: <b>Golden Spoon ${e.n}</b>`;
    case 'wok': return `${whose(e.target)} Wok Block stops ${whose_(e.by)} <b>${esc(title(e.key || e.type))}</b>`;
    case 'market': { const m = e.moves.find(x => x.t === 'market'); return m ? `Market Day: <b>${esc(m.name)}</b>` : null; }
    case 'draw': { const sn = e.moves.find(m => m.t === 'card' && m.from === 'deck' && m.to === 'discard'); return sn ? `${who(e.p)} ${e.p === YOU ? 'draw' : 'draws'} a <b>Snap Inspection</b>: it fires on ${e.p === YOU ? 'you' : 'them'}` : null; }
    case 'turnstart': return e.moves.some(m => m.t === 'rat') ? `A Hot Chilli goes off in ${whose_(e.p)} kitchen` : null;
    default: return null;
  }
}
async function animateEvent(e, backlog) {
  if (!S) return;
  // Your own moves play quickly: you already know what you did.
  const own = e.by === YOU || (!e.by && e.p === YOU);
  const sp = (backlog > 6 ? .35 : backlog > 2 ? .6 : 1) * (own ? .4 : 1) * animMul(), D = ms => Math.round(ms * sp);
  const txt = describe(e); if (txt) banner(txt, D(2600));
  if ((e.k === 'play' && /fire|mole|health/.test(e.type || '')) || (e.k === 'draw' && e.moves.some(m => m.t === 'card' && m.from === 'deck' && m.to === 'discard'))) SFX.play('whistle');
  if (e.k === 'play' && e.type === 'bait') SFX.play('snap');
  const jobs = [];
  // a turn starting: light the seat
  if (e.k === 'spoon') SFX.play('fanfare');
  if (e.k === 'turnstart' && e.p) document.querySelectorAll('.seat.active,.mine.active').forEach(x => x.classList.remove('active'));
  if (e.k === 'turnstart' && e.p) {
    const s = e.p === YOU ? $('mine') : document.querySelector(`#seats [data-pid="${e.p}"]`); if (s) s.classList.add('active');
    if (e.p === YOU) SFX.play('chime');
    $('bar').innerHTML = `<div class="msg">${e.p === YOU ? '<b>Your turn</b> is starting…' : `<b>${esc(nameOf(e.p))}</b> is playing.`}</div>`;
  }
  // market day: the new card flips over on its pile
  const mk = e.moves.find(m => m.t === 'market');
  if (mk && S.rules && S.rules.die && DIEFACE[mk.event] && !REDUCED) await rollDie(DIEFACE[mk.event], D);
  if (mk) {
    const r = rectOf('day'), n = flyer(`<div class="card s-day"><div class="bd">Market Day</div><div class="tt">${esc(mk.name)}</div><div class="ar">${ART.days[mk.event] || ''}</div></div>`);
    const big = centreStage(); SFX.play('flip'); if (/inspect|stink/i.test(mk.name)) setTimeout(() => SFX.play('whistle'), 250);
    await n.animate([{ transform: place(n, r) + ' rotateY(90deg)' }, { transform: place(n, big) + ' rotateY(0deg)', offset: .4 }, { transform: place(n, big), offset: .85 }, { transform: place(n, r) }], { duration: REDUCED ? 1 : D(1800), fill: 'forwards' }).finished;
    n.remove();
  }
  // cards
  for (const m of e.moves.filter(m => m.t === 'card')) {
    const face = m.key ? cardHTML({ card: m.key, id: m.id }) : '<div class="card back"></div>';
    const own = m.from === 'h:' + YOU ? document.querySelector(`#hand .card[data-cid="${m.id}"]`) : null;
    const from = own ? own.getBoundingClientRect() : rectOf(m.from);
    if (own) own.style.visibility = 'hidden';
    const n = flyer(face); SFX.play(m.to === 'food' || m.from === 'food' ? 'slide' : 'flick');
    if (e.k === 'play' && m.from === 'h:' + e.by && (m.to === 'discard' || m.to === 'food') && m.key !== 'grease') {
      // the play: hand → target (rat, stall or centre) → discard
      const tr = e.ratId ? ratRect(e.ratId) : null;
      const via = (e.type === 'sched1' || e.type === 'sched2') ? bigRect(rectOf('k:' + e.by), .9)
        : tr ? bigRect(tr, 2.2) : e.target ? bigRect(rectOf('k:' + e.target), .9) : centreStage();
      await fly(n, from, via, D(520), { lift: true });
      if (m.key === 'food') await sleep(D(150));
      else {
        // show it big with its text, so everyone can read what was played, then it goes to the discard
        const rd = flyer(cardHTML({ card: m.key, id: m.id }, 'lg reading'));
        const t = $('table').getBoundingClientRect(), rw = rd.offsetWidth, rh = rd.offsetHeight;
        const spot = { left: t.left + t.width / 2 - rw / 2, top: Math.max(8, Math.min(innerHeight - rh - 8, t.top + t.height / 2 - rh / 2)), width: rw, height: rh };
        n.style.opacity = '0';
        await rd.animate([{ transform: place(rd, via) , opacity: .6 }, { transform: place(rd, spot), opacity: 1 }], { duration: REDUCED ? 1 : D(260), easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'forwards' }).finished;
        await sleep(D(e.by === YOU ? 500 : 1000));
        await rd.animate([{ transform: place(rd, spot), opacity: 1 }, { transform: place(rd, rectOf(m.to)), opacity: .3 }], { duration: REDUCED ? 1 : D(600), easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished;
        rd.remove(); n.remove(); continue;
      }
      await fly(n, via, rectOf(m.to), D(380));
    } else if (m.from === 'deck' && m.to === 'discard' && (e.p || e.by)) {
      // a Snap Inspection: drawn, shown, fired, discarded
      const at = rectOf('k:' + (e.p || e.by));
      await fly(n, from, centreStage(), D(520));
      await sleep(D(700));
      await fly(n, centreStage(), at, D(300));
      await fly(n, at, rectOf('discard'), D(300));
    } else {
      if (m.from === 'deck' && m.to === 'h:' + YOU && !REDUCED) n.animate([{ rotate: 'y 90deg' }, { rotate: 'y 0deg' }], { duration: D(460), easing: 'ease-out' });
      await fly(n, from, rectOf(m.to), D(m.from === 'food' || m.to === 'food' ? 380 : 460), { lift: m.from.startsWith('h:') && m.to.startsWith('h:') });
    }
    n.remove();
  }
  // rats move together (Pied Piper passes everyone's at once)
  for (const m of e.moves.filter(m => m.t === 'rat')) {
    const n = flyer(ratHTML(Object.assign({ id: m.id }, m.rat)));
    const src = rectOf(m.from, m.id);
    const el = document.querySelector(`#mine .rat[data-rid="${m.id}"], #seats [data-rid="${m.id}"]`); if (el) el.style.visibility = 'hidden';
    SFX.play('squeak');
    jobs.push(hop(n, src, m.to === 'ratdeck' ? rectOf('ratdeck') : rectOf(m.to), D(820)).then(() => n.remove()));
  }
  await Promise.all(jobs);
  // Food from a rat's Food condition: pop it off the rat
  for (const f of e.forage || []) {
    const el = f.ratId && document.querySelector(`#mine .rat[data-rid="${f.ratId}"], #seats [data-rid="${f.ratId}"]`);
    const seat = f.p === YOU ? $('mine') : document.querySelector(`#seats [data-pid="${f.p}"]`);
    const r = (el || seat) && (el || seat).getBoundingClientRect(); if (!r) continue;
    floatAt(r, slim() ? `+${f.n} card` : `+${f.n} 🍜`, 'food'); if (el) { el.classList.remove('fed-pop'); void el.offsetWidth; el.classList.add('fed-pop'); }
    SFX.play('clink'); await sleep(D(220));
  }
  // the result line: what moved, in words
  const res = results(e);
  if (res.length && $('banner').classList.contains('on') && txt) { $('banner').querySelector('.res').innerHTML = res.join(' · '); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => $('banner').classList.remove('on'), D(2600)); await sleep(D(900)); }
  else if (res.length && !txt && e.moves.some(m => m.t === 'rat')) { banner(res.join(' · '), D(2200)); await sleep(D(700)); }
  // stars lost or won, and stalls shutting down
  for (const m of e.moves.filter(m => m.t === 'stars' || m.t === 'out')) {
    const seat = m.pid === YOU ? $('mine') : document.querySelector(`#seats [data-pid="${m.pid}"]`);
    if (!seat) continue;
    if (m.t === 'stars') {
      floatAt(seat.getBoundingClientRect(), (m.d > 0 ? '+' : '−') + Math.abs(m.d) + ' ★', m.d > 0 ? 'plus' : 'minus');
      if (m.d < 0) { const rr = seat.getBoundingClientRect(); await sweep(rr, D); stampAt(rr, Math.abs(m.d) >= 2 ? 'INSPECTED' : 'FINED'); starBurst(rr, Math.abs(m.d)); quake(); SFX.play('thud'); setTimeout(() => SFX.play('clink'), 160); }
      else SFX.play('sparkle');
      const lampsEl = seat.querySelector('.lamps');
      if (lampsEl) { const on = [...lampsEl.children].filter(i => !i.classList.contains('out')); if (m.d < 0) on.slice(m.d).forEach(i => i.classList.add('out')); }
      if (m.d < 0 && seat.classList.contains('seat')) { seat.classList.remove('shake'); void seat.offsetWidth; seat.classList.add('shake'); }
    } else { SFX.play('knock'); stampAt(seat.getBoundingClientRect(), 'SHUT DOWN'); seat.classList.add('dead'); if (!REDUCED) { seat.classList.remove('shutting'); void seat.offsetWidth; seat.classList.add('shutting'); setTimeout(() => SFX.play('thud'), 380); } banner(`${whose(m.pid)} stall is shut down`, D(2600)); }
  }
  if (e.moves.some(m => m.t === 'stars' || m.t === 'out')) await sleep(D(700));
  else if (txt) await sleep(D(250));
}
addEventListener('resize', () => { if (S && !busy) render(); });
