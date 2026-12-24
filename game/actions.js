// RAT'S KITCHEN v3 — ACTIONS, LEGALITY, TURN FLOW, BOT
'use strict';
const E = require('./engine');
const { COLOURS, HAND } = E;

// A turn: draw 1 (WD fires on reveal), then 1 attack + 1 build, OR draw instead.
// Reactives (wok/cat) are handled inside inspection/steal resolution.

function startTurn(g) {
  EV.mark(g, { k: 'sync' });
  if (g._off && g.players[g.active] && g.players[g.active].id === g._off.by) { E.logAdd(g, `${g.players[g.active].name}'s Off the Menu ends: the recipe is back.`); g._off = null; }
  // ── Market Day: flip one event at the START of each round ────────────────
  // A round = one pass of all alive players. _roundCounter counts down; at 0
  // (incl. game start) we flip the next Market Day, which applies all round.
  if ((g._roundCounter || 0) <= 0) {
    g._roundSeen = null;
    if (+process.env.MDDRAWN > 0) g._round = (g._round || 0) + 1; else
    flipMarketDay(g);
    EV.mark(g, { k: 'market' });
    g._roundCounter = g.players.filter(pp => pp.alive).length;
    g._roundHit = {};   // KROUND: kitchens already attacked this round
    g._roundSeen = {};  // who has had a turn this round (a stall that closes before its turn shortens the round)
    // test lever ROUNDCARD: at the start of each round everyone draws 1 market card
    if (process.env.ROUNDCARD && !g.over) for (const q of g.players) if (q.alive) { const c = E.drawCard(g); if (c) resolveDraw(g, q, c, false); if (g.over) return; }
    if (g.over) return;   // a market effect ended the game
  }
  g._beltMoved = false;
  const p = g.players[g.active];
  if (!p.alive) return;   // market effect eliminated the active player pre-turn
  g._roundCounter--;
  if (g._roundSeen) g._roundSeen[p.id] = true;
  p.turns++;
  // v4.1: Rat King is crowned here — at the start of your own turn, if you
  // still hold the weight after everyone has had a go at you.
  if (!process.env.CHILLIFIRST) { g._crown = p.id; E.checkWin(g, p); g._crown = null; }
  if (g.over) return;
  // Turn header — the client styles lines starting with '▸' as a heading, so
  // the log reads as grouped turns rather than one undifferentiated stream.
  E.logAdd(g, `▸ Round ${g._round} · ${p.name}'s turn`);
  p._actedAttack = false;
  p._actedBuild = false;
  p._plays = 0;           // play counter (unlimited play — retained for telemetry / optional future cap)
  p._ratsIn = 0;
  p._playedRat = false; p._ownDone = false;   // OWNONCE: one card on your own kitchen per turn   // one rat into your kitchen per turn (Ratato/hand-play)
  p._hitZones = {};
  p._sowUsed = false;
  p._bredThisTurn = false;
  p._menuFeeds = 0; p._guest = null; p._fed = {}; p._lookedThisTurn = false; p._peek = null;             // rats fed this turn (once per rat per turn)
  p._v5 = { total: 0, att: false, def: false, drew: false };
  p._alphaGuard = false;
  kind3Check(g);
  // MEGAHUNGER (7 Dec): a Mega Fat Rat must be fed 1 Food at the start of its owner's turn, or it wanders off
  // to the next kitchen on the left (back into the rat deck if that kitchen is full or closed to rats)
  p._megaFed = {};
  if (!process.env.CHILLIFIRST) forageTurn(g, p);
  if (process.env.FOODFLOOR && foodTotal(p) < +process.env.FOODFLOOR) { p.hand.push({ id: E.rid(), card: 'food', ...foodCol() }); E.logAdd(g, `${p.name} has no Food and takes 1 from the Food pile.`); if (global.__v5) global.__v5.floorFood = (global.__v5.floorFood || 0) + 1; }
  if (process.env.MEGAHUNGER && process.env.MEGAHUNGER !== 'choose') for (const r of p.rats.filter(x => x.kind === 'megafat')) {
    if (payFood(g, p, 1)) { E.logAdd(g, `${p.name} feeds the Mega Fat Rat 1 Food.`); if (global.__v5) global.__v5.megaFed = (global.__v5.megaFed || 0) + 1; continue; }
    p.rats = p.rats.filter(x => x !== r);
    const n = g.players.length; let to = null;
    for (let k = 1; k < n; k++) { const q = g.players[(g.players.indexOf(p) + k) % n]; if (q.alive && q !== p) { to = q; break; } }
    if (process.env.MEGAHUNGER !== 'deck' && to && !isFull(to) && E.ratEnters(g, to, r)) E.logAdd(g, `${p.name}'s hungry Mega Fat Rat wanders off to ${to.name}'s kitchen.`);
    else { if (!to || isFull(to)) g.bins.push({ id: r.id, rat: r }); E.logAdd(g, `${p.name}'s hungry Mega Fat Rat goes back into the rat deck.`); }
    if (global.__v5) global.__v5.megaWander = (global.__v5.megaWander || 0) + 1;
  }
  if (process.env.V5) { const S = global.__v5 = global.__v5 || { rat: 0, card: 0, att: 0, def: 0, turns: 0 }; S.turns++; }

  // 1) resolve YOUR lingering cards placed last turn (card-as-token): Hot Chilli detonates now
  for (const q of g.players) {
    if (!q.alive) continue;
    q.rats = q.rats.filter(r => {
      // TARGETTIMING: a Hot Chilli goes off at the start of the TARGET's next turn (they resolve and discard it)
      const boom = process.env.TARGETTIMING ? (q === p && r._chilliBy) : (r._chilliBy === p.id);
      if (boom) { g.bins.push({ id: r.id, rat: r }); E.logAdd(g, `A Hot Chilli detonates — ${q.name} loses a ${r.name}${process.env.V5 ? ', which goes back into the rat deck' : ' to the bins'}.`); return false; }
      return true;
    });
    // Territorial placed by you expires at your next turn
    if (q._terrBy === p.id && !process.env.TARGETTIMING) { q._terrBy = null; q.territorial = 0; }
    // Rat Trap you set expires unsprung at your next turn (1-turn card)
    if (q._rattrap === p.id) { q._rattrap = null; E.logAdd(g, `${p.name}'s Rat Trap in ${q.name}'s kitchen goes unsprung.`); }
    // Pelican Delivery you placed lands now: top bin rat drops into that kitchen
    if (q._pelicanBy === p.id) {
      q._pelicanBy = null;
      const b = E.takeFromAlley(g, q._pelicanPick);
      q._pelicanPick = null;
      if (b) {
        if (E.ratEnters(g, q, b.rat)) {
          E.logAdd(g, `The pelican drops a ${b.rat.name} into ${q.name}'s kitchen.`);
          if (E.checkWin(g, q)) return;
        }
      } else {
        E.logAdd(g, `The pelican arrives at ${q.name}'s kitchen — but the alley is empty.`);
      }
    }
  }
  // CHILLIFIRST (13 Dec): Rat King is checked AFTER cards on your rats resolve, so a Hot Chilli can stop a crown
  const sp0 = p._badges || 0, dn0 = p._dishes || 0;
  if (process.env.ONEPER && process.env.MENU && fullMenu(p) && E.weight(p) >= E.THRESHOLD) {   // both ready: claim one Golden Spoon a turn
    if (!p.bot && sp0 + 1 < +(process.env.CROWNS || 0)) { p._claim2 = true; EV.mark(g, { k: 'turnstart', p: p.id }); return; }   // a person chooses: the rest of the turn start waits for it
    const top = p.rats.slice().sort((a, b) => b.w + E.foodW(b) - a.w - E.foodW(a))[0], h = heldBy(p); if (process.env.FOODW ? E.weight(p) - allCourses().length >= E.THRESHOLD : (top._menu || []).some(c => h[c] === 1)) serveMenu(g, p); else { g._crown = p.id; E.checkWin(g, p); g._crown = null; } if (g.over) return;
  } else {
  if (process.env.TUCK && !p.bot && !fullMenu(p) && E.weight(p) >= E.THRESHOLD && sp0 + 1 < +(process.env.CROWNS || 0) && E.crownTie(p).length > 1) { p._claim2 = 'leave'; EV.mark(g, { k: 'turnstart', p: p.id }); return; }   // two rats tie as the heaviest: a person picks which one leaves
  serveMenu(g, p); if (g.over) return;
  if (process.env.CHILLIFIRST) { g._crown = p.id; E.checkWin(g, p); g._crown = null; if (g.over) return; } }
  startRest(g, p, sp0, dn0);
}
// the turn start after the Golden Spoon check: rats' start-of-turn cards, the armed inspection, the draw
function startRest(g, p, sp0, dn0) {
  if ((p._badges || 0) > sp0) EV.mark(g, { k: 'spoon', p: p.id, how: (p._dishes || 0) > dn0 ? 'menu' : 'crown', n: p._badges });
  if (p.bot) autoDish(g, p); if (g.over) return;   // ONEDISH: start of turn, before any Food comes in
  if (process.env.CHILLIFIRST) forageTurn(g, p);   // each-turn Food (Grub, Lookout) after the crown check

  // 2) armed Scheduled ages; must fire this turn or expire
  if (p.armed) {
    p.armed.age++;
    if (p.armed.age >= 2) { E.logAdd(g, `${p.name}'s ${process.env.V5 ? 'Scheduled' : 'Health'} Inspection expires unused.`); p.armed = null; }
  }
  // Board Up clears at the start of your next turn (1 turn of protection —
  // self-clearing, so nothing to track between turns at a physical table).
  if (p.boardup > 0) p.boardup = 0;

  // SNAPWAIT (test): Snaps you drew last turn fire on you now
  if (p._snapWait && p._snapWait.length) {
    const w = p._snapWait; p._snapWait = [];
    for (const s of w) {
      if (!p.alive || g.over) break;
      if (s.mole) { if (process.env.MOLERATS && !p.rats.length) { E.logAdd(g, `The Naked Mole Rat finds no rats at ${p.name}'s stall and wanders off.`); continue; } if (global.__sn) global.__sn.self++; E.fireMole(g, p, p); }
      else if (p.rats.some(r => r.col && s.cols.includes(r.col))) { if (global.__sn) global.__sn.self++; E.fireMole(g, p, p, `The ${s.cols.join('/')} Snap Inspection`); }
      else E.logAdd(g, `Snap Inspection: ${p.name} has no ${s.cols.join('/')} rats — the inspector walks past.`);
    }
    if (!p.alive || g.over) return;
  }
  // 3) draw phase — Runner chains; Ratato and other rats obey the entry rules
  EV.mark(g, { k: 'turnstart', p: p.id });   // chilli going off, pelican, expiries
  g.justDrew = [];   // what the active player drew this turn (for UI visibility)
  let draws = process.env.TURN2 ? +(process.env.T2DRAW || 0) : 1;   // TURN2 (test, 19 Dec): no free draw — the turn's draw is the market-or-rat choice
  // FOOD INCOME test levers. A: +1 Food token every turn. B: take 1 Food OR draw.
  if (process.env.FOODINC === 'A') { if (process.env.FOODCARD) p.hand.push({ id: E.rid ? E.rid() : ('f' + Math.random().toString(36).slice(2)), card: 'food', ...foodCol() }); else p.food = (p.food || 0) + 1; }
  if (process.env.FOODINC === 'B') {
    const ft = (p.food || 0) + p.hand.reduce((s, c) => s + E.foodVal(c), 0);
    if (ft < HEALCOST && p.hand.length >= 3) { p.food = (p.food || 0) + 1; draws = 0; }
  }
  for (let i = 0; i < draws && i < 8; i++) {
    const c = E.drawCard(g);
    if (!c) break;
    const r = resolveDraw(g, p, c, true);   // true = record in justDrew (active player)
    if (g.over || !p.alive) return;
    if (r === 'again') draws++;
  }
  EV.mark(g, { k: 'draw', p: p.id });
}

// ── centralised "a card enters a player's control" ─────────────────────────
// EVERY draw path must go through this: turn draw, initial deal, Frenzy, Sow,
// Gambit-keep, etc. It fires When-Drawn cards immediately (they must never sit
// in a hand), routes rats into the kitchen (or holds Ratato), and only normal
// action cards actually land in hand. Returns 'again' if a Runner chains.
function resolveDraw(g, p, c, record) {
  const note = o => { if (record && g.justDrew) g.justDrew.push(o); };
  if (c.mdcard) {   // MDDRAWN: a Market Day drawn from the market deck fires once, leaves the game, and the drawer draws again
    const r0 = g._round; g.market = null; g.marketDeck = [c.mdcard];
    E.logAdd(g, `${p.name} draws a Market Day card.`); flipMarketDay(g);
    g._round = r0; g.marketDiscard = g.marketDiscard.filter(m => m.id !== c.mdcard.id); g.market = null;
    if (global.__md) global.__md[c.mdcard.event] = (global.__md[c.mdcard.event] || 0) + 1;
    if (g.over || !p.alive) return null;
    const c2 = E.drawCard(g); return c2 ? resolveDraw(g, p, c2, record) : null;
  }
  if (c.rat) {
    if (c.rat.kind === 'hotrat') {
      // Hot Ratato is HELD in hand, to be thrown into a rival later.
      p.hand.push({ id: c.rat.id, ratcard: c.rat });
      note({ isRat: true, name: c.rat.name, col: c.rat.col, held: true });
      E.logAdd(g, process.env.V5 ? `${p.name} draws a Hot Ratato.` : `${p.name} draws a Ratato Rat (held to deploy).`);
    } else if (E.ratEnters(g, p, c.rat)) {
      note({ isRat: true, name: c.rat.name, col: c.rat.col });
      E.logAdd(g, `${p.name} draws a ${c.rat.name}.`);
      E.checkWin(g, p);
      if (c.rat.prop === 'draw_again') return 'again';
    }
    return null;
  }
  if (c.card === 'wd_snap' || c.card === 'wd_snap2') {
    const cols = c.cols || (c.card === 'wd_snap2' ? ['red', 'blue'] : ['red']);
    g.discard.push(c);
    note({ isRat: false, name: 'Snap Inspection', cols, cls: 'drawn' });
    if (process.env.SNAPWAIT) { (p._snapWait = p._snapWait || []).push({ cols }); E.logAdd(g, `${p.name} draws a ${cols.join('/').toUpperCase()} Snap Inspection — it fires on them at the start of their next turn.`); return null; }
    if (process.env.SNAPAIM) { snapAim(g, p, cols); return null; }
    E.logAdd(g, `${p.name} draws a ${cols.join('/').toUpperCase()} Snap Inspection — it fires immediately!`);
    if (process.env.SNAP1) {   // SNAP1 (test): a drawn Snap costs a flat 1 star if you hold any rat of its breed
      if (E.heatOf(p, cols) > 0 || p.rats.some(r => r.col && cols.includes(r.col))) { if (global.__sn) global.__sn.self++; E.fireMole(g, p, p, `The ${cols.join('/')} Snap Inspection`); }
      else E.logAdd(g, `Snap Inspection: ${p.name} has no ${cols.join('/')} rats — the inspector walks past.`);
    } else E.fireScheduled(g, p, p, cols);
    if (p.alive) E.checkWin(g, p);
    if (process.env.TOLLSNAP && p.alive && !g.over && p.rats.some(r => r.prop === 'tax')) {
      const c2 = E.drawCard(g); if (c2) { E.logAdd(g, `Toll Rat: ${p.name} takes a card from the deck.`); if (global.__v5) global.__v5.tollSnap = (global.__v5.tollSnap || 0) + 1; resolveDraw(g, p, c2, false); }
    }
    return null;
  }
  if (c.card === 'wd_mole') {
    g.discard.push(c);
    note({ isRat: false, name: 'Snap Inspection (Mole)', cls: 'drawn' });
    if (process.env.SNAPWAIT) { (p._snapWait = p._snapWait || []).push({ mole: true }); E.logAdd(g, `${p.name} draws a Naked Mole Rat Snap — it fires on them at the start of their next turn.`); return null; }
    if (process.env.SNAPAIM) { snapAim(g, p, null); return null; }
    E.logAdd(g, `${p.name} draws a Naked Mole Rat Snap — it fires immediately!`);
    if (process.env.MOLERATS && !p.rats.length) { E.logAdd(g, `The Naked Mole Rat finds no rats at ${p.name}'s stall and wanders off.`); return null; }
    if (global.__sn) global.__sn.self++;
    E.fireMole(g, p, p);
    return null;
  }
  // normal action card
  p.hand.push(c);
  const d = E.CARDS[c.card] || {};
  note({ isRat: false, name: d.name || c.card, cls: d.cls || 'drawn' });
  return null;
}

// SNAPAIM (test, 19 Dec): a drawn Snap or Naked Mole Rat is aimed by the drawer at a rival (a Snap needs a rat of its breed there)
function snapAim(g, p, cols) {
  const ok = o => o.alive && o !== p && !(o.boardup > 0) && (cols ? o.rats.some(r => r.col && cols.includes(r.col)) : (!process.env.MOLERATS || o.rats.length));
  const cands = g.players.filter(ok).sort((a, b) => (WT(b) + 3 * (b._badges || 0)) - (WT(a) + 3 * (a._badges || 0)) || a.stars - b.stars);
  const name = cols ? `${cols.join('/').toUpperCase()} Snap Inspection` : 'Naked Mole Rat Snap';
  if (!cands.length) { E.logAdd(g, `${p.name} draws a ${name} — no rival to send it to; it goes to the discard.`); return; }
  const t = cands[0];
  E.logAdd(g, `${p.name} draws a ${name} and sends the inspector to ${t.name}.`);
  if (global.__sn) global.__sn.aimed++;
  E.fireMole(g, p, t, cols ? `The ${cols.join('/')} Snap Inspection` : null);
}

