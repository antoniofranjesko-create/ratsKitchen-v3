// ── LONG MODE (branch long-mode): this server runs long mode v1 by default ──
// Any of these can still be overridden with an environment variable.
// L3.2 (10 Dec): Food conditions can't be farmed: only Grub (kitchen under 4) and Lookout (only rat) give Food each turn, and both
// switch off as the kitchen grows; Street (all 3 breeds) gives it on arrival, Pouch when a rat goes into its pouch, Scavenger when you lose stars.
// L3.1 (9 Dec): five rats give Food once on each of your turns (Street all 3 breeds, Lookout only rat, Grub kitchen under 4,
// Scavenger 3 stars or fewer, Pouch a rat in its pouch); "go to market" = draw 1 market card + take 1 Food (replaces the
// separate draw and take-Food choices).
// L3.0 (7 Dec): Food comes from rats (a Food condition on 8 rat types; Grub and Lookout once per turn; Sewer counts as every
// breed for them) and one All You Can Eat Market Day; Market Day is a 6-sided die roll; triple bonuses Rex: can't be stolen or
// nerfed, Hairless: draw choice looks at 3 keeps 2, Dumbo: 1 Food heals 1 star; the top-up and the triple's 1 Food are gone.
// L2.9 (7 Dec): the Food update — no starting Food (7 market cards), top up to 1 Food when you start a turn with none,
// Food no longer heals, Mega Fat must be fed 1 Food on your turn or it goes back into the rat deck, Food has a breed
// and can bait a Rat Trap, one Giant Rat (weight 4, pay 1 Food when it arrives), Last Resort x7.
// L4.8 (22 Dec): THE SIMPLE TURN is the standard game: draw 1 card; take 1 Food or 1 rat; then play cards. First to 4 spoons; a crown spoon
// costs your heaviest rat; the 2 face-up Food can be swapped for 2 new ones; 7 stars, 8 at 5-6 players. The turn before it: branch checkpoint-L4.7-choice-turn.
// L5.0 (24 Dec): THE SLIM GAME is the standard. One market deck: any card can be played for its action or fed to a rat as the course printed on it
// (Starter, Main, Dessert). A rat comes in hungry and counts for Rat King only once it is fed. Draw 1 card; then 1 more card or 1 rat; then play and feed.
// Start your turn with all three courses on your rats, or on fed weight 4+, for a Golden Spoon; first to 4. An inspection also takes 1 rat away.
// 105 cards, 12 kinds of market card, 11 kinds of rat, one ability each. Recipe mode before it: L48_DEFAULTS (RK_PRESET=L4.8, or the lobby tick box), branch checkpoint-L4.8-recipe.
const LONG_DEFAULTS = {
  V5: '1', V5TURN: 'side', IMM: '2', FOODINC: 'NONE', NOFOODCARDS: '1', THRESH: '4', SNAP1: '1', CHILLIFIRST: '1', FIGHTLOSE: '1', FOODCARD: '1', FOODSTART: '0',
  HANDMK: '5', FOODOPT: '1', PLAYCAP: '2', SHEET: '1', NERFS: '1', FIGHT: '1', FIGHTCH: '1', FIGHTN: '2', CUT: 'exterm,gambit', BLOCKSWAP: '1', CATFAT: '1',
  TARGETTIMING: '1', NOBOILER: '1', BACKDOOR: '1', NOHANDLIMIT: '1', MD2: '1', DEEPCLEAN: '2', TAGN: '0', HEALCOST: '1', TURN2: '1', T2DRAW: '1', MKNOCARD: '1',
  CROWNPAY: '1', ROWSWEEP: '', STARSBYP: '7,7,8,8', KROUND: '', ANYCARDS: '1', MDDRAWN: '1', OWNONCE: '', SCAVFREE: '1', CROWNS: '4', RECIPES: '1', RECIPEN: '5',
  INGN: '3', RBOT: '1', KCAP: '5', KSET: '',
  DECKADJ: 'cat:6,boardup:5,wok:6,lastresort:5,delivery:8,hotratato:7,poach:6,chilli:6,territorial:4,klepto:4,sched1:6,grease:0,mole:0,muzzle:0,pill:0,inherit:0,fight:0,deepclean:0,sched2:0,backdoor:0',
  STINKN: '0', MDCUT: 'day_off,stink,pest,roulette,pied_piper', MEGAFAT: '', WDSNAPN: '3', WDMOLEN: '0', MOLERATS: '1', PILL: 'perm', PILLN: '3', PILLW: '1', KFULL: '1',
  RTRAP: '3', LOOKOUT: '2', POUCH: '1', BREEDCOST: '2', MEGAHUNGER: 'choose', FOODTYPES: '1', TRAPFOOD: '', GIANT: '1', NOFOODHEAL: '1', FORAGE: '1',
  FORAGEMAP: 'plain:mix:1:r,grub:light:1:r,ratato:always:1', FORAGEANY: '1', TRAPPAY: '1', MARKETFOOD: '1', SEWERWILD: '1', MDFOOD: '0', MDDIE: '1', TRIB: '', TRIBA3: '1',
  MENU: '1', MENUPAY: 'food', ONEPER: '1', SENTEAT: '1', TUCK: '1', FOODMIX: '0,0,0', FOODROW: '0', COURSEBY: 'kind', TAKEN: '1', DISN: '0', HOTRN: '0', WOKALL: '1',
  RATADJ: 'toll:0,spice:0,sewer:0,feral:0,alpha:0,scav:0,hog:4,runner:4,grub:4,plain:4,fat:7,lookout:3,breeder:3,pouch:2,giant:1', FEEDN: '2', FEDCOUNT: '1',
  INSPTAKE: 'rival', INSPSNAP: '1' };
