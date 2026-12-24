// Rat's Kitchen, the slim game (L5.0): print and play. Card words come from game/cardtext.js and counts from LONG_DEFAULTS in server.js,
// so the printed cards always match the online table. Usage: node tools/print/build_slim.js -> tools/print/out/slim.html + slim.pdf
// Cards 44 x 67 mm (1 mm under a 45 x 68 mini Euro sleeve), printed sideways, 18 per A4: 4 market sheets, 2 rat sheets, 1 sheet of traps and tokens.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { art } = require('./art'), T = require('../../game/cardtext');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'server.js'), 'utf8'), D = eval('(' + src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1] + ')');
const VERSION = (src.match(/VERSION = '([^']+)'/) || [])[1] || 'L5.0', OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const CW = 44, CH = 67, SPOONS = +D.CROWNS, KING = +D.THRESH, PLACES = +D.KCAP, FEEDS = +D.FEEDN, HAND = +D.HANDMK, stars = D.STARSBYP.split(',').map(Number);
// the counts are read off a deck that the live engine deals
for (const [k, v] of Object.entries(D)) process.env[k] = v;
const G = require('../../game/engine').newGame(['a', 'b', 'c'].map(id => ({ id, name: id, bot: true }))), MN = {}, RN = {};
for (const c of [...G.deck, ...G.players.flatMap(p => p.hand)]) MN[c.card] = (MN[c.card] || 0) + 1;
for (const b of [...G.bins, ...G.alley]) RN[b.rat.kind] = (RN[b.rat.kind] || 0) + 1;
const BREED = {
  rex: ['Rex', '<svg viewBox="0 0 24 24"><path d="M12 12m-1.2 0a1.2 1.2 0 1 0 2.4 0a3.4 3.4 0 1 0-6.8 0a5.6 5.6 0 1 0 11.2 0a7.8 7.8 0 1 0-15.6 0" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>', 'grill'],
  hair: ['Hairless', '<svg viewBox="0 0 24 24"><path d="M12 2.8c4.6 0 7.4 6.2 7.4 10.4a7.4 7.4 0 0 1-14.8 0C4.6 9 7.4 2.8 12 2.8z" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M8.8 8.6c.8-1.7 1.9-2.6 3.2-2.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>', 'cold'],
  dumbo: ['Dumbo', '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2.4a9.6 9.6 0 1 0 0 19.2a9.6 9.6 0 1 0 0-19.2zM13.4 6.6a4.6 4.6 0 1 1 0 9.2a4.6 4.6 0 1 1 0-9.2z" fill="currentColor"/></svg>', 'pantry'],
};
const B = Object.keys(BREED);
// ---------- market deck ----------
const M = [], ORDER = ['cat', 'boardup', 'wok', 'lastresort', 'delivery', 'hotratato', 'poach', 'chilli', 'territorial', 'klepto'];
for (const k of ORDER) for (let i = 0; i < MN[k]; i++) M.push({ k });
for (let i = 0; i < MN.sched1; i++) M.push({ k: 'sched1', breed: B[i % 3] });
for (let i = 0; i < MN.wd_snap; i++) M.push({ k: 'wd_snap', breed: B[i % 3] });
// ---------- rat deck: 12 of each breed, with the hot rats and the weight spread evenly ----------
const R = [], RB = { fat: '0120120', giant: '2', grub: '1201', runner: '0120', plain: '1201', hog: '2012', ratato: '2120', lookout: '012', breeder: '012', pouch: '01' };
const STAT = { fat: ['Fat Rat', 2, 2], giant: ['Giant Rat', 4, 2], hog: ['Hog Rat', 1, 1], runner: ['Runner Rat', 1, 1], grub: ['Grub Rat', 1, 2], plain: ['Street Rat', 1, 1], lookout: ['Lookout Rat', 1, 1], breeder: ['Breeder Rat', 1, 1], pouch: ['Pouch Rat', 1, 1], ratato: ['Ratato', 0, 1] };
for (const [k, bs] of Object.entries(RB)) { if (bs.length !== RN[k]) throw new Error(`${k}: ${bs.length} printed, ${RN[k]} in the game`); for (const b of bs) R.push({ k, rat: true, breed: B[+b] }); }
const TRAPS = Array.from({ length: RN.trap }, () => ({ k: 'trap', rat: true }));
for (const b of B) { const n = R.filter(r => r.breed === b).length; if (n !== 12) throw new Error(`${b}: ${n} rats`); }

