// Rat's Kitchen long mode (L1.5) — print-and-play card sheets.
// Poker cards (63 x 88 mm) 9 per A4, mini cards (44 x 63 mm) 16 per A4, edge to edge with crop marks.
// The print set uses 'rot': cards CW x CH (44 x 67 mm, 1 mm under a 45 x 68 mini Euro sleeve), turned sideways, 18 per A4.
const CW = +(process.env.CARDW || 44), CH = +(process.env.CARDH || 67), XA = Math.max(0, CH - 63);   // XA: extra art height for taller cards   // card size in mm (mini Euro sleeve 45 x 68)
// Art: drop an image named <key>.png / .jpg / .webp into tools/print/art/ (keys printed on each placeholder), then rerun.
// Usage: node tools/print/build_cards.js   -> tools/print/out/cards.html + cards.pdf
const fs = require('fs'), path = require('path');
const { art } = require('./art');
// The older Recipe mode (L4.8). The slim game's print set (L5.0, the standard) is build_slim.js.
// load the Recipe mode's settings (as the server does) so printed Food conditions match the game
{ const src = fs.readFileSync(path.join(__dirname, '..', '..', 'server.js'), 'utf8'); const m = src.match(/const L48_DEFAULTS = (\{[\s\S]*?\});/); if (m) for (const [k, v] of Object.entries(eval('(' + m[1] + ')'))) if (process.env[k] === undefined) process.env[k] = v; }
const RK_A = require('../../game/actions');
const ART = path.join(__dirname, 'art'), OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(ART, { recursive: true });

// Breeds are told apart by a symbol in ink (no colour), so they never clash with the card-type colours.
const BSVG = {
  grill: '<svg viewBox="0 0 24 24"><path d="M12 12m-1.2 0a1.2 1.2 0 1 0 2.4 0a3.4 3.4 0 1 0-6.8 0a5.6 5.6 0 1 0 11.2 0a7.8 7.8 0 1 0-15.6 0" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>',
  cold: '<svg viewBox="0 0 24 24"><path d="M12 2.8c4.6 0 7.4 6.2 7.4 10.4a7.4 7.4 0 0 1-14.8 0C4.6 9 7.4 2.8 12 2.8z" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M8.8 8.6c.8-1.7 1.9-2.6 3.2-2.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>',
  pantry: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.4a9.6 9.6 0 1 0 0 19.2a9.6 9.6 0 1 0 0-19.2zM13.4 6.6a4.6 4.6 0 1 1 0 9.2a4.6 4.6 0 1 1 0-9.2z" fill="currentColor"/></svg>',
  none: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.3" stroke-dasharray="3 2.4"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.6v.6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="17" r="1.2" fill="currentColor"/></svg>',
};
const NEST = { grill: [BSVG.grill, 'Rex'], cold: [BSVG.cold, 'Hairless'], pantry: [BSVG.pantry, 'Dumbo'], none: [BSVG.none, 'Undiscovered'] };
const SIDE = {
  rival: ['Attack', '#b8322a'], you: ['Defend', '#2e8a55'], either: ['Attack or Defend', '#7a4ea3'],
  react: ['Reaction · free', '#2b62a0'], snap: ['Fires when drawn', '#7d4a1e'], day: ['Market Day', '#5b5b5b'],
  ref: ['Reference', '#333'], menu: ['Menu', '#a8741a'], style: ['Restaurant', '#6d4c8f'], food: ['Food', '#4f8a2e'], recipe: ['Recipe', '#a8741a'], token: ['Token', '#555'],
};
const STARS = '7 each, or 8 each with 5 or 6 players';
const RK = +(process.env.THRESH || 8), KCAP = +(process.env.KCAP || 6), CROWNS = +(process.env.CROWNS || 3);

// ---------- market deck (counts come from DECKADJ in server.js, so print always matches the live deck) ----------
const M = [];
const LIVE = Object.fromEntries((process.env.DECKADJ || '').split(',').filter(Boolean).map(x => { const [k, v] = x.split(':'); return [k, +v]; }));
const LKEY = { quente: 'hotratato' };   // the market card Ratata Quente is 'hotratato' in the engine; the Hot Ratato rat has its own fixed 4
const add = (n, c, share = 1) => { const k = LKEY[c.key] || c.key; if (LIVE[k] && c.key !== 'hotratato' && !c.opt) n = Math.round(LIVE[k] / share); for (let i = 0; i < n; i++) M.push({ ...c }); };
for (const n of ['grill', 'cold', 'pantry']) add(2, { key: 'sched1', side: 'rival', title: 'Scheduled Inspection', nests: [n], icon: '🦅',
  text: '<b>Arm it</b> in front of you. On your <b>next</b> turn, fire it at a rival for free: they lose stars equal to the total heat of their rats of this breed. Not fired that turn → it expires. One armed at a time.' }, 3);
for (const pair of [['grill', 'cold'], ['cold', 'pantry'], ['pantry', 'grill']]) add(2, { key: 'sched2', side: 'rival', title: 'Scheduled Inspection', nests: pair, icon: '🦅',
  text: '<b>Arm it</b> in front of you. On your <b>next</b> turn, fire it at a rival for free and <b>pick one</b> of its two breeds: they lose stars equal to the heat of their rats of that breed. Expires if not fired.' }, 3);
for (const n of ['grill', 'cold', 'pantry']) add(1, { key: 'snap', side: 'snap', title: 'Snap Inspection', nests: [n], icon: '🦅',
  text: 'Fires on <b>you</b> the moment you draw it: if you have any rat of this breed, lose <b>1 star</b>. Then discard it.' });