const L48_DEFAULTS = { V5: '1', V5TURN: 'side', IMM: '2', FOODINC: 'NONE', NOFOODCARDS: '1', THRESH: '5', SNAP1: '1', CHILLIFIRST: '1', FIGHTLOSE: '1',
  FOODCARD: '1', FOODSTART: '0', HANDMK: '7', FOODOPT: '1', PLAYCAP: '2', SHEET: '1', NERFS: '1', FIGHT: '1', FIGHTCH: '1', FIGHTN: '2', CUT: 'exterm,gambit', BLOCKSWAP: '1', CATFAT: '1', TARGETTIMING: '1', NOBOILER: '1', BACKDOOR: '1', NOHANDLIMIT: '1', MD2: '1', DEEPCLEAN: '2', TAGN: '0', HEALCOST: '1', TURN2: '1', T2DRAW: '1', MKNOCARD: '1', CROWNPAY: '1', ROWSWEEP: '1', STARSBYP: '7,7,8,8', KROUND: '', ANYCARDS: '1', MDDRAWN: '1', OWNONCE: '1', SCAVFREE: '1', CROWNS: '4', RECIPES: '1', RECIPEN: '5', INGN: '5', CATS: '1', RECPAIRS: '1', FOODPILEN: '7', RBOT: '1', KCAP: '5', KSET: '1', DECKADJ: 'cat:5,boardup:5,backdoor:5,lastresort:4,grease:3,wok:5,hotratato:6,delivery:8,mole:0,sched1:3,sched2:3', STINKN: '0', MDCUT: 'day_off,stink,pest,roulette', MEGAFAT: '', WDSNAPN: '3', WDMOLEN: '1', MOLERATS: '1', PILL: 'perm', PILLN: '3', PILLW: '1', KFULL: '1', RTRAP: '3', LOOKOUT: '2', POUCH: '1', BREEDCOST: '2',
  MEGAHUNGER: 'choose', FOODTYPES: '1', TRAPFOOD: '', GIANT: '1', NOFOODHEAL: '1',
  FORAGE: '1', FORAGEMAP: 'plain:mix:1:r,lookout:empty:1:r,grub:light:1:r,scav:low:1:r,pouch:pouchfull:1:r,runner:triple:1:r,fat:four:1:r,ratato:always:1', FORAGEANY: '1', TRAPPAY: '1', MARKETFOOD: '1', SEWERWILD: '1',
  MDFOOD: '1', MDDIE: '1', TRIB: 'red:c,blue:a,green:b', TRIBA3: '1' };
// Restore point: the L2.8 rules from before the Food update. Set RK_PRESET=L2.8 (e.g. on Render) to play them again;
// the code as it was is commit 6febb52 on long-mode.
const L28_DEFAULTS = { V5: '1', V5TURN: 'side', IMM: '2', FOODINC: 'NONE', NOFOODCARDS: '1', THRESH: '9',
  KIND3: '1', FOODCARD: '1', FOODSTART: '2', FOODOPT: '1', PLAYCAP: '2', SHEET: '1', NERFS: '1', FIGHT: '1', FIGHTCH: '1', FIGHTN: '2', CUT: 'exterm,gambit', BLOCKSWAP: '1', CATFAT: '1', TARGETTIMING: '1', NOBOILER: '1', BACKDOOR: '1', NOHANDLIMIT: '1', MD2: '1', DEEPCLEAN: '2', TAGN: '2', HEALCOST: '1', STARSBYP: '5,5,5,5', KROUND: '1', KCAP: '6', KSET: '1', DECKADJ: 'cat:5,boardup:5,backdoor:5,lastresort:5,grease:5,wok:5,hotratato:6,delivery:8', MEGAFAT: '3', KFULL: '1', RTRAP: '3', LOOKOUT: '2', POUCH: '1', BREEDCOST: '2' };
const RK_DEFAULTS = process.env.RK_PRESET === 'L2.8' ? L28_DEFAULTS : process.env.RK_PRESET === 'L4.8' ? L48_DEFAULTS : LONG_DEFAULTS;
for (const [k, v] of Object.entries(RK_DEFAULTS)) if (process.env[k] === undefined) process.env[k] = v;
// RAT'S KITCHEN v3 — SERVER
'use strict';
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const E = require('./game/engine');
const A = require('./game/actions');
const EV = require('./game/events');
const SLIMTEXT = require('./game/cardtext');

const app = express();
try { app.use(require('compression')()); } catch (e) { /* optional */ }
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(process.cwd(), 'public')));

// TRIAL TABLES (19 Dec): a host can switch on trial rules for their own table. Rules live in process.env, so the
// table's rules are swapped in around every engine call for that table (Node runs one handler at a time).
const TRIALS = {
  // the older Recipe mode at this table (a key missing from it is taken out of the rules, not set to an empty value)
  recipe: Object.fromEntries([...new Set([...Object.keys(LONG_DEFAULTS), ...Object.keys(L48_DEFAULTS)])].filter(k => LONG_DEFAULTS[k] !== L48_DEFAULTS[k]).map(k => [k, L48_DEFAULTS[k] === undefined ? null : L48_DEFAULTS[k]])),
};
let RULES_ON = false;
function withRules(room, fn) {
  if (RULES_ON || !room || !room.trial) return fn();
  const o = {}; for (const k of Object.keys(TRIALS)) if (room.trial[k]) Object.assign(o, TRIALS[k]);
  const keys = Object.keys(o); if (!keys.length) return fn();
  const old = {}; for (const k of keys) { old[k] = process.env[k]; if (o[k] == null) delete process.env[k]; else process.env[k] = o[k]; }
  RULES_ON = true;
  try { return fn(); } finally { for (const k of keys) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } RULES_ON = false; }
}
const rooms = {}; // code -> {players:[{id,name,bot,socket,token,connected}], game, started, stepMode, botTimer}

// Pause between bot turns when bots auto-advance, so humans can follow the log.
const BOT_DELAY_MS = process.env.BOT_DELAY_MS ? +process.env.BOT_DELAY_MS : 900;
// How long an empty lobby seat is kept for someone to reconnect before it's dropped.
const LOBBY_GRACE_MS = 30000;