// ── Market Days ───────────────────────────────────────────────────────────
function flipMarketDay(g) {
  g._round = (g._round || 0) + 1;
  // discard the previous round's event
  if (g.market) { g.marketDiscard.push(g.market); g.market = null; }
  if (process.env.MDDIE) { g.marketDeck = E.shuffle(g.marketDeck.concat(g.marketDiscard.splice(0))); }   // MDDIE (test): roll a die each round (any face can repeat)
  if (!g.marketDeck.length) { g.marketDeck = E.shuffle(g.marketDiscard.splice(0)); }
  const md = g.marketDeck.pop();
  if (!md) return;
  g.market = md;
  E.logAdd(g, `── Market Day: ${md.name} — ${md.desc}`);
  const alive = () => g.players.filter(p => p.alive);
  const anyWin = () => { const a = alive()[0]; if (a) E.checkWin(g, a); };

  switch (md.event) {
    case 'rat_release': {
      // Fewest rats draws 1 from the top of the bins (catch-up).
      // TIE-BREAK (Koko spec): fewest rats → if tied, fewest cards in hand →
      // if STILL tied, every tied player draws a card from the DECK instead.
      const al = alive();
      const minRats = Math.min(...al.map(q => q.rats.length));
      let pool = al.filter(q => q.rats.length === minRats);
      if (pool.length > 1) {
        const minCards = Math.min(...pool.map(q => q.hand.length));
        pool = pool.filter(q => q.hand.length === minCards);
      }
      if (pool.length === 1 && g.alley.length) {
        const cand = pool[0];
        const b = E.takeFromAlley(g, null);
        if (E.ratEnters(g, cand, b.rat)) { E.logAdd(g, `Rat Release: ${cand.name} (fewest rats) takes a ${b.rat.name} from the rat deck.`); E.checkWin(g, cand); }
      } else {
        // still tied (or no bin rat): each tied player draws from the deck
        E.logAdd(g, `Rat Release: tied on rats and cards — ${pool.map(q=>q.name).join(', ')} each draw from the deck.`);
        for (const q of pool) { const dc = E.drawCard(g); if (dc) resolveDraw(g, q, dc, false); if (g.over) return; }
      }
      break;
    }
    case 'frenzy': {
      for (const q of alive()) {
        const c = E.drawCard(g); if (!c) continue;
        resolveDraw(g, q, c, false);   // WD fires on the drawer, rats route correctly
        if (g.over) return;
      }
      E.logAdd(g, `Frenzy: everyone draws a card.`);
      break;
    }
    case 'blackout': {
      for (const q of alive()) {
        if (!q.hand.length) continue;
        const i = Math.floor(Math.random() * q.hand.length);
        const c = q.hand.splice(i, 1)[0];
        if (c.rat) g.bins.unshift(c); else if (c.ratcard) g.bins.unshift({ id: c.ratcard.id, rat: c.ratcard }); else g.discard.push(c);
      }
      E.logAdd(g, `Blackout: everyone discards a card.`);
      break;
    }
    case 'food1': case 'food2': {
      const n = md.event === 'food2' ? 2 : +(process.env.MDFOODN || 1);
      for (const q of alive()) for (let k = 0; k < n; k++) giveFood(g, q);
      if (global.__v5) global.__v5.ayce = (global.__v5.ayce || 0) + n * alive().length;
      if (global.__v5) global.__v5.mdFood = (global.__v5.mdFood || 0) + n * alive().length;
      E.logAdd(g, `${md.name}: everyone takes ${n} Food.`);
      break;
    }
    case 'pied_piper': {
      // each player passes ONE chosen rat one seat left, simultaneously.
      const a = alive().slice().sort((x, y) => x.seat - y.seat);
      if (a.length < 2) break;
      // left neighbour = previous alive seat (wrap)
      const moves = [];
      a.forEach((q, i) => {
        if (!q.rats.length) return;
        // bot policy: offload the hottest rat (biggest liability)
        const rat = q.rats.slice().sort(process.env.V5 ? (r1, r2) => (r1.w + (r1._pouch ? 1 : 0)) - (r2.w + (r2._pouch ? 1 : 0)) || r2.heat - r1.heat : (r1, r2) => r2.heat - r1.heat || r2.w - r1.w)[0];   // long mode: pass the lightest, then hottest rat, as a player would (it used to give away Fat Rats)
        const left = a[(i - 1 + a.length) % a.length];
        moves.push({ from: q, rat, to: left });
      });
      for (const m of moves) m.from.rats = m.from.rats.filter(r => r.id !== m.rat.id);
      for (const m of moves) { E.ratEnters(g, m.to, m.rat); }
      E.logAdd(g, !moves.length ? 'Pied Piper: no stall has a rat to pass.' : `Pied Piper: each stall passes a rat to the left. ${moves.map(m => `${m.from.name}'s ${m.rat.name} goes to ${m.to.name}`).join('; ')}.`);
      for (const q of a) if (E.checkWin(g, q)) return;
      break;
    }
    case 'roulette': {
      const a = alive();
      const pool = [];
      for (const q of a) {
        if (!q.hand.length) continue;
        // a player's own choice (online prompt) if they made one, else a random card
        let i = q._rrPick ? q.hand.findIndex(c => c.id === q._rrPick) : -1;
        if (i < 0) i = Math.floor(Math.random() * q.hand.length);
        pool.push(q.hand.splice(i, 1)[0]);
      }
      for (const q of a) q._rrPick = null;
      const mole = { id: E.rid(), card: 'mole', _rr: true };
      pool.push(mole);
      E.shuffle(pool);
      a.forEach((q, idx) => {
        const c = pool[idx];
        if (!c) return;
        if (c._rr) { E.fireMole(g, null, q); }   // the spare Mole goes back to the box, never into the market deck (bug 18 Dec: it reshuffled in as a playable Health Inspection)
        else q.hand.push(c);
      });
      // any leftover cards (incl. the mole if it fell past the last seat) → discard unseen
      for (let idx = a.length; idx < pool.length; idx++) { const c = pool[idx]; if (c._rr) { /* spare Mole back to the box */ } else if (c.rat) g.bins.unshift(c); else g.discard.push(c); }
      E.logAdd(g, `Russian Roulette resolves.`);
      anyWin();
      break;
    }
    case 'stink': {
      for (const q of alive()) {
        const n = q.rats.filter(r => r._stink).length;
        if (n) { E.damage(g, q, n); E.logAdd(g, `Stink Inspection: ${q.name} loses ${n} star${n > 1 ? 's' : ''} for Stink Bombs.`); if (global.__v5) global.__v5.stinkHit = (global.__v5.stinkHit || 0) + n; }
        if (g.over) return;
      }
      break;
    }
    case 'pest': {
      for (const q of alive()) {
        const gone = q.rats.filter(r => r._tag);
        if (!gone.length) continue;
        q.rats = q.rats.filter(r => !r._tag);
        for (const r of gone) g.bins.push({ id: r.id, rat: r });
        E.logAdd(g, `Pest Control: ${q.name} loses ${gone.map(r => r.name).join(', ')} to the rat deck.`);
        if (global.__v5) global.__v5.tagHit = (global.__v5.tagHit || 0) + gone.length;
      }
      break;
    }
    case 'day_off':   // handled as a legality modifier (no arming this round)
    case 'curfew':    // social-layer freeze — no mechanical effect vs bots
      break;
  }
  // A market effect can eliminate the last one or two players at once; make sure
  // the game ends cleanly (checkWin on a specific player can miss a 0-alive tie).
  if (!g.over) {
    const alv = g.players.filter(p => p.alive);
    if (alv.length <= 1) { g.over = true; g.winner = alv[0] ? alv[0].id : null; }
  }
}

// ── legality ────────────────────────────────────────────────────────────────
// TRIB 'c': rats of a breed you hold 3+ of can't be stolen or nerfed (marked _g)
function refreshGuard(g) {
  for (const q of g.players) { const c = E.tribCols(q, 'c'); for (const r of q.rats) r._g = !!(r.col && c.includes(r.col)); }
}
// KFULL (4 Dec): a kitchen using all its places can't take in another rat (taking one, Delivery, dumps, Poach, Breeder)
const isFull = p => !!(process.env.KFULL && process.env.KCAP && kitchenSlots(p) >= +process.env.KCAP);
function canGainRat(p) { return process.env.V5 ? !isFull(p) && !(p.territorial > 0) : p._ratsIn < 1; }   // a Territorial kitchen can't take a rat in
const foodTotal = p => (p.food || 0) + p.hand.reduce((s, c) => s + (c.dish ? 0 : E.foodVal(c)), 0);
const HEALCOST = +(process.env.HEALCOST || 2);
const PILLW = () => +(process.env.PILLW ?? 1);   // PILL: the weight a Diet Pill drops a rat to
const COSTLY = process.env.CARDCOST ? { exterm: 1, delivery: 1, poach: 1 } : {};
// pay n Food; prefer exact single Food cards, then Feast
const foodCol = (...a) => E.foodCol(...a);
// q takes 1 Food off the pile; false if the pile is empty
function giveFood(g, q) { if (process.env.QUEUE && process.env.QALL && (g._frow || []).length) { const got = g._frow.shift(); q.hand.push({ id: E.rid(), card: 'food', ing: got.ing }, ...(got.on || [])); const f = E.foodCol(g); if (f) g._frow.push(f); return true; }   // QALL (test): Food from rats and All You Can Eat is the first in the queue, with the cards on it
  if (process.env.TUCK) { const c = E.drawCard(g); if (!c) return false; resolveDraw(g, q, c, true); return true; }   // TUCK: wherever a rat brings 1 Food, draw 1 card
  const f = E.foodCol(g); if (!f) return false; q.hand.push({ id: E.rid(), card: 'food', ...f, at: g.turn }); return true; }
E.hooks.payFood = (g, p, n) => payFood(g, p, n);   // so the Giant Rat's meal in the engine also spends the most spare Food
function payFood(g, p, n) {
  if (foodTotal(p) < n) return false;
  if (global.__v5) { global.__v5.spent = (global.__v5.spent || 0) + n; const k = 'spend_' + (global.__v5._why || 'other'); global.__v5[k] = (global.__v5[k] || 0) + n; }
  let left = n; p._paidFood = [];
  const tok = Math.min(p.food || 0, left); p.food = (p.food || 0) - tok; left -= tok;
  if (left <= 0) return true;
  // spend Food the nearest recipe doesn't need first, starting with the category there is most of (22 Dec: it used to spend a single Carb and keep a 4th Protein)
  const need = process.env.RECIPES ? stillNeeds(g, p).slice() : [], held = new Set(), many = {};
  for (const c of p.hand) if (c.ing !== undefined && !c.dish) { many[c.ing] = (many[c.ing] || 0) + 1; const i = need.indexOf(c.ing); if (i >= 0) { need.splice(i, 1); held.add(c.id); } else if (c.ing === -1) held.add(c.id); }
  const ord = p.hand.filter(c => E.foodVal(c) && !c.dish).sort((a, b) => (many[b.ing] || 0) - (many[a.ing] || 0)).sort((a, b) => (held.has(a.id) ? 1 : 0) - (held.has(b.id) ? 1 : 0)).sort((a, b) => n >= 2 ? E.foodVal(b) - E.foodVal(a) : E.foodVal(a) - E.foodVal(b)).sort((a, b) => (a.tonic ? 1 : 0) - (b.tonic ? 1 : 0)).sort((a, b) => (a.card === 'food' ? 0 : 1) - (b.card === 'food' ? 0 : 1));   // spend plain Food before Tonic; real Food before market cards (CARDFOOD)
  for (const c of ord) { if (left <= 0) break; p.hand.splice(p.hand.indexOf(c), 1); if (c.ing !== undefined) p._paidFood.push(c.ing); if (c.card !== 'food' && E.isCardFood(c) && global.__v5) global.__v5.cardfood = (global.__v5.cardfood || 0) + 1; if (!(process.env.FOODCARD && c.card === 'food')) g.discard.push(c); left -= E.foodVal(c); }   // spent Food goes back to the Food pile
  return true;
}

// ── RECIPES (test, 18 Dec) ──────────────────────────────────────────────────
const ingHave = p => { const h = {}; for (const c of p.hand) { if (c.card === 'food' && c.ing !== undefined) h[c.ing] = (h[c.ing] || 0) + 1; else if (E.isCardFood(c)) { const k = E.catOf(c); h[k] = (h[k] || 0) + 1; } } if (process.env.ROWS) for (const row of (p._rows || [])) for (const i of row) h[i] = (h[i] || 0) + 1; return h; };
// KIT (test, 21 Dec): Mystery Meat (ing -1) fills any one missing ingredient; Off the Menu closes a recipe; STYLES adds the owner's signature dish ('sig')
const shortBy = (r, h) => { const need = {}; for (const x of r) need[x] = (need[x] || 0) + 1; let m = 0; for (const [x, n] of Object.entries(need)) m += Math.max(0, n - (h[x] || 0)); return m; };   // counts a repeated category (RECPAIRS)
const missing = (r, h) => { const left = { ...h }; return r.filter(x => left[x] > 0 ? (left[x]--, false) : true); };   // what a recipe still needs, a pair counted twice
const covers = (r, h) => shortBy(r, h) <= (h[-1] || 0);
const menuFor = (g, p) => process.env.ONEDISH && p._claim ? [['claim', p._claim]] : [...(g._recipes || []).map((r, i) => [i, r]).filter(([i]) => !(g._off && g._off.i === i)), ...(p._sig ? [['sig', p._sig]] : [])];
const recipeAt = (g, p, i) => i === 'claim' ? p._claim : i === 'sig' ? p._sig : g._recipes[i];
// ROWS (test, 19 Dec): Food lies face up in front of you. Once a turn, put 1 Food into a dish: start a new one or add to one you
// started. Food in a dish can't move or be spent. A dish holding a recipe's 3 ingredients is cooked: take a Golden Spoon.
const rowFits = (g, row, ing) => row.length < (+process.env.RECSIZE || 3) && !row.includes(ing) && g._recipes.some(rc => [...row, ing].every(x => rc.includes(x)));
function placeOptions(g, p) {
  if (!process.env.ROWS || !g._recipes || g.over || !p.alive || p._placedTurn === g.turn) return [];
  const out = [], rows = p._rows || [], ings = [...new Set(p.hand.filter(c => c.card === 'food' && c.ing !== undefined).map(c => c.ing))];
  for (const ing of ings) {
    rows.forEach((row, i) => { if (rowFits(g, row, ing)) out.push({ type: 'place', food: ing, row: i, label: `Put ${E.INGREDIENTS[ing]} in dish ${i + 1} (${row.map(x => E.INGREDIENTS[x]).join(' + ')})` }); });
    if (g._recipes.some(rc => rc.includes(ing))) out.push({ type: 'place', food: ing, row: -1, label: `Start a new dish with ${E.INGREDIENTS[ing]}` });
  }
  return out;
}
// RECCLAIM (test lever, off): a cooked recipe is claimed (its card is the cook's spoon) and the next recipe card is turned up from the rest of the box (RECPOOL = recipe cards in the box)
function claimRecipe(g, r) { if (!process.env.RECCLAIM || !g._recipes) return; const i = g._recipes.indexOf(r); if (i < 0) return; g._recipes.splice(i, 1); if (g._recPool && g._recPool.length) g._recipes.push(g._recPool.shift()); }
function placeFood(g, p, act) {
  if (!placeOptions(g, p).some(o => o.food === act.food && o.row === act.row)) return;
  const k = p.hand.findIndex(c => c.card === 'food' && c.ing === act.food); if (k < 0) return;
  p.hand.splice(k, 1); p._rows = p._rows || []; p._placedTurn = g.turn;
  let row; if (act.row >= 0) { row = p._rows[act.row]; row.push(act.food); } else { row = [act.food]; p._rows.push(row); }
  E.logAdd(g, `${p.name} puts ${E.INGREDIENTS[act.food]} in a dish (${row.map(x => E.INGREDIENTS[x]).join(' + ')}).`);
  if (global.__v5) global.__v5.placed = (global.__v5.placed || 0) + 1;
  const r = row.length === (+process.env.RECSIZE || 3) && g._recipes.find(rc => row.every(x => rc.includes(x)));
  if (r) {
    p._rows.splice(p._rows.indexOf(row), 1);
    claimRecipe(g, r);
    p._badges = (p._badges || 0) + 1; p._dishes = (p._dishes || 0) + 1; if (global.__rc) global.__rc.dish++;
    E.logAdd(g, `${p.name} cooks ${r.map(i => E.INGREDIENTS[i]).join(' + ')}: Golden Spoon ${p._badges}.`);
    if (E.spoonWin(p)) { g.over = true; g.winner = p.id; g._winBy = 'dish'; E.logAdd(g, `${p.name} wins with ${p._badges} Golden Spoons!`); }
  }
}
// ONEDISH (test, 23 Dec): ONE RECIPE AT A TIME. You cook one recipe at a time. Food put on it is safe and stays there; the rest of your Food lies face up
// in your pantry (PANTRY), where rivals can reach it. ONEDISH=claim: take a recipe card from the table, a new one is turned up. ONEDISH=shared: pick one
// of the recipes on the table, others may cook it too. COMMIT=any: move Food onto the recipe at any time in your turn. COMMIT=start: only at the start of
// your turn, before you take Food or a rat, so every Food spends a round in the pantry first.
const onDish = p => p.hand.filter(c => c.dish), inPantry = p => p.hand.filter(c => c.card === 'food' && !c.dish);
const readyFood = (g, p) => inPantry(p).filter(c => process.env.COMMIT !== 'start' || c.at == null || c.at !== g.turn);   // Food that came in this turn (from a rat) waits until your next turn, like Food you take
const dishHave = p => { const h = {}; for (const c of onDish(p)) h[c.ing] = (h[c.ing] || 0) + 1; return h; };
const stillNeeds = (g, p) => { const r = bestRecipe(g, p) || []; return process.env.ONEDISH && p._claim ? missing(r, dishHave(p)) : r; };   // what the pantry still has to provide
const looseCards = q => q.hand.filter(c => !c.dish && !(process.env.PANTRY && c.card === 'food'));   // cards a random steal can take
function pickClaim(g, p, i) {
  if (!process.env.ONEDISH || p._claim || !g._recipes || !g._recipes.length) return;
  if (i == null) { const h = ingHave(p), up = (g._frow || []).map(f => f.ing), pool = [...g._recipes.entries()];
    const sc = r => { const m = missing(r, h); return -m.length + .15 * m.filter(x => up.includes(x)).length - (process.env.ONEDISH === 'shared' ? 0 : 0); };
    i = pool.sort((a, b) => sc(b[1]) - sc(a[1]))[0][0]; }
  p._claim = g._recipes[i]; if (!p._claim) return;
  if (process.env.ONEDISH === 'claim') { if (g._recPool && g._recPool.length) g._recipes.splice(i, 1, g._recPool.shift()); else g._recipes.splice(i, 1); }
  E.logAdd(g, `${p.name} ${process.env.ONEDISH === 'claim' ? 'takes the recipe' : 'starts on'} ${p._claim.map(x => E.INGREDIENTS[x]).join(' + ')}.`);
}
function putOnDish(g, p, ings) {   // ings: the Food to move (default: everything that fits)
  if (!process.env.ONEDISH || !p._claim) return; const moved = [];
  for (const x of missing(p._claim, dishHave(p))) { if (ings && !ings.includes(x)) continue; if (ings) ings.splice(ings.indexOf(x), 1); const c = readyFood(g, p).find(f => f.ing === x); if (c) { c.dish = true; moved.push(x); } }
  if (moved.length) { E.logAdd(g, `${p.name} puts ${moved.map(x => E.INGREDIENTS[x]).join(' + ')} on the recipe.`); if (global.__v5) global.__v5.commit = (global.__v5.commit || 0) + moved.length; }
}
const canCommit = (g, p) => !!process.env.ONEDISH && !!g._recipes && p.alive && !g.over && (process.env.COMMIT !== 'start' || !(p._v5 && (p._v5.drew || p._v5.swapped)));
function dropClaim(g, p) {   // SWITCH (test, 23 Dec): at the start of your turn, put your recipe back and take another; its Food goes back into your pantry
  if (!p._claim) return; for (const c of p.hand) if (c.dish) c.dish = false; if (process.env.ONEDISH === 'claim') g._recipes.push(p._claim); p._claim = null; if (global.__v5) global.__v5.switched = (global.__v5.switched || 0) + 1; E.logAdd(g, `${p.name} gives up on that recipe.`); }
function autoDish(g, p) { if (!canCommit(g, p)) return;
  if (process.env.SWITCH && p._claim) { const h = ingHave(p), now = missing(p._claim, h).length, best = Math.min(...g._recipes.map(r => missing(r, h).length)); if (best < now) dropClaim(g, p); }
  if (global.__st && p._claim && missing(p._claim, ingHave(p)).length === 1) p._wait1 = (p._wait1 || 0) + 1;
  pickClaim(g, p); putOnDish(g, p); if (cookable(g, p).length) { tryCook(g, p, 'claim'); if (!g.over) { pickClaim(g, p); putOnDish(g, p); } } }
// how much it sets q back to lose this Food, and the best Food to take out of q's pantry
const harmOf = (g, q, ing) => { if (!q._claim) return .2; const need = missing(q._claim, dishHave(q)), n = need.filter(x => x === ing).length, have = inPantry(q).filter(c => c.ing === ing).length; return n && have <= n ? (need.length === 1 ? 1.5 : .7) * (1 + .4 * (q._badges || 0)) : .1; };
function bestLoot(g, p, q) { let b = null; if (process.env.LOOTBLIND) { const x = inPantry(q); return x.length ? { c: x[Math.floor(Math.random() * x.length)], v: .9, q } : null; }   // LOOTBLIND (test): the pantry lies face down, so the thief takes one at random
  for (const c of inPantry(q)) { const v = foodNeed(g, p, c.ing) + .5 * harmOf(g, q, c.ing); if (!b || v > b.v) b = { c, v, q }; } return b; }
const topW = q => Math.max(-1, ...q.rats.map(r => process.env.GUARDBY === 'teeth' ? (r.teeth || 0) : r.w));   // the best guard; -1: no rats, nobody guards the pantry
const canRaid = (p, q) => p.rats.length > 0 && topW(p) > topW(q);   // a rat challenge: one of your rats beats every rat there (weight, or Teeth with GUARDBY=teeth)
function loot(g, p, q, c, how) {   // move 1 Food from q's pantry to p's
  const S = global.__v5; if (S) { S.loot = (S.loot || 0) + 1; if (harmOf(g, q, c.ing) >= .5) S.lootHurt = (S.lootHurt || 0) + 1; }
  q.hand.splice(q.hand.indexOf(c), 1); if (how !== 'eat') p.hand.push({ id: E.rid(), card: 'food', ing: c.ing });
}
// MENU: SENTEAT, a rat a rival sends eats 1 Food off one of your rats (the sender picks). KMENU, Kleptomaniac may take 1 Food off a rat instead of a card from the hand.
function offRat(g, p, q, pickId, notId) {   // the Food worth most to take: the rat whose course is the only one, then a course p needs
  const xs = q.rats.flatMap(r => [r, r._pouch].filter(Boolean)).filter(r => r.id !== notId && (r._menu || []).length), h = heldBy(q), near = [3, 1, .4, 0, 0][menuMissing(q).length], miss = menuMissing(p); let b = null;
  for (const r of xs) for (const c of r._menu) { const v = (pickId === r.id ? 50 : 0) + (h[c] === 1 ? near : 0) + (miss.includes(c) ? .5 : 0) + .1; if (!b || v > b.v) b = { r, c, v }; } return b; }
function takeOff(r, c) { r._menu.splice(r._menu.indexOf(c), 1); if (FX('M') && c === 1) r.w -= 1; const S = global.__v5; if (S) S.taken = (S.taken || 0) + 1; }
function ratEatsFood(g, p, q, r, id) {
  if (process.env.MENU) { if (!process.env.SENTEAT || !q.alive || q === p || !q.rats.some(x => x.id === r.id)) return; const b = offRat(g, p, q, id, r.id); if (b) { takeOff(b.r, b.c); E.logAdd(g, `The ${r.name} eats the ${E.INGREDIENTS[b.c]} off ${q.name}'s ${b.r.name}.`); } return; }
  if (!process.env.RATEAT || !q.alive || q === p || !q.rats.some(x => x.id === r.id)) return;   // a rat caught by a Rat Trap eats nothing
  const mine = id && inPantry(q).find(c => c.id === id), b = mine ? { c: mine } : bestLoot(g, p, q); if (!b) return; const eat = process.env.RATEAT !== 'take';
  loot(g, p, q, b.c, eat ? 'eat' : 'take'); E.logAdd(g, eat ? `The ${r.name} eats ${q.name}'s ${E.INGREDIENTS[b.c.ing]}.` : `The ${r.name} sends ${q.name}'s ${E.INGREDIENTS[b.c.ing]} back to ${p.name}.`); }
// ── RATCOST and MENU (tests, 23 Dec) ──
// RATCOST: a rat you bring in from the rat deck (take a rat, Delivery to yourself, Breeder) must be fed, or it goes back. RATCOST=n: n Food; RATCOST=w: Food equal to its weight.
// MENU: Food cards are courses (INGN of them). The Food you feed a rat stays under it, face up. Start your turn with every course on your rats: serve the menu for a Golden Spoon.
// MENUPAY: what serving costs. food = the Food served; rat = and the lightest rat that held a course leaves; rats = every rat that held a course leaves.
const holdCap = r => r.kind === 'hog' ? +(process.env.HOGHOLD || 3) : process.env.HOLD === 'w' ? Math.max(1, r.w) : +(process.env.HOLD || 1);
const roomFor = r => r.kind !== 'trap' && (r._menu || []).length < holdCap(r);
const allCourses = () => Array.from({ length: +process.env.INGN }, (_, i) => i);
const heldBy = p => { const h = {}; for (const r of p.rats) for (const x of [r, r._pouch]) if (x) for (const c of x._menu || []) h[c] = (h[c] || 0) + 1; return h; };
const menuMissing = p => { const h = heldBy(p); return allCourses().filter(c => !h[c]); };
const WT = q => E.weight(q) + (process.env.MENU ? [3, 1, 0, 0, 0][menuMissing(q).length] : 0);   // how close a stall is to a spoon, for the bots' choice of target
const RV = (r, me) => r.w + (r._menu ? (me && me.rats.includes(r) ? 0 : (r._uq || 0)) + r._menu.reduce((n, c) => n + (me && menuMissing(me).includes(c) ? 1.5 : .7), 0) : 0);
const markUnique = g => { if (!process.env.MENU) return; for (const q of g.players) { const h = heldBy(q), near = [3, 1, .3, 0, 0][menuMissing(q).length]; for (const r of q.rats) r._uq = near * (r._menu || []).filter(c => h[c] === 1).length; } };   // bots: how much a stall's menu would lose with this rat
E.hooks.pickLoss = (g, t, pool, by) => { markUnique(g); const v = r => r.w + (r._uq || 0) + .5 * (r._menu || []).length - (by === t ? .4 * r.heat : 0); return pool.slice().sort((a, b) => by === t ? v(a) - v(b) : v(b) - v(a))[0]; };   // INSPTAKE: the stall gives up its least useful rat; a rival takes the one that hurts most
const fullMenu = q => !!process.env.MENU && !menuMissing(q).length;
// FOODFX (test): what each course does. Starter: draw 1 card when you feed it. Main: the rat weighs 1 more while it holds it. Dessert: a rival's card aimed at this rat costs you the Dessert, not the rat.
const FX = n => (process.env.FOODFX || '').includes(n);
function feedRat(g, p, r, card, how) {
  const ing = E.foodIng(card); p.hand.splice(p.hand.indexOf(card), 1); r._menu = [...(r._menu || []), ing]; if (card.card !== 'food') r._tuck = [...(r._tuck || []), card]; const S = global.__v5; if (S) { S.menufed = (S.menufed || 0) + 1; if (how !== 'in') S.fedOld = (S.fedOld || 0) + 1; }
  if (FX('M') && card.ing === 1) r.w += 1;
  if (FX('S') && card.ing === 0) { const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); }
  E.logAdd(g, `${p.name} feeds the ${r.name} ${how === 'in' ? 'a' : 'a'} ${E.INGREDIENTS[ing]}${how === 'in' ? ' and it moves in' : ''}.`);
  if (r.prop === 'feed_draw') { const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); }
}
const fHand = p => p.hand.filter(c => E.foodIng(c) !== undefined && !c.dish), byIng = (p, i) => fHand(p).filter(c => E.foodIng(c) === i).sort((a, b) => cardWorth(p, a) - cardWorth(p, b))[0];   // TUCK: of the cards with that course, the one the player would miss least
const courseFor = (p, r) => { const f = fHand(p); if (!f.length) return null; if (process.env.TUCK && !blindFeed(p)) { const m = menuMissing(p); return f.slice().sort((a, b) => (m.includes(E.foodIng(b)) - m.includes(E.foodIng(a))) || cardWorth(p, a) - cardWorth(p, b))[0]; } if (blindFeed(p)) return f[Math.floor(Math.random() * f.length)]; const miss = menuMissing(p), n = {}; f.forEach(c => { n[c.ing] = (n[c.ing] || 0) + 1; }); return f.find(c => miss.includes(c.ing)) || f.slice().sort((a, b) => n[b.ing] - n[a.ing])[0]; };
const blindFeed = p => (process.env.RANDFEED || '').split(',').includes(p.id);   // sim: this seat feeds any Food to any rat
function admit(g, p, b, ings) {   // the top rat is turned up; feed it and it moves in
  const r = b.rat; if (!process.env.RATCOST || r.kind === 'trap' || p.territorial > 0) return E.ratEnters(g, p, r);
  const cost = process.env.RATCOST === 'w' ? r.w : +process.env.RATCOST, back = why => { g.bins.push({ id: r.id, rat: r }); r._luredBy = 'hungry'; E.logAdd(g, `The ${r.name} ${why}: it goes back into the rat deck.`); if (global.__v5) global.__v5.hungry = (global.__v5.hungry || 0) + 1; return false; };
  if (!process.env.MENU) { if (foodTotal(p) < cost || (cost && !payFood(g, p, cost))) return back(`needs ${cost} Food`); if (cost) E.logAdd(g, `${p.name} feeds the ${r.name} ${cost} Food.`); return E.ratEnters(g, p, r); }
  if (process.env.HOLD === 'w' && p.hand.filter(c => c.card === 'food').length < cost) return back(`needs ${cost} Food`);
  const n = process.env.HOLD === 'w' ? Math.max(cost, 0) : cost; if (!E.ratEnters(g, p, r)) return false;
  for (let k = 0; k < n; k++) { const c = (ings && byIng(p, ings[k])) || courseFor(p, r); if (!c) { p.rats = p.rats.filter(x => x !== r); return back('gets no Food'); } feedRat(g, p, r, c, 'in'); }
  return true;
}
function serveMenu(g, p) {   // start of turn
  if (!process.env.MENU || !p.alive || g.over || menuMissing(p).length) return;
  const used = new Set();
  for (const c of allCourses()) { const own = p.rats.flatMap(r => [r, r._pouch].filter(Boolean)).filter(r => (r._menu || []).includes(c)).sort((a, b) => (used.has(b) - used.has(a)) || a.w - b.w)[0]; own._menu.splice(own._menu.indexOf(c), 1); if (FX('M') && c === 1) own.w -= 1; used.add(own); }
  p._badges = (p._badges || 0) + 1; p._dishes = (p._dishes || 0) + 1; if (global.__rc) global.__rc.dish++;
  E.logAdd(g, `${p.name} serves ${allCourses().map(c => E.INGREDIENTS[c]).join(', ')}: Golden Spoon ${p._badges}.`);
  if (E.spoonWin(p)) { g.over = true; g.winner = p.id; g._winBy = 'dish'; E.logAdd(g, `${p.name} wins with ${p._badges} Golden Spoons!`); return; }
  const out = [...used].filter(r => p.rats.includes(r)).sort((a, b) => a.w - b.w), go = process.env.MENUPAY === 'rats' ? out : process.env.MENUPAY === 'rat' ? out.slice(0, 1) : [];
  for (const r of go) { E.ratToBins(g, p, r); E.logAdd(g, `The ${r.name} has eaten and wanders back into the rat deck.`); }
}
const T0 = () => E.THRESHOLD;
function drawPick(g, p, acts) {   // bots: a rat has to be fed, so Food first when there is none to spare
  const rat = acts.find(a => a.type === 'v5rat' && !a.disabled), food = acts.find(a => a.type === 'v5card' && !a.disabled); if (!rat && !food) return null;
  if (process.env.MENUTURN === 'both') { if (food && !(p._v5 && p._v5.gotFood)) return food; return rat && !(p._v5 && p._v5.gotRat) && (E.weight(p) < E.THRESHOLD + 1 || !p.rats.some(roomFor)) ? rat : null; }
  if (process.env.MENUTURN === 'feed') {   // take 1 Food, then feed one rat: a new one or one you have
    if (food && !(p._v5 && p._v5.gotFood)) return food; if (!rat || (p._v5 && p._v5.gotRat) || (p._menuFeeds || 0)) return null;
    if (p.id === 'p0' && process.env.FOCUS === 'rat') return rat; if (p.id === 'p0' && process.env.FOCUS === 'old' && p.rats.some(roomFor)) return null; 
    const miss = menuMissing(p), hungry = p.rats.some(roomFor), fits = fHand(p).some(c => miss.includes(E.foodIng(c))), T = E.THRESHOLD;
    if (process.env.FOODW) { const W = E.weight(p), slots = +(process.env.KCAP || 5) - kitchenSlots(p); if (!hungry) return rat; if (fits && miss.length === 1) return Math.random() < .5 && slots > 1 && W < T - 2 ? rat : null; if (W === T - 1) return null; return slots >= 1 && (slots > 1 || Math.random() < .5) ? rat : null; }
    return !hungry || E.weight(p) < T - 1 || (E.weight(p) < T + 1 && !(fits && miss.length <= 1)) ? rat : null; }
  const S1 = global.__v5; if (S1) { S1.pickN = (S1.pickN || 0) + 1; if (foodTotal(p) >= 1) S1.pickReal = (S1.pickReal || 0) + 1; }
  const n = foodTotal(p), need = process.env.RATCOST === 'w' ? 2 : process.env.RATCOST ? 1 : 0, starving = p.rats.filter(r => r.kind !== 'trap' && !(r._menu || []).length).length, want = process.env.FEDCOUNT ? starving < 2 && E.weight(p) < E.THRESHOLD + 2 : E.weight(p) < E.THRESHOLD + 1;
  if (process.env.FOCUS && p.id === 'p0') { if (process.env.FOCUS === 'rat') return rat || food; if (process.env.FOCUS === 'food') return food || rat; }
  if (!rat) return food; if (n < need) return food || rat;
  if (process.env.MENU) { if (process.env.FOCUS === 'lone' && p.id === 'p0' && p.rats.length >= 3) return food || rat; const hungry = p.rats.filter(roomFor).length; return want || !hungry ? rat : food || rat; }
  const spare = n - stillNeeds(g, p).filter(x => p.hand.some(c => c.card === 'food' && c.ing === x)).length; return want && (spare >= need || Math.random() < .5) ? rat : food || rat;
}
function menuFeedBot(g, p) {   // bots: put a missing course under the safest hungry rat
  const T = E.THRESHOLD, miss = menuMissing(p), f = fHand(p); let acts = legalActions(g, p).filter(a => a.type === 'menufeed'); if (!acts.length) return false;
  if (blindFeed(p)) { apply(g, p, acts[Math.floor(Math.random() * acts.length)]); return true; }
  const top = p.rats.slice().sort((a, b) => RV(b, p) - RV(a, p))[0], val = a => { const r = p.rats.find(x => x.id === a.ratId); let v = miss.includes(a.ing) ? 3 : 0; if (r.kind === 'hog' && (r._menu || []).length && E.weight(p) < T + 1) v += 1.5; if (r.prop === 'feed_draw') v += 1; if (r.w <= 1 && !r._catShield) v -= .4; if (r._chilliBy) v -= 3; if (r === top && E.weight(p) >= T - 1) v -= .6; if (!miss.includes(a.ing) && f.length < 2) v -= 1; if (process.env.FOODW && E.weight(p) < T + 1) v += 1.2; if (process.env.FEDCOUNT && !(r._menu || []).length && E.weight(p) < T + 1) v += .8 + 1.5 * r.w; if (process.env.TUCK) v -= cardWorth(p, byIng(p, a.ing)); return v; };
  acts.sort((a, b) => val(b) - val(a)); if (val(acts[0]) < 1) return false; apply(g, p, acts[0]); return true;
}
function bestRecipe(g, p) { if (process.env.ONEDISH && p._claim) return p._claim; if (!g._recipes) return null; const h = ingHave(p); let best = null, bn = 99; for (const [, r] of menuFor(g, p)) { const need = shortBy(r, h) - (h[-1] || 0); if (need < bn) { bn = need; best = r; } } return best; }
// ROWSWEEP (22 Dec): both face-up Food go back into the pile and two new ones are turned up
function sweepRow(g) { const old = g._frow || (g._frow = []), k = old.length || +(process.env.FOODROW ?? 2); const n0 = old.length; for (let i = 0; i < k; i++) { const f = E.foodCol(g); if (!f) break; old.push(f); } old.splice(0, n0); while (old.length < +(process.env.FOODROW ?? 2)) { const f = E.foodCol(g); if (!f) break; old.push(f); } }   // the two swapped out can't come straight back
// QUEUE=n (test, 22 Dec): THE FOOD QUEUE. n Food lie face up in a line. Take the first one, or skip along the line by leaving 1 card from your hand,
// face up, on each Food you skip. Whoever takes a Food also gets the cards on it. The line closes up and a new Food joins the end. Replaces the Food swap.
const CARDWORTH = { food: .3, lastresort: .3, boardup: .35, inherit: .35, territorial: .4, backdoor: .4, deepclean: .4, muzzle: .5, disease: .5, klepto: .5, cat: .5, ratato_rat: .5, fight: .6, hotratato: .6, wok: .65, pill: .7, delivery: .8, poach: .8, chilli: .8, grease: .85, sched1: .9, sched2: 1 };
const cardWorth = (p, c) => { const k = c.ratcard ? 'ratato_rat' : c.card; let v = CARDWORTH[k] ?? .5; if (k !== 'food' && p.hand.filter(x => x !== c && x.card === c.card).length) v -= .15; return v; };
function spareCards(g, p) {   // the cards a player would part with first: Food no recipe needs soon, then the least useful market cards
  const need = stillNeeds(g, p).slice(), keep = new Set(p.hand.filter(c => c.dish).map(c => c.id)); for (const c of p.hand) if (c.card === 'food' && !c.dish) { const i = need.indexOf(c.ing); if (i >= 0) { need.splice(i, 1); keep.add(c.id); } }
  return p.hand.filter(c => !keep.has(c.id) && (process.env.QPAYFOOD !== '0' || c.card !== 'food')).map(c => ({ c, v: c.card === 'food' ? .25 : cardWorth(p, c) })).sort((a, b) => a.v - b.v);
}
const foodNeed = (g, p, ing) => {   // how useful one more Food of this category is: 2 finishes a dish, 1 is on the way to the nearest recipe, less for a recipe further off
  if (process.env.MENU) { const h = heldBy(p), n = {}; p.hand.forEach(c => { if (c.card === 'food') n[c.ing] = (n[c.ing] || 0) + 1; }); const gap = allCourses().filter(c => !h[c] && !n[c]); return gap.includes(ing) ? (gap.length === 1 ? 2 : 1) : !n[ing] ? .5 : .1; }
  const h = ingHave(p); let best = 0, d0 = 99; const ds = menuFor(g, p).map(([, r]) => ({ r, d: shortBy(r, h) })); for (const x of ds) d0 = Math.min(d0, x.d);
  for (const { r, d } of ds) if (d && missing(r, h).includes(ing)) best = Math.max(best, d === 1 ? 2 : d === d0 ? 1 : .5);
  return best; };