add(1, { key: 'snapmole', side: 'snap', title: 'Snap Inspection', sub: 'Mole', icon: '🦫', text: 'Fires on <b>you</b> the moment you draw it: if you have any rats, lose <b>1 star</b> (no rats: you\'re lucky). Then discard it.' });
add(5, { key: 'poach', side: 'rival', title: 'Poach', icon: '🎣', text: 'Steal a <b>weight-1</b> rat from a rival\'s kitchen. You choose which.' });
add(2, { key: 'fight', side: 'rival', title: 'Scrap Fight', icon: '🥊', text: 'Challenge a rival (you both need a rat). Each picks up their rats and secretly chooses one; reveal together. <b>Longer Teeth wins.</b> The <b>losing</b> rat goes back into the rat deck. No star is lost.' });
add(3, { key: 'mole', side: 'rival', opt: true, title: 'Health Inspection', sub: 'Naked Mole Rat', icon: '🦫', text: 'A rival loses <b>1 star</b>, whatever their rats. Can\'t be played on Inspector\'s Day Off.' });
add(3, { key: 'stink', side: 'rival', opt: true, title: 'Stink Bomb', icon: '💨', text: 'Tuck under a rival\'s rat. It stays with the rat wherever it goes. On <b>Stink Inspection</b>, its owner loses <b>1 star</b>.' });
add(3, { key: 'klepto', side: 'rival', title: 'Kleptomaniac', icon: '🧤', text: 'Take a random card from a rival\'s hand.' });
add(6, { key: 'quente', side: 'rival', title: 'Ratata Quente', icon: '🌡️', text: 'Dump one of <b>your</b> rats into a rival\'s kitchen (not into a full kitchen).' });
for (const n of ['grill', 'cold', 'pantry', 'grill']) add(1, { key: 'hotratato', side: 'rival', title: 'Hot Ratato', icon: '🥔', nests: [n], stats: [0, 1, null], text: 'Throw this junk rat into a rival\'s kitchen (not into a full kitchen), where it stays as a rat of this breed.' });
add(3, { key: 'pill', side: 'rival', title: 'Diet Pill', icon: '💊', text: 'Tuck under a rival\'s rat that weighs 2 or more: it drops to <b>weight 1</b> while the pill stays. The pill goes when the rat goes back into the rat deck.' });
add(3, { key: 'muzzle', side: 'rival', title: 'Muzzle', icon: '🤐', text: 'Tuck under a rival\'s rat: it <b>loses its ability</b> while the Muzzle stays.' });
add(4, { key: 'disease', side: 'rival', title: 'Disease', icon: '🦠', text: 'Tuck under a rival\'s rat: <b>+1 heat</b>.' });
add(4, { key: 'chilli', side: 'rival', title: 'Hot Chilli', icon: '🌶️', text: 'Place on a rival\'s rat. At the start of <b>their</b> next turn, <b>before their Rat King check</b>, it goes off: the rat goes back into the rat deck.' });
add(3, { key: 'territorial', side: 'rival', title: 'Territorial', icon: '🚧', text: 'Place on a rival\'s kitchen: it <b>can\'t receive rats</b> until the end of their next turn. They discard it then.' });
add(3, { key: 'inherit', side: 'rival', title: 'Inheritance', icon: '📜', text: 'Place on a rival. If they\'re shut down, <b>take 2 of their cards</b> first.' });
add(5, { key: 'boardup', side: 'you', title: 'Board Up', icon: '🔨', text: 'Your kitchen <b>can\'t be attacked</b> until your next turn.' });
add(7, { key: 'lastresort', side: 'you', title: 'Last Resort', icon: '🍽️', text: 'A dish so good it wins customers back: <b>eat one of your rats</b> (it goes back into the rat deck) and <b>regain stars equal to its weight</b>, up to your starting stars. A weight-0 rat gives none.' });
add(5, { key: 'backdoor', side: 'you', title: 'Back Door', icon: '🚪', text: 'Shuffle one of your rats (and anything tucked under it) back into the rat deck, then <b>take the top rat</b>. Not while a Territorial is on you.' });
add(5, { key: 'cat', side: 'you', title: 'Cat', icon: '🐱', text: 'Place on one of your rats: it\'s <b>shielded</b> from the next card aimed at it.' });
add(2, { key: 'deepclean', side: 'you', title: 'Deep Clean', icon: '🧽', text: 'Discard <b>every card rivals have put</b> on your rats and kitchen: Muzzle, Disease, Diet Pill, Hot Chilli, Territorial.' });
add(8, { key: 'delivery', side: 'either', title: 'Special Delivery', icon: '🚚', text: 'Put the top rat of the rat deck into <b>any</b> kitchen (not into a full kitchen). Counts as Attack or Defend, by where it goes.' });
add(5, { key: 'grease', side: 'react', title: 'Grease the Palm', icon: '💰', text: 'On another player\'s turn: <b>cancel one inspection</b> aimed at you.' });
add(5, { key: 'wok', side: 'react', title: 'Wok Block', icon: '🍳', text: 'On another player\'s turn: <b>cancel any other attack</b> aimed at you.' });

// ---------- other poker cards ----------
const P2 = [];
let dayN = 0; const day = (key, title, text, icon) => P2.push({ key, side: 'day', title, sub: (++dayN, 'Fires when drawn'), icon, text: text + ' <b>Then this card leaves the game and you draw again.</b>' });
day('day_piper', 'Pied Piper', 'Everyone secretly picks one of their own rats, then all pass them left at once.', '🪈');
day('day_food', 'All You Can Eat', 'Everyone takes <b>1 Food</b> from the Food pile.', '🍜');
day('day_stink', 'Stink Inspection', 'Every player loses <b>1 star</b> for each Stink Bomb on their rats. The bombs stay.', '💨'); P2[P2.length - 1].opt = true;
day('day_dayoff', "Inspector's Day Off", 'No inspection card can be played or armed this round. Armed ones and drawn Snaps still fire.', '🏖️'); P2[P2.length - 1].opt = true;
for (let i = 0; i < 6; i++) P2.push({ key: 'ref', side: 'ref', title: 'Your turn', ref: true });
const POKER = [...M, ...P2];

// ---------- rat deck (39 rats + 3 Rat Traps) ----------
const RATS = [
  ['plain', 'Street Rat', 1, 1, [10, 15], 'None.'],
  ['pouch', 'Pouch Rat', 1, 1, [40], '<b>Pouch:</b> one weight-1 rat can ride inside (free, on your turn). It takes <b>no place</b>; its weight counts, its <b>heat doesn\'t</b>; no ability while inside. It goes wherever the Pouch Rat goes.'],
  ['lookout', 'Lookout Rat', 1, 1, [18, 21], 'Once on your turn: look at the top card of the <b>market deck</b> or the <b>rat deck</b>, then put it back.'],
  ['fat', 'Fat Rat', 2, 2, [1, 2, 8, 12, 13, 30], 'None.'],
  ['giant', 'Giant Rat', 4, 2, [41], '<b>Comes in hungry:</b> whoever takes it from the rat deck pays 1 Food, or it goes back into the rat deck.'],
  ['hog', 'Hog Rat', '1–3', 1, [6, 9, 19], '<b>Feed 1:</b> tuck the Food under it for +1 weight (max 3).'],
  ['runner', 'Runner Rat', 1, 1, [7, 16, 31], '<b>Feed 1:</b> draw a market card.'],
  ['breeder', 'Breeder Rat', 1, 1, [20, 27], '<b>Feed 2:</b> take the top rat of the rat deck.'],
  ['scav', 'Scavenger Rat', 1, 1, [33, 34], '<b>Once a turn, free:</b> take a random card from a closed stall.'],
  ['toll', 'Toll Rat', 1, 1, [11, 17, 28], 'When a rival inspects your kitchen, they give you a card from their hand.'],
  ['alpha', 'Alpha Rat', 2, 2, [24], 'When a rival poaches from you, pay 1 Food to stop it.'],
  ['feral', 'Feral Rat', 1, 1, [25, 39], 'Rivals can\'t Poach it or Hot Chilli it.'],
  ['spice', 'Spice Rat', 1, 1, [14, 32], 'Can\'t be debuffed (Hot Chilli, Muzzle, Disease, Diet Pill, Stink Bomb).'],
  ['grub', 'Grub Rat', 1, 2, [35, 36, 37], 'None: cheap but runs hot.'],
  ['sewer', 'Sewer Rat', 1, 0, [26, 38], 'Breed undiscovered: no inspection can touch it.'],
  ['ratato', 'Ratato', 0, 1, [3, 5, 23, 29], 'None: junk.'],
];
const NESTS = ['grill', 'cold', 'pantry']; let rot = 0;
const MINI = [];
for (const [key, title, w, h, teeth, text] of RATS) for (const t of teeth)
  MINI.push({ key, rat: true, title, w, h, teeth: t, text: text + (RK_A.forageShort(key) ? `<br>${RK_A.forageShort(key)}` : ''), nest: key === 'sewer' ? null : NESTS[rot++ % 3] });
for (let i = 0; i < 3; i++) MINI.push({ key: 'trap', rat: true, trap: true, title: 'Rat Trap', text: 'Not a rat. When drawn, put it in your kitchen: it <b>takes a place</b>. On your turn, <b>bait it</b> with one of your rats (both go back into the rat deck), or <b>pay 1 Food</b> and the trap goes back into the rat deck.' });
// Food (L4.6): 5 categories x 7, each a named food; recipe cards: every 3 Food from 3 different categories (10) or a pair + one other (20)
const CATS = [['Carb', '🍞', ['Bread', 'Noodles', 'Rice'], ['🍞', '🍜', '🍚'], '#b85c1b'], ['Protein', '🐟', ['Fish', 'Egg', 'Prawn'], ['🐟', '🥚', '🍤'], '#2b62a0'], ['Veg', '🥕', ['Carrot', 'Pepper', 'Mushroom'], ['🥕', '🫑', '🍄'], '#4f8a2e'], ['Dairy', '🧀', ['Cheese', 'Butter', 'Milk'], ['🧀', '🧈', '🥛'], '#7d6f9c'], ['Spice', '🌶️', ['Chilli', 'Garlic', 'Ginger'], ['🌶️', '🧄', '🫚'], '#b8322a']];
const DEAL = +(process.env.RECIPEN || 4);
for (const [cat, , names, pics, tint] of CATS) for (let k = 0; k < 7; k++) MINI.push({ key: 'food', side: 'food', title: cat, food: true, cat: names[k % 3], emoji: pics[k % 3], tint });
const recipeCard = t => MINI.push({ key: 'recipe', side: 'recipe', title: 'Recipe', icon: t.map(i => CATS[i][1]).join(''), recipe: t.map(i => CATS[i][0]) });
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) recipeCard([a, b, c]);
for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (a !== b) recipeCard([a, a, b]);
const NREC = MINI.filter(c => c.recipe).length, NFOOD = MINI.filter(c => c.food).length;