{ const a = Object.values(MN).reduce((x, y) => x + y), b = Object.values(RN).reduce((x, y) => x + y); if (a !== M.length || b !== R.length + TRAPS.length) throw new Error(`printed ${M.length} + ${R.length + TRAPS.length}, in the game ${a} + ${b}`); }

// ---------- faces ----------
const BOLT = '<svg viewBox="0 0 24 24"><path d="M13.500 2 5 13.500h5.500L9.500 22 19 9.800h-6z" fill="currentColor"/></svg>';
const top = (svg, on) => on ? svg.replace('xMidYMid slice', 'xMidYMin slice') : svg;   // the inspector keeps his head when the picture is cropped
const sym = b => `<i class="sym">${BREED[b][1]}</i>`;
function market(c) {
  const t = T.CARDS[c.k], co = t.c == null ? { name: T.SNAP.name, color: T.SNAP.color, icon: BOLT } : T.COURSES[t.c], long = T.plain(t.x).length > 170;
  return `<div class="card" style="--c:${co.color}"><div class="band${t.c == null ? ' nc' : ''}"><i>${co.icon}</i><b>${co.name}</b></div><div class="in"><div class="ttl">${t.t}</div>
    <div class="art" style="height:${long && c.breed ? 13 : c.breed ? 19 : T.plain(t.x).length > 125 ? 19 : 23.5}mm">${top(art(c.k === 'wd_snap' ? 'snap' : c.k === 'hotratato' ? 'quente' : c.k), c.breed)}</div>${c.breed ? `<div class="brd">${sym(c.breed)}<b>${BREED[c.breed][0]}</b></div>` : ''}<div class="txt${long ? ' sm' : ''}">${t.x}</div></div></div>`;
}
function rat(c) {
  if (c.k === 'trap') return `<div class="card rat"><div class="rhead"><b>Rat Trap</b></div><div class="in"><div class="art" style="height:19mm">${art('trap')}</div><div class="txt">${T.RATS.trap}</div></div></div>`;
  const [name, w, h] = STAT[c.k];
  return `<div class="card rat"><div class="rhead"><b>${name}</b></div><div class="in"><div class="stats"><span class="st"><b class="w">${w}</b><i>weight<br>if fed</i></span><span class="st"><b class="h">${h}</b><i>heat</i></span></div>
    <div class="art" style="height:${T.RATS[c.k].length > 140 ? 15.5 : 19.6}mm">${art(c.k, { breed: BREED[c.breed][2] })}</div><div class="brd">${sym(c.breed)}<b>${BREED[c.breed][0]}</b></div><div class="txt">${T.RATS[c.k]}</div></div></div>`;
}
const ci = i => `<span class="ci" style="color:${T.COURSES[i].color}">${T.COURSES[i].icon}</span>`;
const co = i => `<b style="color:${T.COURSES[i].color}">${T.COURSES[i].name}</b>`;
const REF = `<div class="card ref"><div class="rhead"><b>Your turn</b><i>${SPOONS} spoons win</i></div><div class="in"><ol>
  <li><b>Score</b> 1 Golden Spoon if you can. (Hot Chilli goes off first.)<ul><li><b>Full menu:</b> ${ci(0)}${ci(1)}${ci(2)} on your rats. Those 3 Food go.</li><li><b>Rat King:</b> fed rats weigh ${KING}+. The heaviest one leaves.</li></ul></li>
  <li><b>Draw 1</b> card.</li><li><b>Take</b> 1 more card <b>or</b> the top rat.</li><li><b>Play</b> any cards: hit each rival once at most. <b>Feed</b> up to ${FEEDS} cards to your rats.</li></ol>
  <p><b>Hungry rats</b> don't count for Rat King. Their heat still counts.</p><p><b>Inspected:</b> lose stars for the heat of that breed, and 1 of those rats.</p></div></div>`;