function takeQueue(g, p, choice, pay) {
  const row = g._frow, N = E.beltN(g); while (row.length < N) { const f = E.foodCol(g); if (!f) break; row.push(f); }
  if (!row.length) { E.logAdd(g, `The Food pile is empty: ${p.name} takes no Food.`); return; }
  const sp = spareCards(g, p), W = +(process.env.QCARDW || .6), max = Math.min(row.length - 1, p.bot ? sp.length : p.hand.length);
  const val = i => foodNeed(g, p, row[i].ing) + W * (row[i].on || []).reduce((s, c) => s + cardWorth(p, c), 0) - W * sp.slice(0, i).reduce((s, x) => s + x.v, 0);
  const vs = Array.from({ length: max + 1 }, (_, i) => val(i)); let pick = vs.indexOf(Math.max(...vs));
  if (global.__q && p.bot) { const q = global.__q, need = row.slice(0, max + 1).findIndex(f => foodNeed(g, p, f.ing) >= 1), so = vs.slice().sort((a, b) => b - a); q.n++; q.at[pick] = (q.at[pick] || 0) + 1; q.got += (row[pick].on || []).length; if (pick !== (need < 0 ? 0 : need)) q.notSimple++; if (so.length > 1 && so[0] - so[1] < .3) q.close++; }
  if (p.bot && process.env.CARELESS && (process.env.CARELESS === 'all' || process.env.CARELESS === p.id)) pick = Math.floor(Math.random() * (max + 1));
  if (!p.bot && choice != null) pick = Math.max(0, Math.min(choice, max));
  let ids = (pay || []).filter(id => p.hand.some(c => c.id === id)).slice(0, pick);
  for (const x of [...sp.map(y => y.c), ...p.hand]) { if (ids.length >= pick) break; if (!ids.includes(x.id)) ids.push(x.id); }
  const left = ids.map(id => p.hand.splice(p.hand.findIndex(c => c.id === id), 1)[0]);
  left.forEach((c, i) => (row[i].on = row[i].on || []).push(c));
  const got = row.splice(pick, 1)[0], on = got.on || []; p.hand.push({ id: E.rid(), card: 'food', ing: got.ing }, ...on);
  const f = E.foodCol(g); if (f) row.push(f);
  const nm = c => c.card === 'food' ? E.INGREDIENTS[c.ing] : (E.CARDS[c.card] || {}).name || 'Hot Ratato';
  E.logAdd(g, `${p.name} takes ${E.INGREDIENTS[got.ing]}${pick ? `, ${pick + 1} along the queue, leaving ${left.map(nm).join(', ')}` : ', first in the queue'}${on.length ? `. On it: ${on.map(nm).join(', ')}` : ''}.`);
  if (global.__v5) { global.__v5.mkfood = (global.__v5.mkfood || 0) + 1; }
}
// take 1 Food at market: a face-up one from the row (FOODROW, default 2) or the top of the pile
function raidPick(g, p) {   // RAID (test, 23 Dec): instead of a Food from the market, take 1 Food from a pantry that no rat guards well enough
  if (!process.env.RAID) return null; let b = null;
  for (const q of E.opponents(g, p)) if (!(q.boardup > 0) && !(p._hitZones || {})[q.id] && canRaid(p, q)) { const x = bestLoot(g, p, q); if (x && (!b || x.v > b.v)) b = x; }
  return b; }
function doRaid(g, p, b) { loot(g, p, b.q, b.c); p._hitZones = p._hitZones || {}; p._hitZones[b.q.id] = true; if (global.__v5) global.__v5.raids = (global.__v5.raids || 0) + 1; E.logAdd(g, `${p.name} raids ${b.q.name}'s pantry and takes ${E.INGREDIENTS[b.c.ing]}.`); }
function takeBelt(g, p, choice, pay) {   // BELT (test, 23 Dec): the Food at the end of the belt is free. BELT=1: or swap 1 Food from your pantry for any other. BELT=2: take the end one, and you may also make one swap first
  const row = g._frow, N = E.beltN(g); while (row.length < N) { const f = E.foodCol(g); if (!f) break; row.push(f); }
  if (!row.length) { E.logAdd(g, `The Food pile is empty: ${p.name} takes no Food.`); return; }
  const V = i => foodNeed(g, p, i), need = stillNeeds(g, p).slice(), spare = inPantry(p).filter(c => { const k = need.indexOf(c.ing); if (k >= 0) { need.splice(k, 1); return false; } return true; });
  const swap = (at, give) => { const got = row[at]; p.hand.splice(p.hand.indexOf(give), 1); row[at] = { ing: give.ing }; p.hand.push({ id: E.rid(), card: 'food', ing: got.ing }); if (global.__v5) global.__v5.beltswap = (global.__v5.beltswap || 0) + 1; E.logAdd(g, `${p.name} swaps ${E.INGREDIENTS[give.ing]} for ${E.INGREDIENTS[got.ing]} on the belt.`); };
  const front = () => { g._beltMoved = true; const got = row.shift(); p.hand.push({ id: E.rid(), card: 'food', ing: got.ing }); const f = E.foodCol(g); if (f) row.push(f); E.logAdd(g, `${p.name} takes ${E.INGREDIENTS[got.ing]} from the end of the belt.`); };
  if (global.__v5) global.__v5.mkfood = (global.__v5.mkfood || 0) + 1;
  if (!p.bot) { const give = (pay || []).map(id => p.hand.find(c => c.id === id && c.card === 'food' && !c.dish))[0]; if (choice > 0 && give) { swap(choice, give); if (process.env.BELT === '1') return; } front(); return; }
  if (process.env.CARELESS && (process.env.CARELESS === 'all' || process.env.CARELESS === p.id)) { const pan = inPantry(p), k = Math.floor(Math.random() * row.length); if (k && pan.length) { swap(k, pan[Math.floor(Math.random() * pan.length)]); if (process.env.BELT === '1') return; } front(); return; }
  const cur = V(row[0].ing); let best = 0, bv = 0;
  if (spare.length) for (let i = 1; i < row.length; i++) { const v = V(row[i].ing); if (v > bv) { bv = v; best = i; } }
  if (process.env.BELT === '1') { if (best && bv >= 1 && bv > cur + +(process.env.BSWAP || .35)) { swap(best, spare[0]); return; } front(); return; }
  if (best && bv >= .5 && !(process.env.NOSWAP && (process.env.NOSWAP === 'all' || process.env.NOSWAP === p.id))) swap(best, spare[0]); front();
}
function takeIng(g, p, choice, pay, raid) {
  if (process.env.RAID) { if (raid && !p.bot) { const q = g.players.find(x => x.id === raid.t), c = q && inPantry(q).find(x => x.id === raid.food); if (q && c && canRaid(p, q) && !(q.boardup > 0)) { doRaid(g, p, { q, c }); return; } }
    if (p.bot && !(process.env.CARELESS === p.id)) { const b = raidPick(g, p); if (b) { const row = g._frow || [], mk = process.env.QUEUE ? foodNeed(g, p, (row[0] || {}).ing) : Math.max(0, ...row.map(f => foodNeed(g, p, f.ing))) || .4; if (b.v > mk + .2) { doRaid(g, p, b); return; } } } }
  if (process.env.QUEUE && process.env.BELT) return takeBelt(g, p, choice, pay);
  if (process.env.QUEUE) return takeQueue(g, p, choice, pay);
  const row = g._frow || []; let pick = -1;
  while (row.length < +(process.env.FOODROW ?? 2)) { const f = E.foodCol(g); if (!f) break; row.push(f); }   // the pile had run out: fill the row again
  const r = bestRecipe(g, p), h = ingHave(p);
  if (choice != null && !p.bot) pick = choice >= 0 && choice < row.length ? choice : -1;
  else if (process.env.CARELESS && (process.env.CARELESS === 'all' || process.env.CARELESS === p.id)) { pick = Math.floor(Math.random() * (row.length + 1)) - 1; if (pick < 0 && process.env.ROWSWEEP) { sweepRow(g); pick = Math.floor(Math.random() * row.length); } }   // test: picks Food at random
  else if (process.env.MENU) { const v = row.map(f => foodNeed(g, p, f.ing)); pick = row.length ? v.indexOf(Math.max(...v)) : -1; if (pick >= 0 && !process.env.ROWSWEEP && v[pick] < .8 && !allCourses().every(c => heldBy(p)[c] || p.hand.some(x => x.card === 'food' && x.ing === c))) pick = -1; }   // nothing there they need: the top of the pile
  else if (r) { const miss = missing(r, h); pick = row.findIndex(f => miss.includes(f.ing)); }
  if (pick < 0 && process.env.ROWSWEEP) {   // ROWSWEEP (22 Dec): there is no blind take. If neither face-up Food will do, both go back and two new ones are turned up, then you take one
    sweepRow(g); E.logAdd(g, `${p.name} swaps the face-up Food for two new ones: ${row.map(f => E.INGREDIENTS[f.ing]).join(' and ')}.`);
    if (global.__v5) global.__v5.sweeps = (global.__v5.sweeps || 0) + 1;
    if (r) { const miss = missing(r, h); pick = row.findIndex(f => miss.includes(f.ing)); } if (pick < 0 && row.length) pick = 0;
  }
  const got = pick >= 0 ? row.splice(pick, 1)[0] : E.foodCol(g);
  if (!got) { if (global.__v5) global.__v5.pileEmpty = (global.__v5.pileEmpty || 0) + 1; E.logAdd(g, `The Food pile is empty: ${p.name} takes no Food.`); return; }
  if (pick >= 0) { const f = E.foodCol(g); if (f) row.push(f); }
  E.logAdd(g, `${p.name} ${process.env.MKNOCARD ? 'takes' : 'goes to market and takes'} ${pick >= 0 ? `the face-up ${E.INGREDIENTS[got.ing]}` : 'a Food off the pile'}.`);   // everyone at the table sees this
  p.hand.push({ id: E.rid(), card: 'food', ...got });
  if (global.__v5) global.__v5.mkfood = (global.__v5.mkfood || 0) + 1;
  if (global.__rc) global.__rc[pick >= 0 ? 'faceup' : 'blind']++;
}
// cook: play the 3 Food of a recipe from your hand, take a Golden Spoon (once per turn, free)
function cookable(g, p) { if (process.env.ROWS) return []; if (!g._recipes || g.over || !p.alive || p._cookedTurn === g.turn) return []; if (process.env.ONEDISH) return p._claim && covers(p._claim, dishHave(p)) ? ['claim'] : []; const h = ingHave(p); return menuFor(g, p).filter(([, r]) => covers(r, h)).map(([i]) => i); }
function tryCook(g, p, idx) {
  if (!g._recipes || g.over || !p.alive || p._cookedTurn === g.turn) return;
  const ok = cookable(g, p); const at = idx != null ? (ok.includes(idx) ? idx : null) : (ok.length ? ok[0] : null); const r = at != null ? recipeAt(g, p, at) : null;
  if (!r) return;
  if (at === 'claim') { p.hand = p.hand.filter(c => !c.dish); p._claim = null; if (global.__st) global.__st.push(p._wait1 || 0); p._wait1 = 0; } else for (const i of r) { let k = p.hand.findIndex(c => c.card === 'food' && c.ing === i); if (k < 0) { k = p.hand.findIndex(c => E.isCardFood(c) && E.catOf(c) === i); if (k >= 0) { if (global.__v5) global.__v5.cardfood = (global.__v5.cardfood || 0) + 1; g.discard.push(p.hand[k]); } } if (k < 0) k = p.hand.findIndex(c => c.card === 'food' && c.ing === -1); p.hand.splice(k, 1); }
  if (at !== 'sig' && at !== 'claim') claimRecipe(g, r);
  if (process.env.COOKRAT && p.alive && !isFull(p) && !(p.territorial > 0)) { const b = E.takeFromAlley(g, null); if (b && E.ratEnters(g, p, b.rat)) E.logAdd(g, `The smell draws a ${b.rat.name} into ${p.name}'s kitchen.`); }   // COOKRAT (test, 21 Dec)
  p._cookedTurn = g.turn; p._badges = (p._badges || 0) + 1; p._dishes = (p._dishes || 0) + 1;
  if (global.__rc) global.__rc.dish++;
  E.logAdd(g, `${p.name} cooks ${r.map(i => E.INGREDIENTS[i]).join(' + ')}: Golden Spoon ${p._badges}.`);
  if (E.spoonWin(p)) { g.over = true; g.winner = p.id; g._winBy = 'dish'; E.logAdd(g, `${p.name} wins with ${p._badges} Golden Spoons!`); }
}
// ── V5 TEST turn structure ─────────────────────────────────────────────────
// After the normal draw you choose: play card(s) within a budget, OR take the
// top rat of the rat deck, OR draw another market card.
//   V5TURN=one  : play 1 card | take a rat | draw a card
//   V5TURN=ad   : play 1 attack and/or 1 defence | take a rat | draw a card
//   V5TURN=plus : play 1 card AND then take a rat or draw a card
const BREEDCOST = () => process.env.MENU ? 0 : +(process.env.BREEDCOST || 3);
const V5FREE = { wake: 1, place: 1, cook: 1, pickrec: 1, commit: 1, beltswap: 1, menufeed: 1, seat: 1, turnaway: 1, claim: 1, giveup: 1, keep2: 1, feedmega: 1, baitfood: 1, paytrap: 1, fatten: 1, pouch: 1, bait: 1, lookout: 1,  ...(process.env.CLEANFREE ? { food_clean: 1 } : {}), fire: 1, feed: 1, breed: 1, end: 1, fire_wait: 1, fire_blocked: 1, v5rat: 1, v5card: 1, v5food: 1 };
const V5DEF = { deepclean: 1, tonic_heal: 1, food_heal: 1, eat_lastresort: 1, boardup: 1, cat: 1, gambit: 1, copycat: 1, backdoor: 1 };
// ARMDEF: arming an inspection names no rival yet, so it counts as a card on yourself
if (process.env.ARMDEF) { V5DEF.sched1 = 1; V5DEF.sched2 = 1; }
// cat3 (22 Nov): three printed card types; a turn plays up to N cards (room setting), each of a different type
const CAT3 = {
  att: ['mole', 'sched1', 'sched2', 'poach', 'fight', 'klepto', 'hotratato', 'play_ratato'],
  def: ['boardup', 'eat_lastresort', 'food_heal', 'food_clean', 'tonic_heal', 'backdoor', 'deepclean'],
  nb:  ['cat', 'muzzle', 'disease', 'stink', 'eartag', 'chilli', 'territorial', 'inherit', 'delivery'],
};
function cat3Of(type) { for (const k in CAT3) if (CAT3[k].includes(type)) return k; return 'att'; }
function v5cat(p, act, targetId) {
  if (V5FREE[act.type]) return 'free';
  if ((process.env.V5TURN || 'one') === 'cat3') return cat3Of(act.type);
  // SIDE (23 Nov): one card aimed at a rival (their kitchen, rats or hand) + one card on your own kitchen.
  // Arming a Scheduled Inspection counts as aimed at a rival unless ARMOWN is set.
  if (process.env.V5TURN === 'side') {
    if (act.type === 'sched1' || act.type === 'sched2') return process.env.ARMOWN ? 'def' : 'att';
    if (targetId) return targetId === p.id ? 'def' : 'att';
    const ts = act.targets || [];
    if (!ts.length) return 'def';
    if (ts.every(id => id === p.id)) return 'def';
    return ts.includes(p.id) ? 'mixed' : 'att';
  }
  if (act.type === 'delivery' || act.type === 'exterm') return (targetId ? targetId === p.id : (act.targets||[]).includes(p.id)) ? 'def' : 'att';
  return V5DEF[act.type] ? 'def' : 'att';
}
function v5ok(p, cat) {
  const m = process.env.V5TURN || 'one', u = p._v5;
  if (cat === 'free') return true;
  if (process.env.TURN2) { if (!u.drew) return false; }   // TURN2: draw first (market + Food, or a rat), then play cards
  else {
  if (m === 'plus') return u.total < 1;
  if (u.drew) return false;
  }
  if (m === 'one') return u.total < 1;
  if (m === 'two') return u.total < 2;   // 22 Nov: any 2 cards, no attack/defence split
  if (m === 'cat3') return u.total < (p._playCap || +(process.env.PLAYCAP || 2)) && !u[cat];
  if (m === 'side' && (process.env.KROUND || process.env.ANYCARDS)) return cat !== 'mixed' && (cat !== 'def' || !process.env.KRDEF || !u.def);   // KROUND or ANYCARDS: no card limit (KRDEF: still 1 Defend); ANYCARDS (18 Dec) keeps 'as many cards as you like' without the once-per-round rule
  if (m === 'side') return cat !== 'mixed' && u.total < (p._playCap || +(process.env.PLAYCAP || 2)) && !u[cat];
  return !u[cat];   // ad
}