// ---------- rendering ----------
const artFor = key => { for (const ext of ['png', 'jpg', 'jpeg', 'webp']) { const f = path.join(ART, `${key}.${ext}`); if (fs.existsSync(f)) return 'file://' + f; } return null; };
const nestBadge = n => `<span class="nest"><i class="bsym">${NEST[n][0]}</i>${NEST[n][1]}</span>`;
let WEB = false;
const artFile = c => c.key === 'sewer' ? 'sewer' : c.breed ? `${c.key}_${c.breed}` : c.key;
const artBox = (c, h) => {
  if (c.emoji) return `<div class="art ph foodpic" style="height:${h}mm;border-color:${c.tint};background:${c.tint}1f"><span class="emo">${c.emoji}</span></div>`;   // Food: one picture per food, one colour per category
  if (WEB) { const v = art(c.key, { breed: c.breed }); return `<div class="art vec" data-art="${artFile(c)}" style="height:${h}mm">${v || ''}</div>`; }
  const a = artFor(c.key + (c.breed ? '_' + c.breed : '')) || artFor(c.key), v = a ? null : art(c.key, { breed: c.breed });
  if (v) return `<div class="art vec" style="height:${h}mm">${v}</div>`;
  return a ? `<div class="art" style="height:${h}mm;background-image:url('${a}')"></div>`
    : `<div class="art ph" style="height:${h}mm"><span class="emo">${c.icon || '🐀'}</span><span class="artkey">art: ${c.key}</span></div>`; };