const face = c => c.ref ? REF : c.rat ? rat(c) : market(c);

// ---------- sheets: 3 x 6 cards turned sideways ----------
const marks = (ml, mt, cols, rows, W, H) => { let m = ''; for (let i = 0; i <= cols; i++) { const x = ml + i * W; m += `<i class="v" style="left:${x}mm;top:${mt - 6}mm"></i><i class="v" style="left:${x}mm;top:${mt + rows * H + 1}mm"></i>`; }
  for (let j = 0; j <= rows; j++) { const y = mt + j * H; m += `<i class="hl" style="top:${y}mm;left:${ml - 6}mm"></i><i class="hl" style="top:${y}mm;left:${ml + cols * W + 1}mm"></i>`; } return m; };
const ML = (210 - 3 * CH) / 2, grid = (cards, mt, rows) => `${marks(ML, mt, 3, rows, CH, CW)}<div class="grid" style="left:${ML}mm;top:${mt}mm;grid-template-columns:repeat(3,${CH}mm);grid-auto-rows:${CW}mm">${cards.map(c => `<div class="rot">${face(c)}</div>`).join('')}</div>`;
const note = s => `<div class="pnote">${s} · print at 100%, no scaling · ${VERSION}</div>`;
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const mk = chunk([...M, ...Array.from({ length: 6 }, () => ({ ref: true }))], 18), rk = chunk(R, 18), mt = (297 - 6 * CW) / 2;
const sheet = (cards, label) => `<section class="page">${grid(cards, mt, Math.ceil(cards.length / 3))}${note(label)}</section>`;
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.200l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.400l-6.100 3.400 1.400-6.800L2.200 9.300l6.900-.8z" fill="#e8a320" stroke="#8a5a08" stroke-width=".8" stroke-linejoin="round"/></svg>';
const SPOON = '<svg viewBox="0 0 24 24"><g transform="rotate(35 12 12)"><ellipse cx="12" cy="6.300" rx="3.700" ry="5" fill="#e8c04a" stroke="#8a6508" stroke-width=".8"/><path d="M12 11.300v10.200" stroke="#8a6508" stroke-width="2.800" stroke-linecap="round"/><path d="M12 11.300v10.200" stroke="#e8c04a" stroke-width="1.500" stroke-linecap="round"/></g></svg>';
const nS = Math.max(...stars) * 6, nG = 6 * SPOONS, tok = [...Array(nS).fill(STAR), ...Array(nG).fill(SPOON), '<b>First</b>'], TS = 18, TC = 11, TL = (210 - TS * TC) / 2, tt = 20 + CW + 14, tr = Math.ceil(tok.length / TC);
const tokens = `<section class="page">${grid(TRAPS, 20, 1)}${marks(TL, tt, TC, tr, TS, TS)}<div class="grid" style="left:${TL}mm;top:${tt}mm;grid-template-columns:repeat(${TC},${TS}mm);grid-auto-rows:${TS}mm">${tok.map(t => `<div class="tok">${t}</div>`).join('')}</div>
  <div class="tnote" style="top:${tt + tr * TS + 9}mm">${TRAPS.length} Rat Traps for the rat deck · ${nS} stars · ${nG} Golden Spoons · 1 first-player marker. Coins or beads work just as well as the stars.</div>${note('Rat Traps and tokens')}</section>`;