function legalActions(g, p) {
  // returns list of {type, card, needsTarget, targets:[], meta}
  refreshGuard(g);
  const acts = [];
  const opps = E.opponents(g, p).filter(o => o.boardup === 0);
  const push = (a) => acts.push(a);
  if (p._look3) { for (const c of p._look3) push({ type: 'keep2', id: c.id, card: c.card, label: `Put back ${(E.CARDS[c.card] || {}).name || c.card}` }); return acts; }
  const fair = o => process.env.FAIRGAME && E.weight(o) >= E.THRESHOLD;   // FAIRGAME (test, 16 Dec): a kitchen on Rat King weight isn't protected by the once-per-round limit
  const freeZones = list => list.filter(o => !p._hitZones[o.id] && !(process.env.KROUND && g._roundHit && g._roundHit[o.id] && !fair(o)));   // zone-once (+ KROUND: once per round per kitchen)
  const capped = false;   // unlimited card play (confirmed direction)
  const noArm = g.market && g.market.event === 'day_off';   // Inspector's Day Off

  if (!capped) for (const c of p.hand) {
    if (process.env.V5 && !v5ok(p, 'att') && !v5ok(p, 'def') && !v5ok(p, 'nb')) break;
    const t = c.card;
    // ---- Ratato Rat held in hand → play into a rival kitchen (attack) ----
    if (c.ratcard && c.ratcard.kind === 'hotrat' && true && !(process.env.OWNONCE || process.env.TUCK ? false : p._playedRat)) {
      const tg = freeZones(opps).filter(o => !isFull(o));
      if (tg.length) push({ id: c.id, type: 'play_ratato', needsTarget: true, targets: tg.map(o => o.id), label: 'Throw Hot Ratato into a rival' });
      continue;
    }
    if (!t) continue;
    // ---- inspections ----
    if (t === 'mole' && !noArm) { const tg=freeZones(opps); if(tg.length) push({ id: c.id, type: t, needsTarget: true, targets: tg.map(o => o.id), label: 'Health Inspection — Snap (-1 star)' }); }
    if ((t === 'sched1' || t === 'sched2') && !noArm && !p.armed)
      push({ id: c.id, type: t, label: `Arm ${E.CARDS[t].sub}` });
    // ---- poach: weight-1 rat, not Boiler, not in an Alpha-guarded kitchen ----
    if (t === 'poach' && true && canGainRat(p)) {
      const vics = freeZones(opps).filter(o => !o._alphaGuard && !o.rats.some(r => r.prop === 'alpha_guard') && o.rats.some(r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && r.prop !== 'alpha_guard' && r.w <= 1));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'target', targets: vics.map(o => o.id), label: 'Poach a rat' });
    }
    // ---- switcheroo ----
    if (t === 'switch' && true && p.rats.length) {
      const sw = r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && (!process.env.SWAPEQ || p.rats.some(m => m.w === r.w));
      const vics = freeZones(opps).filter(o => o.rats.some(sw));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'both', targets: vics.map(o => o.id), label: 'Switcheroo (swap 1 rat)' });
    }
    // ---- Rat Snatcher (test): pay Food = the rat's weight (min 1) and take it ----
    if (t === 'snatch' && canGainRat(p)) {
      const ft = foodTotal(p);
      const sn = r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && Math.max(1, r.w) <= ft;
      const vics = freeZones(opps).filter(o => o.rats.some(sn));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'target', targets: vics.map(o => o.id), label: 'Rat Snatcher (pay Food = weight)' });
    }
    // ---- hot chilli: PLACE on a rival's rat (not Spice), detonates next turn ----
    if (t === 'chilli' && true) {
      const vics = freeZones(opps).filter(o => o.rats.some(r => !r._g && r.prop !== 'no_explode' && r.prop !== 'no_move' && !r._chilliBy));   // Feral can't be moved by rivals
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'target', targets: vics.map(o => o.id), label: 'Hot Chilli (place on a rat)' });
    }
    // ---- Scrap Fight (test): both have rats ----
    if (t === 'fight' && process.env.FIGHT && p.rats.length) {
      const tg = freeZones(opps).filter(o => o.rats.length && o.boardup === 0);
      if (tg.length) push({ id: c.id, type: t, needsTarget: true, targets: tg.map(o => o.id), label: 'Scrap Fight' });
    }
    // ---- Copycat (test): use a Feed ability of any rat on the table ----
    if (t === 'copycat' && process.env.COPY) {
      const all = g.players.filter(x => x.alive).flatMap(x => x.rats);
      const ft = foodTotal(p);
      const can = (all.some(r => r.prop === 'breed') && ft >= BREEDCOST() && g.alley.length) || (all.some(r => r.prop === 'feed_draw') && ft >= 1) || (all.some(r => r.prop === 'scavenge') && (process.env.SCAVFREE || ft >= 1) && g.closed && g.closed.length);
      if (can) push({ id: c.id, type: t, label: 'Copycat' });
    }
    // ---- Muzzle / Disease (test): tuck under a rival's rat; Spice can't be debuffed ----
    if ((t === 'stink' || t === 'eartag') && process.env.MD2) {
      const ok = r => !r._g && r.prop !== 'no_explode' && (t === 'stink' ? !r._stink : (r.prop !== 'no_move' && !r._tag));
      const vics = freeZones(opps).filter(o => o.rats.some(ok));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'target', targets: vics.map(o => o.id), label: t === 'stink' ? 'Stink Bomb (costs a star on Stink Inspection)' : 'Ear Tag (rat goes on Pest Control)' });
    }
    if ((t === 'muzzle' || t === 'disease') && process.env.NERFS) {
      const ok = r => !r._g && r.prop !== 'no_explode' && (t === 'muzzle' ? (r.prop && r.prop !== 'sabotage' && r.prop !== 'trap' && !r._muzzled) : (r._dis || 0) < 1);
      const vics = freeZones(opps).filter(o => o.rats.some(ok));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'target', targets: vics.map(o => o.id), label: t === 'muzzle' ? 'Muzzle (rat loses its ability)' : 'Disease (+1 heat)' });
    }
    if (t === 'pill' && process.env.PILL) {   // PILL (test, 19 Dec): a rival rat heavier than the pill weight drops to it
      const ok = r => !r._g && r.prop !== 'no_explode' && r.w > PILLW() && r._pillFrom == null;
      const vics = freeZones(opps).filter(o => o.rats.some(ok));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, needsRat: 'target', targets: vics.map(o => o.id), label: `Diet Pill (a rival rat drops to weight ${PILLW()})` });
    }
    // ---- territorial: place on a rival kitchen ----
    if (t === 'territorial' && true) { const tg=freeZones(opps); if(tg.length) push({ id: c.id, type: t, needsTarget: true, targets: tg.map(o => o.id), label: 'Territorial' }); }
    if (t === 'hotratato' && true && p.rats.length) { const tg=freeZones(opps).filter(o => !isFull(o)); if(tg.length) push({ id: c.id, type: t, needsTarget: true, needsRat: true, targets: tg.map(o => o.id), label: 'Ratata Quente (dump a rat)' }); }
    // ---- grease an armed rival ----
    if (t === 'grease' && !process.env.BLOCKSWAP) {
      const armed = opps.filter(o => o.armed);
      if (armed.length) push({ id: c.id, type: t, needsTarget: true, targets: armed.map(o => o.id), label: 'Grease the Palm' });
    }
    // ---- kleptomaniac: steal random card from any opponent with cards ----
    if (t === 'klepto' && true) {
      const raid = o => process.env.KLEPTOROW && (o._rows || []).some(r => r.length);   // KLEPTOROW (test, 19 Dec): or take 1 Food out of a rival's unfinished dish
      const vics = (process.env.V5 ? freeZones(opps) : opps).filter(o => (process.env.ROWS ? o.hand.some(c => c.card !== 'food') : looseCards(o).length || (process.env.KPAN && inPantry(o).length)) || raid(o));
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, targets: vics.map(o => o.id), label: process.env.KLEPTOROW ? 'Kleptomaniac (steal a card, or 1 Food from a dish)' : 'Kleptomaniac (steal a card)' });
    }
    // ---- KIT Food cards (test, 21 Dec) ----
    if (t === 'offmenu' && g._recipes && g._recipes.length && !g._off) push({ id: c.id, type: t, label: 'Off the Menu (close a recipe until your next turn)' });
    if (t === 'askvendor' && g._recipes) { const vics = opps.filter(o => o.hand.length); if (vics.length) push({ id: c.id, type: t, needsTarget: true, targets: vics.map(o => o.id), label: 'Ask a Rival Vendor (name an ingredient)' }); }
    if (t === 'swapshop' && g._recipes && p.hand.some(x => x.card === 'food')) { const vics = opps.filter(o => o.hand.length); if (vics.length) push({ id: c.id, type: t, needsTarget: true, targets: vics.map(o => o.id), label: 'Swap Shop (swap 1 Food with a rival)' }); }
    if (t === 'sniff' && g._recipes) push({ id: c.id, type: t, label: 'Sniff Test (look at 3 Food, take 1)' });
    // ---- shakedown: name a card; handled with a follow-up (bot names randomly) ----
    if (t === 'shakedown' && true) {
      const vics = opps.filter(o => o.hand.length);
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, targets: vics.map(o => o.id), label: 'Shakedown (demand a card)' });
    }
    // ---- cat: buff on your own rat (not fat/alpha) ----
    if (t === 'cat' && true) {
      const shieldable = p.rats.filter(r => (process.env.CATFAT || r.kind !== 'fat') && r.kind !== 'alpha' && !r._catShield);
      if (shieldable.length) push({ id: c.id, type: 'cat', needsRat: true, label: 'Cat — shield a rat' });
    }
    // ---- board up ----
    if (t === 'deepclean' && (p.territorial > 0 || (process.env.TRAPCLEAN && (p.traps || []).length) || p.rats.some(r => r._muzzled || r._dis || r._stink || r._tag || r._chilliBy || r._pillFrom != null)))
      push({ id: c.id, type: t, label: 'Deep Clean (clear every rival card off your kitchen)' });
    // ---- back door: swap one of your rats for the top of the rat deck (23 Nov) ----
    if (t === 'backdoor' && p.rats.length && !(p.territorial > 0) && (g.bins.length || g.alley.length))
      push({ id: c.id, type: t, needsRat: true, label: 'Back Door (swap a rat for the top of the rat deck)' });
    if (t === 'boardup' && true)
      push({ id: c.id, type: t, label: 'Board Up (safe 1 turn)' });
    // ---- rat trap ----
    if (t === 'rattrap' && true)
      push({ id: c.id, type: t, needsTarget: true, targets: [...opps.map(o => o.id), p.id], label: 'Rat Trap' });
    // ---- special delivery: take any alley rat → ANY kitchen (v4.1) ----
    // Your own kitchen needs the usual one-rat-in-per-turn room; a rival's
    // counts as touching that kitchen.
    if (t === 'delivery' && g.alley.length) {
      const tg = freeZones(opps).filter(o => o.territorial === 0 && !isFull(o)).map(o => o.id);
      if (canGainRat(p) && (!process.env.RATCOST || foodTotal(p) >= 1) && !(process.env.OWNONCE || process.env.TUCK ? false : p._playedRat)) tg.unshift(p.id);
      if (tg.length) push({ id: c.id, type: t, needsAlleyRat: true, needsTarget: true, targets: tg, label: 'Special Delivery (top rat of the rat deck → any kitchen)' });
    }
    // ---- dodgy inspector: lose a star, take any alley rat ----
    if (t === 'desperate' && p.stars >= 2 && g.alley.length && canGainRat(p) && !(process.env.OWNONCE || process.env.TUCK ? false : p._playedRat))
      push({ id: c.id, type: t, needsAlleyRat: true, label: 'Dodgy Inspector (-1 star → alley rat)' });
    // ---- pelican delivery: delayed Special Delivery on YOUR OWN kitchen ----
    if (t === 'pelican' && g.alley.length && !p._pelicanBy)
      push({ id: c.id, type: t, label: 'Pelican Delivery (alley rat arrives next turn)' });
    // ---- trash diver: take one of the last 3 discards ----
    if (t === 'recycle' && true && g.discard.length)
      push({ id: c.id, type: t, label: 'Recycle Day (recover a card)' });
    // ---- exterminator: remove ANY rat (yours or a rival's) to the bins ----
    if (t === 'exterm' && true) {
      const withRats = [p, ...opps].filter(x => x.rats.length && (x.id === p.id || x.boardup === 0));
      if (withRats.length) push({ id: c.id, type: t, needsTarget: true, needsRat: true, targets: withRats.map(o => o.id), label: 'Exterminator (remove a rat)' });
    }
    // ---- gambit: scry top 3 ----
    if (t === 'gambit' && true && g.deck.length)
      push({ id: c.id, type: t, label: 'Gambit (look at top 3)' });
    if (t === 'inherit' && true) {
      const vics = (process.env.V5 ? freeZones(opps) : opps).filter(o => !o._inheritBy);
      if (vics.length) push({ id: c.id, type: t, needsTarget: true, targets: vics.map(o => o.id), label: 'Inheritance (place on a rival)' });
    }
  }

  // fire armed inspection (free, on your turn). Colours are FIXED on the card, so
  // you may fire at ANY opponent — it whiffs for 0 if they lack the card's colours.
  if (p.armed && p.armed.age < 1) {
    // armed this turn — it can only fire from your NEXT turn onward
    push({ type: 'fire_wait', disabled: true, label: 'Inspection arms now — fires from your next turn' });
  }
  if (p.armed && p.armed.age >= 1) {
    const colsLabel = (p.armed.cols || []).join('/');
    const rh = o => process.env.KROUND && g._roundHit && g._roundHit[o.id] && !(process.env.FAIRGAME && E.weight(o) >= E.THRESHOLD);
    const blocked = E.opponents(g, p).filter(o => o.boardup > 0 || p._hitZones[o.id] || rh(o));
    const legal = E.opponents(g, p).filter(o => o.boardup === 0 && !p._hitZones[o.id] && !rh(o));
    if (!legal.length && blocked.length) {
      push({ type: 'fire_blocked', disabled: true,
             label: blocked.some(o => o.boardup > 0)
               ? 'No target — rivals are boarded up or already hit this turn'
               : 'No target — you already hit those kitchens this turn' });
    }
    if (legal.length) push({ type: 'fire', needsTarget: true, targets: legal.map(o => o.id),
                             // 2-colour cards: choose ONE of the printed colours at fire time
                             pickOneCol: (p.armed.cols && p.armed.cols.length > 1) ? p.armed.cols.slice() : null,
                             label: `Fire Inspection (${colsLabel})` });
  }
  // 2 Food -> 1 star
  if (!capped && (!process.env.NOFOODHEAL || E.tribCols(p, 'b').length) && foodTotal(p) >= HEALCOST && p.stars < (p.maxStars || E.STARS))
    push({ type: 'food_heal', label: `Heal: spend ${HEALCOST} Food for 1 star` });
  // TONIC: a Tonic Food card can be eaten on its own for 1 star (counts as your Defend card)
  if (process.env.TONIC && !capped && p.hand.some(c => c.tonic) && p.stars < (p.maxStars || E.STARS))
    push({ type: 'tonic_heal', label: 'Eat a Tonic (+1 star)' });
  // CLEAN (test lever): pay Food to strip rivals' cards (Muzzle, Disease, Stink Bomb, Ear Tag, Hot Chilli) off one of your rats
  const NERFED = r => r._muzzled || r._dis || r._stink || r._tag || r._chilliBy;
  if (process.env.CLEAN && !capped && foodTotal(p) >= +process.env.CLEAN && p.rats.some(NERFED))
    push({ type: 'food_clean', needsRat: true, label: `Spend ${process.env.CLEAN} Food: clean a rat (remove rivals' cards from it)` });
  // card food costs (test lever)
  for (let i = acts.length - 1; i >= 0; i--) if (COSTLY[acts[i].type] && foodTotal(p) < COSTLY[acts[i].type]) acts.splice(i, 1);
  // Last Resort still eats any rat for stars = weight
  if (!capped) {
    const hasLR = p.hand.find(c => c.card === 'lastresort');
    if (hasLR && p.rats.length) push({ id: hasLR.id, type: 'eat_lastresort', needsRat: true, label: 'Last Resort — eat a rat (+stars = weight)' });
  }
  // Breeder Rat: FREE once per turn — take any rat from the Alley
  if (!p._bredThisTurn && canGainRat(p) && (!process.env.RATCOST || foodTotal(p) >= BREEDCOST() + 1) && p.rats.some(r => r.prop === 'breed')
      && g.alley.length && canGainRat(p) && !(process.env.OWNONCE || process.env.TUCK ? false : p._playedRat) && (!process.env.SHEET || foodTotal(p) >= BREEDCOST()))
    push({ type: 'breed', needsAlleyRat: !process.env.V5, label: process.env.SHEET ? `Breeder: pay ${BREEDCOST()} Food, take the top rat` : 'Breeder: take an alley rat (free)' });

  // ── RAT TRAP (5 Dec): bait it with one of your rats, both go back into the rat deck ──
  if ((p.traps || []).length && p.rats.length) push({ type: 'bait', needsRat: true, label: 'Bait the Rat Trap (a rat and the trap go back into the rat deck)' });
  // TRAPPAY (14 Dec, Koko): free on your turn, discard 1 Food to send a Rat Trap away (no lure)
  if (process.env.TRAPPAY && (p.traps || []).length && (p.hand.some(c => c.card === 'food') || fHand(p).length)) push({ type: 'paytrap', label: 'Pay 1 Food: the Rat Trap goes back into the rat deck' });
  if (process.env.TRAPFOOD && (p.traps || []).some(t => !t.bait)) {
    const cols = [...new Set(p.hand.filter(c => c.card === 'food' && c.col).map(c => c.col))];
    for (const col of cols) push({ type: 'baitfood', col, label: `Bait the Rat Trap with ${col} Food (it lures the next ${col} rat drawn)` });
  }
  // ── FATTEN (test, 15 Dec): free on your turn, tuck 1 Food under one of your rats with no Food on it: +1 weight (FATHEAT: and +1 heat) ──
  if (process.env.ACTFOOD) for (const r of p.rats.filter(x => !x._awake && x.kind !== 'trap' && x.kind !== 'hotrat' && (x._dormant || FORAGEMAP()[x.kind]))) { const c = wakeCost(r); if (foodTotal(p) >= c) push({ type: 'wake', ratId: r.id, cost: c, label: `Wake the ${r.name}: ${c} Food (its ability and Food condition work from now on)` }); }
  // FATN (test, 20 Dec): up to FATN Food under each rat (one a turn per rat); default 1
  if (process.env.FATTEN && foodTotal(p) >= 1) for (const r of p.rats.filter(x => (x._fat || 0) < +(process.env.FATN || 1) && x._fatAt !== g.turn && !['hog', 'megafat', 'giant', 'hotrat'].includes(x.kind)))
    push({ type: 'fatten', ratId: r.id, label: `Fatten the ${r.name}: tuck 1 Food under it (+1 weight${process.env.FATHEAT ? ', +1 heat' : ''})` });
  // ── HUNGRY MEGA FAT (7 Dec, MEGAHUNGER=choose): feed each Mega Fat 1 Food this turn, or it leaves at the end of your turn ──
  if (process.env.MEGAHUNGER === 'choose' && foodTotal(p) >= 1) for (const r of p.rats.filter(x => x.kind === 'megafat' && !(p._megaFed || {})[x.id]))
    push({ type: 'feedmega', ratId: r.id, label: 'Feed the Mega Fat Rat 1 Food (or it leaves at the end of your turn)' });
  // ── POUCH RAT (5 Dec): tuck a weight-1 rat into an empty pouch (free); it leaves the kitchen line ──
  {
    const mama = p.rats.find(r => r.prop === 'pouch' && !r._pouch && !r._muzzled);
    if (mama && p.rats.some(r => r !== mama && r.w === 1 && r.prop !== 'pouch' && r.kind !== 'hog')) push({ type: 'pouch', needsRat: true, mamaId: mama.id, label: 'Pouch: put a weight-1 rat in the Pouch Rat\'s pouch' });
  }
  // ── LOOKOUT RAT (5 Dec): once a turn, look at the top of the market deck or the rat deck ──
  if (!p._lookedThisTurn && p.rats.some(r => r.prop === 'lookout')) {
    push({ type: 'lookout', deck: 'market', label: 'Lookout: peek at the top market card' });
    push({ type: 'lookout', deck: 'rat', label: 'Lookout: peek at the top of the rat deck' });
  }
  // ── FEEDING ───────────────────────────────────────────────────────────────
  // Runner, Sow, Larder and Spice have a FED ability costing 1 Food, once per
  // turn per rat. Immunity rats (Feral/Boiler/Sewer/Alpha, Spice's chilli
  // immunity) stay free passives — that is what the rat IS.
  if (p._claim2 === 'leave') return E.crownTie(p).map(r => ({ type: 'claim', pick: 'crown', ratId: r.id, label: `Rat King: the ${r.name} leaves` }));
  if (p._claim2) return [{ type: 'claim', pick: 'menu', label: 'Serve the menu for a Golden Spoon' }, { type: 'claim', pick: 'crown', label: 'Take the Rat King spoon' }];
  if (p._giveUp && p._giveUp.length) { const ids = p._giveUp[0].filter(id => p.rats.some(r => r.id === id)); if (ids.length > 1) return ids.map(id => ({ type: 'giveup', ratId: id, label: `Let the inspector take the ${p.rats.find(r => r.id === id).name}` })); p._giveUp.shift(); const r = p.rats.find(x => x.id === ids[0]); if (r) E.inspTake(g, p, p, null, null, r.id); return legalActions(g, p); }
  if (process.env.MENU && p._guest) return [...[...new Set(fHand(p).map(E.foodIng))].map(i => ({ type: 'seat', ing: i, label: `Feed the ${p._guest.name} a ${E.INGREDIENTS[i]}: it moves in` })), { type: 'turnaway', label: `Send the ${p._guest.name} back into the rat deck` }];
  if (process.env.MENU && (!process.env.TUCK || !p._v5 || p._v5.drew) && (p._menuFeeds || 0) < +(process.env.FEEDN || 1)) for (const r of p.rats) if (roomFor(r) && !(process.env.MENUTURN === 'feed' && p._v5 && p._v5.gotRat)) for (const i of new Set(fHand(p).map(E.foodIng))) push({ type: 'menufeed', ratId: r.id, ing: i, label: `Feed the ${r.name} a ${E.INGREDIENTS[i]}` });
  if (foodTotal(p) >= 1) {
    p._fed = p._fed || {};
    for (const r of p.rats) {
      if (p._fed[r.id] || (process.env.MENU && ['feed_draw', 'feed_grow'].includes(r.prop))) continue;
      if (r.prop === 'feed_draw')
        push({ type: 'feed', ratId: r.id, feed: 'draw',  label: 'Feed the Runner (1 Food → draw 1)' });
      if (r.prop === 'feed_draw2')
        push({ type: 'feed', ratId: r.id, feed: 'draw2', label: 'Feed the Sow (1 Food → draw 2)' });
      if (r.prop === 'feed_eat' && p.stars < (p.maxStars || E.STARS))
        push({ type: 'feed', ratId: r.id, feed: 'eat',   label: 'Feed the Larder (1 Food → eat it, +1 star)' });
      if (r.prop === 'alpha_feed' && !p._alphaGuard && !process.env.SHEET)
        push({ type: 'feed', ratId: r.id, feed: 'alpha', label: 'Feed the Alpha (1 Food → no poaching until your next turn)' });
      if (r.prop === 'feed_grow' && r.w < 3 && r._pillFrom == null)
        push({ type: 'feed', ratId: r.id, feed: 'grow', label: 'Feed the Hog (1 Food → +1 weight)' });
      else if (process.env.GROW && r._max != null && r.w < r._max && r._pillFrom == null)
        push({ type: 'feed', ratId: r.id, feed: 'grow', label: `Feed the ${r.name} (1 Food → weight ${r.w + 1} of ${r._max})` });
      if (r.prop === 'scavenge' && g.closed && g.closed.length)
        push({ type: 'feed', ratId: r.id, feed: 'scav', label: (process.env.SCAVFREE ? 'Scavenger (free): take a card from a closed stall' : 'Feed the Scavenger (1 Food → take a card from a closed stall)') });
      if (r.prop === 'no_explode' && !process.env.SHEET && p.rats.some(x => x._chilliBy))
        push({ type: 'feed', ratId: r.id, feed: 'spice', label: 'Feed the Spice Rat (1 Food → clear a Hot Chilli)' });
    }
  }
  if (process.env.V5) {
    const m = process.env.V5TURN || 'one', u = p._v5;
    const both = ['both', 'feed'].includes(process.env.MENUTURN), canDraw = (both ? !(u.gotFood && u.gotRat) : !u.drew) && (process.env.TURN2 || m === 'plus' || u.total === 0);
    if (canDraw && !u.swapped && (g.bins.length || g.alley.length) && (process.env.V5MARKET || canGainRat(p))) if ((!process.env.RATCOST || foodTotal(p) >= 1) && !(process.env.MENUTURN === 'feed' && p._menuFeeds)) push({ type: 'v5rat', label: process.env.V5MARKET ? 'Go to market: take a rat and draw a card' : 'Take a rat from the rat deck' });
    if (canDraw && !process.env.V5MARKET) push({ type: 'v5card', label: process.env.MARKETFOOD ? 'Go to market: draw 1 market card and take 1 Food' : 'Draw another card' });
    if (canDraw && process.env.FOODOPT && !process.env.MKFOOD && !process.env.MARKETFOOD) push({ type: 'v5food', label: `Take ${process.env.FOODTAKE || 1} Food from the Food pile` });
    for (let i = acts.length - 1; i >= 0; i--) if (!v5ok(p, v5cat(p, acts[i]))) {
      // delivery/exterm: keep if either side of its targets is allowed
      const a = acts[i];
      if ((a.type === 'delivery' || a.type === 'exterm') && process.env.V5TURN !== 'cat3' && (v5ok(p, 'att') || v5ok(p, 'def'))) {
        a.targets = a.targets.filter(id => v5ok(p, id === p.id ? 'def' : 'att'));
        if (a.targets.length) continue;
      }
      acts.splice(i, 1);
    }
  }
  // end turn
  push({ type: 'end', label: 'End turn' });
  // OWNONCE (test, 18 Dec): one card aimed at your own kitchen per turn (Defend cards, Special Delivery to yourself); replaces the one-rat-in rule
  // RECIPES: cook (free, once a turn) and choose the face-up Food when going to market
  if (process.env.RECIPES && g.active === g.players.indexOf(p)) {
    for (const o of placeOptions(g, p)) acts.push(o);
    for (const i of cookable(g, p)) { const rr = recipeAt(g, p, i); acts.push({ type: 'cook', recipe: i, label: `Cook ${i === 'sig' ? 'your signature dish, ' : ''}${rr.map(x => E.INGREDIENTS[x]).join(' + ')} (${rr.length} Food → a Golden Spoon)` }); }
    if (canCommit(g, p) && !p.bot) { if (!p._claim) (g._recipes || []).forEach((r, i) => acts.push({ type: 'pickrec', recipe: i, label: `Start the recipe ${r.map(x => E.INGREDIENTS[x]).join(' + ')}` })); else { const m = missing(p._claim, dishHave(p)), can = m.filter((x, i) => readyFood(g, p).filter(c => c.ing === x).length > m.slice(0, i).filter(y => y === x).length); if (can.length) acts.push({ type: 'commit', label: `Put ${can.map(x => E.INGREDIENTS[x]).join(' + ')} on your recipe` }); } }
    const mk = acts.findIndex(a => a.type === 'v5card' && a.food == null);
    if (mk >= 0 && !p.bot) { const base = acts[mk]; const opts = (g._frow || []).filter((f, i) => !process.env.QUEUE || i <= p.hand.length).map((f, i) => ({ ...base, food: i, ...(process.env.QUEUE ? { cost: i, on: (f.on || []).length } : {}), label: `Go to market: draw 1 card and take the face-up ${E.INGREDIENTS[f.ing]}` })); if (process.env.MKNOCARD) for (const o of opts) o.label = o.label.replace('Go to market: draw 1 card and take', 'Take');
      if (process.env.BELT) { if (!inPantry(p).length || (p._v5 && p._v5.swapped)) opts.splice(1); opts.forEach((o, i) => { o.label = i ? `Swap 1 Food for ${E.INGREDIENTS[g._frow[i].ing]}` : `Take ${E.INGREDIENTS[g._frow[i].ing]} from the end of the belt`; if (i && process.env.BELT === '2') o.type = 'beltswap'; }); }
      else if (process.env.QUEUE) { opts.forEach((o, i) => { const f = g._frow[i]; o.label = `Take ${E.INGREDIENTS[f.ing]}${i ? ` (leave ${i} card${i > 1 ? 's' : ''})` : ''}${(f.on || []).length ? ` +${f.on.length} card${f.on.length > 1 ? 's' : ''}` : ''}`; }); }
      else if (process.env.ROWSWEEP) { if (!(p._v5 && p._v5.swept) && opts.length) opts.push({ type: 'sweep', label: 'Swap both face-up Food for 2 new ones' }); }
      else opts.push({ ...base, food: -1, label: process.env.MKNOCARD ? 'Take the top Food of the pile' : 'Go to market: draw 1 card and take the top Food of the pile' });
      acts.splice(mk, 1, ...opts); }
  }
  if (process.env.OWNONCE && p._ownDone) { for (const a of acts) if (a.type === 'delivery' && a.targets) a.targets = a.targets.filter(t => t !== p.id); const keep = acts.filter(a => !V5DEF[a.type] && !(a.type === 'delivery' && a.targets && !a.targets.length)); acts.length = 0; acts.push(...keep); }
  return acts;
}

// ── apply an action ──────────────────────────────────────────────────────────
// test lever KIND3: the first time a player holds 3 rats of one nest, they take 1 Food (once per game)
// KCAP (test lever, 29 Nov): kitchens hold at most KCAP rats. Over the cap, the owner sends rats back into the rat deck
// (digital auto-pick: the least useful: junk, nerfed, light). KSET: every 3 rats of one breed take only 2 places.
function kitchenSlots(p) {
  const tr = (p.traps || []).length;
  if (!process.env.KSET) return p.rats.length + tr;
  const c = {}; for (const r of p.rats) { const k = process.env.KSET === 'kind' ? r.kind : r.col; if (k) c[k] = (c[k] || 0) + 1; }   // KSET=kind: same species (Fat, Street...), else same breed
  return p.rats.length + tr - Object.values(c).reduce((s, n) => s + Math.floor(n / 3), 0);
}
function capCheck(g) {
  const cap = +(process.env.KCAP || 0); if (!cap) return;
  for (const q of g.players) {
    if (!q.alive) continue;
    let guard = 0;
    while (kitchenSlots(q) > cap && q.rats.length && guard++ < 20) {
      const val = r => r.w * 10 - (r._stink ? 6 : 0) - (r._tag ? 12 : 0) - (r._dis ? 4 : 0) - (r._muzzled ? 2 : 0) - (r._chilliBy ? 12 : 0) - r.heat;
      // prefer a drop that actually frees a place (KSET), then the least valuable rat
      const before = kitchenSlots(q);
      const cand = q.rats.map(r => { q.rats = q.rats.filter(x => x !== r); const freed = before - kitchenSlots(q); q.rats.push(r); return { r, freed, v: val(r) }; });
      cand.sort((a, b) => (b.freed > 0) - (a.freed > 0) || a.v - b.v);
      const r = cand[0].r;
      q.rats = q.rats.filter(x => x !== r);
      g.bins.push({ id: r.id, rat: r });
      if (global.__v5) global.__v5.capDrop = (global.__v5.capDrop || 0) + 1;
      E.logAdd(g, `${q.name}'s kitchen is full: the ${r.name} goes back into the rat deck.`);
    }
  }
}
// FORAGE (7 Dec test): a Food sub-ability on some rats. When a rat arrives in a kitchen (any route; again if it moves
// to another kitchen, or comes back out of the rat deck), its owner takes 1 Food if its condition holds:
//   mix = the kitchen now has all 3 breeds · light = the kitchen weighed under 4 before it arrived ·
//   triple = it makes 3+ of its breed · low = its owner is on 2 stars or fewer · fight = it wins a Scrap Fight for the challenger
// FORAGEMAP overrides which rats carry which condition ("plain:mix,grub:light,…").
const FORAGEMAP = () => Object.fromEntries((process.env.FORAGEMAP || 'plain:mix,toll:mix,runner:mix,grub:light,ratato:light,lookout:light,fat:triple,feral:triple,spice:triple,sewer:fight,breeder:fight,hog:fight').split(',').map(x => { const [k, c, n, rep] = x.split(':'); return [k, { c, n: +(n || 0), rep: rep === 'r' }]; }));   // kind:condition[:food[:r]]  r = once on each of your turns while the condition holds, instead of on arrival
// conditions (default Food in brackets): mix all 3 breeds (1) · light kitchen under 4 before it arrived (1) · triple 3+ of its breed (1) ·
// four 4+ of its breed (2) · five 5+ of its breed (2) · pairs 2+ of every breed (2) · fill it takes the kitchen's last place (2) · low owner on 2 stars or fewer (1) ·
// fewest owner has the fewest stars at the table, ties count (1) · empty it is the kitchen's only rat (1) · big a Mega Fat or Giant is already there (1) ·
// lightest your kitchen was the lightest at the table before it arrived, ties count (1) · crowd you have the most rats at the table, ties count (1) ·
// nerfed a rival's card is on one of your rats (1) · hit your kitchen has been attacked this round (1) · fight it wins a Scrap Fight for the challenger (1)
const FORAGE_EVENT = { tuck: 1, hurt: 1, fight: 1 };   // conditions that are events, not states
const FORAGE_N = { tuck: 1, hurt: 1, pair: 1, twobreeds: 1, stars3: 1, pouchfull: 1, fewrats: 1, six: 1, four: 2, mix: 1, light: 1, triple: 1, five: 2, pairs: 2, fill: 2, low: 1, fewest: 1, empty: 1, big: 1, fight: 1 };
function forageFood(g, q, why, n = 1, cond, rid) {
  let got = 0; for (let k = 0; k < n; k++) if (giveFood(g, q)) got++;
  if (!got) { E.logAdd(g, `${q.name}'s ${why.split(':')[0]} finds no Food: the Food pile is empty.`); return; }
  if (g._evOn) (g._forageQ = g._forageQ || []).push({ p: q.id, ratId: rid || null, n });
  if (global.__v5) { global.__v5.forage = (global.__v5.forage || 0) + n; if (cond) global.__v5['fg_' + cond] = (global.__v5['fg_' + cond] || 0) + 1; }
  E.logAdd(g, process.env.TUCK ? `${q.name} draws ${n === 1 ? 'a card' : n + ' cards'} (${why.split(':')[0]}).` : `${q.name} takes ${n} Food (${why}).`);
}
// Food condition test. arriving = the rat r has just come in (light compares the weight before it). SEWERWILD: a Sewer Rat counts as
// every breed for these conditions (all 3 breeds, 3 / 4 of a breed, pairs), not for inspections or triple bonuses.
function forageOk(g, q, r, c, arriving) {
  const cols = {}; for (const x of q.rats) if (x.col) cols[x.col] = (cols[x.col] || 0) + 1;
  const wild = process.env.SEWERWILD ? q.rats.filter(x => x.kind === 'sewer').length : 0;
  const same = r.col ? (cols[r.col] || 0) + wild : 0, live = g.players.filter(x => x.alive);
  const nRats = q.rats.length + q.rats.filter(x => x._pouch).length;
  const before = E.weight(q) - (arriving ? (r.w || 0) : 0);
  const f = {
    mix: () => Object.keys(cols).length + wild >= 3,
    light: () => before < 4,
    always: () => true,   // FORAGER test: a weight-0 rat that brings in 1 Food every turn
    triple: () => same >= 3,
    four: () => same >= 4,
    five: () => same >= 5,
    pairs: () => { let need = 0; for (const c2 of ['red', 'blue', 'green']) need += Math.max(0, 2 - (cols[c2] || 0)); return need <= wild; },
    fill: () => !!process.env.KCAP && kitchenSlots(q) >= +process.env.KCAP,
    six: () => nRats >= 6,
    pair: () => same >= 2,
    twobreeds: () => Object.keys(cols).length + wild >= 2,
    stars3: () => q.stars <= 3,
    pouchfull: () => !!r._pouch,
    fewrats: () => q.rats.length <= 3,
    low: () => q.stars <= 2,
    fewest: () => live.every(x => q.stars <= x.stars),
    empty: () => q.rats.length === 1,
    big: () => q.rats.some(x => x !== r && (x.kind === 'megafat' || x.kind === 'giant')),
    lightest: () => live.every(x => before <= E.weight(x) - (x === q && arriving ? r.w || 0 : 0)),
    crowd: () => live.every(x => q.rats.length >= x.rats.length),
    nerfed: () => q.rats.some(x => x._stink || x._tag || x._dis || x._muzzled || x._chilliBy),
    hit: () => !!(g._roundHit && g._roundHit[q.id]),
  }[c];
  return !!(f && f());
}
// card text for a rat's Food condition (shown online and printed)
const FORAGE_TXT = { always: 'it is in your kitchen', tuck: 'a rat goes into its pouch', hurt: 'you lose stars', pair: 'you have 2 of its breed', twobreeds: 'your kitchen has 2 or more breeds', stars3: 'you are on 3 stars or fewer', pouchfull: 'a rat is in its pouch', fewrats: 'you have 3 rats or fewer', mix: 'your kitchen has all 3 breeds', light: 'your kitchen weighs under 4', empty: 'it is your only rat', hit: 'your kitchen has been attacked this round',
  triple: 'you have 3 of its breed', four: 'you have 4 or more of its breed', six: 'you have 6 rats in your kitchen', low: 'you are on 2 stars or fewer',
  pairs: 'you have 2 of every breed', fill: 'it takes your kitchen\'s last place', big: 'a Mega Fat or Giant is already there', fewest: 'you have the fewest stars at the table',
  lightest: 'your kitchen is the lightest at the table', crowd: 'you have the most rats at the table', nerfed: 'a rival\'s card is on one of your rats' };