function poker(c) {
  const [label, col] = SIDE[c.side];
  if (c.ref) return `<div class="card poker" style="--c:${col}"><div class="band">${label}</div><div class="title">Your turn</div>
    <ol class="ref"><li>Cards on your rats <b>resolve</b> (Hot Chilli goes off).</li><li><b>Crown:</b> ${RK}+ rat weight = take a <b>Golden Spoon</b>; your heaviest rat goes back. ${CROWNS} spoons win.</li>
    <li><b>Each-turn Food</b> from rats whose condition holds.</li><li><b>Draw 1</b> market card (Market Day: it fires, then draw again).</li>
    <li><b>Take 1 Food or the top rat.</b> Want neither face-up Food? Swap both first.</li>
    <li><b>Play any cards:</b> <span style="color:${SIDE.rival[1]}">attack</span> each rival once; <b>one</b> card on you.</li>
    <li><b>End:</b> a Territorial on you ends.</li></ol>
    <div class="small"><b>Free on your turn:</b> cook 1 recipe; fire your armed inspection; feed rats (each once); bait a trap or pay 1 Food to clear it; Lookout.<br>
    <b>Kitchen:</b> ${KCAP} places; 3 rats of one breed take 2. A <b>full</b> kitchen can't take in a rat.<br><b>Triples</b> (3 of a breed): Rex can't be stolen or nerfed · Hairless: taking Food also draws 1 card · Dumbo: 1 Food heals 1 star.</div></div>`;
  const nests = c.nests ? `<div class="nests">${c.nests.map(nestBadge).join(c.nests.length > 1 ? '<span class="or">or</span>' : '')}</div>` : '';
  const stats = c.stats ? `<div class="stats">${stat('Weight', c.stats[0])}${stat('Heat', c.stats[1])}</div>` : '';
  return `<div class="card poker" style="--c:${col}"><div class="band">${label}${c.opt ? ' · optional' : ''}${c.mode ? ' · ' + c.mode : ''}</div><div class="title">${c.title}</div>${c.sub ? `<div class="sub">${c.sub}</div>` : ''}
    ${artBox(c, (c.nests || c.stats ? 15 : 19) + XA)}${nests}${stats}<div class="text">${c.text}</div><div class="foot">Rat's Kitchen · long mode</div></div>`;
}
const stat = (l, v) => `<div class="stat"><div class="sv">${v}</div><div class="sl">${l}</div></div>`;
function mini(c) {
  if (c.trap) return `<div class="card mini rat trap" style="--c:#2b2622"><div class="mband"><span>${c.title}</span><span>not a rat</span></div>
      ${artBox({ key: 'trap', icon: '🪤' }, 22 + XA)}<div class="mtext big">${c.text}</div></div>`;
  if (c.rat) {
    const b = NEST[c.nest || 'none'];
    return `<div class="card mini rat" style="--c:#2b2622"><div class="mband"><span>${c.title}</span><i class="bsym">${b[0]}</i></div>
      ${artBox({ key: c.key, icon: '🐀', breed: c.nest }, 16 + XA)}<div class="mnest"><i class="bsym">${b[0]}</i>${b[1]}</div>
      <div class="stats m">${stat('Weight', c.w)}${stat('Heat', c.h)}${stat('Teeth', c.teeth)}</div><div class="mtext">${c.text}</div></div>`;
  }
  const [label, col0] = SIDE[c.side], col = c.tint || col0;
  const body = c.body ? c.body : c.recipe ? `<b>${c.recipe.join(' + ')}</b><br>Cook these ${c.recipe.length} Food (free, once a turn) for a <b>Golden Spoon</b>. ${c.rnote || `Any Food of each category. ${DEAL} recipes are dealt for the game.`}`
    : c.food ? `Cook Food that makes a <b>recipe</b> for a Golden Spoon, or spend 1 on a <b>Feed</b> ability (Breeder: 2), the Giant's arrival, an Alpha's guard or sending a <b>Rat Trap</b> away. With 3 Dumbo rats, 1 Food heals 1 star.`
    : 'The first time you hold <b>3 rats of one breed</b>, hand this in and take 1 Food. Once per game.';
  const fb = c.food && c.nest ? `<div class="mnest"><i class="bsym">${NEST[c.nest][0]}</i>${NEST[c.nest][1]}</div>` : '';
  return `<div class="card mini" style="--c:${col}"><div class="mband"><span>${c.title}</span><span>${c.food && c.nest ? `<i class="bsym">${NEST[c.nest][0]}</i>` : (c.cat || label)}</span></div>${artBox(c, (fb ? 20 : 24) + XA)}${fb}<div class="mtext big">${body}</div></div>`;
}
function sheets(cards, kind) {
  // 'rot': cards CW x CH turned sideways, 3 x 6 = 18 per A4
  const ROT = kind === 'rot';
  const cols = kind === 'poker' || ROT ? 3 : 4, rows = kind === 'poker' ? 3 : ROT ? 6 : 4, W = kind === 'poker' ? 63 : ROT ? CH : 44, H = kind === 'poker' ? 88 : ROT ? CW : 63;
  const per = cols * rows, gw = cols * W, gh = rows * H, ml = (210 - gw) / 2, mt = (297 - gh) / 2, out = [];
  for (let s = 0; s < cards.length; s += per) {
    const chunk = cards.slice(s, s + per), cells = chunk.map(c => { const h = (kind === 'poker' || !(c.rat || c.food || c.token || c.recipe)) ? poker(c) : mini(c); return ROT ? `<div class="rot">${h}</div>` : h; }).join('');
    let marks = '';
    for (let i = 0; i <= cols; i++) { const x = ml + i * W; marks += `<i class="v" style="left:${x}mm;top:${mt - 6}mm"></i><i class="v" style="left:${x}mm;top:${mt + gh + 1}mm"></i>`; }
    for (let j = 0; j <= rows; j++) { const y = mt + j * H; marks += `<i class="h" style="top:${y}mm;left:${ml - 6}mm"></i><i class="h" style="top:${y}mm;left:${ml + gw + 1}mm"></i>`; }
    out.push(`<section class="page">${marks}<div class="grid ${ROT ? 'mini' : kind}" style="left:${ml}mm;top:${mt}mm;grid-template-columns:repeat(${cols},${W}mm);grid-auto-rows:${H}mm">${cells}</div>
      <div class="pnote">${kind === 'poker' ? 'Poker 63 × 88 mm' : (ROT ? `All cards ${CW} × ${CH} mm (mini Euro sleeves 45 × 68), printed sideways` : 'All cards 44 × 63 mm')} · sheet ${s / per + 1} of ${Math.ceil(cards.length / per)} · print at 100% (no scaling)</div></section>`);
  }
  return out;
}
const css = `@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:'DejaVu Sans Condensed','DejaVu Sans',sans-serif;color:#1d1d1d}
.page{position:relative;width:210mm;height:297mm;page-break-after:always;overflow:hidden}.grid{position:absolute;display:grid}
i.v{position:absolute;width:0;height:5mm;border-left:.2mm solid #000}i.h{position:absolute;height:0;width:5mm;border-top:.2mm solid #000}
.pnote{position:absolute;bottom:6mm;width:100%;text-align:center;font-size:7pt;color:#888}
.card{position:relative;border:.25mm solid #bbb;overflow:hidden;background:#fff;display:flex;flex-direction:column}
.poker{padding:0 3.2mm 2.2mm;border-top:0}.band{margin:0 -3.2mm;background:var(--c);color:#fff;font:600 6.8pt Poppins,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:1.2mm 3.2mm}
.title{font:600 11pt/1.1 Poppins,sans-serif;margin-top:1.6mm}.sub{font-size:6.8pt;color:#666;margin-top:.3mm}
.art{margin:1.6mm 0 1.2mm;border-radius:1.5mm;background-size:cover;background-position:center;border:.3mm solid var(--c)}
.vec{overflow:hidden;line-height:0}.vec svg{display:block}.ph{display:flex;flex-direction:column;align-items:center;justify-content:center;background:repeating-linear-gradient(45deg,#fafafa 0 2mm,#f1f1f1 2mm 4mm)}
.emo{font-family:'Noto Color Emoji';font-size:28pt;line-height:1}.mini .emo{font-size:15pt}.artkey{font-size:5pt;color:#aaa;margin-top:.8mm}
.nests{display:flex;align-items:center;gap:1mm;margin-bottom:1.2mm}.nest{display:inline-flex;align-items:center;gap:.8mm;color:#1d1b19;background:#fff;border:.35mm solid #1d1b19;border-radius:1mm;padding:.3mm 1.4mm .3mm .8mm;font:600 7pt Poppins,sans-serif}
.bsym{display:inline-block;width:3.2mm;height:3.2mm;font-style:normal;line-height:0}.bsym svg{width:100%;height:100%}
.mband .bsym{width:5.6mm;height:5.6mm;color:#fff}.mnest{display:flex;align-items:center;gap:1.2mm}.mnest .bsym{width:6.2mm;height:6.2mm}.or{font-size:6.5pt;color:#666}
.text{font-size:9.2pt;line-height:1.28;flex:1}.foot{font-size:5pt;color:#aaa;text-align:right}
.stats{display:flex;gap:1.2mm;margin-bottom:1.2mm}.stat{flex:1;border:.3mm solid var(--c);border-radius:1mm;text-align:center;padding:.4mm 0}
.sv{font:600 11pt/1 Poppins,sans-serif}.sl{font-size:5pt;text-transform:uppercase;letter-spacing:.06em;color:#555}
.mini{padding:0 2mm 1.4mm;border-top:0}.mband{margin:0 -2mm;background:var(--c);color:#fff;font:600 8.6pt Poppins,sans-serif;padding:.8mm 2mm;display:flex;justify-content:space-between;align-items:center}
.mband span:last-child{font-family:'Noto Color Emoji',Poppins;font-size:7pt}.mini .art{margin:1.2mm 0 .8mm}.mnest{font:600 9pt Poppins,sans-serif;color:#1d1b19;margin-bottom:.8mm}
.stats.m .sv{font-size:12pt}.stats.m .sl{font-size:5.6pt}.mtext{font-size:8pt;line-height:1.18}.mtext.big{font-size:8.4pt}
.rules{padding:12mm 13mm}.rcols{columns:2;column-gap:7mm;font-size:8.1pt;line-height:1.3}.rcols h1{column-span:all;font:600 16pt Poppins,sans-serif;margin:0 0 2mm}.rcols h2{font:600 10.2pt Poppins,sans-serif;margin:2.4mm 0 .8mm;color:#b8322a;break-after:avoid}.rcols p,.rcols li{margin:0 0 1.2mm}.rcols ol,.rcols ul{margin:0 0 1.5mm;padding-left:4.5mm}.rcols ul ul{margin-top:.8mm}.tag{text-align:center;margin-top:3mm!important}
.rot{position:relative;width:${CH}mm;height:${CW}mm;overflow:hidden}.rot>.card{position:absolute;width:${CW}mm;height:${CH}mm;left:${(CH - CW) / 2}mm;top:${(CW - CH) / 2}mm;transform:rotate(-90deg)}
.grid.mini .poker{padding:0 2.2mm 1.4mm}.grid.mini .band{margin:0 -2.2mm;font-size:5.6pt;padding:.8mm 2.2mm;letter-spacing:.05em}
.grid.mini .title{font-size:9pt;margin-top:.8mm}.grid.mini .sub{font-size:5.6pt}.grid.mini .art{margin:1mm 0 .8mm}.grid.mini .emo{font-size:14pt}.grid.mini .foodpic .emo,.foodpic .emo{font-size:34pt}
.grid.mini .text{font-size:7.8pt;line-height:1.16}.grid.mini .nests{margin-bottom:.7mm;gap:.6mm}.grid.mini .nest{font-size:6.6pt;padding:.2mm 1.2mm .2mm .6mm}.grid.mini .nest .bsym{width:4mm;height:4mm}.grid.mini .or{font-size:5pt}
.grid.mini .stats{margin-bottom:.7mm}.grid.mini .sv{font-size:10pt}.grid.mini .foot{display:none}
.grid.mini .ref{font-size:5.9pt;line-height:1.16;padding-left:3mm;margin:.6mm 0}.grid.mini .ref li{margin-bottom:.2mm}.grid.mini .small{font-size:5.5pt;line-height:1.15}
.ref{font-size:7.9pt;line-height:1.26;padding-left:4mm;margin:1.2mm 0}.ref li{margin-bottom:.5mm}.small{font-size:7pt;line-height:1.25;color:#333}`;