// a rat with its Food tucked under it, drawn from the real card faces
const fig = ([r, ...food], cap) => { const up = 5.300, n = food.length; return `<div class="fig"><div class="pile">${food.map((k, i) => `<div style="position:absolute;top:${(2 - n + i) * up}mm;height:9mm;width:27mm;overflow:hidden">${market({ k }).replace('class="card"', 'class="card mini"')}</div>`).join('')}<div style="position:absolute;top:${2 * up}mm;width:27mm;height:38.400mm;overflow:hidden">${rat(r).replace('class="card rat"', 'class="card rat mini"')}</div></div>${cap}</div>`; };
// ---------- rules, 2 pages ----------
const list = ks => ks.map(k => `${T.CARDS[k].t} ${MN[k]}`).join(', ');
const RULES = `<section class="page rules"><header><h1>Rat's Kitchen</h1><p>3 to 6 players, best with 4 to 6 · aiming for 30 minutes</p></header>
<p class="lead">You run a stall at the night market, and your kitchen is full of rats. Feed them, serve up a full menu, and send the Health Inspector to everyone else.</p>
<div class="cols">
<h2>How to win</h2>
<p>Be the first to <b>${SPOONS} Golden Spoons</b>. At the <b>start of your turn</b>, take one if you can. There are two ways:</p>
<ul><li><b>Serve a full menu.</b> Your rats are holding a ${co(0)}, a ${co(1)} and a ${co(2)} between them. Discard one of each: you pick which. The rats stay, hungry again.</li>
<li><b>Be Rat King.</b> Your fed rats weigh <b>${KING} or more</b> together. Your heaviest fed rat goes back into the rat deck, and its Food is discarded. (A tie? You pick.)</li></ul>
<p>Ready for both? Take one spoon and choose which. You only score at the start of your turn, so whatever you build has to survive everyone else's turns first.</p>
<p>If every other stall has been shut down, the last one open wins.</p>
<h2>Set up</h2>
<ol><li>Shuffle the <b>market deck</b> (${M.length} cards) and the <b>rat deck</b> (${R.length + TRAPS.length} cards). Put them side by side, face down, with room for a discard pile.</li>
<li>Take <b>${stars[1]} stars</b> each, or <b>${stars[2]}</b> each with 5 or 6 players.</li>
<li>Deal <b>${HAND} market cards</b> each. If you're dealt a Snap Inspection, set it aside and take another card. Shuffle the Snaps back in when everyone has ${HAND}.</li>
<li>Take a Your turn card each. Pick who starts. Play goes to the left.</li></ol>
<h2>Your turn</h2>
<ol><li><b>Score.</b> If a rival put a Hot Chilli on one of your rats, it goes off now. Then take a Golden Spoon if you can.</li>
<li><b>Draw 1 card.</b> Grub Rats and Street Rats may give you more.</li>
<li><b>Take 1 more card, or bring in the top rat</b> of the rat deck.</li>
<li><b>Play and feed</b>, in any order:<ul><li>Play as many cards as you like, but <b>hit each rival only once</b>. Any card you aim at a rival, their rats or their kitchen is a hit, and so is sending them the inspector.</li>
<li>Feed up to <b>${FEEDS} cards</b> to your rats.</li></ul></li></ol>
<p>Then the next player goes. There is no limit to your hand.</p>
<h2>Every card is also Food</h2>
<p>You can play a market card for what it says, <b>or</b> feed it to one of your rats. Fed, all that matters is the course in its coloured band:</p>
<p class="crs">${[0, 1, 2].map(i => `${ci(i)}${co(i)}: ${['cards for your own kitchen', 'cards that move rats', 'trouble for rivals'][i]}`).join('<br>')}</p>
<div class="figs">${fig([{ k: 'runner', breed: 'rex' }], '<b>Hungry</b><br>weighs 0')}${fig([{ k: 'runner', breed: 'rex' }, 'cat'], '<b>Fed</b> a Starter<br>weighs 1')}${fig([{ k: 'hog', breed: 'dumbo' }, 'cat', 'hotratato'], '<b>Hog</b> with 2 Food<br>weighs 2')}</div>
<ul><li>To feed a rat, <b>slide the card under it</b> so the band sticks out at the top. Cards played on a rat (Cat, Hot Chilli) go <b>on top</b>, so you can tell them apart.</li>
<li>A rat holds <b>1 Food</b>. A Hog Rat holds 3.</li>
<li>Food stays put until you serve it, a rival's rat eats it, or its rat leaves. Then it's discarded. If a rat moves to another kitchen, its Food goes with it.</li>
<li><b>Rats come in hungry.</b> A hungry rat doesn't count for Rat King. Everything else about it still works: it takes a place, its ability is on and its heat counts.</li></ul>
</div>${note('Rules, page 1 of 2')}</section>
<section class="page rules"><div class="cols">
<h2>Your rats</h2>
<p>Every rat has a <b>weight</b> (for Rat King), a <b>heat</b> (the stars it can cost you) and a breed: ${B.map(b => `${sym(b)} <b>${BREED[b][0]}</b>`).join(', ')}. Most have an ability, printed on the card.</p>
<ul><li>Your kitchen has <b>${PLACES} places</b>. Each rat takes one. A full kitchen can't take in a rat in any way.</li>
<li>A rat that goes <b>back into the rat deck</b> is shuffled in. Sliding it face down into the middle is enough. Anything on it or under it is discarded.</li>
<li><b>Rat Trap:</b> not a rat, so it has no weight, heat or breed. It goes into the kitchen the rat was meant for and takes a place. On your turn, get rid of it: send one of your rats back with it, or discard 1 card. The trap goes back into the rat deck.</li>
<li>You can use <b>one Breeder and one Lookout a turn</b>, however many you have.</li>
<li>Whatever happens to a <b>Pouch Rat</b> happens to the rat in its pouch: they move, or go back, together.</li></ul>
<h2>The inspector</h2>
<p><b>Scheduled Inspection.</b> Play it face up in front of you: one at a time. On your next turn, send the inspector to any rival. That's your hit on them. If you don't send him that turn, discard the card.</p>
<ul><li>They lose <b>stars equal to the heat</b> of all their rats of that breed, fed or hungry.</li><li>Then <b>you pick one of those rats</b>. It goes back into the rat deck.</li><li>No rats of that breed? Nothing happens.</li></ul>
<p><b>Snap Inspection.</b> It fires on <b>you</b> the moment you draw it. If you have any rats of its breed, you lose 1 star, and you pick one of them to go back into the rat deck. You don't draw another card for it.</p>
<h2>Staying open</h2>
<ul><li><b>Board Up:</b> until your next turn, rivals can't hit you in any way.</li>
<li><b>Wok Block:</b> play it from your hand at any time. The card or inspection aimed at you does nothing, and both cards are discarded.</li>
<li><b>Cat:</b> guards its rat from one card or from being taken by the inspector. You still lose the stars. It guards the rat, not the Food under it.</li>
<li><b>Last Resort</b> is the only way to win stars back.</li></ul>
<h2>Shut down</h2>
<p>Lose your last star and your stall shuts. Your rats go back into the rat deck. Your hand and your rats' Food are discarded.</p>
<h2>If a deck runs out</h2>
<p>Shuffle the discard pile into a new market deck. If the rat deck is empty, nobody can bring in a rat until one goes back.</p>
<h2>An example turn</h2>
<p>You start with a fed Fat Rat (2), a Hog Rat with 2 Food (2) and a hungry Ratato. That's 4: you're Rat King. Take a Golden Spoon. Two rats tie as heaviest, so you choose to send back the Fat Rat. You draw 1 card, then bring in the top rat: a Runner. You feed it, and draw 1 card for that. You feed the Hog a third Food: it now holds a Starter, a Main and a Dessert. Last, you play Ratata Quente to throw the Ratato into a rival's kitchen. They draw 1 card for it, but it eats their only Dessert. Leave you alone now, and next turn you can serve a full menu.</p>
<h2>What's in the decks</h2>
<p><b>Market deck, ${M.length}.</b> ${co(0)}: ${list(['cat', 'boardup', 'wok', 'lastresort'])}. ${co(1)}: ${list(['delivery', 'hotratato', 'poach'])}. ${co(2)}: ${list(['chilli', 'territorial', 'klepto', 'sched1'])} (${MN.sched1 / 3} per breed). No course: ${list(['wd_snap'])} (1 per breed).</p>
<p><b>Rat deck, ${R.length + TRAPS.length}.</b> ${Object.keys(RB).map(k => `${STAT[k][0].replace(' Rat', '')} ${RN[k]}`).join(', ')}, Rat Trap ${TRAPS.length}. ${R.length / 3} rats of each breed.</p>
<h2>Print and cut</h2>
<p>Pages 3 to 6: the market deck and 6 Your turn cards. Pages 7 and 8: the rats. Page 9: Rat Traps and tokens. Page 10: a scorecard. Print at 100% on thick paper, or on plain paper and use 45 × 68 mm sleeves. Use a different sleeve colour for each deck, or mark the backs.</p>
</div><p class="tag">Rats can't be killed. They only ever move somewhere else.</p>${note('Rules, page 2 of 2')}</section>`;