function forageText(kind) {
  if (!process.env.FORAGE || process.env.TUCK) return '';   // L5.0: the rat's one ability says it
  const f = FORAGEMAP()[kind]; let t = '';
  if (f && f.c === 'always' && !f.rep) return `Food: when it comes into a kitchen, that kitchen's owner takes ${f.n || 1} Food.`;
  if (f && FORAGE_TXT[f.c]) { const n = f.n || FORAGE_N[f.c] || 1;
    t = FORAGE_EVENT[f.c] ? `Food: when ${FORAGE_TXT[f.c]}, take ${n} Food.` : f.rep ? (process.env.FORAGEANY ? `Food: each turn while ${FORAGE_TXT[f.c]}, take ${n} Food.` : `Food: once on each of your turns, if ${FORAGE_TXT[f.c]}, take ${n} Food.`) : process.env.FORAGEANY ? `Food: when ${FORAGE_TXT[f.c]} (as this rat or another arrives), take ${n} Food. Again only after it stops being true.` : `Food: when it comes into your kitchen, if ${FORAGE_TXT[f.c]}, take ${n} Food.`; }
  if (kind === 'sewer' && process.env.SEWERWILD) t = (t ? t + ' ' : '') + 'Counts as every breed for Food conditions.';
  return t;
}
const FORAGE_SHORT = { always: 'in your kitchen', tuck: 'a rat goes into its pouch', hurt: 'you lose stars', pair: '2 of its breed', twobreeds: '2 or more breeds', stars3: 'you on 3 stars or fewer', pouchfull: 'a rat in its pouch', fewrats: '3 rats or fewer', mix: 'all 3 breeds', light: 'kitchen under 4', empty: 'your only rat', hit: 'your kitchen attacked this round', triple: '3 of its breed',
  four: '4+ of its breed', six: '6 rats in your kitchen', low: 'you on 2 stars or fewer', pairs: '2 of every breed', fill: 'it fills your kitchen', big: 'a Mega Fat or Giant there' };