// Lobby view, personalised: each socket is told its OWN id as "you".
function lobbyPlayers(room) {
  return room.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, connected: p.bot || !!p.connected }));
}
function emitRoom(room) {
  for (const pl of room.players) {
    if (pl.socket) pl.socket.emit('room', { code: room.code, you: pl.id, trial: room.trial || {}, host: room.players[0] && room.players[0].id, stepMode: !!room.stepMode, playCap: room.playCap || +(process.env.PLAYCAP || 2), players: lobbyPlayers(room) });
  }
}

function setCap(room) {
  const n = room.playCap || +(process.env.PLAYCAP || 2);
  room.game.playCap = n;
  for (const p of room.game.players) p._playCap = n;
}
function code() { return Math.random().toString(36).slice(2, 6).toUpperCase(); }

// project the game state for one viewer (their hand private, others' counts only)
function project(g, viewerId, room) {
  const seat = id => room && room.players.find(x => x.id === id);
  return {
    over: g.over, winner: g.winner, active: g.players[g.active] && g.players[g.active].id,
    turn: g.turn, threshold: E.THRESHOLD, trial: (room && room.trial) || {}, rows: !!process.env.ROWS, kcap: +(process.env.KCAP || 6), maxStars: E.STARS, longMode: !!process.env.V5, kround: !!process.env.KROUND, mdDrawn: !!process.env.MDDRAWN, ownOnce: !!process.env.OWNONCE, kcap: +(process.env.KCAP || 0), kset: !!process.env.KSET, healOff: +(process.env.HEALCOST || 3) > 50, v5turn: process.env.V5TURN || '', foodCards: !!process.env.FOODCARD, menu: process.env.MENU ? { courses: Array.from({ length: +process.env.INGN }, (_, i) => E.INGREDIENTS[i]), feeds: +(process.env.FEEDN || 1), take: !!process.env.INSPTAKE, fedCount: !!process.env.FEDCOUNT, text: SLIMTEXT.CARDS, look: SLIMTEXT.COURSES } : null, rules: { noHeal: !!process.env.NOFOODHEAL, megaHunger: process.env.MEGAHUNGER === 'choose', trapFood: !!process.env.TRAPFOOD, trapPay: !!process.env.TRAPPAY, giant: !!process.env.GIANT, foodFloor: +(process.env.FOODFLOOR || 0), forage: !!process.env.FORAGE, market: !!process.env.MARKETFOOD, noCard: !!process.env.MKNOCARD, sweep: !!process.env.ROWSWEEP, oneDish: !!process.env.ONEDISH, pantry: !!process.env.PANTRY, belt: +(process.env.BELT || 0), ratEat: process.env.RATEAT || '', crownPay: !!process.env.CROWNPAY, simple: !!process.env.TURN2, die: !!process.env.MDDIE, trib: Object.fromEntries((process.env.TRIB || '').split(',').filter(Boolean).map(x => x.split(':'))), triba3: !!process.env.TRIBA3, kind3: !!process.env.KIND3, mdFoodN: +(process.env.MDFOODN || 1) }, playCap: g.playCap || 2, closedCards: (g.closed || []).length, anyElim: g._firstElimTurn != null, log: g.log.slice(-40),
    lastPlayed: g.lastPlayed || null,
    spoonsToWin: +(process.env.CROWNS || 0) || null,
    recipes: g._recipes ? g._recipes.map(r => r.map(i => E.INGREDIENTS[i])) : null,
    foodRow: g._frow ? g._frow.map(f => E.INGREDIENTS[f.ing]) : null, foodQueue: process.env.QUEUE ? E.beltN(g) : 0,
    foodOn: g._frow ? g._frow.map(f => (f.on || []).map(c => c.card === 'food' ? E.INGREDIENTS[c.ing] : c.rat || c.ratcard ? 'Hot Ratato' : (E.CARDS[c.card] || {}).name || c.card)) : null,
    events: EV.forViewer((g._ev || []).slice(-40), viewerId),
    speed: (room && room.speed) || 0.5,
    roulette: room && room.rr ? { waiting: [...room.rr.need], until: room.rr.until } : null,
    evSeq: g._evSeq || 0,
    awaitingStep: (() => {
      // a step is available when the game isn't over, it's a bot's turn coming up,
      // and no human currently needs to act
      if (g.over || !room || !room.stepMode) return false;   // bots auto-advance unless step mode is on
      const active = g.players[g.active];
      return active && active.bot;
    })(),
    stepMode: !!(room && room.stepMode),
    binsRats: g.bins.filter(b => b.rat).length + (process.env.V5 ? (g.alley || []).length : 0),   // long mode: the hidden top rat counts as part of the rat deck
    // THE ALLEY — 3 face-up rats
    alley: (process.env.V5 ? [] : (g.alley||[])).map(c => ({ id:c.rat.id, kind:c.rat.kind, name:c.rat.name,
      w:c.rat.w, heat:c.rat.heat, col:c.rat.col, prop:c.rat.prop,
      desc:(E.RATS[c.rat.kind]&&E.RATS[c.rat.kind].desc)||'' })),
    deckLeft: g.deck.length,
    // Market Day: the event flipped for the current round (null before any flip).
    market: g.market ? { event: g.market.event, name: g.market.name, desc: g.market.desc } : null,
    round: g._round || 0,
    lastDiscards: (g.discard||[]).slice(-3).map(b => ({ id: b.id, card: b.card, name: (E.CARDS[b.card]&&E.CARDS[b.card].name)||b.card })),
    players: g.players.map(p => ({
      id: p.id, name: p.name, bot: p.bot, alive: p.alive,
      connected: p.bot || !!(seat(p.id) && seat(p.id).connected),
      stars: p.stars, maxStars: p.maxStars || E.STARS, food: p.food || 0, weight: E.weight(p), heat: E.heat(p), count: p.rats.length, traps: (p.traps || []).length, trapBaits: (p.traps || []).map(t => t.bait ? (t.bait.col || 'any') : null),
      peek: (p.id === viewerId && p._peek) ? p._peek : null,
      // rats are public (zones are public) — show kind + colour, no ids to others
      rats: p.rats.map(r => ({ id: r.id, kind: r.kind, name: r.name, w: r.w, heat: r.heat, col: r.col, cols: r.cols||null, prop: r.prop || r._muzzled || null, teeth: r.teeth || 0, muzzled: !!r._muzzled, pilled: r._pillFrom != null ? r._pillFrom : null, diseased: !!r._dis, stink: !!r._stink, tagged: !!r._tag, desc: A.ratDesc(r.kind), shielded: !!r._catShield, chilli: !!r._chilliBy, guarded: !!r._g, fed: !!(p._megaFed || {})[r.id], food: A.forageText(r.kind), menu: process.env.MENU ? (r._menu || []).map(i => E.INGREDIENTS[i]) : null, cap: process.env.MENU ? A.holdCap(r) : 0, hungry: process.env.MEGAHUNGER === 'choose' && r.kind === 'megafat' && !(p._megaFed || {})[r.id] && g.players[g.active] === p, pouch: r._pouch ? { name: r._pouch.name, kind: r._pouch.kind, w: r._pouch.w, heat: r._pouch.heat, col: r._pouch.col, menu: (r._pouch._menu || []).map(i => E.INGREDIENTS[i]) } : null })),
      armed: p.armed ? { cap: p.armed.cap, ready: p.armed.age >= 1, cols: (p.id === viewerId || process.env.TUCK ? (p.armed.cols||null) : null) } : null,
      boardup: p.boardup, territorial: p.territorial,
      // Layer 3: cards sitting ON this kitchen, with who played them (for the layered display)
      kitchenCards: (() => {
        const out = [];
        const nameOf = id => { const q = g.players.find(x => x.id === id); return q ? q.name : '?'; };
        if (p._inheritBy) out.push({ key: 'inherit', name: 'Inheritance', by: nameOf(p._inheritBy), cls: 'engine' });
        if (process.env.KROUND && g._roundHit && g._roundHit[p.id]) out.push({ key: 'hit', name: '🎯 Attacked this round', by: 'safe till next round', cls: 'attack' });
        if (p._rattrap) out.push({ key: 'rattrap', name: 'Rat Trap', by: nameOf(p._rattrap), cls: 'engine' });
        if (p._pelicanBy) out.push({ key: 'pelican', name: 'Pelican Delivery', by: nameOf(p._pelicanBy), cls: 'engine' });
        if (p._terrBy) out.push({ key: 'territorial', name: 'Territorial', by: nameOf(p._terrBy), cls: 'control' });
        if (p.boardup > 0) out.push({ key: 'boardup', name: 'Board Up', by: p.name, cls: 'defence' });
        return out;
      })(),
      spoons: p._badges || 0, dishes: p._dishes || 0, courses: process.env.MENU ? A.coursesOf(p) : null, feedsLeft: process.env.MENU ? Math.max(0, +(process.env.FEEDN || 1) - (p._menuFeeds || 0)) : 0,
      // ROWS trial: Food lies face up in front of its owner, and dishes in progress are public
      pantry: process.env.ROWS || process.env.PANTRY ? p.hand.filter(c => c.card === 'food' && !c.dish).map(c => E.INGREDIENTS[c.ing]) : null,
      pantryIds: process.env.PANTRY ? p.hand.filter(c => c.card === 'food' && !c.dish).map(c => c.id) : null,
      dish: process.env.ONEDISH && p._claim ? { recipe: p._claim.map(i => E.INGREDIENTS[i]), on: p.hand.filter(c => c.dish).map(c => E.INGREDIENTS[c.ing]) } : null,
      dishRows: process.env.ROWS ? (p._rows || []).map(r => r.map(i => E.INGREDIENTS[i])) : null,
      handCount: process.env.ROWS || process.env.PANTRY ? p.hand.filter(c => c.card !== 'food').length : p.hand.length,
      hand: p.id === viewerId ? p.hand.filter(c => !((process.env.ROWS || process.env.PANTRY) && c.card === 'food')).map(c => {
        if (c.ratcard) return { id: c.id, card: 'ratato_rat', name: c.ratcard.name, cls: 'attack', desc: (E.RATS.ratato&&E.RATS.ratato.desc)||'', isRat: true, col: c.ratcard.col, w: c.ratcard.w, heat: c.ratcard.heat };
        const d = E.CARDS[c.card]||{}; return { id: c.id, card: c.card, name: (c.card === 'food' && c.ing != null) ? 'Food: ' + E.INGREDIENTS[c.ing] : (d.name||c.card), sub: d.sub||null, cls: d.cls||'drawn', desc: d.desc||'', cols: c.cols || (c.card === 'food' && c.col ? [c.col] : null), course: process.env.MENU && E.foodIng(c) !== undefined ? E.foodIng(c) : null };
      }) : null,
    })),
    you: viewerId,
    youActed: (() => {
      const me = g.players.find(x => x.id === viewerId);
      if (!me) return null;
      return { attack: !!me._actedAttack, build: !!me._actedBuild, playedRat: !!me._playedRat, ownDone: !!me._ownDone, stars: me.stars, hasArmed: !!me.armed,
        // long mode: what this turn's one choice has used so far
        v5: me._v5 ? { att: !!me._v5.att, def: !!me._v5.def, nb: !!me._v5.nb, total: me._v5.total || 0, drew: !!me._v5.drew } : null };
    })(),
    justDrew: (g.players[g.active] && g.players[g.active].id === viewerId) ? (g.justDrew || []) : [],
    yourActions: (() => {
      const p = g.players.find(x => x.id === viewerId);
      if (!p || !p.alive || g.over) return [];
      if (g.players[g.active].id !== viewerId) return [];
      if ((room && room.rr) || !p._v5) return [];   // turn not started yet (e.g. waiting on Russian Roulette picks)
      return A.legalActions(g, p).map(a => ({
        type: a.type, id: a.id, label: a.label, disabled: !!a.disabled,   // hint-only entries (e.g. inspection not ready) render as text, not buttons
        needsTarget: !!a.needsTarget, needsRat: !!a.needsRat, needsColour: a.needsColour || 0,
        needsAlleyRat: !!a.needsAlleyRat && !process.env.V5,   // long mode: no visible alley, the rat comes off the face-down rat deck   // v4.1 fix: was never sent, so players could not choose an alley rat
        targets: a.targets || [],
        // the details the page needs to offer and send each choice (were dropped: Cook, Feed, market Food, Lookout, Pouch, keep-2 and bait-with-Food could silently do nothing)
        food: a.food, recipe: a.recipe, row: a.row, ratId: a.ratId, feed: a.feed, deck: a.deck, col: a.col, mamaId: a.mamaId, card: a.card, pickOneCol: a.pickOneCol, ing: a.ing, pick: a.pick,
      }));
    })(),
  };
}