// ---------- scorecard ----------
const row = n => '<tr>' + '<td></td>'.repeat(n) + '</tr>';
const SCORE = `<section class="page rules score"><h1>Playtest scorecard</h1>
<p>One line a game. Everyone writes their marks from 1 (poor) to 7 (great) before you talk about it. Put the middle mark here.</p>
<table><tr><th>Date</th><th>Players</th><th>Rounds</th><th>Minutes</th><th>First stall shut (round)</th><th>Winner's spoons: menu / Rat King</th><th>Fun</th><th>My choices mattered</th><th>Close at the end</th><th>Waiting was fine</th><th>Would play again</th></tr>${row(11).repeat(9)}</table>
<h2>Watch for these</h2>
<table class="q"><tr><th>Question</th><th>What you saw</th></tr>${['Did anyone forget that hungry rats don\'t count for Rat King, or that their heat does?', 'Could you see at a glance who was about to score?', 'Did people play cards as often as they fed them? Which card was only ever fed?', 'Losing a rat to the inspector: fun, or did it feel like being picked on?', 'Did a leader ever feel impossible to stop?', 'Did tucking cards under rats get fiddly?', 'Which rule did you have to explain twice?'].map(q => `<tr><td>${q}</td><td></td></tr>`).join('')}</table>
${note('Scorecard')}</section>`;