function forageShort(kind) {   // compact form for printed cards
  if (!process.env.FORAGE || process.env.TUCK) return '';
  const f = FORAGEMAP()[kind]; let t = '';
  if (f && f.c === 'always' && !f.rep) return `<b>Food when</b> it comes into a kitchen → +${f.n || 1} Food`;
  if (f && FORAGE_SHORT[f.c]) t = FORAGE_EVENT[f.c] ? `<b>Food when</b> ${FORAGE_SHORT[f.c]} → +${f.n || FORAGE_N[f.c] || 1} Food` : process.env.FORAGEANY ? (f.rep ? `<b>Food each turn while</b> ${FORAGE_SHORT[f.c]} → +${f.n || FORAGE_N[f.c] || 1} Food` : `<b>Food when you have</b> ${FORAGE_SHORT[f.c]} → +${f.n || FORAGE_N[f.c] || 1} Food`) : `<b>Food ${f.rep ? 'each turn' : 'on arrival'}:</b> ${FORAGE_SHORT[f.c]} → +${f.n || FORAGE_N[f.c] || 1} Food`;
  if (kind === 'sewer' && process.env.SEWERWILD) t = (t ? t + '<br>' : '') + '<b>Food:</b> counts as every breed.';
  return t;
}
function forageCheck(g) {
  if (!process.env.FORAGE) return;
  const M = FORAGEMAP();
  for (const q of g.players) {
    if (!q.alive) continue;
    // 'hurt': each such rat gives Food when its owner loses stars (once per loss)
    if (q._starsSeen != null && q.stars < q._starsSeen) for (const r of q.rats) { const f = M[r.kind]; if (f && f.c === 'hurt') forageFood(g, q, `${r.name}: you lost ${q._starsSeen - q.stars === 1 ? 'a star' : 'stars'}`, f.n || 1, 'hurt', r.id); }
    q._starsSeen = q.stars;
    if (process.env.FORAGEANY) {
      // FORAGEANY (test, 14 Dec): a "when your kitchen gets …" condition pays when it turns true after ANY rat arrives,
      // for each rat that carries it (not only when that rat itself arrives); it can pay again only after it has turned false
      const arrived = q.rats.some(r => r._home !== q.id); for (const r of q.rats) if (r._home !== q.id) { r._home = q.id; r._fOn = undefined; }
      for (const r of q.rats) { const f = M[r.kind]; if (!f || f.rep || f.c === 'hurt' || f.c === 'tuck') continue;
        const on = forageOk(g, q, r, f.c, false);
        if (on && !r._fOn && (arrived || r._fOn === undefined)) forageFood(g, q, `${r.name}: ${f.c}`, f.n || FORAGE_N[f.c] || 1, f.c, r.id);
        r._fOn = on; }
    } else
    for (const r of q.rats) {
      if (r._home === q.id) continue;
      r._home = q.id;
      if (process.env.ACTFOOD && !r._awake) continue;
      const f = M[r.kind]; if (!f || f.rep) continue;
      if (forageOk(g, q, r, f.c, true)) forageFood(g, q, `${r.name}: ${f.c}`, f.n || FORAGE_N[f.c] || 1, f.c, r.id);
    }
  }
}
// repeatable Food conditions: once at the start of each of your turns, for each such rat, while the condition holds
function forageTurn(g, p) {
  if (!process.env.FORAGE) return;
  const M = FORAGEMAP();
  for (const r of p.rats) { if (process.env.ACTFOOD && !r._awake) continue; const f = M[r.kind]; if (f && f.rep && forageOk(g, p, r, f.c, false)) forageFood(g, p, `${r.name}: ${f.c}, this turn`, f.n || FORAGE_N[f.c] || 1, f.c + '*', r.id); }
}
// ACTFOOD (test, 20 Dec): a rat arrives asleep — no ability and no Food condition — until its owner wakes it with Food (ACTCOST: 'kind:n,…', default 1)
const ACTCOST = () => Object.fromEntries((process.env.ACTCOST || 'fat:2,alpha:2,breeder:2,feral:2,spice:2,pouch:2').split(',').filter(Boolean).map(kv => { const [k, n] = kv.split(':'); return [k, +n]; }));
const wakeCost = r => ACTCOST()[r.kind] || 1;
function dormantSweep(g) {
  if (!process.env.ACTFOOD) return;
  for (const q of g.players) for (const r of q.rats) if (!r._awake && r.prop && r._dormant == null && r.kind !== 'trap') { r._dormant = r.prop; r.prop = null; }
}
function kind3Check(g) {
  dormantSweep(g);
  forageCheck(g);
  capCheck(g);
  if (!process.env.KIND3) return;
  for (const q of g.players) {
    if (!q.alive || q._kind3) continue;
    const n = {}; for (const r of q.rats) if (r.col) n[r.col] = (n[r.col] || 0) + 1;
    if (Object.values(n).some(v => v >= 3)) {
      q._kind3 = true; q.food = (q.food || 0) + 1;
      if (global.__v5) global.__v5.k3 = (global.__v5.k3 || 0) + 1;
      E.logAdd(g, `${q.name} has three of a kind — takes 1 Food.`);
    }
  }
}
const EV = require('./events');
const WOKABLE = { pill: 1, snatch: 1, switch: 1, stink: 1, eartag: 1, poach: 1, chilli: 1, hotratato: 1, play_ratato: 1, muzzle: 1, disease: 1, fight: 1, klepto: 1, territorial: 1, inherit: 1, delivery: 1 };
function apply(g, p, act, targetId, ratId) {
  if (global.__v5 && act) { global.__v5['act_' + act.type] = (global.__v5['act_' + act.type] || 0) + 1; global.__v5._why = act.type === 'feed' ? 'feed_' + (act.feed || '') : act.type; }
  // BLOCKSWAP: Wok Block cancels any non-inspection attack aimed at its holder
  if (process.env.BLOCKSWAP && WOKABLE[act.type] && targetId && targetId !== p.id && act.id) {
    const t = g.players.find(x => x.id === targetId);
    const wi = t ? t.hand.findIndex(c => c.card === 'wok') : -1;
    if (wi >= 0) {
      const ci = p.hand.findIndex(c => c.id === act.id);
      if (ci >= 0) g.discard.push(p.hand.splice(ci, 1)[0]);
      g.discard.push(t.hand.splice(wi, 1)[0]);
      if (process.env.V5) { const c5 = v5cat(p, act, targetId); if (c5 !== 'free') { p._v5.total++; p._v5[c5] = true; } }
      if (!p._hitZones) p._hitZones = {}; p._hitZones[t.id] = true;
      if (global.__v5) global.__v5.wok = (global.__v5.wok || 0) + 1;
      E.logAdd(g, `${t.name} wok-blocks ${p.name}'s ${act.type === 'play_ratato' ? 'Hot Ratato' : (E.CARDS[act.type] || {}).name || act.type}.`);
      EV.mark(g, { k: 'wok', by: p.id, target: t.id, type: act.type, key: E.CARDS[act.type] ? act.type : null });
      return;
    }
  }
  if (act.type === 'place') { placeFood(g, p, act); return; }
  const hk = global.__applyHook ? global.__applyHook.pre(g, p, act, targetId) : null;   // read-only analysis hook (tools/long-mode)
  EV.mark(g, { k: 'sync' });   // anything that happened before this play is its own event
  const held = act.id ? p.hand.find(c => c.id === act.id) : null;
  const res = apply0(g, p, act, targetId, ratId);
  if (act.type === 'cook') { tryCook(g, p, act.recipe); return; }
  if (act.type === 'menufeed') { const r = p.rats.find(x => x.id === act.ratId), c = (act.cardId && fHand(p).find(x => x.id === act.cardId)) || byIng(p, act.ing); if (r && c && roomFor(r) && (p._menuFeeds || 0) < +(process.env.FEEDN || 1)) { p._menuFeeds = (p._menuFeeds || 0) + 1; const nm = E.INGREDIENTS[E.foodIng(c)]; feedRat(g, p, r, c); kind3Check(g); EV.mark(g, { k: 'play', by: p.id, type: 'menufeed', ratId: r.id, course: nm }); } return; }
  if (act.type === 'claim') { if (!p._claim2) return; if (act.pick === 'crown' && p._claim2 !== 'leave' && E.crownTie(p).length > 1) { p._claim2 = 'leave'; EV.mark(g, { k: 'sync' }); return; } g._leave = act.ratId || null; p._claim2 = false; const s0 = p._badges || 0, d0 = p._dishes || 0; if (act.pick === 'menu') serveMenu(g, p); else { g._crown = p.id; E.checkWin(g, p); g._crown = null; } if (!g.over) startRest(g, p, s0, d0); return; }
  if (act.type === 'giveup') { const q = p._giveUp && p._giveUp[0]; if (!q || !q.includes(act.ratId)) return; p._giveUp.shift(); E.inspTake(g, p, p, null, null, act.ratId); EV.mark(g, { k: 'sync' }); return; }
  if (act.type === 'seat' || act.type === 'turnaway') { const r = p._guest; if (!r) return; p._guest = null; if (act.type === 'turnaway' || !admit(g, p, { rat: r }, [act.ing])) { if (act.type === 'turnaway') { g.bins.push({ id: r.id, rat: r }); E.logAdd(g, `${p.name} sends the ${r.name} back.`); } } return; }
  if (act.type === 'beltswap') { const S0 = p._v5, row = g._frow, at = act.food, give = (act.pay || []).map(id => inPantry(p).find(c => c.id === id))[0] || inPantry(p)[0]; if (!S0 || S0.swapped || S0.drew || !row[at] || !give) return; const got = row[at]; S0.swapped = true; p.hand.splice(p.hand.indexOf(give), 1); row[at] = { ing: give.ing }; p.hand.push({ id: E.rid(), card: 'food', ing: got.ing }); E.logAdd(g, `${p.name} swaps ${E.INGREDIENTS[give.ing]} for ${E.INGREDIENTS[got.ing]} on the belt.`); return; }
  if (act.type === 'pickrec') { if (canCommit(g, p)) pickClaim(g, p, act.recipe); return; }
  if (act.type === 'commit') { if (canCommit(g, p)) { putOnDish(g, p, act.ings ? act.ings.slice() : undefined); if (cookable(g, p).length) tryCook(g, p, 'claim'); } return; }
  if (act.type === 'sweep') { sweepRow(g); if (p._v5) p._v5.swept = true; E.logAdd(g, `${p.name} swaps the face-up Food for two new ones: ${g._frow.map(f => E.INGREDIENTS[f.ing]).join(' and ')}.`); return; }
  if (process.env.OWNONCE && (V5DEF[act.type] || (act.type === 'delivery' && targetId === p.id))) p._ownDone = true;
  if (process.env.KROUND && targetId && targetId !== p.id && !['feed', 'v5rat', 'v5card', 'v5food', 'end'].includes(act.type)) { g._roundHit = g._roundHit || {}; g._roundHit[targetId] = true; }
  if (hk) global.__applyHook.post(hk);
  kind3Check(g);
  EV.mark(g, { k: 'play', by: p.id, target: targetId || null, type: act.type, key: held ? (held.ratcard ? 'hotrat' : held.card) : null, ratId: ratId || act.theirRatId || null, cols: act.cols || null });
  return res;
}
function keep2(g, p, backId) {
  const top = p._look3 || []; p._look3 = null;
  const back = top.find(c => c.id === backId) || top[top.length - 1];
  if (back) g.deck.unshift(back);   // the one put back goes to the bottom of the market deck
  E.logAdd(g, `${p.name} looks at 3 market cards, keeps 2 and puts 1 on the bottom.`);
  for (const c of top) if (c !== back && p.alive && !g.over) resolveDraw(g, p, c, true);
}
function apply0(g, p, act, targetId, ratId) {
  const t = targetId ? g.players.find(x => x.id === targetId) : null;
  refreshGuard(g);
  // 2 card-plays per turn. Firing an already-armed inspection is FREE (arming
  // already cost a play last turn); Sow draw and End are free.
  if (process.env.V5) {
    const c5 = v5cat(p, act, targetId);
    if (c5 !== 'free') { p._v5.total++; p._v5[c5] = true; }
    const S = global.__v5 = global.__v5 || { rat: 0, card: 0, att: 0, def: 0, turns: 0 };
    if (act.type === 'v5rat' || act.type === 'v5card' || act.type === 'v5food') { p._v5.drew = true; p._v5[act.type === 'v5rat' ? 'gotRat' : 'gotFood'] = true; }
    if (act.type === 'v5food') { S.food = (S.food || 0) + 1; for (let k = 0; k < +(process.env.FOODTAKE || 1); k++) p.hand.push({ id: E.rid(), card: 'food', ...foodCol(), ...(Math.random() < +(process.env.TONIC || 0) ? { tonic: true } : {}) }); E.logAdd(g, `${p.name} takes Food from the Food pile.`); return; }
    if (act.type === 'v5rat') {
      S.rat++;
      // V5MARKET (trial): 'go to market' = take a rat (if there's room) and draw a card; MKFOOD adds 1 Food
      if (!process.env.V5MARKET || canGainRat(p)) { const b = E.takeFromAlley(g, process.env.ROW ? ratId : null); if (b) { if (process.env.RATCOST && !p.bot && process.env.MENU && !act.ings && b.rat.kind !== 'trap') { p._guest = b.rat; E.logAdd(g, `${p.name} turns up a ${b.rat.name}.`); return; } if (admit(g, p, b, act.ings)) E.logAdd(g, `${p.name} takes a ${b.rat.name} from the rat deck.`); else if (!b.rat._luredBy) E.logAdd(g, `${p.name}'s kitchen is closed to rats — it goes back.`); delete b.rat._luredBy; } }
      if (process.env.V5MARKET && p.alive && !g.over) { const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); }
      if (process.env.MKFOOD && p.alive) p.hand.push({ id: E.rid(), card: 'food', ...foodCol() });
      return;
    }
    // MKNOCARD (test, 22 Dec): draw 1 card, then take 1 Food or 1 rat, then play cards. Taking Food draws no card, except with a Hairless triple
    if (act.type === 'v5card' && process.env.TUCK) { S.card++; for (let k = 0; k < +(process.env.TAKEN || 1); k++) { if (!p.alive || g.over) return; const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); } return; }
    if (act.type === 'v5card' && process.env.MKNOCARD) { takeIng(g, p, act.food, act.pay, act.raid); for (let k = 1; k < +(process.env.TAKEN || 1); k++) takeIng(g, p, act.food2 != null ? act.food2 : (p.bot ? undefined : 0)); if (p.bot) autoDish(g, p); if (g.over) return; S.food = (S.food || 0) + 1; S.card++; if (E.tribCols(p, 'a').length) { const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); } return; }
    if (act.type === 'v5card' && process.env.TRIBA3 && E.tribCols(p, 'a').length) {
      // TRIBA3 (7 Dec, Koko): with a Hairless triple, "draw another card" = look at the top 3 market cards, keep 2, put 1 on the bottom
      if (process.env.MARKETFOOD) for (let k = 0; k < +(process.env.MARKETFOODN || 1); k++) { if (process.env.RECIPES) takeIng(g, p, act.food); else p.hand.push({ id: E.rid(), card: 'food', ...foodCol() }); S.food = (S.food || 0) + 1; }
      S.card++; const top = []; for (let k = 0; k < 3; k++) { const c = E.drawCard(g); if (c) top.push(c); }
      if (global.__v5) global.__v5.tribA = (global.__v5.tribA || 0) + 1;
      if (top.length <= 2) { for (const c of top) if (p.alive && !g.over) resolveDraw(g, p, c, true); return; }
      p._look3 = top;
      if (p.bot) { const back = top.find(c => /^wd_/.test(c.card)) || top.find(c => c.card === 'food') || top[2]; keep2(g, p, back.id); }
      return;
    }
    if (act.type === 'keep2') { keep2(g, p, act.id); return; }
    if (act.type === 'v5card') {
      if (process.env.MARKETFOOD) for (let k = 0; k < +(process.env.MARKETFOODN || 1); k++) { if (process.env.RECIPES) takeIng(g, p, act.food); else p.hand.push({ id: E.rid(), card: 'food', ...foodCol() }); S.food = (S.food || 0) + 1; }   // MARKETFOOD (8 Dec test): go to market = 1 card + 1 Food
      S.card++; const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true);
      if (E.tribCols(p, 'a').length && p.alive && !g.over) { const c2 = E.drawCard(g); if (c2) resolveDraw(g, p, c2, true); if (global.__v5) global.__v5.tribA = (global.__v5.tribA || 0) + 1; }
      return;
    }
    if (c5 !== 'free') S[c5]++;
  }
  if (COSTLY[act.type] && !payFood(g, p, COSTLY[act.type])) return;
  const FREE = { fire: 1, end: 1, sow_draw: 1 };
  if (!FREE[act.type]) p._plays = (p._plays || 0) + 1;
  // record what was just played so the UI can show it physically (central slot)
  if (act.type !== 'end' && act.type !== 'sow_draw') {
    const catalogue = E.CARDS[act.type] || E.CARDS[(p.hand.find(c => c.id === act.id) || {}).card];
    let cardKey = act.type;
    let cardName = catalogue ? catalogue.name : act.type;
    let cardSub = catalogue ? catalogue.sub : null;
    let cardCls = catalogue ? catalogue.cls : 'drawn';
    if (act.type === 'play_ratato') { cardKey = 'hotrat'; cardName = 'Hot Ratato'; cardCls = 'attack'; cardSub = null; }
    if (act.type === 'fire') { cardKey = 'fire'; cardName = process.env.V5 ? 'Scheduled Inspection' : 'Health Inspection'; cardSub = 'Fires!'; cardCls = 'attack'; }
    // for a fire, the colours come from the armed inspection, not the act
    const shownCols = (act.type === 'fire' && p.armed) ? (p.armed.cols || null) : (act.cols || null);
    g.lastPlayed = {
      by: p.id, byName: p.name,
      target: t ? t.id : null, targetName: t ? t.name : null,
      key: cardKey, name: cardName, sub: cardSub, cls: cardCls,
      cols: shownCols, at: (g.lastPlayedSeq = (g.lastPlayedSeq || 0) + 1),
    };
  }
  const ATTACKS = ["mole","poach","play_ratato","hotratato","switch","chilli","territorial","fire","klepto","shakedown",...(process.env.V5 ? ["pill","muzzle","disease","fight","inherit","stink","eartag"] : [])];   // 22 Dec: these last ones never marked the kitchen, so one player could hit the same kitchen again in the same turn
  if (t && t.id !== p.id && ATTACKS.includes(act.type)) { if(!p._hitZones) p._hitZones={}; p._hitZones[t.id] = true; }
  const takeCard = (id) => {
    const i = p.hand.findIndex(c => c.id === id);
    return i >= 0 ? p.hand.splice(i, 1)[0] : null;
  };
  const bin = (c) => { if (c) { if (c.rat) g.bins.unshift(c); else g.discard.push(c); } };   // cards->discard, rats->bin bottom

  switch (act.type) {
    case 'food_boost': { bin(takeCard(act.id)); p._actedBuild = true; E.logAdd(g, `${p.name} plays Food.`); break; }
    case 'food_heal': {
      if (!payFood(g, p, HEALCOST)) break;
      if (global.__v5) global.__v5.heal = (global.__v5.heal || 0) + 1;
      const hn = (E.tribCols(p, 'b').length && !process.env.NOFOODHEAL) ? 2 : 1;
      if (global.__v5) global.__v5.healStars = (global.__v5.healStars || 0) + hn;
      p.stars = Math.min((p.maxStars || E.STARS), p.stars + hn); p._actedBuild = true;
      E.logAdd(g, `${p.name} spends ${HEALCOST} Food for ${hn} star${hn > 1 ? 's' : ''}.`); break;
    }
    case 'deepclean': {
      bin(takeCard(act.id));
      let n = 0;
      if (process.env.TRAPCLEAN && (p.traps || []).length) { for (const tr of p.traps) { g.bins.push({ id: tr.id, rat: tr }); n++; } p.traps = []; }
      for (const r of p.rats) {
        if (r._muzzled) { r.prop = r._muzzled; r._muzzled = null; n++; }
        if (r._dis) { r.heat -= 1; r._dis = 0; n++; }
        if (r._pillFrom != null) { r.w = r._pillFrom; r._pillFrom = null; r._pillUntil = null; n++; }   // Koko, 22 Dec: Deep Clean clears a Diet Pill too
        if (r._stink) { r._stink = 0; n++; } if (r._tag) { r._tag = 0; n++; } if (r._chilliBy) { r._chilliBy = null; n++; }
      }
      if (p.territorial) { p.territorial = 0; p._terrBy = null; n++; }
      if (global.__v5) global.__v5.deepcleanCards = (global.__v5.deepcleanCards || 0) + n;
      E.logAdd(g, `${p.name} Deep Cleans the kitchen (${n} card${n === 1 ? '' : 's'} cleared).`); break;
    }
    case 'tonic_heal': {
      const i = p.hand.findIndex(c => c.tonic); if (i < 0) break;
      p.hand.splice(i, 1);
      if (global.__v5) { global.__v5.heal = (global.__v5.heal || 0) + 1; global.__v5.tonic = (global.__v5.tonic || 0) + 1; }
      const tv = +(process.env.TONICVAL || 1); p.stars = Math.min((p.maxStars || E.STARS), p.stars + tv); p._actedBuild = true;
      E.logAdd(g, `${p.name} eats a Tonic: +${tv} star${tv > 1 ? 's' : ''}.`); break;
    }
    case 'food_clean': {
      const r = p.rats.find(x => x.id === ratId) || p.rats.find(x => x._muzzled || x._dis || x._stink || x._tag || x._chilliBy); if (!r) break;
      if (!payFood(g, p, +process.env.CLEAN)) break;
      if (r._muzzled) { r.prop = r._muzzled; r._muzzled = null; }
      if (r._dis) { r.heat -= 1; r._dis = 0; }
      r._stink = 0; r._tag = 0; r._chilliBy = null;
      if (global.__v5) global.__v5.clean = (global.__v5.clean || 0) + 1;
      E.logAdd(g, `${p.name} cleans up the ${r.name}.`); break;
    }
    case 'eat_lastresort': {
      const r = p.rats.find(x => x.id === ratId); if (!r) break;
      bin(takeCard(act.id));   // spend the Last Resort card
      p.rats = p.rats.filter(x => x.id !== r.id); g.bins.push({ id: r.id, rat: r });
      const lr = process.env.LRFLAT ? +process.env.LRFLAT : r.w;
      const was = p.stars; p.stars = Math.min((p.maxStars || E.STARS), p.stars + lr); p._actedBuild = true;
      { const n = p.stars - was; E.logAdd(g, `${p.name} plays Last Resort and eats a ${r.name}: ${n ? `+${n} star${n > 1 ? 's' : ''}` : 'no stars to win back'}.`); } break;
    }
    case 'mole': { bin(takeCard(act.id)); E.fireMole(g, p, t); p._actedAttack = true; break; }
    case 'sched1': case 'sched2': {
      const card = takeCard(act.id);
      bin(card);
      const cap = act.type === 'sched2' ? 2 : 1;
      // colours are FIXED on the card (assigned at deck-build); carry them on the armed inspection
      const cols = (card && card.cols) ? card.cols.slice() : [];
      p.armed = { cap, cols, age: 0 };
      p._actedAttack = true;
      E.logAdd(g, `${p.name} arms a ${process.env.V5 ? `${cap === 2 ? 'two' : 'one'}-breed Scheduled` : `${cap === 2 ? '2' : '1'}-colour Health`} Inspection (${cols.join('/')}).`); break;
    }
    case 'fire': {
      // A 2-colour Scheduled card is FLEXIBLE, not stronger: at fire time you
      // pick ONE of its two printed colours to inspect. act.cols carries the
      // choice; with none given (bots) pick whichever hurts the target most.
      const printed = (p.armed && p.armed.cols) ? p.armed.cols : [];
      let cols = printed;
      if (printed.length > 1 && !process.env.BOTHCOL) {
        const chosen = act.cols && act.cols.length ? act.cols[0] : null;
        if (chosen && printed.includes(chosen)) cols = [chosen];
        else cols = [printed.slice().sort((a, b) => E.heatOf(t, [b]) - E.heatOf(t, [a]))[0]];
      }
      p.armed = null; g._inspPick = act.takeId || null;
      // test lever: bribe the inspector — pay 1 Food for +1 damage on a hit
      const pre = t ? t.stars : 0, hitHeat = t ? E.heatOf(t, cols) : 0;
      E.fireScheduled(g, p, t, cols);
      if (process.env.FIREBOOST && t && t.alive && t.stars < pre && hitHeat > 0 && payFood(g, p, 1)) {
        E.damage(g, t, 1); E.logAdd(g, `${p.name} slips the heron some food — +1 damage.`);
        if (global.__v5) global.__v5.boost = (global.__v5.boost || 0) + 1;
      }
      if (t && t.id !== p.id) { if(!p._hitZones) p._hitZones={}; p._hitZones[t.id] = true; }
      break;
    }
    case 'poach': {
      bin(takeCard(act.id));
      const pool = t.rats.filter(r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && r.w <= 1);
      // honour the player's chosen rat when given; else auto-pick the best
      const r = (ratId && pool.find(x => x.id === ratId)) || pool.slice().sort((a, b) => RV(b, p) - RV(a, p))[0];
      if (r && E.tryCat(g, t, r)) { E.logAdd(g, `${t.name}'s Cat shields the ${r.name}.`); p._actedAttack = true; break; }
      // sheet v2: Alpha — the victim may pay 1 Food to stop the poach
      if (r && process.env.SHEET && t.rats.some(x => x.prop === 'alpha_feed') && payFood(g, t, 1)) {
        if (global.__v5) global.__v5.alpha = (global.__v5.alpha || 0) + 1;
        E.logAdd(g, `${t.name}'s Alpha Rat sees off the poacher.`); p._actedAttack = true; break;
      }
      if (r) { t.rats = t.rats.filter(x => x.id !== r.id); if (E.ratEnters(g, p, r)) p._ratsIn++; E.logAdd(g, `${p.name} poaches a ${r.name} from ${t.name}.`); }
      p._actedAttack = true; break;
    }
    case 'hotratato': {
      bin(takeCard(act.id));
      const r = p.rats.find(x => x.id === ratId) || p.rats.slice().sort((a,b)=>b.heat-a.heat)[0];
      if (r) { p.rats = p.rats.filter(x => x.id !== r.id); E.ratEnters(g, t, r); E.logAdd(g, `${p.name} dumps a ${r.name} into ${t.name}'s kitchen.`); ratEatsFood(g, p, t, r, act.foodId); }
      p._actedAttack = true; break;
    }
    case 'play_ratato': {
      const c = takeCard(act.id); if (!c || !c.ratcard) { p._actedAttack = true; break; }
      E.ratEnters(g, t, c.ratcard);   // enters rival kitchen; 0 weight so no win
      p._actedAttack = true; p._playedRat = true;
      E.logAdd(g, process.env.V5 ? `${p.name} throws a Hot Ratato into ${t.name}'s kitchen.` : `${p.name} deploys a Ratato Rat into ${t.name}'s kitchen.`); ratEatsFood(g, p, t, c.ratcard, act.foodId); break;
    }
    case 'switch': {
      bin(takeCard(act.id));
      const tpool = t.rats.filter(r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && (!process.env.SWAPEQ || p.rats.some(m => m.w === r.w)));
      // act.theirRatId = the rival rat you want; ratId = which of yours to give
      const theirs = (act.theirRatId && tpool.find(x => x.id === act.theirRatId))
                     || tpool.slice().sort((a, b) => RV(b, p) - RV(a, p))[0];
      if (theirs && E.tryCat(g, t, theirs)) { E.logAdd(g, `${t.name}'s Cat shields the ${theirs.name}.`); p._actedAttack = true; break; }
      const okMine = x => !process.env.SWAPEQ || (theirs && x.w === theirs.w);
      const mine = (ratId && p.rats.find(x => x.id === ratId && okMine(x))) || p.rats.filter(okMine).sort((a, b) => b.heat - a.heat)[0];
      if (global.__v5 && theirs && mine) global.__v5.swap = (global.__v5.swap || 0) + 1;
      if (theirs && mine) {
        p.rats = p.rats.filter(x => x.id !== mine.id);
        t.rats = t.rats.filter(x => x.id !== theirs.id);
        p.rats.push(theirs); t.rats.push(mine);
        E.logAdd(g, `${p.name} swaps a ${mine.name} for ${t.name}'s ${theirs.name}.`);
      }
      p._actedAttack = true; break;
    }
    case 'snatch': {
      const ft = foodTotal(p);
      const pool = t.rats.filter(r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && Math.max(1, r.w) <= ft);
      const r = (ratId && pool.find(x => x.id === ratId)) || pool.slice().sort((a, b) => RV(b, p) - RV(a, p))[0];
      if (!r) break;
      bin(takeCard(act.id));
      if (E.tryCat(g, t, r)) { E.logAdd(g, `${t.name}'s Cat shields the ${r.name}.`); p._actedAttack = true; break; }
      payFood(g, p, Math.max(1, r.w));
      t.rats = t.rats.filter(x => x.id !== r.id); E.ratEnters(g, p, r);
      if (global.__v5) global.__v5.snatch = (global.__v5.snatch || 0) + 1;
      E.logAdd(g, `${p.name} pays ${Math.max(1, r.w)} Food and snatches ${t.name}'s ${r.name}.`);
      p._actedAttack = true; break;
    }
    case 'chilli': {
      bin(takeCard(act.id));
      const cpool = t.rats.filter(x => !x._g && x.prop !== 'no_explode' && x.prop !== 'no_move' && !x._chilliBy);
      const r = (ratId && cpool.find(x => x.id === ratId)) || cpool.slice().sort((a, b) => RV(b, p) - RV(a, p))[0];
      if (r && E.tryCat(g, t, r)) { E.logAdd(g, `${t.name}'s Cat shields the ${r.name} from the chilli.`); p._actedAttack = true; break; }
      if (r) { r._chilliBy = p.id; E.logAdd(g, `${p.name} plants a Hot Chilli on ${t.name}'s ${r.name} — it blows next turn.`); }
      p._actedAttack = true; break;
    }
    case 'fight': {
      bin(takeCard(act.id));
      // both pick secretly: value Teeth, but keep heavy rats for Rat King
      const pick = q => q.rats.slice().sort((a, b) => (b.teeth - 8 * b.w + Math.random() * 6) - (a.teeth - 8 * a.w + Math.random() * 6))[0];
      const mine = (ratId && p.rats.find(x => x.id === ratId)) || pick(p), theirs = pick(t);
      if (!mine || !theirs) break;
      const S = global.__v5; if (S) S.fight = (S.fight || 0) + 1;
      if (mine.teeth === theirs.teeth) { p.rats = p.rats.filter(x => x !== mine); t.rats = t.rats.filter(x => x !== theirs); g.bins.push({ id: mine.id, rat: mine }, { id: theirs.id, rat: theirs }); }
      else {
        const [win, wr, lose] = mine.teeth > theirs.teeth ? [p, mine, t] : [t, theirs, p];
        if (process.env.FIGHTLOSE) {
          // 13 Dec (Koko): the LOSING rat goes back into the rat deck; the winner keeps its rat; no star lost
          const lr = lose === p ? mine : theirs;
          lose.rats = lose.rats.filter(x => x !== lr); g.bins.push({ id: lr.id, rat: lr });
          if (S && win === p) S.fightwin = (S.fightwin || 0) + 1;
          E.logAdd(g, `Scrap Fight: ${p.name}'s ${mine.name} (Teeth ${mine.teeth}) vs ${t.name}'s ${theirs.name} (Teeth ${theirs.teeth}) — ${win.name}'s ${wr.name} wins; ${lose.name}'s ${lr.name} goes back into the rat deck.`);
          if (process.env.FIGHTFOOD && win === p) { const b = bestLoot(g, p, t); if (b) { loot(g, p, t, b.c); E.logAdd(g, `The winning ${wr.name} brings back ${t.name}'s ${E.INGREDIENTS[b.c.ing]}.`); } }
          p._actedAttack = true; break;
        }
        win.rats = win.rats.filter(x => x !== wr); g.bins.push({ id: wr.id, rat: wr });
        // 22 Nov: the loser only loses a star when the challenger wins
        if (win === p || !process.env.FIGHTCH) E.damage(g, lose, 1);
        if (S && win === p) S.fightwin = (S.fightwin || 0) + 1;
        if (process.env.FORAGE && win === p && (FORAGEMAP()[wr.kind] || {}).c === 'fight' && !FORAGEMAP()[wr.kind].rep) forageFood(g, p, `${wr.name} wins a Scrap Fight`, FORAGEMAP()[wr.kind].n || 1, 'fight');
        E.logAdd(g, `Scrap Fight: ${p.name}'s ${mine.name} (Teeth ${mine.teeth}) vs ${t.name}'s ${theirs.name} (Teeth ${theirs.teeth}) — ${win.name} wins${(win === p || !process.env.FIGHTCH) ? `, ${lose.name} loses a star` : ' (no star lost when the challenger loses)'}; the winning ${wr.name} goes back into the rat deck.`);
      }
      p._actedAttack = true; break;
    }
    case 'copycat': {
      const all = g.players.filter(x => x.alive).flatMap(x => x.rats);
      let done = false;
      if (all.some(r => r.prop === 'breed') && foodTotal(p) >= BREEDCOST() && g.alley.length && E.weight(p) < E.THRESHOLD) { payFood(g, p, BREEDCOST()); const b = E.takeFromAlley(g, null); if (b) E.ratEnters(g, p, b.rat); done = 'breeder'; }
      else if (all.some(r => r.prop === 'scavenge') && g.closed && g.closed.length && (process.env.SCAVFREE || foodTotal(p) >= 1)) { if (!process.env.SCAVFREE) payFood(g, p, 1); p.hand.push(g.closed.splice(Math.floor(Math.random() * g.closed.length), 1)[0]); done = 'scavenger'; }
      else if (all.some(r => r.prop === 'feed_draw') && foodTotal(p) >= 1) { payFood(g, p, 1); const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); done = 'runner'; }
      if (!done) break;   // nothing to copy: card stays in hand
      bin(takeCard(act.id));
      const S = global.__v5; if (S) { S.copy = (S.copy || 0) + 1; S['copy_' + done] = (S['copy_' + done] || 0) + 1; }
      break;
    }
    case 'pill': {
      bin(takeCard(act.id));
      const ok = r => !r._g && r.prop !== 'no_explode' && r.w > PILLW() && r._pillFrom == null;
      const r = (ratId && t.rats.find(x => x.id === ratId && ok(x))) || t.rats.filter(ok).sort((a, b) => RV(b, p) - RV(a, p))[0];
      if (r && E.tryCat(g, t, r)) { E.logAdd(g, `${t.name}'s Cat shields the ${r.name}.`); p._actedAttack = true; break; }
      if (r) {
        const was = r.w;
        if (process.env.GROW) r.w = PILLW();   // GROW: its Food goes back to the pile; it can be fed up again
        else { r._pillFrom = r.w; r.w = PILLW(); if (process.env.PILL === 'turn') r._pillUntil = t.id; }
        E.logAdd(g, `${p.name} gives ${t.name}'s ${r.name} a Diet Pill — weight ${was} → ${r.w}.`);
        if (global.__v5) global.__v5.pill = (global.__v5.pill || 0) + 1;
      }
      p._actedAttack = true; break;
    }
    case 'muzzle': case 'disease': {
      bin(takeCard(act.id));
      const ok = r => !r._g && r.prop !== 'no_explode' && (act.type === 'muzzle' ? (r.prop && r.prop !== 'sabotage' && r.prop !== 'trap' && !r._muzzled) : (r._dis || 0) < 1);
      const r = (ratId && t.rats.find(x => x.id === ratId && ok(x))) || t.rats.find(ok);
      if (r && E.tryCat(g, t, r)) { E.logAdd(g, `${t.name}'s Cat shields the ${r.name}.`); p._actedAttack = true; break; }   // Cat blocks anything aimed at its rat
      if (r && act.type === 'muzzle') { r._muzzled = r.prop; r.prop = null; E.logAdd(g, `${p.name} muzzles ${t.name}'s ${r.name}.`); }
      if (r && act.type === 'disease') { r._dis = 1; r.heat += 1; E.logAdd(g, `${p.name} infects ${t.name}'s ${r.name} — heat ${r.heat}.`); }
      if (global.__v5) global.__v5[act.type] = (global.__v5[act.type] || 0) + 1;
      p._actedAttack = true; break;
    }
    case 'stink': case 'eartag': {
      bin(takeCard(act.id));
      const ok = r => !r._g && r.prop !== 'no_explode' && (act.type === 'stink' ? !r._stink : (r.prop !== 'no_move' && !r._tag));
      const r = (ratId && t.rats.find(x => x.id === ratId && ok(x))) || t.rats.find(ok);
      if (r && E.tryCat(g, t, r)) { E.logAdd(g, `${t.name}'s Cat shields the ${r.name}.`); p._actedAttack = true; break; }
      if (r && act.type === 'stink') { r._stink = 1; E.logAdd(g, `${p.name} tucks a Stink Bomb under ${t.name}'s ${r.name}.`); }
      if (r && act.type === 'eartag') { r._tag = 1; E.logAdd(g, `${p.name} clips an Ear Tag on ${t.name}'s ${r.name}.`); }
      if (global.__v5) global.__v5[act.type] = (global.__v5[act.type] || 0) + 1;
      p._actedAttack = true; break;
    }
    case 'territorial': { bin(takeCard(act.id)); t.territorial = 1; t._terrBy = p.id; p._actedAttack = true; E.logAdd(g, `${p.name} marks ${t.name}'s kitchen Territorial.`); break; }
    case 'grease': { bin(takeCard(act.id)); t.armed = null; p._actedAttack = true; E.logAdd(g, `${p.name} greases ${t.name}'s inspector.`); break; }
    case 'cat': {
      bin(takeCard(act.id));
      const ok = x => (process.env.CATFAT || x.kind !== 'fat') && x.kind !== 'alpha' && !x._catShield;
      const r = p.rats.find(x => x.id === ratId && ok(x)) || p.rats.find(ok);   // a chosen rat that can't take the Cat falls back to one that can
      if (r) { r._catShield = true; E.logAdd(g, `${p.name} shields a ${r.name} with a Cat.`); }
      p._actedBuild = true; break;
    }
    case 'backdoor': {
      const r = p.rats.find(x => x.id === ratId); if (!r || p.territorial > 0) break;
      bin(takeCard(act.id));
      p.rats = p.rats.filter(x => x.id !== r.id);
      r._menuOut = r._menu; g.bins.push({ id: r.id, rat: r });
      if (!process.env.RATDISC) while (g.alley.length) g.bins.push(g.alley.pop());   // shuffle: the face-down top rat goes back in too
      E.refillAlley(g);
      const b = E.takeFromAlley(g, null);
      if (b) { if (process.env.MENU && r._menuOut) { if (process.env.TUCK) { b.rat._tuck = r._tuck; r._tuck = null; } b.rat._menu = r._menuOut.slice(0, holdCap(b.rat)); if (FX('M') && b.rat._menu.includes(1)) b.rat.w += 1; } if (process.env.RATCOST && b.rat.kind !== 'trap' && !(b.rat._menu || []).length) admit(g, p, b); else { delete b.rat._fresh; E.ratEnters(g, p, b.rat); } }   // MENU: the new rat gets the Food the old one held
      if (global.__v5) global.__v5.backdoor = (global.__v5.backdoor || 0) + 1;
      p._actedBuild = true;
      E.logAdd(g, `${p.name} shoos a ${r.name} out the Back Door${b ? ` — a ${b.rat.name} wanders in` : ''}.`); break;
    }
    case 'boardup': { bin(takeCard(act.id)); p.boardup = 1; p._actedBuild = true; E.logAdd(g, `${p.name} boards up.`); break; }
    case 'rattrap': { bin(takeCard(act.id)); t._rattrap = p.id; p._actedBuild = true; E.logAdd(g, `${p.name} sets a Rat Trap on ${t.name}.`); break; }
    case 'delivery': {
      // take ANY rat from the Alley (3 face-up) and put it in ANY legal kitchen
      const dest = (t && act.targets && act.targets.includes(t.id)) ? t : null;
      if (!dest) break;   // no legal kitchen chosen — card stays in hand
      bin(takeCard(act.id));
      const b = E.takeFromAlley(g, ratId || (process.env.ROW && dest.id !== p.id ? 'light' : null));
      if (b && dest.id === p.id) {
        if (admit(g, p, b, act.ings)) { p._ratsIn++; p._playedRat = true; }
        E.logAdd(g, `${p.name} delivers a ${b.rat.name} from the rat deck to their own kitchen.`);
        p._actedBuild = true;
      } else if (b) {
        E.ratEnters(g, dest, b.rat);
        if (!p._hitZones) p._hitZones = {}; p._hitZones[dest.id] = true;
        E.logAdd(g, `${p.name} delivers a ${b.rat.name} from the rat deck to ${dest.name}'s kitchen.`); if (process.env.RATEATBY !== 'hot') ratEatsFood(g, p, dest, b.rat, act.foodId);
        p._actedAttack = true;
      }
      break;
    }
    case 'desperate': {
      bin(takeCard(act.id));
      E.damage(g, p, 1);
      if (!p.alive) break;
      const lb = E.takeFromAlley(g, ratId);
      if (lb && E.ratEnters(g, p, lb.rat)) {
        p._ratsIn++; p._playedRat = true;
        E.logAdd(g, `The Dodgy Inspector docks ${p.name} a star — and looks away while they take a ${lb.rat.name}.`);
      }
      p._actedBuild = true; break;
    }
    case 'pelican': {
      bin(takeCard(act.id));
      p._pelicanBy = p.id;
      E.logAdd(g, `${p.name} signals the pelican to their kitchen.`);
      p._actedBuild = true; break;
    }
    case 'exterm': {
      bin(takeCard(act.id));
      const kitchen = t || p;   // target kitchen (yours or a rival's)
      const r = (ratId && kitchen.rats.find(x => x.id === ratId))
                || kitchen.rats.slice().sort((a, b) => b.heat - a.heat)[0];   // fallback: hottest
      if (r) {
        E.ratToBins(g, kitchen, r);
        const whose = kitchen.id === p.id ? 'their own' : `${kitchen.name}'s`;
        E.logAdd(g, `${p.name} calls the Exterminator on ${whose} ${r.name}.`);
      }
      if (t && t.id !== p.id) { if(!p._hitZones) p._hitZones={}; p._hitZones[t.id] = true; }
      p._actedBuild = true; break;
    }
    case 'klepto': {
      bin(takeCard(act.id));
      if (process.env.KMENU && act.foodId !== 'hand') { const b = offRat(g, p, t, act.foodId); if (b && (act.foodId || b.v >= .9)) { takeOff(b.r, b.c); p.hand.push({ id: E.rid(), card: 'food', ing: b.c }); E.logAdd(g, `${p.name} takes the ${E.INGREDIENTS[b.c]} off ${t.name}'s ${b.r.name}.`); p._actedAttack = true; break; } }
      const pool = process.env.ROWS ? t.hand.filter(c => c.card !== 'food') : looseCards(t);   // ROWS: Food sits face up on the table, not in the hand
      const rows = (t._rows || []).filter(r => r.length).sort((a, b) => b.length - a.length);
      const fl = process.env.KPAN && (process.env.KPAN !== 'guard' || canRaid(p, t)) && ((act.foodId && inPantry(t).filter(c => c.id === act.foodId).map(c => ({ c, v: 9 }))[0]) || (act.foodId !== 'hand' && bestLoot(g, p, t)));
      if (fl && (!p.bot || fl.v >= .5 || !pool.length)) { loot(g, p, t, fl.c); E.logAdd(g, `${p.name} takes ${E.INGREDIENTS[fl.c.ing]} from ${t.name}'s pantry.`); }
      else if (process.env.KLEPTOROW && rows.length && (rows[0].length >= 2 || !pool.length)) { const r = rows[0], ing = r.pop(); if (!r.length) t._rows.splice(t._rows.indexOf(r), 1); p.hand.push({ id: E.rid(), card: 'food', ing }); E.logAdd(g, `${p.name} raids ${t.name}'s dish for the ${E.INGREDIENTS[ing]}.`); if (global.__v5) global.__v5.raid = (global.__v5.raid || 0) + 1; }
      else if (pool.length) { const stolen = pool[Math.floor(Math.random()*pool.length)]; t.hand.splice(t.hand.indexOf(stolen), 1); p.hand.push(stolen); E.logAdd(g, `${p.name} lifts a card from ${t.name}.`); }
      p._actedAttack = true; break;
    }
    case 'offmenu': {
      bin(takeCard(act.id)); const h = ingHave(p);
      const i = act.recipeIdx != null ? act.recipeIdx : g._recipes.map((r, k) => [k, r.filter(x => h[x]).length]).sort((a, b) => a[1] - b[1])[0][0];
      g._off = { i, by: p.id }; E.logAdd(g, `${p.name} takes ${g._recipes[i].map(x => E.INGREDIENTS[x]).join(' + ')} off the menu until their next turn.`); break;
    }
    case 'askvendor': {
      bin(takeCard(act.id)); const h = ingHave(p); const r = bestRecipe(g, p) || [];
      const ing = act.ing != null ? act.ing : (r.find(x => !h[x]) ?? 0); const k = t.hand.findIndex(c => c.card === 'food' && c.ing === ing);
      if (k >= 0) { p.hand.push(t.hand.splice(k, 1)[0]); E.logAdd(g, `${p.name} asks ${t.name} for ${E.INGREDIENTS[ing]} and gets one.`); }
      else E.logAdd(g, `${p.name} asks ${t.name} for ${E.INGREDIENTS[ing]}; ${t.name} has none and shows their Food.`);
      p._actedAttack = true; break;
    }
    case 'swapshop': {
      bin(takeCard(act.id));
      const worst = (q) => { const keep = (bestRecipe(g, q) || []).slice(); const fs = q.hand.filter(c => c.card === 'food'); return fs.find(c => !keep.includes(c.ing) && c.ing !== -1) || fs[0]; };
      const give = worst(p); if (!give) break; p.hand.splice(p.hand.indexOf(give), 1); t.hand.push(give);
      const back = t.hand.filter(c => c.card === 'food' && c !== give).length ? worst({ ...t, hand: t.hand.filter(c => c !== give) }) : null;
      if (back) { t.hand.splice(t.hand.indexOf(back), 1); p.hand.push(back); }
      E.logAdd(g, `${p.name} swaps ${E.INGREDIENTS[give.ing]} with ${t.name}${back ? ' for ' + E.INGREDIENTS[back.ing] : ' (they had no other Food)'}.`); break;
    }
    case 'sniff': {
      bin(takeCard(act.id)); const h = ingHave(p); const r = bestRecipe(g, p) || [];
      const three = [0, 1, 2].map(() => E.foodCol(g)).filter(Boolean).map(f => ({ id: E.rid(), card: 'food', ...f })); if (!three.length) { E.logAdd(g, `${p.name} sniffs at an empty Food pile.`); break; }
      const pick = three.find(c => missing(r, h).includes(c.ing)) || three.find(c => c.ing === -1) || three[0];
      p.hand.push(pick); E.logAdd(g, `${p.name} sniffs 3 Food and takes ${E.INGREDIENTS[pick.ing]}.`); break;
    }
    case 'shakedown': {
      bin(takeCard(act.id));
      // demand a named card. Human passes act.named; bot picks the commonest.
      const named = act.named || (t.hand[0] && t.hand[0].card);
      const i = t.hand.findIndex(c => c.card === named);
      if (i >= 0) { const given = t.hand.splice(i,1)[0]; p.hand.push(given); E.logAdd(g, `${p.name} shakes down ${t.name} for a ${E.CARDS[named]?E.CARDS[named].name:named}.`); }
      else E.logAdd(g, `${p.name} demands a card from ${t.name} — they hold none.`);
      p._actedAttack = true; break;
    }
    case 'recycle': {
      const spent = takeCard(act.id);
      bin(spent);
      // Eligible discards exclude: the just-spent Recycle (would loop), other
      // Recycle cards, any When-Drawn card (fires on draw, can't be held), and
      // rats (they belong in the bins, not a hand).
      const isWD = c => c.card === 'wd_snap' || c.card === 'wd_snap2' || c.card === 'wd_mole';
      const eligible = g.discard.filter(c => c.id !== (spent && spent.id) && c.card !== 'recycle' && !isWD(c) && !c.rat);
      const last3 = eligible.slice(-3);
      const pickId = act.pickId && eligible.some(c => c.id === act.pickId) ? act.pickId
                     : (last3.length ? last3[last3.length-1].id : null);
      if (pickId) {
        const idx = g.discard.findIndex(b => b.id === pickId);
        if (idx>=0) { p.hand.push(g.discard.splice(idx,1)[0]); E.logAdd(g, `${p.name} recycles a card from the discard.`); }
      }
      p._actedBuild = true; break;
    }
    case 'gambit': {
      bin(takeCard(act.id));
      const top = [];
      for (let i=0;i<3;i++){ const c=E.drawCard(g); if(c) top.push(c); }
      let keep = act.keepId ? top.find(c=>c.id===act.keepId) : top[0];
      if (!keep && top.length) keep = top[0];
      // the two NOT kept go back on top (they'll draw — and WD fire — normally later)
      for (const c of top) { if (c !== keep) g.deck.push(c); }
      // the kept card resolves as a real draw: a kept WD fires now, a kept rat
      // enters the kitchen, a normal card goes to hand.
      if (keep) resolveDraw(g, p, keep, false);
      p._actedBuild = true;
      E.logAdd(g, `${p.name} plays Gambit and digs through the deck.`); break;
    }
    case 'inherit': { bin(takeCard(act.id)); t._inheritBy = p.id; p._actedBuild = true; E.logAdd(g, `${p.name} places Inheritance on ${t.name}.`); break; }
    case 'breed': {
      if (process.env.SHEET && !payFood(g, p, BREEDCOST())) break;   // Breeder costs Food (3, then 2 from 7 Dec)
      if (process.env.SHEET && global.__v5) global.__v5.breed = (global.__v5.breed || 0) + 1;
      const b = E.takeFromAlley(g, ratId);
      if (b && admit(g, p, b)) {
        p._ratsIn++; p._playedRat = true;
        E.logAdd(g, process.env.V5 ? `${p.name}'s Breeder takes a ${b.rat.name} from the rat deck.` : `${p.name}'s Breeder takes a ${b.rat.name} from the alley.`);
      } else if (b && process.env.V5) { E.logAdd(g, `${p.name}'s kitchen is closed to rats — the Breeder's rat goes back.`); }   // ratEnters already returned it to the rat deck
      p._bredThisTurn = true; p._actedBuild = true; break;
    }
    case 'wake': {
      const r = p.rats.find(x => x.id === (act.ratId || ratId)); if (!r || r._awake) break;
      const c = wakeCost(r); if (foodTotal(p) < c) break; for (let k = 0; k < c; k++) payFood(g, p, 1);
      r._awake = true; if (r._dormant) { r.prop = r._dormant; r._dormant = null; }
      E.logAdd(g, `${p.name} wakes the ${r.name} with ${c} Food.`);
      if (global.__v5) global.__v5.wake = (global.__v5.wake || 0) + 1;
      break;
    }
    case 'fatten': {
      const r = p.rats.find(x => x.id === (act.ratId || ratId)); if (!r || (r._fat || 0) >= +(process.env.FATN || 1) || r._fatAt === g.turn || !payFood(g, p, 1)) break;
      r._fat = (r._fat || 0) + 1; r._fatAt = g.turn; r.w += 1; if (process.env.FATHEAT) r.heat += 1;
      E.logAdd(g, `${p.name} fattens the ${r.name} (weight ${r.w}).`);
      if (global.__v5) global.__v5.fatten = (global.__v5.fatten || 0) + 1;
      break;
    }
    case 'feedmega': {
      const r = p.rats.find(x => x.id === (act.ratId || ratId) && x.kind === 'megafat');
      if (!r || (p._megaFed || {})[r.id] || !payFood(g, p, 1)) break;
      (p._megaFed = p._megaFed || {})[r.id] = true;
      E.logAdd(g, `${p.name} feeds the Mega Fat Rat 1 Food.`);
      if (global.__v5) global.__v5.megaFed = (global.__v5.megaFed || 0) + 1;
      break;
    }
    case 'paytrap': {
      if (!(p.traps || []).length) break;
      if (process.env.TUCK) {   // L5.0: throw away 1 card from your hand (a person picks it, a bot the one it needs least)
        const c = (act.cardId && fHand(p).find(x => x.id === act.cardId)) || fHand(p).slice().sort((a, b) => cardWorth(p, a) - cardWorth(p, b))[0]; if (!c) break;
        g.discard.push(p.hand.splice(p.hand.indexOf(c), 1)[0]);
      } else if (!payFood(g, p, 1)) break;
      const tr = p.traps.shift(); g.bins.push({ id: tr.id, rat: tr });
      if (!process.env.RATDISC) { while (g.alley.length) g.bins.push(g.alley.pop()); E.refillAlley(g); }
      E.logAdd(g, process.env.TUCK ? `${p.name} throws away a card to get rid of a Rat Trap.` : `${p.name} pays 1 Food to get rid of a Rat Trap.`);
      if (global.__v5) global.__v5.trapPaid = (global.__v5.trapPaid || 0) + 1;
      break;
    }
    case 'baitfood': {
      const t = (p.traps || []).find(x => !x.bait), c = p.hand.find(x => x.card === 'food' && x.col === act.col);
      if (!t || !c) break;
      p.hand.splice(p.hand.indexOf(c), 1); t.bait = c; t.baitAt = (g._baitSeq = (g._baitSeq || 0) + 1);
      E.logAdd(g, `${p.name} baits a Rat Trap with Food.`);
      if (global.__v5) global.__v5.foodBaits = (global.__v5.foodBaits || 0) + 1;
      break;
    }
    case 'bait': {
      const r = p.rats.find(x => x.id === ratId); if (!r || !(p.traps || []).length) break;
      const ti = Math.max(0, p.traps.findIndex(x => !x.bait)), tr = p.traps.splice(ti, 1)[0];
      if (tr.bait) { p.hand.push(tr.bait); tr.bait = null; }   // Food bait comes back to your hand
      p.rats = p.rats.filter(x => x.id !== r.id);
      g.bins.push({ id: r.id, rat: r }); g.bins.push({ id: tr.id, rat: tr });
      if (!process.env.RATDISC) while (g.alley.length) g.bins.push(g.alley.pop()); E.refillAlley(g);   // shuffled back in
      E.logAdd(g, `${p.name} baits the Rat Trap with a ${r.name}: both go back into the rat deck.`);
      if (global.__v5) global.__v5.baits = (global.__v5.baits || 0) + 1;
      break;
    }
    case 'pouch': {
      const mama = p.rats.find(r => r.id === act.mamaId && r.prop === 'pouch' && !r._pouch);
      const r = p.rats.find(x => x.id === ratId && x !== mama && x.w === 1 && x.prop !== 'pouch' && x.kind !== 'hog');
      if (!mama || !r) break;
      p.rats = p.rats.filter(x => x !== r); mama._pouch = r;
      E.logAdd(g, `${p.name} tucks a ${r.name} into the Pouch Rat's pouch.`);
      { const f = process.env.FORAGE && FORAGEMAP()[mama.kind]; if (f && f.c === 'tuck') forageFood(g, p, `${mama.name}: a rat goes into its pouch`, f.n || 1, 'tuck', mama.id); }
      if (global.__v5) global.__v5.pouches = (global.__v5.pouches || 0) + 1;
      break;
    }
    case 'lookout': {
      if (p._lookedThisTurn) break;
      p._lookedThisTurn = true;
      if (act.deck === 'rat') { const top = g.alley[0]; p._peek = top ? { deck: 'rat', kind: top.rat.kind, name: top.rat.name, w: top.rat.w, heat: top.rat.heat, col: top.rat.col || null } : { deck: 'rat', none: true }; }
      else { const top = g.deck[g.deck.length - 1]; p._peek = top ? { deck: 'market', card: top.card || null, name: top.card ? ((E.CARDS[top.card] || {}).name || top.card) : (top.rat ? top.rat.name : '?') } : { deck: 'market', none: true }; }
      E.logAdd(g, `${p.name}'s Lookout Rat peeks at the ${act.deck === 'rat' ? 'rat' : 'market'} deck.`);
      if (global.__v5) global.__v5.looks = (global.__v5.looks || 0) + 1;
      break;
    }
    case 'feed': {
      // pay 1 Food (SCAVFREE test: the Scavenger's card is free)
      if (!(process.env.SCAVFREE && act.feed === 'scav') && !payFood(g, p, 1)) break;
      if (global.__v5) global.__v5.feed = (global.__v5.feed || 0) + 1;
      const fr = p.rats.find(x => x.id === (act.ratId || ratId));
      if (!fr) break;
      p._fed = p._fed || {}; p._fed[fr.id] = true;
      if (act.feed === 'draw' || act.feed === 'draw2') {
        const n = act.feed === 'draw2' ? 2 : 1;
        for (let k = 0; k < n; k++) { const c = E.drawCard(g); if (c) resolveDraw(g, p, c, true); if (g.over || !p.alive) return; }
        E.logAdd(g, `${p.name} feeds the ${fr.name} — draws ${n}.`);
      } else if (act.feed === 'eat') {
        p.rats = p.rats.filter(x => x.id !== fr.id);
        g.bins.unshift({ id: fr.id, rat: fr });
        p.stars = Math.min((p.maxStars || E.STARS), p.stars + 1);
        E.logAdd(g, `${p.name} feeds the ${fr.name}, then eats it — back to ${p.stars} stars.`);
      } else if (act.feed === 'scav') {
        const pick = g.closed.splice(Math.floor(Math.random() * g.closed.length), 1)[0];
        if (pick) p.hand.push(pick);
        if (global.__v5) global.__v5.scav = (global.__v5.scav || 0) + 1;
      } else if (act.feed === 'alpha') {
        p._alphaGuard = true;
      } else if (act.feed === 'grow') {
        fr.w = Math.min(process.env.GROW && fr._max != null ? fr._max : 3, fr.w + 1); if (process.env.HEATW) fr.heat = Math.max(1, fr.w) + (fr._dis || 0);
        fr._ate = [...(fr._ate || []), ...(p._paidFood || [])];   // the Food stays tucked under the rat
        if (global.__v5) global.__v5.grow = (global.__v5.grow || 0) + 1;
        E.logAdd(g, `${p.name} feeds the ${fr.name} — it grows to weight ${fr.w}.`);
      } else if (act.feed === 'spice') {
        const victim = p.rats.find(x => x._chilliBy);
        if (victim) { victim._chilliBy = null; E.logAdd(g, `${p.name} feeds the Spice Rat — the chilli on their ${victim.name} is smothered.`); }
      }
      p._actedBuild = true; break;
    }
    case 'fire_wait': case 'fire_blocked': break;   // display-only hints
    case 'end': break;
  }
  E.checkWin(g, p);
}