function broadcast(room) { return withRules(room, () => broadcast0(room)); }
function broadcast0(room) {
  if (room.game) EV.mark(room.game, { k: 'sync' });
  for (const pl of room.players) {
    if (pl.socket) pl.socket.emit('state', project(room.game, pl.id, room));
  }
}

// advance any bot turns until it's a human's turn or game over
// Advance the game to the next actor. If it's a HUMAN, start their turn and wait.
// If it's a BOT, start+play+end its turn, then STOP and wait for the human to step.
// Russian Roulette asks every person which card to put in before it resolves.
// The Market Day pile is face-down to players, but the server can see that the next
// flip is Russian Roulette and collects the picks first (bots and late players: random).
const ROULETTE_WAIT_MS = 30000;
// Online bots get a personality each game (builder, bully, turtle, schemer), dealt
// so a table doesn't get two of the same until all four are used. Hidden from players.
function assignPersonas(g) {
  if (process.env.PERSONAS === '0') return;
  const ks = ['builder', 'bully', 'turtle', 'schemer'].sort(() => Math.random() - 0.5);
  g.players.filter(p => p.bot).forEach((p, i) => { p.persona = ks[i % ks.length]; });
  // a clever bot thinks a round ahead (look-ahead); its persona is only used inside its rollouts
  g.players.forEach(p => { const rp = (g._room || []).find(x => x.id === p.id); if (rp && rp.hard) p.persona = 'thinker'; });
}
function rouletteGate(room) {
  const g = room.game;
  if (room.rr) return true;                                   // still waiting
  if ((g._roundCounter || 0) > 0 || !g.marketDeck || !g.marketDeck.length) return false;
  const next = g.marketDeck[g.marketDeck.length - 1];
  if (!next || next.event !== 'roulette' || g._rrAsked === g._round) return false;
  const need = g.players.filter(p => p.alive && !p.bot && p.hand.length && room.players.some(rp => rp.id === p.id && rp.connected));
  g._rrAsked = g._round;
  if (!need.length) return false;
  room.rr = { need: new Set(need.map(p => p.id)), until: Date.now() + ROULETTE_WAIT_MS };
  room.rr.timer = setTimeout(() => { if (room.rr) { room.rr = null; advance(room); } }, ROULETTE_WAIT_MS);
  broadcast(room);
  return true;
}
function advance(room) { return withRules(room, () => advance0(room)); }
function advance0(room) {
  const g = room.game; if (!g) return;
  clearTimeout(room.botTimer); room.botTimer = null;
  let guard = 0;
  while (!g.over && guard++ < 5000) {
    const actor = g.players[g.active];
    if (rouletteGate(room)) return;
    A.startTurn(g);
    if (g.over) break;
    if (!actor.bot) { broadcast(room); return; }   // human's turn — wait for input
    // bot: play its whole turn
    A.botTurn(g);
    A.endTurn(g);
    if (g.over) break;
    // CRITICAL: endTurn advanced the active player. If the next actor is a human,
    // their turn must be STARTED here (draw, reset acted-flags, age armed inspections)
    // before we hand control back — otherwise they get no draw, stale flags, and
    // their armed inspection never becomes ready to fire.
    if (!g.players[g.active].bot) {
      if (rouletteGate(room)) return;
      A.startTurn(g);
      broadcast(room);
      return;
    }
    broadcast(room);
    // next actor is another bot: wait for "Next player" in step mode,
    // otherwise play it after a short pause so humans can follow along
    scheduleBot(room);
    return;
  }
  if (!g.over && guard >= 5000) E.logAdd(g, 'Turn limit reached — please report.');
  broadcast(room);
}
// The table client animates every move and says when it has caught up ('idle').
// A bot waits for every connected player to catch up (at least BOT_DELAY_MS, at most
// BOT_MAX_WAIT_MS), so a bot never plays faster than people can watch.
const BOT_MAX_WAIT_MS = 9000;
function scheduleBot(room) {
  const g = room.game;
  clearTimeout(room.botTimer); room.botTimer = null;
  if (!g || g.over || room.stepMode) return;
  const t0 = Date.now(), seq = g._evSeq || 0;
  const tick = () => {
    if (room.game !== g || g.over || room.stepMode) return;
    const waited = Date.now() - t0;
    const watching = room.players.filter(p => !p.bot && p.connected && p.socket && p.animated);
    const caughtUp = watching.every(p => (p.idleSeq || 0) >= seq);
    const sp = room.speed || 0.5;
    if (waited >= BOT_MAX_WAIT_MS / Math.min(1, sp) || (waited >= BOT_DELAY_MS / sp && caughtUp)) { advance(room); return; }
    room.botTimer = setTimeout(tick, 150);
  };
  room.botTimer = setTimeout(tick, Math.min(BOT_DELAY_MS, 400));
}
// Hand control onward after a human ends their turn (or the game starts).
function runBots(room) {
  const g = room.game; if (!g || g.over) return;
  if (g.players[g.active].bot) {
    if (room.stepMode) { broadcast(room); return; }   // wait for "Next player"
    broadcast(room); scheduleBot(room); return;      // short pause, then the bot plays
  }
  advance(room);                                     // a human is next: start their turn
}