const css = `@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:'Fira Sans',sans-serif;color:#1d1b19;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{position:relative;width:210mm;height:297mm;page-break-after:always;overflow:hidden}.page:last-child{page-break-after:auto}.grid{position:absolute;display:grid}
i.v{position:absolute;width:0;height:5mm;border-left:.2mm solid #000}i.hl{position:absolute;height:0;width:5mm;border-top:.2mm solid #000}
.pnote{position:absolute;bottom:6mm;left:0;width:100%;text-align:center;font-size:7.5pt;color:#777}.tnote{position:absolute;left:10mm;right:10mm;text-align:center;font-size:9.5pt}
.rot{position:relative;width:${CH}mm;height:${CW}mm;overflow:hidden}.rot>.card{position:absolute;width:${CW}mm;height:${CH}mm;left:${(CH - CW) / 2}mm;top:${(CW - CH) / 2}mm;transform:rotate(-90deg)}
.card{border:.2mm solid #b9b2a6;background:#fff;overflow:hidden;display:flex;flex-direction:column}.in{padding:1.3mm 2.4mm 1.6mm;display:flex;flex-direction:column;flex:1;min-height:0}
.band{display:flex;align-items:center;gap:1.5mm;height:8.6mm;padding:0 2.4mm;background:var(--c);color:#fff;font:600 11pt/1 Poppins,sans-serif;flex:none}.band i{width:5.8mm;height:5.8mm;line-height:0}.band svg{width:100%;height:100%}
.ttl{font:600 10pt/1.08 Poppins,sans-serif;margin-bottom:1.1mm}.art{border:.25mm solid #1d1b19;border-radius:1.2mm;overflow:hidden;line-height:0;flex:none}.art svg{width:100%;height:100%;display:block}
.txt{font-size:8.7pt;line-height:1.2;margin-top:1.3mm}.txt.sm{font-size:8pt;line-height:1.16}
.sym{display:inline-block;width:5.2mm;height:5.2mm;line-height:0;font-style:normal;flex:none}.sym svg{width:100%;height:100%}.brd{display:flex;align-items:center;gap:1mm;font:600 9pt/1 Poppins,sans-serif;margin-top:1.1mm}
.rhead{height:7mm;display:flex;align-items:center;padding:0 2.4mm;background:#1d1b19;color:#fff;font:600 10.500pt/1 Poppins,sans-serif;flex:none}
.stats{display:flex;justify-content:space-between;margin-bottom:1.2mm}.st{display:flex;align-items:center;gap:1.1mm;font-size:7pt;line-height:1.05}.st i{font-style:normal}.st b{width:8.4mm;height:8.4mm;border-radius:50%;display:grid;place-items:center;font:600 13pt/1 Poppins,sans-serif;border:.4mm solid #1d1b19}.st .h{background:#f6c878}
.ref .in{font-size:7.500pt;line-height:1.17}.ref ol{margin:0;padding-left:3.200mm}.ref ul{margin:0;padding-left:2.200mm}.ref li{margin-bottom:.55mm}.ref p{margin:.7mm 0 0}.rhead i{margin-left:auto;font:600 7.5pt/1 Poppins,sans-serif;font-style:normal;color:#f6c878}.band.nc{font-size:8.8pt}
.figs{display:flex;justify-content:space-between;margin:2mm 0 2.500mm;break-inside:avoid}.fig{width:27mm;font-size:9pt;line-height:1.2;text-align:center}.pile{position:relative;height:49mm;width:27mm;margin-bottom:1mm}.mini{position:absolute;left:0;top:0;width:44mm;height:67mm;transform:scale(.6136);transform-origin:0 0}
.ci{display:inline-block;width:1.250em;height:1.250em;vertical-align:-.25em;line-height:0;margin-right:.15em}.ci svg{width:100%;height:100%}
.tok{border:.1mm dashed #bbb;display:grid;place-items:center;font:600 9pt Poppins,sans-serif}.tok svg{width:13mm;height:13mm}
.rules{padding:12mm 14mm 14mm}.rules header{display:flex;align-items:baseline;justify-content:space-between;border-bottom:.6mm solid #1d1b19;padding-bottom:1.5mm}.rules h1{font:600 22pt/1 Poppins,sans-serif;margin:0}.rules header p{margin:0;font-size:10pt}.lead{font-size:11.500pt;line-height:1.35;margin:3mm 0 1mm}
.cols{columns:2;column-gap:8mm;font-size:11pt;line-height:1.34}.rules h2{font:600 12.500pt/1.15 Poppins,sans-serif;margin:3.400mm 0 1mm;color:#a32c20;break-after:avoid}.cols>h2:first-child{margin-top:0}.rules p{margin:0 0 1.500mm}.rules ol,.rules ul{margin:0 0 1.700mm;padding-left:4.800mm}.rules li{margin-bottom:.8mm;break-inside:avoid}.rules ol>li:last-child{break-inside:auto}.rules p{orphans:3;widows:3}.rules ul ul,.rules ol ul{margin:.8mm 0 0}.cols .sym{width:1.250em;height:1.250em;vertical-align:-.28em}.crs{line-height:1.55}
.tag{position:absolute;left:0;right:0;bottom:13mm;text-align:center;font-style:italic;font-size:11pt}
.score h1{margin-bottom:3mm}.score>p{font-size:11pt}.score table{border-collapse:collapse;width:100%;margin:3mm 0 2mm;font-size:9pt}.score td,.score th{border:.25mm solid #666;padding:1.300mm 1.500mm;text-align:left;vertical-align:top}.score td{height:9.500mm}.score .q{font-size:10pt}.score .q td{height:13mm}.score .q td:first-child{width:46%}`;
const pages = [RULES, ...mk.map((c, i) => sheet(c, `Market deck, sheet ${i + 1} of ${mk.length}`)), ...rk.map((c, i) => sheet(c, `Rat deck, sheet ${i + 1} of ${rk.length}`)), tokens, SCORE];
const html = path.join(OUT, 'slim.html'), pdf = path.join(OUT, 'slim.pdf');
fs.writeFileSync(html, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Rat's Kitchen ${VERSION}, print and play</title><style>${css}</style></head><body>${pages.join('')}</body></html>`);
execFileSync(process.env.CHROME || 'google-chrome', ['--headless', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, 'file://' + html], { stdio: 'ignore' });
console.log(`market ${M.length} + rats ${R.length} + traps ${TRAPS.length} = ${M.length + R.length + TRAPS.length} cards; 6 reference cards; ${nS} stars, ${nG} spoons -> ${pdf}`);