function endTurn(g) {
  E.tidyTuck(g);
  if (process.env.BELTMOVE && !g._beltMoved && g._frow && g._frow.length && !g.over) { const off = g._frow.shift(), f = E.foodCol(g); if (f) g._frow.push(f); g._beltMoved = true; E.logAdd(g, `The belt moves on: ${E.INGREDIENTS[off.ing]} goes back to the Food pile.`); }   // BELTMOVE (test, 23 Dec): the belt moves one place every turn, taken or not
  { // FOODCAP (10 Dec test): at the end of your turn, Food above the cap goes back to the Food pile
    const p0 = g.players[g.active], cap = +(process.env.FOODCAP || 0);
    if (cap && p0) { let n = p0.hand.filter(c => c.card === 'food').length - cap; while (n-- > 0) { const k = p0.hand.findIndex(c => c.card === 'food'); p0.hand.splice(k, 1); if (global.__v5) global.__v5.capped = (global.__v5.capped || 0) + 1; } }
  }
  const p = g.players[g.active];
  if (process.env.PILL === 'turn') for (const q of g.players) for (const r of q.rats) if (r._pillUntil === p.id) { r.w = r._pillFrom; r._pillFrom = null; r._pillUntil = null; E.logAdd(g, `The Diet Pill on ${q.name}'s ${r.name} wears off.`); }
  // MEGAHUNGER=choose: a Mega Fat not fed this turn goes back into the rat deck
  if (process.env.MEGAHUNGER === 'choose' && p.alive) for (const r of p.rats.filter(x => x.kind === 'megafat' && !(p._megaFed || {})[x.id])) {
    p.rats = p.rats.filter(x => x !== r); g.bins.push({ id: r.id, rat: r });
    E.logAdd(g, `${p.name}'s hungry Mega Fat Rat goes back into the rat deck.`);
    if (global.__v5) global.__v5.megaWander = (global.__v5.megaWander || 0) + 1;
  }
  if (process.env.CROWNDECL && p.alive) { const r = E.weight(p) >= E.THRESHOLD; if (r && !p._crownReady) E.logAdd(g, `${p.name} ends the turn on Rat King weight and takes the crown.`); p._crownReady = r; }
  if (process.env.CROWNNOW && p.alive && E.weight(p) >= E.THRESHOLD) { g.over = true; g.winner = p.id; E.logAdd(g, `${p.name} ends the turn on Rat King weight and wins.`); return; }   // test only: win at the end of your own turn
  // TARGETTIMING: Territorial on you ends at the end of your own turn (you discard it)
  if (process.env.TARGETTIMING && p.territorial) { p.territorial = 0; p._terrBy = null; }
  while (!process.env.NOHANDLIMIT && p.hand.length > HAND) {   // NOHANDLIMIT (25 Nov, Koko): no hand limit in long mode
    // Food-as-cards: discard the oldest non-Food card first; discarded Food returns to the Food pile
    let i = 0;
    if (process.env.FOODCARD) { const j = p.hand.findIndex(c => c.card !== 'food'); if (j >= 0) i = j; }
    const c = p.hand.splice(i, 1)[0];
    if (c.rat) g.bins.unshift(c); else if (!(process.env.FOODCARD && c.card === 'food')) g.discard.push(c);
  }
  if (!g.players.some(x => x.alive)) { g.over = true; g.winner = null; return; }   // no one left (simultaneous KO)
  // v4.1: warn the table about anyone holding Rat King weight
  for (const q of g.players) if (q.alive && E.weight(q) >= E.THRESHOLD)
    E.logAdd(g, `⚠ ${q.name} holds ${E.weight(q)} weight — Rat King at the start of their turn unless someone stops them!`);
  EV.mark(g, { k: 'endturn', p: p.id });
  do { g.active = (g.active + 1) % g.players.length; } while (!g.players[g.active].alive);
  g.turn++;
}

// ── SMART BOT (ported from tuned sim) ────────────────────────────────────────
function botTurn(g) {
  const p = g.players[g.active];
  if (process.env.RECIPES) { tryCook(g, p); if (g.over) return; }
  if (process.env.V5 && !g._roll && lookOn(g, p)) return botTurnLook(g, p);
  if (process.env.V5) { const rr = botTurnV5(g, p); if (process.env.RECIPES) tryCook(g, p); return rr; }
  let guard = 0;
  while (!g.over && guard++ < 8) {
    const acts = legalActions(g, p);
    const choice = botChoose(g, p, acts);
    if (!choice || choice.type === 'end') break;
    let target = null, ratId = null;
    if (choice.needsTarget) target = botTarget(g, p, choice);
    if (choice._tgt) target = choice._tgt;
    if (choice.needsAlleyRat) ratId = botAlleyPick(g);
    if (choice.type === 'delivery') { const d = botDelivery(g, p, choice); target = d.target; ratId = d.ratId; }
    if (choice.needsRat) {
      // for Exterminator the rat comes from the TARGET kitchen; otherwise from own rats
      if (choice.type === 'exterm') {
        const kitchen = target ? g.players.find(x => x.id === target) : p;
        const r = kitchen && kitchen.rats.slice().sort((a, b) => (kitchen.id===p.id ? b.heat-a.heat : b.w-a.w))[0];
        ratId = r && r.id;
      } else if (choice.type === 'hotratato') {
        // dump your biggest LIABILITY (hottest, lightest), not your best rat
        const r = p.rats.slice().sort((a, b) => (b.heat - a.heat) || (a.w - b.w))[0];
        ratId = r && r.id;
      } else {
        // Cat / Last Resort: act on the most valuable rat
        const r = p.rats.slice().sort((a, b) => RV(b, p) - RV(a, p))[0]; ratId = r && r.id;
      }
    }
    apply(g, p, choice, target, ratId);
    if (false) {   // unlimited card play — bot plays until no useful move (guard-capped)
      // still allow firing an armed inspection (free)
      const fire = legalActions(g, p).find(a => a.type === 'fire');
      if (fire) { apply(g, p, fire, botTarget(g, p, fire)); }
      break;
    }
  }
}

// ── V5 bot: free actions, then urgent plays, then build-vs-act decision ──────
const ABILS = ['no_steal', 'no_move', 'alpha_feed', 'breed', 'scavenge', 'feed_grow', 'tax'];
// Bot personalities (PERSONAS=1, or BOTPERSONA=name to force one): how a person might play.
//  ratp: chance to take a rat over playing · arm: chance to arm an inspection · food: chance to take Food when short
//  defend: plays Defend cards early · finish: goes after a stall close to shutting down · triples: chases three of a breed
//  noise: share of decisions made on a whim
const PERSONA = {
  builder: { ratp: .75, arm: .35, food: .5, defend: false, finish: false, triples: true, noise: .06 },
  bully:   { ratp: .3,  arm: .9,  food: .3, defend: false, finish: true,  triples: false, noise: .08 },
  turtle:  { ratp: .5,  arm: .4,  food: .8, defend: true,  finish: false, triples: false, noise: .06 },
  schemer: { ratp: .5,  arm: .6,  food: .5, defend: false, finish: true,  triples: true, noise: .04 },
};
function personaOf(p) {
  if (!process.env.PERSONAS && !process.env.BOTPERSONA && !p.persona) return null;
  if (!p.persona) { const ks = Object.keys(PERSONA); p.persona = process.env.BOTPERSONA || ks[Math.floor(Math.random() * ks.length)]; }
  return PERSONA[p.persona] || null;
}
const colCount = (rats, c) => rats.filter(x => x.col === c).length;
function botTurnV5(g, p) {
  const PP = personaOf(p);
  const RATP = PP ? PP.ratp : (p.seat === 0 && process.env.B0) ? +process.env.B0 : +(process.env.BOTRAT ?? 0.5);
  let guard = 0;
  while (!g.over && p.alive && guard++ < 12) {
    let acts = legalActions(g, p); markUnique(g);
    // Lookout: peek at the rat deck first; a Trap on top means don't take a rat this turn
    if (acts.some(a => a.type === 'lookout' && a.deck === 'rat')) { apply(g, p, acts.find(a => a.type === 'lookout' && a.deck === 'rat')); continue; }
    if (p._peek && p._peek.deck === 'rat' && p._peek.kind === 'trap') acts = acts.filter(a => a.type !== 'v5rat');
    // Rat Trap: bait it with the lightest rat when the kitchen is full or a junk / nerfed rat is going spare
    if (process.env.MENU && process.env.MENUTURN !== 'feed' && menuFeedBot(g, p)) { if (g.over || !p.alive) return; continue; }
    if (process.env.RATCOST || process.env.MENUTURN || process.env.MENU) { const d = drawPick(g, p, acts); if (d) { apply(g, p, d); if (g.over || !p.alive) return; continue; } }
    if (process.env.MENUTURN === 'feed' && menuFeedBot(g, p)) { if (g.over || !p.alive) return; continue; }
    const pch = acts.find(a => a.type === 'pouch');
    if (pch) { const c = p.rats.filter(r => r.id !== pch.mamaId && r.w === 1 && r.prop !== 'pouch' && r.kind !== 'hog').sort((x, y) => (y.heat - x.heat) || ((x.prop ? 1 : 0) - (y.prop ? 1 : 0)))[0]; if (c) { apply(g, p, pch, null, c.id); continue; } }
    const pls = acts.filter(a => a.type === 'place');   // ROWS: put 1 Food into a dish — finish a dish, then grow one, then start one
    if (pls.length) {
      const nrec = i => g._recipes.filter(rc => rc.includes(i)).length;
      const sc = a => (a.row >= 0 ? ((p._rows[a.row] || []).length + 1) * 10 : 1) + nrec(a.food) * 0.1;
      apply(g, p, pls.sort((a, b) => sc(b) - sc(a))[0]); continue;
    }
    const fm = acts.find(a => a.type === 'feedmega');
    if (fm) { apply(g, p, fm, null, fm.ratId); continue; }
    // bots spend only spare Food (not part of their best recipe) on waking or fattening rats (20 Dec)
    const spare = (() => { if (!process.env.RECIPES) return foodTotal(p); const keep = stillNeeds(g, p).slice(); let n = foodTotal(p); for (const c of p.hand) if (c.card === 'food' && !c.dish && keep.includes(c.ing)) { keep.splice(keep.indexOf(c.ing), 1); n--; } return n; })();
    // Food the recipe still needs isn't fed to a rat, except to a Hog that would make this player Rat King next turn (23 Dec: Runners and Breeders used to eat it)
    if (process.env.RECIPES && spare < 1) acts = acts.filter(a => a.type !== 'feed' || a.feed === 'scav' || a.feed === 'spice' || (a.feed === 'grow' && E.weight(p) === E.THRESHOLD - 1));
    if (process.env.RECIPES && spare < BREEDCOST()) acts = acts.filter(a => a.type !== 'breed' || E.weight(p) === E.THRESHOLD - 1);
    const wks = acts.filter(a => a.type === 'wake' && a.cost <= spare);
    if (wks.length) { const M = FORAGEMAP(); wks.sort((x, y) => { const rx = p.rats.find(r => r.id === x.ratId), ry = p.rats.find(r => r.id === y.ratId); const fx = rx && M[rx.kind] && M[rx.kind].rep ? 0 : 1, fy = ry && M[ry.kind] && M[ry.kind].rep ? 0 : 1; return fx - fy || x.cost - y.cost; }); apply(g, p, wks[0]); continue; }
    const fts = acts.filter(a => a.type === 'fatten');
    if (fts.length && spare >= 1 && foodTotal(p) > p.rats.filter(r => r.kind === 'megafat' && !(p._megaFed || {})[r.id]).length) {
      const bh = col => p.rats.filter(r => r.col === col).reduce((s2, r) => s2 + r.heat, 0);
      fts.sort((x, y) => { const rx = p.rats.find(r => r.id === x.ratId), ry = p.rats.find(r => r.id === y.ratId); return (rx && ry) ? bh(rx.col) - bh(ry.col) : 0; });
      apply(g, p, fts[0]); continue;
    }
    const pt = acts.find(a => a.type === 'paytrap');
    if (pt && (isFull(p) || kitchenSlots(p) >= (+process.env.KCAP || 6) - 1) && foodTotal(p) > p.rats.filter(r => r.kind === 'megafat').length) { apply(g, p, pt); continue; }
    const bf = acts.find(a => a.type === 'baitfood');
    if (bf && foodTotal(p) >= 2 && !isFull(p)) { apply(g, p, bf); continue; }
    const bait = acts.find(a => a.type === 'bait');
    if (bait && process.env.TUCK) {   // slim game (24 Dec): send a hungry Ratato or a rat with a Hot Chilli on it back with the trap; otherwise throw away a card, never a rat worth keeping
      const free = p.rats.find(r => r._chilliBy) || p.rats.find(r => r.w === 0 && !(r._menu || []).length);
      if (free) { apply(g, p, bait, null, free.id); continue; } if (pt && p.hand.length > 1) { apply(g, p, pt); continue; }
    } else if (bait) {
      const junk = p.rats.slice().sort((x, y) => (x.w - y.w) || (!!y._tag - !!x._tag) || (!!y._chilliBy - !!x._chilliBy) || (y.heat - x.heat))[0];
      if (junk && (isFull(p) || kitchenSlots(p) >= (+process.env.KCAP || 6) - 1 || junk.w === 0 || junk._tag || junk._chilliBy || junk._stink)) { apply(g, p, bait, null, junk.id); continue; }
    }
    const has = (type) => acts.find(a => a.type === type && !a.disabled);
    const opps = E.opponents(g, p);
    const lead = opps.slice().sort((a, b) => WT(b) - WT(a))[0];
    const threat = threatTo(g, p);
    let choice = null;
    // free: fire, grow a Hog, other feeds when Food is spare
    if (has('fire')) choice = has('fire');
    else if (acts.find(a => a.type === 'feed' && a.feed === 'grow') && (p.stars >= 3 || foodTotal(p) >= 3) && (spare >= 1 || E.weight(p) === E.THRESHOLD - 1)) choice = acts.find(a => a.type === 'feed' && a.feed === 'grow');
    else if (has('breed')) choice = has('breed');
    else if (acts.find(a => a.type === 'feed' && a.feed !== 'grow') && foodTotal(p) >= 2 && spare >= 1) choice = botChoose(g, p, acts.filter(a => a.type === 'feed' || a.type === 'end'));
    if (choice && choice.type === 'end') choice = null;
    if (!choice) {
      // urgent defence
      if (!choice && has('deepclean')) { const nn = (process.env.TRAPCLEAN ? 2 * (p.traps || []).length : 0) + p.rats.reduce((s, r) => s + (r._muzzled ? 1 : 0) + (r._dis ? 1 : 0) + (r._stink ? 1 : 0) + (r._tag ? 2 : 0) + (r._chilliBy ? 2 : 0) + (r._pillFrom != null ? 2 : 0), 0) + (p.territorial ? 1 : 0); if (nn >= 2) choice = has('deepclean'); }
      if (!choice && has('food_clean')) { const nr = p.rats.find(r => r._tag || r._chilliBy) || p.rats.find(r => r._stink || r._dis) || p.rats.find(r => r._muzzled); if (nr && (nr._tag || nr._chilliBy || nr._stink || foodTotal(p) >= 4)) { choice = has('food_clean'); choice._own = nr.id; } }
      if (!choice && has('tonic_heal') && p.stars <= (p.maxStars || E.STARS) - 2) choice = has('tonic_heal');
      if (threat >= p.stars || p.stars <= 2) choice = choice || has('tonic_heal') || has('food_heal') || (p.stars <= 2 && has('eat_lastresort')) || (threat >= p.stars && has('boardup'));
      // stop a rival on (or near) Rat King weight
      if (!choice && process.env.MENU) { const f = opps.filter(fullMenu).sort((a, b) => WT(b) + 3 * (b._badges || 0) - WT(a) - 3 * (a._badges || 0)); outer: for (const o of f) for (const t of [...(process.env.KMENU ? ['klepto'] : []), 'poach', ...(process.env.SENTEAT ? ['play_ratato', 'hotratato', 'delivery'] : []), 'chilli', 'fight', 'exterm', 'switch']) { const a = has(t); if (!a || (a.targets && !a.targets.includes(o.id))) continue; const food = ['klepto', 'play_ratato', 'hotratato', 'delivery'].includes(t); if (t === 'hotratato' && !p.rats.length) continue; const pool = o.rats.filter(r => food ? true : (t !== 'poach' || r.w <= 1) && r.prop !== 'no_move' && !r._chilliBy); if (pool.some(r => (r._uq || 0) >= 3)) { choice = a; choice._tgt = o.id; break outer; } } }   // break a full menu before it is served
      if (!choice && lead && E.weight(lead) >= E.THRESHOLD - 1)
        for (const t of ['pill', 'poach', 'chilli', 'hotratato', 'exterm', 'mole', 'territorial', 'sched2', 'sched1', 'play_ratato'])
          if (has(t) && (!has(t).targets || has(t).targets.includes(lead.id) || t.startsWith('sched'))) { choice = has(t); break; }
    }
    if (!choice && g._recipes && (has('askvendor') || has('sniff') || has('swapshop') || has('offmenu'))) {   // KIT Food cards (test, 21 Dec)
      const h = ingHave(p), r = bestRecipe(g, p) || [], miss = shortBy(r, h) - (h[-1] || 0);
      const big = (a) => opps.filter(o => a.targets.includes(o.id)).sort((x, y) => y.hand.length - x.hand.length)[0];
      const near = opps.filter(o => (o._badges || 0) >= +(process.env.CROWNS || 3) - 1).length;
      if (has('askvendor') && miss >= 1 && miss <= 2) { const a = has('askvendor'), o = big(a); if (o) { choice = a; choice._tgt = o.id; choice.ing = missing(r, h)[0]; } }
      else if (has('sniff') && miss >= 1) choice = has('sniff');
      else if (has('swapshop') && miss === 1 && foodTotal(p) >= 2) { const a = has('swapshop'), o = big(a); if (o) { choice = a; choice._tgt = o.id; } }
      else if (has('offmenu') && near) choice = has('offmenu');
    }
    if (!choice && process.env.KPAN && has('klepto')) { const k = has('klepto'); const xs = opps.filter(o => k.targets.includes(o.id) && (process.env.KPAN !== 'guard' || canRaid(p, o))).map(o => bestLoot(g, p, o)).filter(Boolean).sort((a, b) => b.v - a.v); if (xs[0] && xs[0].v >= .9) { choice = k; choice._tgt = xs[0].q.id; } }
    if (!choice && process.env.KLEPTOROW && has('klepto')) { const k = has('klepto'); const tg = opps.find(o => k.targets.includes(o.id) && (o._rows || []).some(r => r.length >= 2)); if (tg) { choice = k; choice._tgt = tg.id; } }
    if (!choice && has('pill') && lead && E.weight(lead) >= E.THRESHOLD - 2 && has('pill').targets.includes(lead.id)) choice = has('pill');   // PILL: slim down a rival close to the crown
    if (!choice && PP) {
      const nerfed = p.rats.filter(r => r._muzzled || r._dis || r._stink || r._tag || r._chilliBy);
      const armedRival = opps.some(o => o.armed);
      if (PP.defend) {
        if (has('boardup') && (threat > 0 || armedRival) && !p._boardedThisRound) choice = has('boardup');
        else if (has('deepclean') && nerfed.length >= 1) choice = has('deepclean');
        else if (has('backdoor') && nerfed.length) { choice = has('backdoor'); choice._own = nerfed[0].id; }
        else if (has('cat') && p.rats.some(r => !r._catShield)) choice = has('cat');
      }
      // a whim: people don't always play the 'best' card
      if (!choice && Math.random() < PP.noise) {
        const pool = acts.filter(a => !a.disabled && !['end', 'fire', 'feed', 'breed'].includes(a.type));
        if (pool.length) choice = pool[Math.floor(Math.random() * pool.length)];
      }
    }
    if (!choice) {
      const u = p._v5, m = process.env.V5TURN || 'one';
      const drawOpen = has('v5rat') || has('v5card');
      const want = E.weight(p) < E.THRESHOLD + 1;
      // nerfs (test): disease a leader's rat in a colour we can inspect; muzzle a leader's ability rat
      if (process.env.NERFS && lead && u.total === 0) {
        const myCols = []; if (p.armed) myCols.push(...(p.armed.cols || []));
        p.hand.forEach(c => { if (c.card === 'sched1' || c.card === 'sched2') myCols.push(...(c.cols || [])); });
        const d = has('disease'), mz = has('muzzle');
        const dr = lead.rats.find(r => r.prop !== 'no_explode' && !r._dis && myCols.includes(r.col));
        const mr = lead.rats.find(r => ABILS.includes(r.prop));
        const fi = has('fight');
        const myBest = p.rats.slice().sort((a, b) => (b.teeth - 8 * b.w) - (a.teeth - 8 * a.w))[0];
        if (fi && myBest && myBest.w <= 1 && myBest.teeth >= 24) { choice = fi; }
        else if (has('copycat') && (foodTotal(p) >= 3 || p.hand.length <= 3)) { choice = has('copycat'); }
        else if (has('eartag') && has('eartag').targets.includes(lead.id) && E.weight(lead) >= E.THRESHOLD - 4 && lead.rats.some(r => r.prop !== 'no_explode' && r.prop !== 'no_move' && !r._tag)) { choice = has('eartag'); choice._pick = lead.rats.filter(r => r.prop !== 'no_explode' && r.prop !== 'no_move' && !r._tag).sort((a, b) => RV(b, p) - RV(a, p))[0].id; }
        else if (has('stink') && has('stink').targets.includes(lead.id) && lead.rats.some(r => r.prop !== 'no_explode' && !r._stink)) { choice = has('stink'); choice._pick = lead.rats.find(r => r.prop !== 'no_explode' && !r._stink).id; }
        else if (d && d.targets.includes(lead.id) && dr) { choice = d; choice._pick = dr.id; }
        else if (mz && mz.targets.includes(lead.id) && mr) { choice = mz; choice._pick = mr.id; }
      }
    }
    if (!choice) {
      const u = p._v5, m = process.env.V5TURN || 'one';
      const drawOpen = has('v5rat') || has('v5card');
      const want = E.weight(p) < E.THRESHOLD + 1;
      // Switcheroo (equal weight) and Rat Snatcher (test levers)
      const nerf = r => (r._dis ? 1 : 0) + (r._stink ? 1 : 0) + (r._tag ? 2 : 0) + (r._chilliBy ? 3 : 0) + (r._muzzled ? 1 : 0);
      const colN = (rats, c) => rats.filter(x => x.col === c).length;
      const sw = has('switch');
      if (sw && !choice) {
        let bestS = null;
        for (const tid of sw.targets) {
          const o = g.players.find(x => x.id === tid);
          for (const r of o.rats) {
            if (r._g || r.prop === 'no_steal' || r.prop === 'no_move') continue;
            for (const m of p.rats) {
              if (process.env.SWAPEQ && m.w !== r.w) continue;
              const rest = p.rats.filter(x => x !== m);
              const gain = (r.col && colN(rest, r.col) === 2 && colN(p.rats, r.col) < 3) ? 4 : 0;
              const loss = (m.col && colN(p.rats, m.col) >= 3 && m.col !== r.col) ? 4 : 0;
              const sc = (m.heat - r.heat) * 2 + (nerf(m) - nerf(r)) * 3 + gain - loss + (process.env.SWAPEQ ? 0 : (r.w - m.w) * 3);
              if (sc >= 2 && (!bestS || sc > bestS.sc)) bestS = { sc, o, r, m };
            }
          }
        }
        if (bestS) { choice = sw; choice._tgt = bestS.o.id; choice._own = bestS.m.id; choice.theirRatId = bestS.r.id; }
      }
      const sn = has('snatch');
      if (sn && !choice) {
        const ft = foodTotal(p); let bestN = null;
        for (const tid of sn.targets) {
          const o = g.players.find(x => x.id === tid);
          for (const r of o.rats) {
            if (r._g || r.prop === 'no_steal' || r.prop === 'no_move' || Math.max(1, r.w) > ft) continue;
            const tri = r.col && colN(p.rats, r.col) === 2 ? 3 : 0;
            const sc = r.w * 2 + tri + (E.weight(o) >= E.THRESHOLD - 3 ? 3 : 0) - nerf(r) * 2 - Math.max(1, r.w);
            if ((r.w >= 2 || tri) && (!bestN || sc > bestN.sc)) bestN = { sc, o, r };
          }
        }
        if (bestN && bestN.sc >= 2) { choice = sn; choice._tgt = bestN.o.id; choice._own = bestN.r.id; }
      }
      // Back Door: swap out a nerfed or junk rat
      const bd = has('backdoor');
      const bad = bd && p.rats.slice().sort((a, b) => ((b._dis ? 2 : 0) + (b._chilliBy ? 3 : 0) + (b._muzzled ? 1 : 0) + (b.w === 0 ? 2 : 0) + b.heat * 0.1) - ((a._dis ? 2 : 0) + (a._chilliBy ? 3 : 0) + (a._muzzled ? 1 : 0) + (a.w === 0 ? 2 : 0) + a.heat * 0.1))[0];
      if (!choice && bd && bad && (bad._dis || bad._chilliBy || bad._muzzled || bad.w === 0)) { choice = bd; choice._own = bad.id; }
    }
    if (!choice) {
      const u = p._v5, m = process.env.V5TURN || 'one';
      const drawOpen = has('v5rat') || has('v5card');
      const want = E.weight(p) < E.THRESHOLD + 1;
      // what would we play? (botChoose without the draw options)
      const plays = acts.filter(a => !['v5rat', 'v5card', 'backdoor'].includes(a.type));
      let best = botChoose(g, p, plays);
      const weak = !best || ['end', 'gambit', 'klepto', 'cat'].includes(best.type) || (best.type === 'exterm' && false);
      if (best && best.type === 'delivery') best = has('delivery');
      if (m === 'plus') {
        if (u.total < 1 && best && best.type !== 'end') choice = best;
        else if (drawOpen) choice = (p.hand.length <= 2 || !want) && has('v5card') ? has('v5card') : (has('v5rat') || has('v5card'));
      } else if (drawOpen && u.total === 0) {
        const needFood = foodTotal(p) < 2 && (p.stars < (p.maxStars || E.STARS) - 1 || p.rats.some(r => ['feed_grow', 'breed', 'feed_draw', 'scavenge', 'alpha_feed'].includes(r.prop)));
        const playable = acts.filter(a => a.id && !a.disabled).length;
        const rNeed = process.env.RECIPES && process.env.RBOT ? (() => { const r = bestRecipe(g, p), h = ingHave(p); return r ? shortBy(r, h) : 9; })() : 9;   // RBOT (test): a cook-minded bot goes to market when it is RBOT or fewer Food short of a recipe
        if (rNeed <= +process.env.RBOT && process.env.MARKETFOOD && has('v5card') && Math.random() < 0.8) choice = has('v5card');
        else if (has('v5food') && needFood && Math.random() < (PP ? PP.food : 0.5)) choice = has('v5food');
        else if (process.env.MARKETFOOD && has('v5card') && needFood && Math.random() < (PP ? PP.food : 0.5)) choice = has('v5card');
        else if (p.hand.length <= 1 && has('v5card')) choice = has('v5card');
        else if (PP && has('v5card') && playable === 0 && p.hand.filter(c => c.card !== 'food').length <= 3 && (!want || p.rats.length >= 5)) choice = has('v5card');   // nothing to play and kitchen filling: restock the hand
        else if (weak || Math.random() < RATP) choice = (want && has('v5rat')) || has('v5card') || best;
        else choice = best;
      } else if (best && best.type !== 'end') choice = best;   // ad: second play of the other category
    }
    // EAGER (test, 22 Dec): a player who empties their hand. After the ordinary turn, every card that can be aimed at a rival is played too
    if ((!choice || choice.type === 'end') && (process.env.EAGER === 'all' || (process.env.EAGER && p.id === process.env.EAGER))) {
      for (const t of ['pill', 'chilli', 'poach', 'sched2', 'sched1', 'disease', 'muzzle', 'territorial', 'hotratato', 'play_ratato', 'fight', 'inherit', 'klepto', 'delivery', 'cat', 'deepclean', 'boardup']) { const a = acts.find(x => x.type === t && !x.disabled && (!x.targets || x.targets.some(id => id !== p.id))); if (a) { choice = a; break; } }
    }
    if (!choice || choice.type === 'end') break;
    const tr = resolveTR(g, p, choice, lead, PP);
    if (!tr) break;
    apply(g, p, choice, tr.target, tr.ratId);
  }
}
// Who and which rat a chosen card goes at (shared by the plain and the look-ahead bots).
function resolveTR(g, p, choice, lead, PP) {
    let target = null, ratId = null;
    if (choice.needsTarget) target = botTarget(g, p, choice);
    if (choice.type === 'delivery') target = choice.targets.includes(p.id) ? p.id : (lead && choice.targets.includes(lead.id) ? null : null);
    if ((choice.type === 'delivery' || choice.type === 'hotratato') && !target) return null;
    if (choice.needsRat) {
      if (choice._own) { ratId = choice._own; }
      else if (choice._pick) { ratId = choice._pick; target = lead.id; }
      else if (choice.type === 'exterm') {
        const kitchen = target ? g.players.find(x => x.id === target) : p;
        const r = kitchen && kitchen.rats.slice().sort((a, b) => (kitchen.id===p.id ? b.heat-a.heat : b.w-a.w))[0];
        ratId = r && r.id;
      } else if (choice.type === 'hotratato') {
        // dump the biggest liability; a triple-chaser keeps rats of a breed it holds 2+ of
        const keep = r => (PP && PP.triples && r.col && colCount(p.rats, r.col) >= 2) ? 2 : 0;
        const pool = p.rats.filter(r => !r._catShield);   // never the rat it has just put a Cat on
        const junk = x => x.heat - 1.5 * x.w - (process.env.MENU ? 2 * (x._menu || []).filter(c => heldBy(p)[c] === 1).length : 0) - keep(x) + (x._dis ? 1 : 0) + (E.opponents(g, p).some(o => o.armed && (o.armed.cols || []).includes(x.col)) ? 1 : 0);   // a hot, light rat is worth dumping; a Fat Rat is a gift of weight (22 Dec)
        const r = pool.sort((a, b) => junk(b) - junk(a) || a.w - b.w)[0]; if (!r || r.w >= 2) return null; ratId = r.id;
      } else if (choice.type === 'poach' && target) {
        const t = g.players.find(x => x.id === target);
        const pool = t ? t.rats.filter(r => !r._g && r.prop !== 'no_steal' && r.prop !== 'no_move' && r.w <= 1) : [];
        const tri = PP && PP.triples ? pool.find(r => r.col && colCount(p.rats, r.col) === 2) : null;
        const r = tri || pool.slice().sort((a, b) => (RV(b, p) - RV(a, p)) || (a.heat - b.heat))[0]; ratId = r && r.id;
      } else if (choice.type === 'backdoor') { const r = p.rats.filter(x => !x._pouch).slice().sort((a, b) => (a.w - b.w) || (b.heat - a.heat))[0]; ratId = r && r.id; }   // bot fix (18 Dec): Back Door the lightest rat, not the heaviest
      else { const r = p.rats.slice().sort((a, b) => RV(b, p) - RV(a, p))[0]; ratId = r && r.id; }
    }
    return { target, ratId };
}