io.on('connection', (socket) => {
  let myRoom = null, myId = null;
  { const on0 = socket.on.bind(socket); socket.on = (ev, h) => on0(ev, (...a) => withRules(rooms[myRoom], () => h(...a))); }   // every handler runs under its table's rules

  // Re-attach this socket to an existing seat (refresh, phone sleep, network drop).
  function attach(room, pl) {
    clearTimeout(pl.graceTimer); pl.graceTimer = null;
    pl.socket = socket; pl.connected = true;
    myId = pl.id; myRoom = room.code;
    socket.join(room.code);
    emitRoom(room);
    if (room.started && room.game) {
      socket.emit('begin', {});
      broadcast(room);
    }
  }

  socket.on('create', ({ name, token }) => {
    const c = code();
    myId = E.rid();
    rooms[c] = { code: c, players: [{ id: myId, name: name || 'Host', bot: false, socket, token: token || null, connected: true }],
                 game: null, started: false, stepMode: false, botTimer: null };
    myRoom = c;
    socket.join(c);
    emitRoom(rooms[c]);
  });

  socket.on('join', ({ code: c, name, token }) => {
    const room = rooms[c];
    if (!room) { socket.emit('err', 'No such table.'); return; }
    // same browser coming back? give it its seat again
    const mine = token && room.players.find(p => !p.bot && p.token === token);
    if (mine) { attach(room, mine); return; }
    if (room.started) { socket.emit('err', 'That game has already started.'); return; }
    if (room.players.length >= 6) { socket.emit('err', 'That table is full.'); return; }
    myId = E.rid(); myRoom = c;
    room.players.push({ id: myId, name: name || 'Player', bot: false, socket, token: token || null, connected: true });
    socket.join(c);
    emitRoom(room);
  });

  socket.on('rejoin', ({ code: c, token }) => {
    const room = rooms[c];
    const mine = room && token && room.players.find(p => !p.bot && p.token === token);
    if (!mine) { socket.emit('rejoinFail', {}); return; }
    attach(room, mine);
  });

  // Turn a human seat into a bot seat so the game can go on without them.
  function seatToBot(room, pl) {
    clearTimeout(pl.graceTimer); pl.graceTimer = null;
    pl.bot = true; pl.token = null; pl.socket = null; pl.connected = false;
    const g = room.game;
    if (!g) { emitRoom(room); return; }
    const gp = g.players.find(p => p.id === pl.id);
    if (gp) gp.bot = true;
    E.logAdd(g, `${pl.name} has left — a bot takes over their stall.`);
    emitRoom(room);
    if (!g.over && gp && g.players[g.active] === gp && gp.alive) {
      A.botTurn(g);                 // their turn had already started: let the bot finish it
      A.endTurn(g);
      runBots(room);
    } else {
      broadcast(room);
    }
  }

  // Hand a seat whose player has dropped out to a bot, so the game can go on.
  socket.on('botify', ({ playerId }) => {
    const room = rooms[myRoom]; if (!room) return;
    const me = room.players.find(p => p.id === myId);
    if (!me || me.bot || !me.connected) return;
    const pl = room.players.find(p => p.id === playerId);
    if (!pl || pl.bot || pl.connected) return;        // only seats that have gone offline
    seatToBot(room, pl);
  });

  // Quit the table for good: the seat is given up, so this browser is free to
  // open or join another table. In the lobby the seat is removed; mid-game a bot
  // takes it over. A table with no human seats left is closed.
  socket.on('leave', () => {
    const room = rooms[myRoom];
    const pl = room && room.players.find(p => p.id === myId);
    if (room) socket.leave(room.code);
    myRoom = null; myId = null;
    socket.emit('left', {});
    if (!pl) return;
    clearTimeout(pl.graceTimer); pl.graceTimer = null;
    pl.socket = null; pl.connected = false; pl.token = null;
    if (!room.players.some(p => p !== pl && !p.bot)) {
      clearTimeout(room.botTimer); room.botTimer = null;
      delete rooms[room.code];
      return;
    }
    if (!room.started) {
      room.players = room.players.filter(p => p !== pl);
      emitRoom(room);
      return;
    }
    seatToBot(room, pl);
  });

  socket.on('setTrial', ({ key, on } = {}) => {   // host only, before the game starts
    const room = rooms[myRoom]; if (!room || room.game && !room.game.over || !TRIALS[key]) return;
    if (room.players[0] && room.players[0].id !== myId) return;
    room.trial = Object.assign({}, room.trial, { [key]: !!on });
    emitRoom(room);
  });

  socket.on('setStep', ({ on }) => {
    const room = rooms[myRoom]; if (!room) return;
    room.stepMode = !!on;
    emitRoom(room);
    if (room.game && !room.game.over) {
      if (room.stepMode) { clearTimeout(room.botTimer); room.botTimer = null; broadcast(room); }
      else runBots(room);
    }
  });

  socket.on('addBot', (lvl) => {
    const room = rooms[myRoom]; if (!room || room.started) return;
    if (room.players.length >= 6) return;
    const hard = lvl === 'hard';
    room.players.push({ id: E.rid(), name: (hard ? 'Clever bot ' : 'Bot ') + room.players.length, bot: true, hard, socket: null });
    io.to(myRoom).emit('room', { code: myRoom, players: room.players.map(p => ({ id: p.id, name: p.name, bot: p.bot })) });
  });

  socket.on('start', () => {
    const room = rooms[myRoom]; if (!room || room.started) return;
    if (room.players.length < 2) { socket.emit('err', 'Need at least 2 players.'); return; }
    room.started = true;
    clearTimeout(room.botTimer); room.botTimer = null;
    room.game = E.newGame(room.players.map(p => ({ id: p.id, name: p.name, bot: p.bot }))); room.game._room = room.players.map(p => ({ id: p.id, hard: !!p.hard })); assignPersonas(room.game);
    room.game._evOn = true; EV.mark(room.game);
    setCap(room);
    io.to(myRoom).emit('begin', {});
    runBots(room);
  });

  // long mode: cards per turn is a table setting (1-3), chosen in the lobby
  socket.on('setCap', ({ n } = {}) => {
    const room = rooms[myRoom]; if (!room || room.started) return;
    n = +n; if (![1, 2, 3].includes(n)) return;
    room.playCap = n; emitRoom(room);
  });

  socket.on('restart', () => {
    const room = rooms[myRoom]; if (!room) return;
    // rebuild a fresh game with the same seated players
    clearTimeout(room.botTimer); room.botTimer = null;
    room.game = E.newGame(room.players.map(p => ({ id: p.id, name: p.name, bot: p.bot }))); room.game._room = room.players.map(p => ({ id: p.id, hard: !!p.hard })); assignPersonas(room.game);
    room.game._evOn = true; EV.mark(room.game);
    setCap(room);
    io.to(myRoom).emit('begin', {});
    runBots(room);
  });

  socket.on('peekGambit', ({ id }) => {
    const room = rooms[myRoom]; if (!room || !room.game || room.game.over) return;
    const g = room.game;
    if (g.players[g.active].id !== myId) return;
    // reveal (don't remove) the top 3 cards for the picker. When-Drawn cards
    // are shown but flagged unkeepable — they fire the moment they're drawn, so
    // they can never be taken into hand.
    const isWD = k => k === 'wd_snap' || k === 'wd_snap2' || k === 'wd_mole';
    const top = g.deck.slice(-3).reverse().map(c => {
      if (c.rat) return { id: c.rat.id, isRat:true, name: c.rat.name, col: c.rat.col, w:c.rat.w, heat:c.rat.heat };
      const d = E.CARDS[c.card]||{};
      return { id: c.id, card:c.card, name: d.name||c.card, sub:d.sub||null, cls:d.cls||'drawn', desc:d.desc||'', unkeepable: isWD(c.card) };
    });
    socket.emit('gambitPeek', { cardId: id, options: top });
  });

  socket.on('act', ({ type, id, target, ratId, theirRatId, cols, named, pickId, keepId, deck, col, food, recipe, row, pay, foodId, ing, pick, cardId, takeId }) => {
    const room = rooms[myRoom]; if (!room || !room.game || room.game.over) { if (process.env.RKDEBUG) console.log('NOROOM', type); return; }
    const g = room.game;
    if (g.players[g.active].id !== myId) { if (process.env.RKDEBUG) console.log('NOTTURN', type, g.players[g.active].name); return; }
    const p = g.players[g.active];
    const acts = A.legalActions(g, p);
    if (process.env.RKDEBUG) console.log('ACT', Date.now() % 1000000, type, id || '', target || '', food != null ? 'food=' + food : '', recipe != null ? 'recipe=' + recipe : '');
    const act = acts.find(a => a.type === type && ((type === 'v5card' || type === 'beltswap') && food != null ? a.food === food : true) && (type === 'cook' || type === 'pickrec' ? a.recipe === recipe : true) && (type === 'place' ? a.food === food && a.row === row : true) && (type === 'menufeed' ? a.ratId === ratId && a.ing === ing : true) && (type === 'giveup' ? a.ratId === ratId : true) && (type === 'claim' ? a.pick === pick && (a.ratId || null) === (ratId || null) : true) && (id ? a.id === id : true) && ((type === 'feed' || type === 'feedmega') && ratId ? a.ratId === ratId : true) && (type === 'lookout' ? a.deck === deck : true) && (type === 'baitfood' ? a.col === col : true));
    if (!act) { if (process.env.RKDEBUG) console.log('REJECT', JSON.stringify({ type, id, target, ratId, food, recipe, deck, col }), 'legal:', JSON.stringify(acts.filter(a => a.type === type).map(a => ({ id: a.id, food: a.food, recipe: a.recipe, ratId: a.ratId, targets: a.targets })))); return; }
    // attach pick metadata to the act for apply()
    if (cols) act.cols = cols;
    if (Array.isArray(pay)) act.pay = pay.slice(0, 8).map(String);   // the cards left on the Food you skip
    if (cardId) act.cardId = String(cardId);   // the card fed to a rat, or thrown away for a trap
    if (takeId) act.takeId = String(takeId);   // the rat the inspector takes
    if (foodId) act.foodId = String(foodId);   // the Food a thief picks out of a rival's pantry
    if (named) act.named = named;
    if (pickId) act.pickId = pickId;
    if (keepId) act.keepId = keepId;
    if (theirRatId) act.theirRatId = theirRatId;
    if (process.env.RKDEBUG && act.targets && target && !act.targets.includes(target)) console.log('BADTARGET', type, target, act.targets);
    A.apply(g, p, act, target, ratId);
    if (g.over) { broadcast(room); return; }
    // Unlimited card play: the turn ends ONLY when the player chooses to end it.
    // (Previously auto-ended once _actedAttack && _actedBuild were both set —
    // a leftover of the old one-attack-one-build-per-turn rule, which silently
    // cut turns short and blocked a second play after e.g. Gambit.)
    if (type === 'end') {
      A.endTurn(g);
      runBots(room);
    } else {
      broadcast(room);
    }
  });

  socket.on('roulettePick', ({ cardId } = {}) => {
    const room = rooms[myRoom]; if (!room || !room.rr || !room.game) return;
    const gp = room.game.players.find(p => p.id === myId); if (!gp) return;
    if (!gp.hand.some(c => c.id === cardId)) return;
    gp._rrPick = cardId; room.rr.need.delete(myId);
    if (!room.rr.need.size) { clearTimeout(room.rr.timer); room.rr = null; advance(room); }
    else broadcast(room);
  });

  // bot speed for the whole table: 0.2×, 0.5×, 1× or 2×
  socket.on('setSpeed', ({ speed } = {}) => {
    const room = rooms[myRoom]; if (!room) return;
    const v = +speed; if (![0.2, 0.5, 1, 2].includes(v)) return;
    room.speed = v; if (room.game) broadcast(room); else emitRoom(room);
  });

  // the table client has finished animating up to this event
  socket.on('idle', ({ seq } = {}) => {
    const room = rooms[myRoom]; if (!room) return;
    const pl = room.players.find(p => p.id === myId); if (!pl) return;
    pl.animated = true; pl.idleSeq = Math.max(pl.idleSeq || 0, +seq || 0);
  });

  socket.on('stepBot', () => {
    const room = rooms[myRoom]; if (!room || !room.game || room.game.over) return;
    const g = room.game;
    if (!g.players[g.active].bot) { broadcast(room); return; }
    advance(room);
  });

  socket.on('endTurn', () => {
    const room = rooms[myRoom]; if (!room || !room.game || room.game.over) return;
    const g = room.game;
    if (g.players[g.active].id !== myId) return;
    A.endTurn(g);
    runBots(room);
  });

  socket.on('disconnect', () => {
    const room = rooms[myRoom]; if (!room) return;
    const pl = room.players.find(p => p.socket === socket);
    if (!pl) return;                      // this socket was already replaced by a reconnect
    pl.socket = null; pl.connected = false;
    if (room.started) { emitRoom(room); if (room.game) broadcast(room); return; }   // keep the seat; they can rejoin
    // lobby: hold the seat briefly in case they're just reconnecting
    emitRoom(room);
    pl.graceTimer = setTimeout(() => {
      if (pl.connected || room.started) return;
      room.players = room.players.filter(p => p !== pl);
      if (!room.players.some(p => !p.bot)) { delete rooms[room.code]; return; }
      emitRoom(room);
    }, LOBBY_GRACE_MS);
  });
});