// ---------- full instructions (last pages) ----------
const RULES = `<section class="page rules"><div class="rcols">
<h1>Rat's Kitchen · Long mode rules</h1>
<p>A 30-minute game for 4–6 players. You run a stall in the night market, build up your rats, and bring the Health Inspector down on everyone else.</p>
<h2>Winning</h2>
<p>The first player to <b>${CROWNS} Golden Spoons</b> wins. There are two ways to earn one:</p>
<p><b>Rat King:</b> start your own turn with <b>${RK} or more rat weight</b> in your kitchen. Reaching ${RK} isn't enough on its own: you must still hold it when your next turn begins, after any Hot Chilli on your rats has gone off, so everyone gets one round to knock you down. You can earn this on every turn you start on ${RK} or more. <b>Each crown spoon costs you your heaviest rat:</b> it goes back into the rat deck (you choose between ties).<br>
<b>Cook:</b> on your turn, spend the Food that one of the recipes on the table asks for.</p>
<p><b>Last stall standing</b> also wins: every other stall has been shut down.</p>
<h2>Components</h2>
<p>Market deck: ${M.filter(c => !c.opt).length - 4} cards + 4 Hot Ratato (+ ${M.filter(c => c.opt).length} optional) · Rat deck: 42 cards (39 rats, incl. 6 Fat, 1 Giant, 2 Lookout, 1 Pouch; and 3 Rat Traps) · Market Day: 2 cards, shuffled into the market deck (+ ${P2.filter(c => c.side === 'day' && c.opt).length} optional) · Food pile: ${NFOOD} Food cards (7 of each of 5 categories) · ${NREC} recipe cards · 6 reference cards. <b>Also needed:</b> 48 star tokens (coins or beads; 8 each for 6 players), 24 Golden Spoon tokens (any small objects) and a first-player marker. Everything here covers the biggest game, 6 players.</p>
<h2>Setup</h2>
<ol><li>Shuffle the <b>market deck</b> and the <b>rat deck</b> separately, side by side.</li>
<li>Each player takes stars: <b>${STARS}</b>.</li>
<li>Each player takes a reference card. Nobody starts with Food.</li>
<li>Deal each player <b>7 market cards</b>. Any Snap Inspection or Hot Ratato dealt is set aside and shuffled back in afterwards.</li>
<li>After dealing, shuffle the 2 <b>Market Day</b> cards into the market deck. Put the Food pile in the middle and turn <b>2 Food</b> face up beside it.</li>
<li>Shuffle the ${NREC} recipe cards and deal <b>${DEAL} face up</b>: these are the recipes for the whole game, and anyone can cook them. If one of the 5 Food categories is on none of them, shuffle and deal again. Put the rest back in the box.</li>
<li>Give the starting player the first-player marker. Play passes left.</li></ol>
<h2>The table</h2>
<ul><li><b>Your kitchen</b> (your rats and anything on them) is public. <b>Your hand</b> is secret. There is <b>no hand limit</b>.</li>
<li><b>Breeds:</b> every rat is a <b>Rex</b> <i class="bsym">${BSVG.grill}</i> (curl), <b>Hairless</b> <i class="bsym">${BSVG.cold}</i> (bald) or <b>Dumbo</b> <i class="bsym">${BSVG.pantry}</i> (big ear). The Sewer Rat's breed is undiscovered <i class="bsym">${BSVG.none}</i>. Inspections check one breed.</li>
<li><b>Rat deck:</b> face-down. Any rat leaving play is shuffled back into it, and anything on it is discarded.</li>
<li><b>Closed stalls:</b> a shut-down stall's hand stays on the table as a face-down pile.</li>
<li><b>Food</b> is a card in your hand; each belongs to one of 5 categories: <b>Carb, Protein, Veg, Dairy, Spice</b>. A recipe asks for categories, and any Food of that category fits (Bread, Noodles and Rice are all Carb). A recipe that lists a category twice needs two Food of it. Spent Food goes back to the Food pile. Cook a recipe's 3 Food for a Golden Spoon, or spend Food to feed rats and clear traps; it heals only with a Dumbo triple. It comes from rats' <b>Food</b> conditions, the All You Can Eat Market Day and the Food you take on your turn. If the Food pile is empty, there is no Food to take until some is spent.</li>
</ul>
<h2>Your turn</h2>
<ol><li><b>Resolve</b> cards on your rats: a Hot Chilli on your rat goes off (the rat goes back into the rat deck).</li>
<li><b>Crown:</b> if your rats weigh <b>${RK} or more</b> now, take a <b>Golden Spoon</b>. The first player to <b>${CROWNS} Golden Spoons</b> wins. Otherwise your heaviest rat goes back into the rat deck.</li>
<li><b>Each-turn Food:</b> each rat whose <b>Each turn while …</b> condition holds gives 1 Food.</li>
<li><b>Draw 1</b> market card. A Snap Inspection fires on you straight away. A <b>Market Day</b> card fires for everyone, then leaves the game, and you draw again.</li>
<li><b>Take 1 Food or 1 rat:</b>
 <ul><li><b>Food:</b> take one of the 2 face-up Food and turn up a new one. If you want neither, first put both under the pile and turn up 2 new ones (once a turn), then take one.</li>
 <li><b>Rat:</b> the top rat of the rat deck goes into your kitchen. If it's a <b>Rat Trap</b>, the trap goes in instead.</li></ul></li>
<li><b>Play cards:</b> as many as you like, but <b>you can attack each rival kitchen only once per turn</b>, and play only <b>one card on your own kitchen</b> (a Defend card, or Special Delivery to yourself). Firing an inspection, Poach, Muzzle and every other card aimed at a rival count as an attack; Poach counts only against the rival.</li>
<li><b>End:</b> a Territorial on your kitchen ends (discard it).</li></ol>
<p><b>Free at any point in your turn:</b> <b>cook</b> one recipe (play its 3 Food, take a Golden Spoon; once a turn); fire an inspection you armed last turn; feed rats (each rat once per turn); bait a Rat Trap with a rat, or pay 1 Food to send it away; use a Lookout Rat; fill a Pouch Rat's pouch.</p>
<p><b>Food conditions:</b> some rats show one, and each gives <b>1 Food</b>. <b>Each turn while …</b> (Street, Lookout, Grub, Runner, Fat, Pouch, Scavenger): at step 3 of your turn, if it holds, take 1 Food; it pays every turn it holds. The <b>Ratato</b> brings 1 Food to whoever's kitchen it comes into. The Sewer Rat counts as every breed for Food conditions (not for inspections or triples).</p>
<p><b>Triples:</b> while you hold 3 or more rats of one breed: <b>Rex</b> — your Rex rats can't be stolen or nerfed (Poach, Muzzle, Diet Pill, Disease, Hot Chilli); <b>Hairless</b> — when you take Food on your turn, also draw 1 market card; <b>Dumbo</b> — 1 Food heals 1 star (as part of playing cards, never above your starting stars).</p>
<p><b>Winning stars back:</b> <b>Last Resort</b>: eat one of your rats (it goes back into the rat deck) and regain stars equal to its weight. With a <b>Dumbo triple</b>, 1 Food also heals 1 star. Never above your <b>starting stars</b>.</p>
<p><b>Reactions</b> are played free on someone else's turn: <b>Grease the Palm</b> cancels an inspection aimed at you; <b>Wok Block</b> cancels any other attack aimed at you.</p>
<p><b>Kitchen size:</b> your kitchen has <b>${KCAP} places</b>; 3 rats of the same breed take only 2. A <b>full</b> kitchen can't take in a rat: you can't take one from the rat deck, and nobody can deliver or dump one into it (Special Delivery, Ratata Quente, Hot Ratato, Poach, Breeder). Pied Piper still passes rats, one in, one out; if a kitchen ends up over ${KCAP}, its owner sends rats of their choice back into the rat deck.</p>
<p><b>Market Days</b> are cards in the market deck. Whoever draws one reads it out: it happens to everyone at once, then the card leaves the game and that player draws again. Each one happens at most once a game.</p>
<p><b>Optional cards</b> (marked "optional" on the band) are for test games: Health Inspection ×3, Stink Bomb ×3 and the Market Days Stink Inspection and Inspector's Day Off (it lasts until the end of the round). To use them, shuffle them into the market deck. Market Days as a whole may be removed in a later version.</p>
<p><b>Cards on rats</b> (Muzzle, Disease, Diet Pill, Cat, Hot Chilli) stay with the rat wherever it goes: poached, dumped, passed. When the rat goes back into the rat deck, they're discarded. Spice Rats can't take them. <b>Deep Clean</b> clears every Muzzle, Disease, Diet Pill, Hot Chilli and Territorial from your kitchen.</p>
</div></section><section class="page rules"><div class="rcols">
<h2>Rats</h2>
<p>Every rat has a <b>breed</b>, a <b>weight</b> (counts towards Rat King), a <b>heat</b> (damage when its breed is inspected) and <b>Teeth</b> (for Scrap Fights; every rat has a different number, so fights never tie). Some have an ability.<br>
<b>Rat Trap</b> (3 in the rat deck): not a rat (no weight, heat, breed or Teeth). Whenever it comes off the rat deck — taking a rat, Breeder, Back Door, Special Delivery — it goes into the kitchen the rat was heading for and <b>takes one of the 5 places</b>. It can't be moved, fed or targeted. On your turn, free, <b>bait it</b> with one of your rats: the rat and the trap both go back into the rat deck. A weight-0 Ratato makes good bait. <b>Or pay 1 Food</b> (free, on your turn): the trap goes back into the rat deck.<br><b>Giant Rat</b> (1, weight 4): whoever takes it from the rat deck must pay 1 Food straight away, or it goes back into the rat deck.<br><b>Pouch Rat:</b> on your turn, free, tuck one of your weight-1 rats into its pouch (one at a time; not a Hog). The pouched rat takes <b>no kitchen place</b>, its weight still counts, its heat is ignored by inspections, and it has no ability while inside. It goes wherever the Pouch Rat goes; if the Pouch Rat goes back into the rat deck, so does the rat in its pouch.<br><b>Lookout Rat:</b> once on your turn, free, look at the top card of the market deck <b>or</b> the rat deck, and put it back.<br><b>Feeding:</b> only rats with a <b>Feed</b> ability can be fed (Hog, Runner, Breeder); pay the Food shown to use it. Each rat can be fed once per turn: turn it sideways, and straighten it at the start of your next turn.</p>
<h2>Inspections</h2>
<p>An inspection names a breed. The target loses stars equal to the <b>total heat of their rats of that breed</b>; no rats of that breed, nothing happens. Rats are never removed by an inspection.</p>
<ul><li><b>Scheduled Inspection:</b> arm it in front of you (your Attack). On your <b>next</b> turn fire it at a rival for free; if you don't, it expires at the end of that turn. Two-breed cards: pick one breed when you fire. Only one armed at a time.</li>
<li><b>Health Inspection</b> (optional *): a rival loses 1 star, whatever their rats.</li>
<li><b>Snap Inspections</b> fire on <b>you</b> the moment you draw them.</li>
<li>You can't fire at a boarded-up kitchen, or one you've already touched this turn.</li></ul>
<h2>Card types</h2>
<p>The band at the top of each card says how it's played: <b style="color:${SIDE.rival[1]}">Attack</b> (aimed at a rival), <b style="color:${SIDE.you[1]}">Defend</b> (on your own kitchen), <b style="color:${SIDE.either[1]}">Attack or Defend</b> (by where it goes), <b style="color:${SIDE.react[1]}">Reaction</b> (free, on others' turns), <b style="color:${SIDE.snap[1]}">Fires when drawn</b>. Each card's own text gives its effect.</p>
<h2>Scrap Fight</h2>
<ol><li>On your turn, challenge a rival who has a rat; you need one too. It's your attack on that kitchen this round.</li>
<li>Both pick your rats up into your hand so nobody sees which you choose, put one face-down, then reveal together. Put the others back.</li>
<li><b>Longer Teeth wins.</b> The winning rat goes back into its kitchen.</li>
<li><b>The losing rat goes back into the rat deck</b> (with any card tucked under it). Nobody loses a star.</li></ol>
<p>Whatever you send is at risk, so send a rat you can afford to lose, or one you think will win.</p>
<h2>Shutting down</h2>
<p>Lose your last star and your stall is shut down. Your rats go back into the rat deck. If someone placed Inheritance on you, they take 2 of your cards; the rest of your hand stays on the table face-down as a closed stall (Scavenger Rats can take from it).</p>
<p class="tag"><i>Rats can't be killed. They only ever move somewhere else.</i></p>
</div></section>`;