// ── Look-ahead bot (LOOK=1 all bots, LOOKSEAT=n one seat, or persona 'thinker') ──
// For each card it could play now: copy the game, re-deal what it can't see (rivals'
// hands, deck order, Market Day order), play the card, finish the turn and a full
// round with the ordinary bots, and score where it ends up. Best average wins.
function lookOn(g, p) {
  if (p.persona === 'thinker') return true;
  if (process.env.LOOK) return true;
  return process.env.LOOKSEAT !== undefined && p.seat === +process.env.LOOKSEAT;
}
function shuffleIn(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function determinise(c, meId) {
  const opps = c.players.filter(x => x.id !== meId && x.alive);
  const pool = c.deck.filter(x => !x.rat || true);
  const counts = opps.map(o => o.hand.length);
  const open = opps.map(o => process.env.PANTRY ? o.hand.filter(c => c.card === 'food') : []); if (process.env.PANTRY) opps.forEach(o => { o.hand = o.hand.filter(c => c.card !== 'food'); }); counts.splice(0, counts.length, ...opps.map(o => o.hand.length));
  opps.forEach(o => { pool.push(...o.hand); o.hand = []; });
  shuffleIn(pool);
  opps.forEach((o, i) => { o.hand = [...pool.splice(0, counts[i]), ...open[i]]; });
  c.deck = pool;
  if (c.marketDeck) shuffleIn(c.marketDeck);
}
function evalFor(c, meId) {
  const me = c.players.find(x => x.id === meId);
  if (c.over) return c.winner === meId ? 1000 : -1000;
  if (!me.alive) return -900;
  const T = E.THRESHOLD, w = E.weight(me);
  const opps = E.opponents(c, me);
  const maxOpp = Math.max(0, ...opps.map(o => E.weight(o)));
  const cols = {}; me.rats.forEach(r => { if (r.col) cols[r.col] = (cols[r.col] || 0) + 1; });
  const trip = Object.values(cols).filter(n => n >= 3).length;
  let v = 0;
  if (process.env.CROWNS) {   // spoon games (22 Dec): the clever bot used to ignore spoons and Food altogether
    const N = +process.env.CROWNS, sp = me._badges || 0, os = Math.max(0, ...opps.map(o => o._badges || 0)), risk = me.rats.some(r => r._chilliBy) ? .5 : 1;
    v += 100 * sp + (sp === N - 1 ? 40 : 0) - 45 * os - (os === N - 1 ? 60 : 0);
    v += +(process.env.EVW || 1) * (13 * Math.min(w, T) + 4 * Math.max(0, w - T)) + (w >= T && c.players[c.active] === me ? 75 * risk + (sp === N - 1 ? 300 : 0) : 0);
    if (process.env.MENU) { const m = menuMissing(me).length, hand = new Set(fHand(me).map(E.foodIng)); v += [78, 44, 20, 0, 0][m] + 9 * menuMissing(me).filter(x => hand.has(x)).length + 3 * Math.min(4, foodTotal(me)); if (!m && c.players[c.active] === me) v += 60 + (sp === N - 1 ? 300 : 0); for (const o of opps) if (!menuMissing(o).length) v -= 25 + ((o._badges || 0) === N - 1 ? 200 : 0); }
    else if (c._recipes) { const h = ingHave(me), r = bestRecipe(c, me), d = r ? shortBy(r, h) : 3; v += +(process.env.EVF || 1) * [66, 44, 21, 0, 0, 0][d] + 4 * Math.min(6, foodTotal(me) - (r ? r.length - d : 0)); }
    v += 7 * me.stars - (me.stars <= 2 ? 25 : 0) + 3 * Math.min(me.hand.length - foodTotal(me), 6) + 4 * trip;
    for (const o of opps) { const ow = E.weight(o); v -= 3 * Math.min(ow, T) + (ow >= T ? 30 + ((o._badges || 0) === N - 1 ? 200 : 0) : 0); }
    return v + 25 * (c.players.length - c.players.filter(x => x.alive).length);
  }
  v += 12 * Math.min(w, T) + (w >= T && c.players[c.active] === me ? 400 : 0);
  v += 7 * me.stars - (me.stars <= 1 ? 15 : 0);
  v += 1.5 * Math.min(me.hand.length, 6) + 1.5 * Math.min(foodTotal(me), 4) + 5 * trip;
  v -= 0.8 * E.heatOf(me, ['red', 'blue', 'green', 'yellow', 'purple'].concat(Object.keys(cols)).filter((x, i, a) => a.indexOf(x) === i)) * 0;
  v -= 6 * maxOpp + (maxOpp >= T ? 120 : maxOpp >= T - 1 ? 30 : 0);
  v -= 2 * opps.reduce((s, o) => s + o.stars, 0) / Math.max(1, opps.length);
  v += 25 * (c.players.length - c.players.filter(x => x.alive).length);
  return v;
}
function rollout(g, p, cand, lead) {
  const c = structuredClone(g); c._roll = true; c._evOn = false; c.log = [];
  determinise(c, p.id);
  const cp = c.players.find(x => x.id === p.id);
  if (cand) {
    const ch = { ...cand };
    const cl = c.players.find(x => x.id === (lead && lead.id));
    const tr = resolveTR(c, cp, ch, cl, cp.persona ? PERSONA[cp.persona] : null);
    if (!tr) return null;
    try { apply(c, cp, ch, tr.target, tr.ratId); } catch (e) { return null; }
    if (!c.over && cp.alive) botTurnV5(c, cp);
  }
  if (!c.over) endTurn(c);
  let steps = 0;
  while (!c.over && c.players[c.active].id !== p.id && steps++ < c.players.length + 2) {
    startTurn(c); if (c.over) break;
    if (c.players[c.active].id === p.id) break;
    botTurn(c); if (c.over) break; endTurn(c);
  }
  return evalFor(c, p.id);
}
function botTurnLook(g, p) {
  const K = +(process.env.LOOKN || 8);
  let guard = 0;
  while (!g.over && p.alive && guard++ < 12) {
    const acts = legalActions(g, p).filter(a => !a.disabled);
    const lead = E.opponents(g, p).slice().sort((a, b) => WT(b) - WT(a))[0];
    const seen = new Set(), cands = [null];   // null = stop here and end the turn
    for (const a of acts) {
      if (a.type === 'end') continue;
      const key = a.type + ':' + (a.feed || '') + ':' + (a.card || a.cardId || a.id || '');
      if (seen.has(key)) continue; seen.add(key); cands.push(a);
    }
    if (cands.length === 1) break;
    let best = null, bestV = -Infinity;
    for (const cand of cands) {
      let tot = 0, n = 0;
      for (let k = 0; k < K; k++) { const v = rollout(g, p, cand, lead); if (v === null) { n = 0; break; } tot += v; n++; }
      if (!n) continue;
      const v = tot / n;
      if (v > bestV) { bestV = v; best = cand; }
    }
    if (!best) break;
    const tr = resolveTR(g, p, best, lead, p.persona ? PERSONA[p.persona] : null);
    if (!tr) break;
    apply(g, p, best, tr.target, tr.ratId);
  }
}

function topColours(t, n) {
  const byCol = {};
  for (const r of t.rats) if (r.col) byCol[r.col] = (byCol[r.col]||0) + r.heat;
  return Object.entries(byCol).sort((x,y)=>y[1]-x[1]).slice(0, n).map(e=>e[0]);
}

function threatTo(g, p) {
  let d = 0;
  for (const o of E.opponents(g, p)) {
    if (o.armed && o.armed.age >= 1) {
      // fixed colours now — threat is your heat in exactly those colours
      const cols = o.armed.cols || [];
      d += E.heatOf(p, cols);
    }
  }
  return d;
}

function botChoose(g, p, acts) {
  const opps = E.opponents(g, p);
  const lead = opps.slice().sort((a, b) => WT(b) - WT(a))[0];
  const alphaThreat = opps.find(o => o.rats.some(r => r.kind === 'alpha') && o.rats.length >= 2);
  const rivalClose = (lead && (E.THRESHOLD - E.weight(lead)) <= 2) || !!alphaThreat;
  const gap = E.THRESHOLD - E.weight(p);
  const iLead = !lead || E.weight(p) >= E.weight(lead);
  const threat = threatTo(g, p);
  const has = (type) => acts.find(a => a.type === type && !a.disabled);
  // Special Delivery is only worth playing if we can keep the rat, or there is a
  // weight-0 rat to dump on a rival.
  const okDeliv = () => { const a = has('delivery'); return a && (a.targets.includes(p.id) || g.alley.some(c => c.rat.w === 0)) ? a : null; };

  // 1. fire armed inspection if it hits someone dangerous
  if (has('fire')) return has('fire');
  // 2. defend: heal / board up if under lethal threat
  if (threat >= p.stars) {
    if (has('food_heal')) return has('food_heal');
    if (has('eat_lastresort') && p.stars < (p.maxStars || E.STARS)) return has('eat_lastresort');
    if (has('boardup')) return has('boardup');
  }
  // 2b. top up when wounded even if not facing lethal damage right now —
  // otherwise Food/Last Resort effectively never get played.
  if (p.stars < (p.maxStars || E.STARS) && (threat > 0 || p.stars <= (p.maxStars || E.STARS) - 2)) {
    if (has('food_heal')) return has('food_heal');
    // Last Resort is a real cost (you lose the rat), so only when properly hurt
    if (p.stars <= 2 && has('eat_lastresort')) return has('eat_lastresort');
  }
  // 2c. shield your most valuable rat while it's safe to do so
  if (has('cat') && p.rats.length) return has('cat');
  // 3. strip a rival about to win (prioritise an Alpha holder)
  if (rivalClose) {
    for (const t of ['poach', 'switch', 'chilli', 'hotratato', 'mole', 'sched2', 'sched1', 'territorial']) if (has(t)) return has(t);
  }
  // 4. race if safe and close
  if (gap <= 2 && threat === 0) {
    if (okDeliv()) return okDeliv();
    if (has('breed')) return has('breed');
    if (has('feed')) return has('feed');
    if (has('desperate') && threat === 0 && p.stars >= 3 && E.weight(p) < E.THRESHOLD - 1) return has('desperate');
    if (has('poach')) return has('poach');
  }
  // 5. productive plays first — grow your own kitchen
  if (okDeliv()) return okDeliv();
  if (has('breed')) return has('breed');
  if (has('feed')) return has('feed');
  if (has('desperate') && threat === 0 && p.stars >= 3 && E.weight(p) < E.THRESHOLD - 1) return has('desperate');
  if (has('poach')) return has('poach');
  // 6. grease a genuinely threatening armed rival
  if (has('grease')) return has('grease');
  // 7. arm an inspection ONLY when a rival is worth inspecting (holds >=2 rats) and
  //    not every turn — keeps the board from being wall-to-wall inspectors.
  const worthInspecting = opps.some(o => o.rats.length >= 2);
  if (worthInspecting && Math.random() < (p.persona && PERSONA[p.persona] ? PERSONA[p.persona].arm : 0.5)) {
    if (has('sched2')) return has('sched2');
    if (has('sched1')) return has('sched1');
    if (has('mole')) return has('mole');
  }
  // 8. otherwise do a small build or just end
  if (has('hotratato') && p.rats.length) return has('hotratato');
  if (has('play_ratato')) return has('play_ratato');
  if (has('exterm') && (p.heat >= 3 || (lead && E.weight(lead) > E.weight(p) && lead.rats.length))) return has('exterm');
  if (has('recycle')) return has('recycle');
  if (has('inherit') && lead) return has('inherit');
  if (has('gambit')) return has('gambit');
  if (has('klepto')) return has('klepto');
  if (has('shakedown')) return has('shakedown');
  if (has('rattrap')) return has('rattrap');
  if (has('pelican')) return has('pelican');
  return has('end');
}

// Special Delivery (v4.1): keep the best rat, or dump a weight-0 rat on the
// leader when it matches an inspection we hold and nothing heavy is on offer.
function botDelivery(g, p, act) {
  const self = act.targets.includes(p.id);
  const rivals = act.targets.filter(id => id !== p.id).map(id => g.players.find(x => x.id === id));
  const junk = g.alley.filter(c => c.rat.w === 0);
  const bestW = Math.max(...g.alley.map(c => c.rat.w));
  const myCols = [];
  if (p.armed) myCols.push(...(p.armed.cols || []));
  p.hand.forEach(c => { if (c.card === 'sched1' || c.card === 'sched2') myCols.push(...(c.cols || [])); });
  const match = junk.find(c => myCols.includes(c.rat.col));
  const give = (match && bestW <= 1) ? match : ((bestW === 0 || !self) ? junk[0] : null);
  if (give && rivals.length) {
    const tgt = rivals.sort((x, y) => E.weight(y) - E.weight(x))[0];
    return { target: tgt.id, ratId: give.rat.id };
  }
  if (self) return { target: p.id, ratId: botAlleyPick(g) };
  return { target: null, ratId: null };   // botChoose (okDeliv) never gets here
}
function botAlleyPick(g) {
  const best = g.alley.slice().sort((a, b) => (b.rat.w - a.rat.w) || (a.rat.heat - b.rat.heat))[0];
  return best ? best.rat.id : null;
}
function botTarget(g, p, act) {
  const cands = act.targets.map(id => g.players.find(x => x.id === id)).filter(Boolean);
  if (!cands.length) return null;
  // Shuffle first so ties break at random. Without this the stable sorts below
  // always picked the lowest seat among equals, so bots piled onto the host.
  for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
  if (act.type === 'exterm') {
    // if a rival is ahead and reachable, remove their heaviest rat; else self-cool
    const rivals = cands.filter(x => x.id !== p.id);
    const leader = rivals.slice().sort((a, b) => WT(b) - WT(a))[0];
    if (leader && E.weight(leader) >= E.weight(p) && leader.rats.length) return leader.id;
    return p.id;   // cool own heat
  }
  if (act.type === 'play_ratato' || act.type === 'territorial' || act.type === 'chilli' || act.type === 'pill')
    return cands.sort((a, b) => (WT(b) + 3 * (b._badges || 0)) - (WT(a) + 3 * (a._badges || 0)))[0].id; // hurt the leader (spoons count)
  if (act.type === 'inherit') return cands.sort((a, b) => a.stars - b.stars)[0].id;   // the weakest stall
  const PP = p.persona ? PERSONA[p.persona] : null;
  if (PP && act.type === 'fire' && p.armed) {
    // aim where it hurts most; a finisher prefers a stall it can shut down
    const dmg = o => E.heatOf(o, p.armed.cols || []);
    const sc = o => dmg(o) * 2 + (PP.finish && dmg(o) >= o.stars ? 10 : 0) + (E.weight(o) >= E.THRESHOLD - 2 ? 3 : 0) + 2 * (o._badges || 0);
    return cands.sort((a, b) => sc(b) - sc(a))[0].id;
  }
  if (PP && PP.finish && ['mole', 'fight', 'stink'].includes(act.type)) {
    const low = cands.filter(o => o.stars <= 2);
    if (low.length) return low.sort((a, b) => a.stars - b.stars)[0].id;
  }
  if (act.type === 'rattrap') return cands.sort((a, b) => WT(b) - WT(a))[0].id;
  if (act.type === 'hotratato') {
    // bot fix (18 Dec): never dump a rat that would carry a rival to Rat King weight; dump on the heaviest kitchen it can't crown, else the lightest
    const r = p.rats.slice().sort((a, b) => (b.heat - a.heat) || (a.w - b.w))[0]; const w = r ? r.w : 0;
    const safe = cands.filter(o => E.weight(o) + w < E.THRESHOLD - 1);
    if (safe.length) return safe.sort((a, b) => WT(b) - WT(a))[0].id;
    return null;   // no kitchen it can dump on without handing over the crown: don't dump
  }
  // steal/inspect: prefer close-to-win (weight, plus Golden Spoons already held: bot fix 18 Dec), then biggest hoard
  const thr = o => E.weight(o) + 3 * (o._badges || 0);
  return cands.sort((a, b) => (thr(b) - thr(a)))[0].id;
}

// L5.0: one ability per rat, the words on the card and on the page
const SLIMTEXT = require('./cardtext');
const ratDesc = k => (process.env.TUCK && SLIMTEXT.RATS[k] && SLIMTEXT.plain(SLIMTEXT.RATS[k])) || (E.RATS[k] && E.RATS[k].desc) || '';
const coursesOf = p => { const h = heldBy(p); return allCourses().map(c => h[c] || 0); };
module.exports = { holdCap, ratDesc, coursesOf, cookable, forageText, forageShort, startTurn, legalActions, apply, endTurn, botTurn, resolveDraw };