const VERSION = process.env.RK_PRESET || 'L5.0';

// ---- /cardart.json: the print set's vector art, so the online cards match the printed ones ----
{
  let ART_JSON = null;
  const build = () => {
    const { art } = require('./tools/print/art');
    const cardKey = { wd_snap: 'snap', wd_snap2: 'snap', wd_mole: 'snapmole', hotratato: 'quente', hotrat: 'hotratato', ratato_rat: 'hotratato', fire: 'sched1' };
    const cards = {};
    for (const k of Object.keys(E.CARDS).concat(['hotrat', 'ratato_rat', 'fire'])) { const a = art(cardKey[k] || k); if (a) cards[k] = a; }
    const days = {};
    const dayKey = { stink: 'day_stink', pest: 'day_pest', pied_piper: 'day_piper', roulette: 'day_roulette', day_off: 'day_dayoff', food1: 'day_food', food2: 'day_food', rat_release: 'day_release', frenzy: 'day_frenzy', blackout: 'day_blackout' };
    for (const [ev, k] of Object.entries(dayKey)) { const a = art(k); if (a) days[ev] = a; }
    const rats = {};
    const kindArt = { giant: 'giant', pouch: 'pouch', trap: 'trap', lookout: 'lookout', megafat: 'megafat', plain: 'plain', runner: 'runner', fat: 'fat', hog: 'hog', breeder: 'breeder', scav: 'scav', toll: 'toll', alpha: 'alpha', feral: 'feral', spice: 'spice', grub: 'grub', sewer: 'sewer', ratato: 'ratato', hotrat: 'ratato', sow: 'plain', boiler: 'plain', larder: 'plain' };
    const breed = { red: 'grill', blue: 'cold', green: 'pantry', none: 'none' };
    for (const kind of Object.keys(E.RATS)) for (const [col, b] of Object.entries(breed)) { const a = art(kindArt[kind] || 'plain', { breed: b }); if (a) rats[kind + '_' + col] = a; }
    return JSON.stringify({ cards, days, rats });
  };
  app.get('/cardart.json', (req, res) => {
    try { ART_JSON = ART_JSON || build(); } catch (e) { return res.status(500).send(e.message); }
    res.set('Cache-Control', 'public, max-age=3600'); res.type('json').send(ART_JSON);
  });
}
app.get('/version', (req, res) => res.json({ version: VERSION }));