const UNDER = `<section class="page rules"><div class="rcols">
<h1>* Under test</h1>
<p>Everything marked * may still be changed, removed or added after playtests. Play the rules above as written; try these as variants and note what you think.</p>
<ul>
<li>* <b>Market Days</b> may be removed entirely.</li>
<li>* <b>Optional cards</b> (marked "optional" on the band): Health Inspection ×3, Stink Bomb ×3 and the Market Days Stink Inspection and Inspector's Day Off. Shuffle them into the market deck.</li>
<li>* <b>3 rats of one breed take 2 kitchen places.</b> Being tested; may go.</li>
<li>* <b>Rat discard pile:</b> rats leaving play go face-up onto a discard pile instead of being shuffled into the rat deck; shuffle the pile into a new rat deck only when the deck runs out.</li>
<li>* <b>Crown token:</b> take it when you end your turn on ${RK}+ rat weight; you're crowned at your next turn's Rat King check only if you have it and still have ${RK}+.</li>
<li>* <b>Scrap Fight:</b> whether the losing player also loses a star.</li>
<li>* <b>Food conditions:</b> which rats carry one, and the conditions themselves.</li>
<li>* <b>Rat Trap with Food:</b> instead of paying 1 Food to clear it, put the Food on the trap to catch the next rat of that breed a rival takes (sidelined).</li>
<li>* <b>Triples:</b> the three breed bonuses (Rex, Hairless, Dumbo).</li>
<li>* <b>Market Days when drawn:</b> how many copies of each, and whether All You Can Eat needs a second copy.</li>
<li>* <b>Possible new cards:</b> a swap card (swap a rat of equal weight with a rival), Ice Bucket (−1 heat on one of your rats), Moocher Rat (takes 1 Food from a rival), Jumping Rat (jumps into another kitchen), Copycat (use any rat's Feed ability once), Pickpocket Night (Market Day: everyone takes a random card from the player on their right).</li>
</ul>
</div></section>`;
// ---------- TEST KIT (21 Dec): every mode, method and card suggested so far, printed separately (out/test_kit.pdf) ----------
const KP = [], KM = [];
const kadd = (arr, n, c) => { for (let i = 0; i < n; i++) arr.push({ ...c }); };
kadd(KP, 2, { key: 'offmenu', side: 'menu', title: 'Off the Menu', icon: '🚫', mode: 'any mode', text: 'Turn one recipe <b>sideways</b>: nobody can cook it until the start of your next turn. Then turn it back. Only <b>one recipe at a time</b> can be sideways.' });
kadd(KP, 2, { key: 'askvendor', side: 'rival', title: 'Ask a Rival Vendor', icon: '🗣️', mode: 'any mode', text: 'Name a Food category and a rival. If they hold that Food, they <b>give you one</b>. If not, they <b>show you their Food</b>.' });
kadd(KP, 2, { key: 'swapshop', side: 'either', title: 'Swap Shop', icon: '🔄', mode: 'any mode', text: 'Look at a rival\'s Food and <b>swap 1 of yours for 1 of theirs</b>. You choose both.' });
kadd(KP, 2, { key: 'sniff', side: 'you', title: 'Sniff Test', icon: '👃', mode: 'any mode', text: 'Look at the top <b>3 Food</b> of the Food pile. Take 1; put the other 2 back on top in any order.' });
kadd(KP, 3, { key: 'borrow', side: 'rival', title: 'Borrow a Cup', icon: '🥣', mode: 'Food on the table', text: 'Take <b>1 Food</b> you name from a rival\'s pantry. Food already in a dish is safe.' });
kadd(KP, 3, { key: 'droppings', side: 'rival', title: 'Rat Droppings', icon: '💩', mode: 'Food on the table', text: 'Put on a rival\'s <b>unfinished dish</b>: it can\'t be finished while this is on it. On their turn they may bin 1 Food from their pantry to clean it off. Deep Clean removes it too.' });
kadd(KP, 2, { key: 'spoiled', side: 'rival', title: 'Spoiled!', icon: '🤢', opt: true, mode: 'Food on the table', text: 'Bin the <b>last Food</b> a rival put into an unfinished dish. (Backup if Rat Droppings is too weak.)' });
KP.push({ key: 'day_special', side: 'day', title: 'Daily Special', sub: 'Fires when drawn', icon: '📋', text: 'Turn the top recipe card of the box face up as an <b>extra recipe</b> until the next Market Day. <b>Then this card leaves the game and you draw again.</b>' });
const STYLES = [
  ['Noodle Bar', '🍜', ['Noodles', 'Chilli', 'Garlic'], 'Noodles + any Protein + any Spice'],
  ['Soup Kitchen', '🥣', ['Noodles', 'Fish', 'Chilli'], 'Carrot + any Carb + any Spice'],
  ['Bakery', '🥖', ['Bread', 'Cheese', 'Garlic'], 'Bread + any Dairy + any Veg'],
  ['Fish Shack', '🐟', ['Bread', 'Fish', 'Chilli'], 'Fish + any Carb + any Veg'],
  ['Rice Pot', '🍚', ['Fish', 'Garlic', 'Noodles'], 'Rice + any Protein + any Veg'],
  ['Spice House', '🌶️', ['Chilli', 'Cheese', 'Bread'], 'Ginger + any Carb + any Protein'],
];
for (const [name, icon, sig, csig] of STYLES) KP.push({ key: 'style', side: 'style', title: name, icon, mode: 'Restaurant styles',
  text: `Your <b>signature dish</b>: <b>${csig}</b>. Only you can cook it, for a Golden Spoon, as well as the shared recipes.<br><i>With plain-ingredient Food: ${sig.join(' + ')}.</i>` });
// mini cards
KM.push({ key: 'mysterymeat', side: 'food', title: 'Mystery Meat', icon: '❓', food: true, body: '<b>Counts as any one Food category</b> (or ingredient). Once it is in a dish it stays what you played it as. 1 in the Food pile.' });
KM.push({ key: 'larder', rat: true, title: 'Larder Raid Rat', w: 1, h: 1, teeth: 42, nest: 'grill', text: 'When it comes into a kitchen, that kitchen\'s owner takes <b>1 Food from any pantry</b>. (Food on the table)' });
const ING6 = ['Cheese', 'Bread', 'Chilli', 'Garlic', 'Noodles', 'Fish'];
for (let skip = 0; skip < 6; skip++) KM.push({ key: 'recipe5', side: 'recipe', title: 'Recipe of 5', icon: '📜', recipe: ING6.filter((_, i) => i !== skip), rnote: 'Food on the table: deal 3 of these 6.' });
// Plain-ingredient Food (the Food up to L4.5): 6 ingredients x 6, needed for the recipes of 5
[['Cheese', '🧀'], ['Bread', '🍞'], ['Chilli', '🌶️'], ['Garlic', '🧄'], ['Noodles', '🍜'], ['Fish', '🐟']].forEach(([n, icon]) => { for (let i = 0; i < 6; i++) KM.push({ key: 'food', side: 'food', title: n, food: true, cat: 'plain Food', emoji: icon, tint: '#666', body: `<b>${n}</b> only, no category. For <b>Food on the table</b>: use these 36 with the Recipes of 5.` }); });
const MODES = `<section class="page rules"><div class="rcols">
<h1>Test kit: modes and methods</h1>
<p>Everything here is a variant to try against the standard rules. Play one change at a time where you can, so you know what made the difference. Fill in a scorecard after every game.</p>
<h2>1. Standard (L4.8, the simple turn)</h2><p>The rules in the main booklet: draw 1 card; take 1 Food or the top rat; then play any cards. ${DEAL} recipes of 3 Food categories face up; first to ${CROWNS} Golden Spoons; a crown spoon costs your heaviest rat; Rat King ${RK}; ${KCAP} places; 7 stars, 8 with 5 or 6 players.</p>
<h2>2. The old turn (L4.7)</h2><p>Draw 1 card, then <b>one choice</b>: play any cards, <b>or</b> take the top rat, <b>or</b> go to market (draw 1 card and take 1 Food: a face-up one or the top of the pile). First to <b>3</b> spoons; 5 stars each; a crown spoon costs nothing. Known fault: keeping no rats and going to market every turn is too strong.</p>
<h2>3. Pantry and Food belt</h2><p><b>Setup:</b> lay <b>4 Food in a line</b> beside the pile: the belt. It replaces the 2 face-up Food and their swap. Your Food always lies face up in front of you: your <b>pantry</b>.<br><b>One recipe at a time:</b> at the start of your turn, straight after the Rat King check and before any Food comes in, take a recipe card from the table if you have none (turn up a new one), then move any Food it needs from your pantry onto it. <b>Food on a recipe is safe and stays there.</b> Food that comes in during your turn, from the belt or from a rat, waits in the pantry until your next turn. Recipe complete: it is a Golden Spoon (its Food goes back to the pile). Pick your next one.<br><b>Taking Food:</b> first you may <b>swap 1 Food from your pantry for any on the belt</b>. Then take the one <b>at the end</b>, close up the line and add a new Food at the back.<br><b>Pantry thieves:</b> <b>Kleptomaniac</b> takes 1 Food of your choice from a rival's pantry, or a random card from their hand. <b>Any rat you send into a rival's kitchen</b> (Ratata Quente, Hot Ratato, Special Delivery) eats 1 Food of your choice from their pantry: it goes back to the pile. Board Up and Wok Block stop both. Everything else as standard.</p>
<h2>4. Food on the table</h2><p>Food lies <b>face up</b> in front of you (your pantry). Once a turn, put 1 Food into a dish: start a new row or add to one you started. Food in a dish can't move or be spent. A row that matches a recipe is cooked at once. Swap the Food pile for the 36 plain-ingredient Food in this kit. Deal <b>3 Recipes of 5</b> and turn <b>3 Food</b> face up beside the pile. Cards for this mode: Borrow a Cup, Rat Droppings, Spoiled!, Larder Raid Rat. Existing cards also reach Food: a <b>Cat</b> can guard a dish; <b>Kleptomaniac</b> can take 1 Food from a pantry instead; <b>Board Up</b> covers your pantry and dishes; <b>Deep Clean</b> removes Rat Droppings.</p>
<h2>5. Shared menu</h2><p>When you cook, <b>take the recipe card</b>: it is that spoon. Turn up the next recipe from the box. Each recipe can be cooked once. Use 6 recipes face up and 3 face-up Food.</p>
<h2>6. No recipes</h2><p>Leave the recipe cards in the box. Spoons come only from the crown (first to ${CROWNS}). Food is only for rats.</p>
<h2>7. Feed rats for weight</h2><p>Meant for the Full Pantry mode, but it can be tried here. Free on your turn: tuck <b>1 Food</b> under any of your rats that has none: <b>+1 weight</b>. Kitchen <b>3 places</b>. The Food goes with the rat if it moves, and back to the Food pile when the rat goes back into the rat deck. The Hog Rat keeps its own Feed.</p>
<h2>8. Rats wake with Food</h2><p>A rat that comes into your kitchen is <b>asleep</b>: no ability, no Food condition. Tuck Food under it to wake it: <b>1 Food</b>, or <b>2</b> for Fat, Alpha, Breeder, Feral, Spice and Pouch Rats. Don't combine with mode 7.</p>
<h2>9. Restaurant styles</h2><p>At setup each player picks a style card and puts it face up. Only you can cook your signature dish; you can cook the shared recipes too.</p>
<h2>10. Haggling</h2><p>Once on your turn, trade Food with one other stall: any deal you both accept. (Trading rats: don't, for now.)</p>
<h2>11. Cooking draws a rat</h2><p>When you cook, the smell draws the <b>top rat of the rat deck</b> into your kitchen (not into a full kitchen).</p>
<h2>New cards in this kit</h2><p>Off the Menu ×2, Ask a Rival Vendor ×2, Swap Shop ×2, Sniff Test ×2, Daily Special ×1 (a Market Day), Mystery Meat ×1 (shuffle into the Food pile) work in any mode. Borrow a Cup ×3, Rat Droppings ×3, Spoiled! ×2 (optional) and the Larder Raid Rat need Food on the table. Restaurant style ×6. Plain-ingredient Food ×36 and Recipes of 5 ×6.</p>
</div></section>`;
const SCORE = `<section class="page rules"><div class="scwrap">
<h1>Playtest scorecard</h1>
<p>One line per game; copy this page as needed. Ratings 1 (poor) to 7 (great): everyone at the table writes one before talking it over, then take the middle value.</p>
<table class="score"><tr><th>Date</th><th>Mode(s)</th><th>Players</th><th>Rounds</th><th>First out (round)</th><th>Winner: dish / crown spoons</th><th>Fun</th><th>Tense at the end</th><th>Choices mattered</th><th>Waiting OK</th><th>Play again?</th></tr>
${('<tr>' + '<td></td>'.repeat(11) + '</tr>').repeat(14)}</table>
<h2>How to decide between modes</h2>
<ol><li>Play each candidate at least <b>3 times</b> with the same group, in a different order each night.</li>
<li>Change <b>one thing at a time</b>: Standard vs the Pantry and Food belt; then recipes vs no recipes.</li>
<li>After each game, everyone writes their ratings before talking it over.</li>
<li>At the end of the night, everyone ranks the modes they played.</li>
<li>A mode wins if it rates higher on <b>Fun</b> and <b>Play again</b> and is no worse on waiting time. Ties go to the simpler rules.</li>
<li>Note every rules question someone asked: a mode that needs many explanations costs more than its rating shows.</li></ol>
</div></section>`;
const KIT = [...KP, ...KM];
const ALL = [...POKER, ...MINI];
const pages = [...sheets(ALL, 'rot'), RULES, UNDER];
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Rat's Kitchen long mode — print-and-play</title><style>${css}</style></head><body>${pages.join('')}</body></html>`;
fs.writeFileSync(path.join(OUT, 'cards.html'), html);
fs.writeFileSync(path.join(OUT, 'test_kit.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Rat's Kitchen — test kit</title><style>${css}.scwrap{font-size:8.6pt;line-height:1.35}.score{border-collapse:collapse;width:100%;font-size:7.6pt;margin:3mm 0 5mm}.score td,.score th{border:0.3mm solid #555;padding:1.2mm;height:8mm;vertical-align:top}</style></head><body>${[...sheets(KIT, 'rot'), MODES, SCORE].join('')}</body></html>`);
console.log(`test kit: ${KP.length} market-size + ${KM.length} small cards`);
console.log(`poker ${POKER.length} cards (${Math.ceil(POKER.length / 9)} sheets), mini ${MINI.length} cards (${Math.ceil(MINI.length / 16)} sheets), market ${M.length}`);

// ---------- web version for phones: public/art.html (served at /art) ----------
WEB = true;
const webPages = [...sheets(ALL, 'rot'), RULES];
const files = require('./prompts').jobs.map(j => j.file);
const webCss = `@media screen{body{background:#ddd}#sheets{transform-origin:0 0}.page{background:#fff;margin:0 auto 8mm;box-shadow:0 1mm 4mm #0003}}
#bar{position:sticky;top:0;z-index:9;background:#1d1b19;color:#fff;font:14px/1.35 system-ui,sans-serif;padding:10px 12px}
#bar h1{font-size:16px;margin:0 0 6px}#bar button{font:600 14px system-ui;border:0;border-radius:8px;padding:9px 12px;margin:6px 6px 0 0;background:#f2c43d;color:#1d1b19}
#bar button:disabled{opacity:.4}#prog{height:8px;background:#444;border-radius:4px;margin-top:8px;overflow:hidden}#prog i{display:block;height:100%;width:0;background:#7cc04b}
#msg{font-size:12.5px;opacity:.85;margin-top:6px}.art img{width:100%;height:100%;object-fit:cover;display:block}
@media print{#bar{display:none}body{background:#fff}#sheets{transform:none!important;height:auto!important}}`;
const webJs = `const FILES=${JSON.stringify(files)};const got={};let running=false,lock=null;
const $=id=>document.getElementById(id);
function fit(){const s=Math.min(1,(innerWidth-8)/document.querySelector('.page').offsetWidth);const sh=$('sheets');sh.style.transform='scale('+s+')';sh.style.height=(sh.scrollHeight*s)+'px';}
addEventListener('resize',fit);addEventListener('load',fit);
function show(f,url){document.querySelectorAll('[data-art="'+f+'"]').forEach(d=>{d.innerHTML='<img src="'+url+'">';d.classList.remove('vec');});}
function status(){const n=Object.keys(got).length;$('prog').firstChild.style.width=(100*n/FILES.length)+'%';$('count').textContent=n+' of '+FILES.length+' pictures';$('zip').disabled=!n;}
async function wake(){try{if('wakeLock' in navigator){lock=await navigator.wakeLock.request('screen');}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(running&&document.visibilityState==='visible')wake();});
async function start(){if(running)return;running=true;$('go').disabled=true;await wake();
 for(const f of FILES){if(got[f])continue;$('msg').textContent='Drawing '+f.replace(/_/g,' ')+'… keep this screen open.';
  let ok=false;for(let t=0;t<4&&!ok;t++){try{const r=await fetch('/artimg/'+f+'.jpg');if(!r.ok)throw 0;const b=await r.blob();got[f]=b;show(f,URL.createObjectURL(b));ok=true;}catch(e){$('msg').textContent='Retrying '+f+'…';await new Promise(r=>setTimeout(r,8000));}}
  status();}
 running=false;$('msg').textContent='All done. Download the art, or Print → Save as PDF (A4, scale 100%, no margins).';try{lock&&lock.release();}catch(e){}}
const CRC=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
const crc=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0;};
async function zip(){const parts=[],cent=[];let off=0;const enc=new TextEncoder();
 for(const f of FILES){if(!got[f])continue;const d=new Uint8Array(await got[f].arrayBuffer()),nm=enc.encode('art/'+f+'.jpg'),c=crc(d);
  const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nm.length,true);
  parts.push(h.buffer,nm,d);const e=new DataView(new ArrayBuffer(46));e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint32(16,c,true);e.setUint32(20,d.length,true);e.setUint32(24,d.length,true);e.setUint16(28,nm.length,true);e.setUint32(42,off,true);
  cent.push(e.buffer,nm);off+=30+nm.length+d.length;}
 const cs=cent.reduce((a,b)=>a+(b.byteLength||b.length),0),n=cent.length/2,z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,n,true);z.setUint16(10,n,true);z.setUint32(12,cs,true);z.setUint32(16,off,true);
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([...parts,...cent,z.buffer],{type:'application/zip'}));a.download='ratskitchen-art.zip';a.click();}
function printIt(){$('sheets').style.transform='none';$('sheets').style.height='auto';print();setTimeout(fit,500);}
(async()=>{for(const f of FILES){try{const r=await fetch('/artimg/'+f+'.jpg?cached=1');if(r.ok){const b=await r.blob();got[f]=b;show(f,URL.createObjectURL(b));}}catch(e){}}status();})();`;
const webHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rat's Kitchen — card art</title><style>${css}${webCss}</style></head><body>
<div id="bar"><h1>Rat's Kitchen · print-and-play</h1><div id="count">0 pictures</div><div id="prog"><i></i></div>
<button id="go" onclick="start()">Make the art (≈20 min)</button><button id="zip" onclick="zip()" disabled>Download art (zip)</button><button onclick="printIt()">Print / Save PDF</button>
<div id="msg">Press “Make the art” and keep this screen open. Pictures already made load straight away. The drawings shown now are stand-ins.</div></div>
<div id="sheets">${webPages.join('')}</div><script>${webJs}</script></body></html>`;
fs.writeFileSync(path.join(__dirname, '..', '..', 'public', 'art.html'), webHtml);
console.log('wrote public/art.html (' + files.length + ' pictures)');

(async () => {
  const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.goto('file://' + path.join(OUT, 'cards.html')); await pg.waitForTimeout(500);
  // overflow check: any card whose text runs past its box
  const over = await pg.$$eval('.card', cs => cs.filter(c => c.scrollHeight > c.clientHeight + 1).map(c => c.querySelector('.title,.mband span')?.innerText));
  const cut = await pg.$$eval('.page.rules .rcols', rs => rs.filter(r => r.scrollWidth > r.clientWidth + 2 || r.scrollHeight > r.clientHeight + 2).length); if (cut) console.log('RULES PAGE OVERFLOW:', cut);
  if (over.length) console.log('OVERFLOW:', [...new Set(over)].join(', '));
  await pg.pdf({ path: path.join(OUT, 'cards.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  await pg.goto('file://' + path.join(OUT, 'test_kit.html')); await pg.waitForTimeout(500);
  const over2 = await pg.$$eval('.card', cs => cs.filter(c => c.scrollHeight > c.clientHeight + 1).map(c => c.querySelector('.title,.mband span')?.innerText));
  if (over2.length) console.log('KIT OVERFLOW:', [...new Set(over2)].join(', '));
  await pg.pdf({ path: path.join(OUT, 'test_kit.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  await b.close(); console.log('wrote', path.join(OUT, 'cards.pdf'));
})();