// ---- /art: phone page that makes the card art (Pollinations, free) and lays out the print sheets ----
// The server fetches each picture once (one at a time, ~16 s apart for the free tier) and caches it.
{
  const fs = require('fs');
  let ART = {}; try { const P = require('./tools/print/prompts'); for (const j of P.jobs) ART[j.file] = P.urlFor(j); } catch (e) { console.log('art prompts missing', e.message); }
  const CACHE = path.join(require('os').tmpdir(), 'ratart'); fs.mkdirSync(CACHE, { recursive: true });
  let chain = Promise.resolve(), last = 0;
  const fetchOne = file => chain = chain.then(async () => {
    const f = path.join(CACHE, file + '.jpg'); if (fs.existsSync(f)) return;
    const wait = last + 16000 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
    try { const r = await fetch(ART[file]); if (!r.ok) throw new Error('HTTP ' + r.status); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
    finally { last = Date.now(); }
  });
  app.get('/art', (req, res) => res.sendFile(path.join(__dirname, 'public', 'art.html')));
  app.get('/artimg/:file', async (req, res) => {
    const file = String(req.params.file).replace(/\.jpg$/, '');
    if (!ART[file]) return res.status(404).end();
    const f = path.join(CACHE, file + '.jpg');
    if (!fs.existsSync(f)) { if (req.query.cached) return res.status(404).end(); try { await fetchOne(file); } catch (e) { return res.status(502).send(e.message); } }
    if (!fs.existsSync(f)) return res.status(502).end();
    res.set('Cache-Control', 'public, max-age=86400'); res.sendFile(f);
  });
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Rat's Kitchen v${VERSION} on :${PORT}`));
