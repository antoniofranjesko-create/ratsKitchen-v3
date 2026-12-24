// RAT'S KITCHEN v3 — GAME ENGINE
// Pure logic, no I/O. Server drives it; bots use the same API as humans.
// Rules locked per RATS_KITCHEN_V3_SPEC. Three stats: COUNT / WEIGHT / HEAT.
// Win: WEIGHT >= 5. Lose: 0 Stars. Inspections fine (never remove rats).

'use strict';

const COLOURS = ['red', 'blue', 'green', 'yellow', 'purple'].slice(0, +(process.env.NTYPES || 3));
const THR = () => +(process.env.THRESH || 6);   // read per call so a trial table can use its own Rat King weight   // Rat King at weight 6 — awarded at the START of your own turn (see checkWin)
const STARS = +(process.env.STARS || 4);
const HAND = 7;


// ── rat catalogue ────────────────────────────────────────────────────────
// weight, heat, prop, colourable
const RATS = {
  plain:  { name: 'Street Rat', w: 1, heat: 1, prop: null,          col: true,  desc: 'Plain stock. A small inspection risk.' },
  runner: { name: 'Runner Rat', w: 1, heat: 1, prop: 'feed_draw',   col: true,  desc: 'FEED 1 Food: draw a card. Once per turn.' },
  fat:    process.env.CATFAT ? { name: 'Fat Rat', w: 2, heat: 2, prop: null, col: true, desc: 'Heavy stock — weight 2.' }
        : { name: 'Fat Rat',    w: 2, heat: 2, prop: 'no_cat',      col: true,  desc: 'Heavy stock — weight 2. Cannot be shielded by a Cat.' },
  sow:    { name: 'Sow Rat',    w: 2, heat: 2, prop: 'feed_draw2',  col: true,  desc: 'FEED 1 Food: draw 2 cards. Once per turn.' },
  megafat: { name: 'Mega Fat Rat', w: 3, heat: 2, prop: process.env.CATFAT ? null : 'no_cat', col: true, desc: process.env.MEGAHUNGER ? 'Weight 3, and hungry: feed it 1 Food on each of your turns, or at the end of your turn it goes back into the rat deck.' : 'Very heavy stock — weight 3.' },
  alpha:  { name: 'Alpha Rat',  w: 2, heat: 2, prop: 'alpha_guard', col: true,  desc: process.env.SHEET ? 'When a rival poaches from you, you pay 1 Food to stop it (automatic online, if you have Food).' : 'While Alpha is in your kitchen, none of your rats can be Poached. Cannot be Cat-shielded.' },
  sewer:  { name: 'Sewer Rat',  w: 1, heat: 0, prop: null,          col: false, desc: process.env.V5 ? 'Breed undiscovered and heat 0: no inspection can touch it.' : 'Colourless and heat 0 — invisible to inspection.' },
  toll:   { name: 'Toll Rat',   w: 1, heat: 1, prop: 'tax',         col: true,  desc: 'If inspected while you hold it, the inspector gives you a card.' },
  feral:  { name: 'Feral Rat',  w: 1, heat: 1, prop: 'no_move',     col: true,  desc: 'Can\'t be moved by rivals: no Poach, no Hot Chilli.' },
  spice:  { name: 'Spice Rat',  w: 1, heat: 1, prop: 'no_explode',  col: true,  desc: process.env.SHEET ? 'Can\'t be debuffed: no Hot Chilli, Muzzle, Disease or Diet Pill.' : 'Cannot be Hot Chilli-d. FEED 1 Food: clear a Hot Chilli from any of your rats. Once per turn.' },
  boiler: { name: 'Boiler Rat', w: 1, heat: 1, prop: 'no_steal',    col: true,  desc: 'Cannot be Poached.' },
  larder: { name: 'Larder Rat', w: 1, heat: 1, prop: 'feed_eat',    col: true,  desc: 'FEED 1 Food: eat this rat and regain 1 star. Once per turn.' },
  grub:   { name: 'Grub Rat',   w: 1, heat: 2, prop: null,          col: true,  desc: 'Cheap stock but runs hot — weight 1, heat 2. A liability when the inspector calls.' },
  scav:   { name: 'Scavenger Rat', w: 1, heat: 1, prop: 'scavenge', col: true, desc: process.env.SCAVFREE ? 'Once a turn, free: take a random card from a shut-down stall.' : 'FEED 1 Food: take a card from a shut-down stall.' },
  hog:    { name: 'Hog Rat',    w: 1, heat: 1, prop: 'feed_grow',   col: true,  desc: 'FEED 1 Food: tuck it under — +1 weight (max 3). The food stays with the rat.' },
  breeder:{ name: 'Breeder Rat',w: 1, heat: 1, prop: 'breed',       col: true,  desc: process.env.SHEET ? `Feed ${process.env.BREEDCOST || 3}: pay ${process.env.BREEDCOST || 3} Food to take the top rat of the rat deck (once per turn; not into a full kitchen).` : 'FREE, once per turn: take any rat from the alley.' },
  ratato: { name: 'Ratato', w: 0, heat: 1, prop: null,        col: true,  desc: 'Weight 0, heat 1. Drawn straight into YOUR kitchen — worthless stock that still draws the inspector eye.' },
  trap:   { name: 'Rat Trap', w: 0, heat: 0, prop: 'trap', col: false, desc: process.env.TRAPFOOD ? 'Not a rat. Takes one of your kitchen places. On your turn, bait it with one of your rats (both go back into the rat deck), or with 1 Food: the next rat of that Food\'s breed a rival takes from the rat deck comes to your trap instead. You keep the rat, the trap goes, and the rival gets the Food.' : 'Not a rat. Takes one of your kitchen places. On your turn, bait it with one of your rats: both go back into the rat deck.' },
  giant:  { name: 'Giant Rat', w: 4, heat: 2, prop: 'giant', col: true, desc: 'Comes in hungry: whoever it lands with pays 1 Food, or it goes back into the rat deck.' },
  pouch:  { name: 'Pouch Rat', w: 1, heat: +(process.env.POUCHHEAT || 1), prop: 'pouch', col: true, desc: 'Pouch: one weight-1 rat can ride inside. It takes no kitchen place, its weight counts, its heat doesn\'t, and it has no ability while inside. It goes wherever the Pouch Rat goes.' },
  lookout:{ name: 'Lookout Rat', w: 1, heat: +(process.env.LOOKHEAT || 1), prop: 'lookout', col: true, desc: 'Once on your turn: look at the top card of the market deck or the rat deck.' },
  hotrat: { name: 'Hot Ratato', w: 0, heat: 1, prop: 'sabotage',  col: true,  desc: 'Weight 0, heat 1. Held in hand, then thrown into a RIVAL kitchen — all heat, no value. Never your own.' },
};

// action card catalogue: type -> {name, cls}
const CARDS = {
  mole:        { name: 'Health Inspection', sub: 'Naked Mole Rat', cls: 'attack', desc: 'Snap inspection. Any rival, flat -1 star, immediately. Colour-agnostic (the mole is blind).' },
  sched1:      { name: process.env.V5 ? 'Scheduled Inspection' : 'Health Inspection', sub: process.env.V5 ? '1 breed' : 'Scheduled — 1 Colour', cls: 'attack', desc: process.env.V5 ? 'Names one breed. Arm it, then on your next turn fire at a rival — damage = the heat of their rats of that breed. Whiffs if they have none.' : 'Has one fixed colour. Arm it, then on a later turn fire at a rival — damage = their heat in that colour. Whiffs if they hold none.' },
  sched2:      { name: process.env.V5 ? 'Scheduled Inspection' : 'Health Inspection', sub: process.env.V5 ? '2 breeds' : 'Scheduled — 2 Colour', cls: 'attack', desc: process.env.V5 ? 'Names two breeds. Arm it, then on your next turn fire at a rival — pick one of its breeds; damage = the heat of their rats of that breed.' : 'Has two fixed colours. Arm it, then on a later turn fire at a rival — damage = their heat in those two colours. Whiffs if they hold neither.' },
  poach:       { name: 'Poach',           cls: 'attack', desc: 'Steal one weight-1 rat from a rival. You choose which.' },
  switch:      { name: 'Switcheroo',      cls: 'attack', desc: process.env.SWAPEQ ? 'Swap one of your rats for a rival\'s rat of the same weight (a fed Hog counts its weight; its Food goes with it).' : 'Swap one of your rats for a rival-s, regardless of weight.' },
  snatch:      { name: 'Rat Snatcher',    cls: 'attack', desc: 'Pay Food equal to a rival rat\'s weight (at least 1) and take that rat into your kitchen.' },
  chilli:      { name: 'Hot Chilli',      cls: 'attack', desc: process.env.TARGETTIMING ? 'Place on a rival-s rat. At the start of that player-s next turn it goes off: the rat goes back into the rat deck.' : 'Place on a rival-s rat. It explodes at the start of your next turn — rat to the bins.' },
  hotratato:   { name: 'Ratata Quente',   cls: 'attack', desc: 'Dump any one of your rats into a rival kitchen — offload its heat onto them.' },
  grease:      process.env.BLOCKSWAP
    ? { name: 'Grease the Palm', cls: 'defence', desc: 'Reaction. When a rival inspects you, this cancels it. Plays automatically.' }
    : { name: 'Grease the Palm', cls: 'attack', desc: 'Discard a rival-s armed Scheduled inspection before it fires.' },
  klepto:      { name: 'Kleptomaniac',    cls: 'attack', desc: 'Steal one card at random from any opponent-s hand.' },
  offmenu:     { name: 'Off the Menu',    cls: 'nerf',   desc: 'Turn one recipe sideways: nobody can cook it until the start of your next turn.' },   // KIT (test, 21 Dec)
  askvendor:   { name: 'Ask a Rival Vendor', cls: 'attack', desc: 'Name an ingredient and a rival: if they hold it, they give you one; if not, they show you their Food.' },
  swapshop:    { name: 'Swap Shop',       cls: 'engine', desc: 'Give a rival 1 of your Food; they give you 1 Food of their choice.' },
  sniff:       { name: 'Sniff Test',      cls: 'engine', desc: 'Look at the top 3 Food of the Food pile; take 1.' },
  shakedown:   { name: 'Shakedown',       cls: 'attack', desc: 'Name a card. If that opponent holds it, they must give you one.' },
  territorial: { name: 'Territorial',     cls: 'control', desc: process.env.TARGETTIMING ? 'Place on a rival kitchen. It cannot receive rats until the end of that player-s next turn; they discard it then.' : 'Place on a rival kitchen. Until your next turn it cannot receive rats; rats it would gain go to the bins.' },
  wok:         { name: 'Wok Block',       cls: 'defence', desc: process.env.BLOCKSWAP ? 'Reactive. Cancel one attack aimed at you that is not an inspection.' : 'Reactive. Cancel one inspection aimed at you.' },
  boardup:     { name: 'Board Up',        cls: 'defence', desc: 'Your kitchen cannot be attacked for one turn.' },
  food:        { name: 'Food',            cls: 'buff', desc: process.env.NOFOODHEAL ? (process.env.FORAGE ? 'Has a breed. Spend it on a Feed ability, the Mega Fat\'s meal or the Giant\'s arrival, or bait a Rat Trap with it. Food comes from rats\' Food conditions, All You Can Eat and going to market.' : 'Has a breed. Spend it on a Feed ability, the Mega Fat\'s meal or the Giant\'s arrival, or bait a Rat Trap with it. Start a turn with no Food? Take 1 from the Food pile.') : 'Spend 2 Food to regain 1 star. Or spend 1 to feed a rat.' },
  stink:       { name: 'Stink Bomb',      cls: 'attack', desc: 'Tuck under a rival\'s rat. It stays with the rat wherever it goes. On Stink Inspection, its owner loses 1 star.' },
  eartag:      { name: 'Ear Tag',         cls: 'attack', desc: 'Clip onto a rival\'s rat. It stays with the rat wherever it goes. On Pest Control, the rat goes back into the rat deck.' },
  deepclean:   { name: 'Deep Clean',      cls: 'buff', desc: 'Discard every card rivals have put on your rats and kitchen (Muzzle, Disease, Stink Bomb, Ear Tag, Hot Chilli, Territorial).' },
  backdoor:    { name: 'Back Door',       cls: 'buff', desc: 'Shuffle one of your rats (and anything tucked under it) back into the rat deck, then take the top rat.' },
  cat:         { name: 'Cat',             cls: 'buff', desc: 'Play on one of your rats to shield it — blocks the next single attack on that rat.' },
  lastresort:  { name: 'Last Resort',     cls: 'buff', desc: 'A dish so good it wins customers back: eat one of your rats (it goes back into the rat deck) and regain stars equal to its weight, up to your starting stars. A weight-0 rat gives none.' },
  delivery:    { name: 'Special Delivery',cls: 'engine', desc: 'Put the top rat of the rat deck into ANY kitchen — yours, or a rival\'s.' },
  pelican:     { name: 'Pelican Delivery',cls: 'engine', desc: 'Place in YOUR kitchen. At the start of your next turn the pelican drops a rat from the alley into it — a delayed Special Delivery.' },
  recycle:     { name: 'Recycle Day',     cls: 'engine', desc: 'Take any one of the last 3 discarded action cards back into your hand.' },
  rattrap:     { name: 'Rat Trap',        cls: 'engine', desc: 'Place on a rival kitchen. The next rat to enter it is caught — and YOU take it into your kitchen. Springs once; expires at your next turn if nothing walks in.' },
  exterm:      { name: 'Exterminator',    cls: 'engine', desc: 'Remove any one rat — yours or a rival-s — to the bins. Cool your own heat, or set a rival back.' },
  inherit:     { name: 'Inheritance',     cls: 'engine', desc: 'Place on a rival. If THAT rival is later shut down, you take 2 of their cards at random.' },
  wd_snap:     { name: 'Snap Inspection',  cls: 'drawn', desc: 'WHEN DRAWN, reveal at once — it fires on YOU. If you have any rat of its breed, lose 1 star. Cannot be held or played.' },
  wd_snap2:    { name: 'Snap Inspection',  sub: 'Two Colour', cls: 'drawn', desc: 'WHEN DRAWN, reveal at once — it fires on YOU. If you have any rat of its breed, lose 1 star. Cannot be held or played.' },
  wd_mole:     { name: 'Snap Inspection',  sub: 'Naked Mole Rat', cls: 'drawn', desc: 'WHEN DRAWN, reveal at once — it fires on YOU. The mole is blind to colour: a flat -1 star, no matter what you hold. Cannot be held or played.' },
  desperate:   { name: 'Dodgy Inspector', cls: 'engine', desc: 'He docks your rating — lose 1 star — but he is on the take, and looks the other way while you help yourself to any rat from the alley.' },
  fight:       { name: 'Scrap Fight',     cls: 'attack', desc: 'Challenge a rival. Both secretly pick one of their rats and reveal: longer Teeth wins. The losing rat goes back into the rat deck; no star is lost.' },
  copycat:     { name: 'Copycat',         cls: 'engine', desc: 'Use the Feed ability of any rat on the table once, paying its cost.' },
  pill:        { name: 'Diet Pill',       cls: 'nerf', desc: 'Give a rival\'s rat a Diet Pill: it drops to weight 1.' },
  muzzle:      { name: 'Muzzle',          cls: 'nerf', desc: 'Tuck under a rival-s rat: it loses its ability while the Muzzle stays.' },
  disease:     { name: 'Disease',         cls: 'nerf', desc: 'Tuck under a rival-s rat: +1 heat.' },
  feast:       { name: 'Feast',           cls: 'buff', desc: 'Counts as 2 Food.' },
  gambit:      { name: 'Gambit',          cls: 'engine', desc: 'Look at the top 3 cards of the deck. Keep 1; put the other 2 back on top (you know what they are).' },
};

// per-player-count deck config — LOCKED numbers (balance-confirmed via sim).
function deckConfig(P) {
  // Inspections: only the MOLE (colourless snap) scales with player count, and
  // it scales on a flattened curve (√ of P/6). The coloured Scheduled cards are
  // FIXED at sched1=10, sched2=4 so their colour-slots total 10 + 8 = 18 =
  // exactly 6 per colour (red/blue/green). Changing these off this balanced
  // pair (or scaling them) would break the even split.
  // Inspections: only the MOLE (colourless snap) scales with player count, and
  // it scales on a flattened curve (√ of P/6). The coloured Scheduled cards are
  // FIXED at sched1=9, sched2=3 so their colour-slots total 9 + 6 = 15 =
  // exactly 5 per colour (red/blue/green). NOTE: the divisibility test is on
  // colour SLOTS, not card count — each 2-colour card carries two slots.
  // Changing these off a balanced pair (or scaling them) breaks the even split.
  // ── INSPECTION MIX ────────────────────────────────────────────────────────
  // Split between WHEN-DRAWN (random, self-inflicted, builds draw tension) and
  // SCHEDULED (aimed, arm-then-fire, the tactical layer).
  //   WD snap   — coloured, fires on the drawer, 2 of each colour = 6
  //   WD mole   — colourless, fires on the drawer, flat -1 star = 3
  //   sched1/2  — armed and aimed. 3 single + 3 double = 9 colour-slots = 3/colour
  //   mole      — the playable snap, the only count that scales with players
  const inspScale = Math.pow(P / 6, 0.5);
  const HI_MULT = 0.85;
  const mole    = 3;      // v4.1: fixed at every player count (was 2/3/4 scaled) — no setup table
  const sched1  = 6;
  const sched2  = 6;
  const wd_snap = process.env.WDSNAPN != null && process.env.WDSNAPN !== '' ? +process.env.WDSNAPN : 6;      // 2 per colour (was 3) — more draw-tension; WDSNAPN (test, 19 Dec)
  const wd_snap2 = 0;     // built but unused — see potential mechanics
  const wd_mole = process.env.WDMOLEN != null && process.env.WDMOLEN !== '' ? +process.env.WDMOLEN : 2;   // WDMOLEN (test, 19 Dec)
  const actions = {
    mole, sched1, sched2,
    wd_snap, wd_snap2, wd_mole,
    poach: 5, switch: 0, chilli: 4, hotratato: 4, grease: 3, klepto: 3, shakedown: 0,   // v4.1: Switcheroo, Shakedown cut
    territorial: 3, wok: 3, boardup: 4,
    food: 12, cat: 3, lastresort: 4,
    delivery: 6, pelican: 0, recycle: 0, rattrap: 0, exterm: 4, inherit: 0, desperate: 3,   // v4.1: Pelican, Recycle, Rat Trap, Inheritance cut
    gambit: 6,                                             // normal Engine card (was WD x3)
    offmenu: 0, askvendor: 0, swapshop: 0, sniff: 0,      // KIT Food cards (test, 21 Dec): set copies with DECKADJ
  };
  // ── RATS ─────────────────────────────────────────────────────────────────
  // ONE canonical set of physical rat cards (fixed counts — no percentages).
  // 37 colourable + 8 Ratato/Hot Ratato = 45 = exactly 15 per colour.
  // Sewer (2) is colourless and sits outside the colour split.
  // Ratato/Hot Ratato are counted separately (4 + 4).
  const ratMaster = {
    plain: 19, fat: 7,
    runner: 3, sow: 3, toll: 0, feral: 0, spice: 0,
    boiler: 0, larder: 3, grub: 0, breeder: 2,
    alpha: 0, sewer: 2,   // v4.1: Toll, Feral, Spice, Boiler, Grub, Alpha cut
  };
  const ratatoRats = 4;   // drawn straight into your own kitchen
  const hotratRats = +(process.env.HOTRN ?? 4);   // held in hand, thrown into a rival's
  // Deck rat count scales DOWN with players: dealing opening hands removes
  // ~HAND*P action cards from the deck (rats divert to bins), so a bigger table
  // leaves a smaller, rat-denser deck. Seeding fewer rats holds the in-play
  // density constant at ~19%. Everything not dealt into the deck goes to bins,
  // so every rat stays reachable.
  const actionTotal = Object.values(actions).reduce((s, x) => s + x, 0);
  const TARGET_DENSITY = 0.19;
  const afterDeal = Math.max(20, actionTotal - HAND * P);
  // v4.1: FIXED at every player count — one setup line, no table. The old
  // density scaling left too few deck rats at 5-6P after the card cuts.
  const deckRats = 18;
  const reshuffleRats = 7;        // rats reclaimed from bins at each reshuffle
  if (process.env.V5) {
    // V5 TEST: all rats live in the rat deck (the bins). Market deck = everything else.
    actions.desperate = 0;
    actions.inherit = +(process.env.INHN ?? 3);
    actions.muzzle = process.env.NERFS ? +(process.env.MUZN ?? 3) : 0;
    actions.pill = process.env.PILL ? +(process.env.PILLN || 3) : 0;   // PILL (test, 19 Dec): Diet Pill
    actions.fight = process.env.FIGHT ? +(process.env.FIGHTN ?? 3) : 0;
    if (process.env.CUT) for (const k of process.env.CUT.split(',')) actions[k] = 0;
    actions.copycat = process.env.COPY ? +(process.env.COPYN ?? 3) : 0;
    actions.stink = process.env.MD2 ? +(process.env.STINKN ?? 3) : 0;
    actions.eartag = process.env.MD2 ? +(process.env.TAGN ?? 3) : 0;
    actions.backdoor = process.env.BACKDOOR ? +(process.env.BACKDOORN ?? 4) : 0;   // 23 Nov: Back Door x4 (on you)
    actions.deepclean = process.env.DEEPCLEAN ? +process.env.DEEPCLEAN : 0;   // 25 Nov: Deep Clean (Defend) clears your whole kitchen
    // DECKADJ (test lever): 'cat:5,grease:5' sets copy counts
    for (const kv of (process.env.DECKADJ || '').split(',').filter(Boolean)) { const [k, n] = kv.split(':'); actions[k] = +n; }
    actions.disease = process.env.NERFS ? +(process.env.DISN ?? 4) : 0;   // Inheritance back x3 (take 2 cards) — locked 21 Nov
    actions.feast = +(process.env.FEAST ?? 4);
    if (process.env.NOFOODCARDS) { actions.food = 0; actions.feast = 0; }
    Object.assign(ratMaster, { plain: +(process.env.STREET ?? 4), fat: +(process.env.FATN ?? 6), runner: 3, sow: 3, toll: 3, feral: +(process.env.IMM ?? 3), spice: +(process.env.IMM ?? 3),
      boiler: +(process.env.IMM ?? 3), larder: 3, grub: 3, breeder: 2, alpha: 1, sewer: 2, hog: +(process.env.HOG ?? 3) });
    // rat sheet v2 (21 Nov): Sow and Larder cut, Scavenger x2; STREETADD tops the deck back up with Street rats
    if (process.env.MEGAFAT) { const k = Math.min(ratMaster.fat, +process.env.MEGAFAT); ratMaster.fat -= k; ratMaster.megafat = k; }   // 4 Dec: some Fat Rats become Mega Fat (weight 3)
    if (process.env.NOBOILER) ratMaster.boiler = 0;   // 22 Nov: Boiler cut — Feral covers it
    if (process.env.SHEET) Object.assign(ratMaster, { sow: 0, larder: 0, scav: 2, plain: ratMaster.plain + +(process.env.STREETADD || 0) });
    if (process.env.POUCH) ratMaster.pouch = +process.env.POUCH;
    if (process.env.GIANT) ratMaster.giant = +process.env.GIANT;   // 7 Dec: Giant Rat (weight 4)   // 5 Dec: Pouch Rat
    if (process.env.RTRAP) ratMaster.trap = +process.env.RTRAP;   // 5 Dec: Rat Traps in the rat deck
    if (process.env.LOOKOUT) { const k = Math.min(ratMaster.plain, +process.env.LOOKOUT); ratMaster.plain -= k; ratMaster.lookout = k; }   // 5 Dec: Lookout Rats replace Street Rats
    return { actions, ratMaster, deckRats: 0, ratatoRats, hotratRats, reshuffleRats: 0 };
  }
  return { actions, ratMaster, deckRats, ratatoRats, hotratRats, reshuffleRats };
}

// ── Market Day event pool (start-of-round events) ──────────────────────────
// 6 events, 1 copy each. Health Scare CUT (too swingy/silly per design call).
// Curfew CUT to hit 6 — it's a pure social-layer no-op vs bots anyway.
// Cheese Glut and Rat Boom remain parked from the prior pass.
const MARKET_EVENTS = [
  { event: 'rat_release',  name: 'Rat Release',       desc: 'The player holding the fewest rats takes 1 rat from the ' + (process.env.V5 ? 'rat deck' : 'alley') + '. Tied? Fewest cards. Still tied? They each draw from the deck.' },
  { event: 'frenzy',       name: 'Frenzy',            desc: 'Every player draws 1 card.' },
  { event: 'blackout',     name: 'Blackout',          desc: 'Every player discards 1 card.' },
  { event: 'pied_piper',   name: 'Pied Piper',        desc: 'Every player passes one of their own rats one seat to the left, simultaneously.' },
  { event: 'roulette',     name: 'Russian Roulette',  desc: 'Everyone antes a card; one Naked Mole Rat is shuffled in and dealt back. Whoever draws it is inspected (-1 star).' },
  { event: 'day_off',      name: "Inspector's Day Off",desc: 'No inspection card may be played or armed this round. Armed inspections and drawn Snaps still fire.' },
];
// MD2 (25 Nov, Koko): cut Rat Release, Frenzy, Blackout; add Stink Inspection and Pest Control (they trigger Stink Bombs and Ear Tags)
// MDFOOD (7 Dec test): Market Day cards where everyone takes Food (MDFOOD = copies of 'take 1'; NIGHTFEAST=1 adds one 'take 2')
const FOOD_EVENTS = () => [
  ...Array.from({ length: +(process.env.MDFOOD || 0) }, () => ({ event: 'food1', name: 'All You Can Eat', desc: `Everyone takes ${+(process.env.MDFOODN || 1)} Food from the Food pile.` })),
  ...(process.env.NIGHTFEAST ? [{ event: 'food2', name: 'Night Feast', desc: 'Everyone takes 2 Food from the Food pile.' }] : []),
];
const MD2_EVENTS = [
  { event: 'stink', name: 'Stink Inspection', desc: 'Every player loses 1 star for each Stink Bomb on their rats. The bombs stay.' },
  { event: 'pest',  name: 'Pest Control',     desc: 'Every rat wearing an Ear Tag goes back into the rat deck (the tag is discarded).' },
];
function buildMarketDeck() {
  const ev = process.env.MD2 ? [...MARKET_EVENTS.filter(e => !['rat_release', 'frenzy', 'blackout'].includes(e.event)), ...MD2_EVENTS] : MARKET_EVENTS;
  const cut = (process.env.MDCUT || '').split(',');   // MDCUT (test): Market Days to leave out, e.g. 'day_off'
  return [...ev, ...FOOD_EVENTS()].filter(e => !cut.includes(e.event)).map(e => ({ id: rid(), ...e }));
}

function rid() { return Math.random().toString(36).slice(2, 9); }

function makeRat(kind, colour) {
  if (process.env.V5 && kind === 'alpha') { const r = makeRat0(kind, colour); r.prop = 'alpha_feed'; return r; }
  return makeRat0(kind, colour);
}
// Teeth (rat sheet v2): every card its own number; weak inverse link to weight, with outliers
const TEETH = { giant: [41], pouch: [40], ratato: [3, 5, 23, 29], fat: process.env.MEGAFAT ? [1, 2, 8, 12, 13, 30].slice(0, 6 - +process.env.MEGAFAT) : [1, 2, 8, 12, 13, 30], megafat: [1, 2, 8, 12, 13, 30].slice(6 - +(process.env.MEGAFAT || 0)), hog: [6, 9, 19], plain: process.env.LOOKOUT ? [10, 15, 18, 21].slice(0, 4 - +process.env.LOOKOUT) : [10, 15, 18, 21], lookout: [21, 18, 15, 10], sewer: [26, 38],
  runner: [7, 16, 31], breeder: [20, 27], toll: [11, 17, 28], spice: [14, 32], grub: [35, 36, 37], boiler: [4, 22],
  feral: [25, 39], alpha: [24], scav: [33, 34] };
const _tc = {};
function makeRat0(kind, colour) {
  const d = RATS[kind];
  const tl = TEETH[kind]; let teeth = 0;
  if (tl) { _tc[kind] = (_tc[kind] || 0) % tl.length; teeth = tl[_tc[kind]++]; }
  return {
    id: rid(), kind, name: d.name, w: d.w, heat: d.heat,
    prop: d.prop, col: d.col ? colour : null, teeth,
  };
}

// Build a colour-balanced rat pool (heat balanced 4/4/4/4 per spec 5.3).
// Assign FIXED colours to Scheduled cards so every colour appears an equal
// number of times across all of them (matches the rat heat-balance — no colour
// is safer to hold rats in). 1-colour card = 1 appearance; 2-colour = 2.
function assignScheduledColours(cards) {
  // Build an EXACT balanced pool of colour slots. Total slots = (#sched1 ×1) +
  // (#sched2 ×2). With counts chosen so this is divisible by 3, each colour
  // gets exactly total/3 slots. We then deal slots to cards, giving each sched2
  // two DIFFERENT colours. This guarantees a perfectly even colour spread every
  // game (the previous cycling approach desynced whenever a duplicate 2-colour
  // pair forced an extra colour off the cycle).
  const nc = COLOURS.length;
  const sched1s = cards.filter(c => c.card === 'sched1');
  const sched2s = cards.filter(c => c.card === 'sched2');
  const totalSlots = sched1s.length + sched2s.length * 2;
  const per = Math.floor(totalSlots / nc);
  const slots = [];
  for (const col of COLOURS) for (let i = 0; i < per; i++) slots.push(col);
  // distribute any remainder slots (when not perfectly divisible) round-robin
  let rem = totalSlots - slots.length, ci = Math.floor(Math.random() * nc);
  while (rem-- > 0) { slots.push(COLOURS[ci % nc]); ci++; }
  // shuffle slots
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); [slots[i],slots[j]]=[slots[j],slots[i]]; }

  // 13 Dec: match the printed deck exactly — 1-breed cards 2 of each breed, 2-breed cards 2 each of
  // Rex/Hairless, Hairless/Dumbo, Dumbo/Rex (the random deal gave same-breed pairs like Dumbo/Dumbo in ~1 game in 5)
  if (process.env.V5) { sched1s.forEach((c, i) => { c.cols = [COLOURS[i % nc]]; }); sched2s.forEach((c, i) => { c.cols = [COLOURS[i % nc], COLOURS[(i + 1) % nc]]; }); return; }
  // 1-colour cards: one slot each
  for (const c of sched1s) c.cols = [slots.pop()];
  // 2-colour cards: two DIFFERENT slots each; if the two drawn match, swap the
  // second with a non-matching slot further down the pool
  for (const c of sched2s) {
    const a = slots.pop();
    let bi = slots.length - 1;
    while (bi >= 0 && slots[bi] === a) bi--;
    let b;
    if (bi >= 0) { b = slots.splice(bi, 1)[0]; } else { b = slots.pop(); }   // fallback if all remaining equal a
    c.cols = [a, b];
  }
}

// Build the full canonical rat set from the master list. Counts are FIXED —
// no percentages. Colours are assigned to equalise BOTH count and heat per
// colour (33 colourable rats = exactly 11 each). Sewer is colourless.
function buildAllRats(ratMaster) {
  if (process.env.ALLBREED) RATS.sewer.col = true;   // test lever: every rat has a breed
  // RATADJ / RATW (test levers, 30 Nov): 'fat:8,plain:2' sets copy counts; 'plain:2,grub:2' sets weights
  for (const kv of (process.env.RATADJ || '').split(',').filter(Boolean)) { const [k, n] = kv.split(':'); ratMaster[k] = +n; }
  for (const kv of (process.env.RATW || '').split(',').filter(Boolean)) { const [k, n] = kv.split(':'); if (RATS[k]) RATS[k].w = +n; }
  const kinds = [];
  for (const [kind, count] of Object.entries(ratMaster))
    for (let i = 0; i < count; i++) kinds.push(kind);
  shuffle(kinds);
  // Split colourable rats into an EXACT even colour allocation: build a pool of
  // colour slots (n/3 of each, remainder spread round-robin), shuffle it, and
  // deal one slot per rat. Guarantees the population is colour-balanced every
  // game, with heat evening out naturally since the kinds are shuffled first.
  const colourable = kinds.filter(k => RATS[k].col !== false);
  const colourless = kinds.filter(k => RATS[k].col === false);
  const nc = COLOURS.length;
  const per = Math.floor(colourable.length / nc);
  const slots = [];
  for (const c of COLOURS) for (let i = 0; i < per; i++) slots.push(c);
  let rem = colourable.length - slots.length, ci = Math.floor(Math.random() * nc);
  while (rem-- > 0) { slots.push(COLOURS[ci % nc]); ci++; }
  shuffle(slots);
  const pool = [];
  colourable.forEach((kind, i) => pool.push(makeRat(kind, slots[i])));
  for (const kind of colourless) pool.push(makeRat(kind, null));
  return pool;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── game construction ────────────────────────────────────────────────────
// test lever: STARSBYP="6,5,4,3" gives 3P/4P/5P/6P their own star count (7P+ uses the last)
function startStars(P) {
  if (!process.env.STARSBYP) return STARS;
  const v = process.env.STARSBYP.split(',').map(Number);
  return v[Math.min(P - 3, v.length - 1)];
}
function newGame(playerDefs) {
  // playerDefs: [{id, name, bot}]
  const P = playerDefs.length;
  const cfg = deckConfig(P);

  const players = playerDefs.map((d, i) => ({
    id: d.id, name: d.name, bot: !!d.bot, seat: i,
    stars: startStars(P), maxStars: startStars(P), rats: [], hand: [], food: 0,
    armed: null,            // {cols:[], age:0} — one at a time
    boardup: 0, territorial: 0, _pelicanBy: null,
    alive: true, turns: 0,
  }));

  // deck = action cards + deck rats
  const deck = [];
  // Collect Scheduled cards separately so we can assign fixed colours with
  // EQUAL colour-appearances across all of them (no colour safer than another).
  const scheduledCards = [];
  const snapCards = [];
  const snap2Cards = [];
  for (const [type, count] of Object.entries(cfg.actions)) {
    for (let i = 0; i < count; i++) {
      if (type === 'sched1' || type === 'sched2') scheduledCards.push({ id: rid(), card: type });
      else if (type === 'wd_snap') snapCards.push({ id: rid(), card: type });
      else if (type === 'wd_snap2') snap2Cards.push({ id: rid(), card: type });
      else deck.push({ id: rid(), card: type });
    }
  }
  assignScheduledColours(scheduledCards);
  for (const c of scheduledCards) deck.push(c);
  // WD Snap: exactly equal copies of each colour (3/3/3 at 9 cards)
  snapCards.forEach((c, i) => { c.cols = [COLOURS[i % COLOURS.length]]; deck.push(c); });
  // WD Snap 2-colour: cyclic pairing (red/blue, blue/green, green/red, repeat)
  // gives each colour exactly 2 of every 3 cards — self-balanced regardless
  // of how many multiples of 3 you run.
  snap2Cards.forEach((c, i) => {
    c.cols = [COLOURS[i % COLOURS.length], COLOURS[(i + 1) % COLOURS.length]];
    deck.push(c);
  });
  // ── RATS: one master set, shuffled, then split ───────────────────────────
  // deckRats go into the shuffled deck; EVERYTHING ELSE goes to the bins, so
  // every rat in the set stays reachable. Which specific rats land in the deck
  // vs the bins is random each game — only the counts are fixed.
  // Ratato and Hot Ratato are folded into the same colour-balancing pass so
  // the whole rat population splits evenly across the three colours.
  const fullMaster = Object.assign({}, cfg.ratMaster,
    { ratato: cfg.ratatoRats, hotrat: cfg.hotratRats });
  const allRats = shuffle(buildAllRats(fullMaster));
  // Ratato/Hot Ratato always ride in the deck (they're drawn, not stocked);
  // the rest split deck/bins by the density-scaled count.
  const special = allRats.filter(r => r.kind === 'ratato' || r.kind === 'hotrat');
  const normal  = allRats.filter(r => r.kind !== 'ratato' && r.kind !== 'hotrat');
  for (const r of special) if (!process.env.V5 || r.kind === 'hotrat') deck.push({ id: r.id, rat: r });
  if (process.env.V5) normal.push(...special.filter(r => r.kind === 'ratato'));
  for (const r of normal.slice(0, cfg.deckRats)) deck.push({ id: r.id, rat: r });
  shuffle(deck);

  const bins = normal.slice(cfg.deckRats).map(r => ({ id: r.id, rat: r }));

  const g = {
    players, deck, bins, discard: [], P,
    // THE ALLEY: 3 rats face-up beside the bins. Every card that reaches the
    // bins takes one of these three (a real choice). Refilled immediately.
    alley: [],
    reshuffleRats: cfg.reshuffleRats,
    turn: 0, active: 0, over: false, winner: null,
    log: [], pending: null,   // pending reaction window
    // ── Market Days ──────────────────────────────────────────────────────
    // Separate pool. One card flipped at the START of each round, applies that
    // round, then discards. 6 events, 1 copy each, cycling deck (reshuffled
    // when empty). g.market holds the currently-active round modifier.
    marketDeck: (() => { const d = shuffle(buildMarketDeck()); const t = process.env.MDTOP && d.findIndex(m => m.event === process.env.MDTOP); if (t >= 0 && t !== false) d.push(d.splice(t, 1)[0]); return d; })(),   // MDTOP: test lever, first Market Day
    marketDiscard: [],
    market: null,        // { event, ... } — the active round's modifier
    _roundCounter: 0,    // counts down alive-players; 0 → flip next market day
    _round: 0,            // total rounds elapsed (increments on each market flip)
    _firstElimTurn: null, // g.turn value at the first-ever elimination this game
  };

  // (Alpha is part of the master rat set — exactly 1 copy, landing in either
  // the deck or the bins at random like every other rat.)

  // deal hands (guarantee 1 Food each, rest from deck; rats and When-Drawn
  // cards can't sit in an opening hand — rats go to the bins, WD cards are set
  // aside and reshuffled back so they only ever fire when drawn in play).
  const setAside = [];
  for (const p of players) {
    if (process.env.FOODCARD) { for (let k = 0; k < +(process.env.FOODSTART ?? 1); k++) p.hand.push({ id: rid(), card: 'food', ...foodCol(), ...(Math.random() < +(process.env.TONIC || 0) ? { tonic: true } : {}) }); }   // TONIC: share of Food cards that can also heal 1 star alone   // Food as cards from a separate Food pile
    else if (process.env.NOFOODCARDS) p.food = 1; else p.hand.push({ id: rid(), card: 'food', ...foodCol() });
    let dealt = 0;
    while (dealt < +(process.env.HANDMK || (HAND - 1))) {   // HANDMK: market cards dealt (default 6, beside the Food)
      const c = drawCard(g);
      if (!c) break;
      if (c.rat && process.env.V5) { setAside.push(c); }
      else if (c.rat) { g.bins.push(c); }
      else if (c.card === 'wd_snap' || c.card === 'wd_snap2' || c.card === 'wd_mole') { setAside.push(c); }
      else { p.hand.push(c); dealt++; }
    }
  }
  // shuffle the set-aside WD cards back into the deck
  for (const c of setAside) g.deck.push(c);
  // MDDRAWN=n (test, 16 Dec): each Market Day becomes n cards in the market deck that fire when drawn (then leave the game; the drawer draws again); no round die
  if (+process.env.MDDRAWN > 0) { for (const md of buildMarketDeck()) for (let k = 0; k < +process.env.MDDRAWN; k++) g.deck.push({ id: rid(), mdcard: { ...md, id: rid() } }); g.marketDeck = []; }
  shuffle(g.deck);
  refillAlley(g);
  if (process.env.RECIPES) { g._recipes = process.env.MENU ? [] : dealRecipes(g); g._frow = []; for (let k = 0; k < (process.env.QUEUE ? beltN(g) : +(process.env.FOODROW ?? 2)); k++) { const f = foodCol(g); if (f) g._frow.push(f); } }
  if (process.env.RECIPES && process.env.STYLES) for (const q of g.players) q._sig = (g._recPool && g._recPool.length) ? g._recPool.pop() : g._recipes[0];   // STYLES (test, 21 Dec): each stall's signature dish, only its owner can cook it
  // STARTRATS (test lever): each player starts with N rats from the rat deck
  for (let k = 0; k < +(process.env.STARTRATS || 0); k++) for (const q of g.players) { const b = takeFromAlley(g, null); if (b) q.rats.push(b.rat); }
  logAdd(g, `Game start — ${P} players, ${+process.env.CROWNS > 1 ? `first to ${process.env.CROWNS} Golden Spoons wins: 1 for each turn you start on weight ${THR()}+, 1 for each dish.` : `first to weight ${THR()} wins.`}`);
  return g;
}

function drawCard(g) {
  if (g.deck.length === 0) {
    // Reshuffle: all spent cards from the discard, PLUS a fixed number of rats
    // pulled from the bins (lower density each cycle — rats grow scarce late game).
    const newDeck = g.discard.splice(0);
    const n = g.reshuffleRats ?? 7;   // was '|| 7', which put 7 rats into the market deck at every long-mode reshuffle (reshuffleRats 0)
    // Take the top N rats off the bins, whatever type they are — no sorting.
    // (The deck already contains ability rats, so filtering by type served no
    // purpose and forced a manual sort at a physical table.)
    let take = 0;
    for (let i = 0; i < n; i++) {
      const idx = g.bins.findIndex(b => b.rat);
      if (idx < 0) break;
      newDeck.push(g.bins.splice(idx, 1)[0]);
      take++;
    }
    if (newDeck.length === 0) return null;   // nothing left anywhere
    g.deck = shuffle(newDeck);
    logAdd(g, process.env.V5 ? 'The market deck has run out: the discard pile is shuffled into a new one.' : `Deck reshuffled — ${take} rats return from the bins.`);
  }
  return g.deck.pop();
}

function logAdd(g, msg) { g.log.push(msg); if (g.log.length > 60) g.log.shift(); }

// ── stat helpers ───────────────────────────────────────────────────────────
// MIXWIN (test lever, off): the winning spoons must include at least 1 dish and 1 crown spoon
const spoonWin = p => (p._badges || 0) >= +(process.env.CROWNS || 3) && (!process.env.MIXWIN || ((p._dishes || 0) >= 1 && (p._badges || 0) - (p._dishes || 0) >= 1));
const foodW = r => process.env.FOODW ? (r._menu || []).length : process.env.MENU && r.kind === 'hog' ? Math.max(0, (r._menu || []).length - 1) : 0;   // MENU: a Hog weighs 1 more for each Food after its first, while it holds it   // FOODW (test, 23 Dec): a rat weighs 1 more for each Food it holds
const fedW = r => process.env.FEDCOUNT && !(r._menu || []).length ? 0 : r.w + foodW(r);   // FEDCOUNT (test, 24 Dec): a hungry rat (no Food under it) doesn't count for Rat King
const weight = p => p.rats.reduce((s, r) => s + fedW(r) + (r._pouch ? fedW(r._pouch) : 0), 0);   // a rat in a pouch counts its weight
const crownTie = p => { const w = r => process.env.FEDCOUNT ? fedW(r) : r.w + foodW(r), m = Math.max(...p.rats.map(w)); return p.rats.filter(r => w(r) === m); };   // the rats a crown spoon can cost: the heaviest, only fed ones in the slim game
const winWeight = (p) => weight(p);   // Alpha has no special win role; weight is weight
const heat   = p => p.rats.reduce((s, r) => s + r.heat, 0);
// TRIB (test lever, 4 Dec): a bonus per breed while you hold 3+ of it, e.g. 'red:a,blue:c,green:d'
//  a: the 'draw another card' option draws 2 · b: Food heals 2 stars · c: those rats can't be stolen or nerfed
//  d: an inspection of that breed counts only its 2 hottest rats
const TRIB = {}; for (const kv of (process.env.TRIB || '').split(',').filter(Boolean)) { const [c, l] = kv.split(':'); TRIB[c] = l; }
const tribCols = (p, letter) => { const n = {}; for (const r of p.rats) if (r.col) n[r.col] = (n[r.col] || 0) + 1; return Object.keys(n).filter(c => n[c] >= 3 && TRIB[c] === letter); };
const ratOnCol = (r, cols) => r.cols ? r.cols.some(c => cols.includes(c)) : cols.includes(r.col);
const heatOf = (p, cols) => {
  if (process.env.HOT2) return p.rats.filter(r => ratOnCol(r, cols)).map(r => r.heat).sort((a, b) => b - a).slice(0, +process.env.HOT2).reduce((a, b) => a + b, 0);   // HOT2=n (test, 22 Dec): an inspection finds only the n hottest rats of its breed
  const two = tribCols(p, 'd');
  if (!two.length) return p.rats.reduce((s, r) => s + (ratOnCol(r, cols) ? r.heat : 0), 0);
  let s = 0; const by = {};
  for (const r of p.rats) if (ratOnCol(r, cols)) { if (r.col && two.includes(r.col)) (by[r.col] = by[r.col] || []).push(r.heat); else s += r.heat; }
  for (const c in by) s += by[c].sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
  return s;
};
const hasCol = (p, cols) => p.rats.some(r => ratOnCol(r, cols));

function opponents(g, p) { return g.players.filter(o => o.alive && o.id !== p.id); }

// ── rat entry (respects Territorial) ────────────────────────────────────────
function ratEnters(g, p, rat) {
  const fresh = rat._fresh; delete rat._fresh;
  // TRAPFOOD: a Rat Trap baited with Food of this rat's breed catches it on its way out of the rat deck
  if (fresh && process.env.TRAPFOOD && rat.col && rat.kind !== 'trap') {
    const cands = [];
    for (const q of g.players) if (q !== p && q.alive) for (const t of (q.traps || [])) if (t.bait && t.bait.col === rat.col) cands.push({ q, t });
    cands.sort((a, b) => (a.t.baitAt || 0) - (b.t.baitAt || 0));   // the trap baited first gets the rat
    for (const { q, t } of cands.slice(0, 1)) {
      q.traps = q.traps.filter(x => x !== t);
      const bait = t.bait; t.bait = null; g.bins.push({ id: t.id, rat: t });
      p.hand.push(bait);   // the player who lost the rat gets the bait
      q.rats.push(rat); rat._luredBy = q.id;
      logAdd(g, `${q.name}'s baited Rat Trap lures the ${rat.name} away from ${p.name}, who gets the bait.`);
      if (global.__v5) global.__v5.lured = (global.__v5.lured || 0) + 1;
      return false;
    }
  }
  if (p.territorial > 0) { ratToBinsBottom(g, rat); return false; }
  if (fresh && rat.kind === 'giant' && !process.env.RATCOST && !process.env.TUCK) {   // Recipe mode: the Giant Rat only stays if fed 1 Food on arrival (in the slim game it comes in hungry like any rat)
    const fi = p.hand.findIndex(c => c.card === 'food');
    if (fi >= 0) { if (!(hooks.payFood && hooks.payFood(g, p, 1))) p.hand.splice(fi, 1); logAdd(g, `${p.name} feeds the Giant Rat 1 Food to keep it.`); if (global.__v5) global.__v5.giantIn = (global.__v5.giantIn || 0) + 1; }
    else if ((p.food || 0) > 0) { p.food--; if (global.__v5) global.__v5.giantIn = (global.__v5.giantIn || 0) + 1; }
    else { g.bins.push({ id: rat.id, rat }); logAdd(g, `${p.name} has no Food for the Giant Rat: it goes back into the rat deck.`); if (global.__v5) global.__v5.giantOut = (global.__v5.giantOut || 0) + 1; rat._luredBy = 'giant'; return false; }
  }
  if (rat.kind === 'trap') {   // a Rat Trap is not a rat: it sits in the kitchen and takes a place
    (p.traps = p.traps || []).push(rat);
    logAdd(g, `A Rat Trap snaps shut in ${p.name}'s kitchen — it takes a place.`);
    if (global.__v5) global.__v5.trapsIn = (global.__v5.trapsIn || 0) + 1;
    return true;
  }
  if (p._rattrap) {
    // The trapper STEALS the rat that walks in. Trap is single-use: it springs
    // on the first rat to enter, then it's spent.
    const trapper = g.players.find(x => x.id === p._rattrap);
    p._rattrap = null;
    if (trapper && trapper.alive && trapper.id !== p.id) {
      trapper.rats.push(rat);
      logAdd(g, `${trapper.name}'s Rat Trap catches a ${rat.name} in ${p.name}'s kitchen — and takes it!`);
      checkWin(g, trapper);
    } else {
      ratToBinsBottom(g, rat);
      logAdd(g, `A Rat Trap catches a ${rat.name}!`);
    }
    return false;
  }
  
  p.rats.push(rat);
  return true;
}
// rats removed from play go to the BOTTOM of the rat-bin (recirculate)
function ratToBinsBottom(g, rat) { g.bins.unshift({ id: rat.id, rat }); }

// Keep the Alley topped up to 3 face-up rats from the bins.
const ALLEY_SIZE = process.env.V5 ? (+process.env.ROW || 1) : 3;   // ROW (test, 15 Dec): N rats face-up to choose from
function refillAlley(g) {
  let guard = 0;
  while (g.alley.length < ALLEY_SIZE && guard++ < 60) {
    let idx = -1;
    if (process.env.V5 && process.env.RATDISC) {
      // RATDISC (test, 14 Dec): rats leaving play go face-up onto a rat discard pile; when the rat deck runs out, shuffle the discard pile into a new deck
      if (!g._deckIds) g._deckIds = new Set(g.bins.map(b => b.id));
      let pool = g.bins.map((b, i) => g._deckIds.has(b.id) ? i : -1).filter(i => i >= 0);
      if (!pool.length && g.bins.length) { g._deckIds = new Set(g.bins.map(b => b.id)); pool = g.bins.map((b, i) => i); g._ratReshuffles = (g._ratReshuffles || 0) + 1; logAdd(g, 'The rat deck is empty: the rat discard pile is shuffled into a new rat deck.'); }
      if (pool.length) { idx = pool[Math.floor(Math.random() * pool.length)]; g._deckIds.delete(g.bins[idx].id); }
    }
    else if (process.env.V5) { if (g.bins.length) idx = Math.floor(Math.random() * g.bins.length); }   // V5: face-down rat deck; returned rats are shuffled back in
    else for (let i = g.bins.length - 1; i >= 0; i--) { if (g.bins[i].rat) { idx = i; break; } }
    if (idx < 0) break;                       // bins exhausted
    const got = g.bins.splice(idx, 1)[0];
    if (got.rat && got.rat._pouch) { g.bins.push({ id: got.rat._pouch.id, rat: got.rat._pouch }); got.rat._pouch = null; }   // a pouched rat went back into the deck with its Pouch Rat
    if (got.rat && got.rat._pillFrom != null) { got.rat.w = got.rat._pillFrom; got.rat._pillFrom = null; got.rat._pillUntil = null; }   // PILL: the pill is discarded when a rat leaves play
    if (got.rat && got.rat._menu && (process.env.FOODFX || '').includes('M') && got.rat._menu.includes(1)) got.rat.w -= 1;
    if (got.rat && got.rat._tuck) { g.discard.push(...got.rat._tuck); got.rat._tuck = null; }
    if (got.rat) got.rat._menu = null;   // MENU: a rat that leaves play drops its Food back into the pile
    if (got.rat && got.rat.kind === 'hog') { got.rat.w = 1; got.rat._ate = null; }
    if (process.env.GROW && got.rat && got.rat.kind !== 'trap' && got.rat.kind !== 'hotrat') { if (got.rat._max == null) got.rat._max = got.rat.kind === 'hog' ? 3 : got.rat.w; got.rat.w = Math.min(1, got.rat._max); }   // GROW (test, 19 Dec): every rat comes out of the deck at weight 1 (0 stays 0); Food grows it to its printed weight
    if (got.rat && got.rat._fat) { got.rat.w -= got.rat._fat; if (process.env.FATHEAT) got.rat.heat -= got.rat._fat; got.rat._fat = 0; }   // FATTEN: the tucked Food goes back to the pile
    if (got.rat) { got.rat._chilliBy = null; got.rat._catShield = false; got.rat._stink = 0; got.rat._tag = 0; }   // placed cards (Hot Chilli, Cat) are discarded when a rat leaves play
    if (got.rat && got.rat._muzzled) { got.rat.prop = got.rat._muzzled; got.rat._muzzled = null; }
    if (got.rat && got.rat._dormant) { got.rat.prop = got.rat._dormant; got.rat._dormant = null; } if (got.rat) { got.rat._awake = false; got.rat._fatAt = null; }   // ACTFOOD: a rat leaving play falls asleep again   // tucked nerfs are discarded when a rat leaves play
    if (got.rat && got.rat._dis) { got.rat.heat -= got.rat._dis; got.rat._dis = 0; }   // fed food is discarded when a Hog leaves play
    if (process.env.ROW && got.rat && got.rat.kind === 'trap' && g._rowReady) {
      // ROW: a Rat Trap turned up for the face-up row snaps into the kitchen of the player whose take caused the refill
      const q = g.players[g.active];
      if (q && q.alive) { (q.traps = q.traps || []).push(got.rat); logAdd(g, `A Rat Trap is turned up and snaps shut in ${q.name}'s kitchen.`); if (global.__v5) global.__v5.trapsIn = (global.__v5.trapsIn || 0) + 1; continue; }
    }
    if (process.env.HEATW && got.rat) { if (!['sewer', 'grub', 'trap', 'hotrat'].includes(got.rat.kind)) got.rat.heat = Math.max(1, got.rat.w); }   // HEATW (test): a rat's heat = its weight
    g.alley.push(got);
  }
  g._rowReady = true;
}
// Take a specific rat out of the Alley by id (or the first if unspecified).
const FOODCOLS = ['red', 'blue', 'green'];
// FOODPILEN (22 Dec): the Food pile is real cards, FOODPILEN of each kind, as in the print. What is left = all of them minus the Food in play
// (hands, closed stalls, the face-up row, dishes, and Food tucked under a Hog). Spent Food is back in the pile. null = the pile is empty.
function foodLeft(g) {
  const n = ING_N(), left = process.env.FOODMIX ? process.env.FOODMIX.split(',').map(Number) : Array(n).fill(+process.env.FOODPILEN),   // FOODMIX: copies of each kind, when some are rarer
  use = i => { if (i >= 0 && i < n) left[i]--; };
  const cards = cs => { for (const c of cs || []) if (c.card === 'food' && c.ing !== undefined) use(c.ing); };
  for (const p of g.players || []) { cards(p.hand); for (const row of p._rows || []) row.forEach(use); for (const r of p.rats || []) { (r._ate || []).forEach(use); (r._menu || []).forEach(use); if (r._pouch) (r._pouch._menu || []).forEach(use); } }
  cards(g.closed); for (const f of g._frow || []) { use(f.ing); cards(f.on); }
  return left.map(x => Math.max(0, x));
}
const beltN = g => process.env.QUEUE === 'P' ? g.players.length : +process.env.QUEUE;   // QUEUE=P: as many Food on the belt as there are players, so the last one is at the end of the belt on your next turn
function foodCol(g) {
  if (process.env.FOODPILEN && process.env.RECIPES && g) {
    const left = foodLeft(g), n = left.reduce((a, b) => a + b, 0); if (!n) return null;
    if (process.env.MYSTERY && Math.random() < 1 / 37) return { ing: -1 };
    let k = Math.floor(Math.random() * n); for (let i = 0; i < left.length; i++) { if (k < left[i]) return { ing: i }; k -= left[i]; }
  }
  return { ...(process.env.FOODTYPES ? { col: FOODCOLS[Math.floor(Math.random() * 3)] } : {}), ...(process.env.RECIPES ? { ing: (process.env.MYSTERY && Math.random() < 1 / 37) ? -1 : Math.floor(Math.random() * ING_N()) } : {}) }; }   // MYSTERY (test, 21 Dec): 1 Mystery Meat (ing -1, wild) in a 37-card pile
// RECIPES (test, 18 Dec): Food cards are ingredients (ING_N types, default 6); 3 recipes of 3 different ingredients are dealt at the start and stay all game
const ING_N = () => +(process.env.INGN || 6);
const ING_NAMES = ['Cheese', 'Bread', 'Chilli', 'Garlic', 'Noodles', 'Fish', 'Rice', 'Egg', 'Onion', 'Pepper'], CAT_NAMES = ['Carb', 'Protein', 'Veg', 'Dairy', 'Spice'], COURSES = ['Starter', 'Main', 'Dessert', 'Side'];   // MENU (test, 23 Dec): Food cards are courses, and the rats hold the menu
// Names are looked up on every read, so a trial table with other rules (CATS off) never changes another table's names
const INGREDIENTS = {}; for (let i = 0; i < ING_NAMES.length; i++) Object.defineProperty(INGREDIENTS, i, { enumerable: true, get: () => (process.env.MENU ? COURSES : process.env.CATS ? CAT_NAMES : ING_NAMES)[i] }); INGREDIENTS['-1'] = 'Mystery Meat';
const RECSIZE = () => +(process.env.RECSIZE || 3);   // RECSIZE (test, 19 Dec): ingredients per recipe, all different
function dealRecipes(g) { const all = []; const n = ING_N(), k = RECSIZE(); const pick = (from, cur) => { if (cur.length === k) { all.push(cur); return; } for (let a = from; a < n; a++) pick(a + 1, [...cur, a]); }; pick(0, []); if (process.env.RECPAIRS && k === 4) for (let a = 0; a < ING_N(); a++) for (let b = 0; b < ING_N(); b++) for (let c = b + 1; c < ING_N(); c++) if (a !== b && a !== c) all.push([a, a, b, c]);   // recipes of 4: a pair + two others
  if (process.env.RECPAIRS && k === 5) for (let a = 0; a < ING_N(); a++) for (let b = 0; b < ING_N(); b++) for (let c = b + 1; c < ING_N(); c++) for (let d = c + 1; d < ING_N(); d++) if (![b, c, d].includes(a)) all.push([a, a, b, c, d]);
  if (process.env.RECPAIRS && k === 3) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) all.push([a, a, b]);   // RECPAIRS (22 Dec): recipes can also be a pair + one other (e.g. 2 Carb + Protein)
  const nr = +(process.env.RECIPEN || 3); let sh = shuffle(all);
  const mx = +(process.env.MAXCAT || 99), onN = d => Math.max(...Array.from({ length: n }, (_, c) => d.filter(r => r.includes(c)).length));   // MAXCAT (22 Dec): no category may be on more than MAXCAT of the dealt recipes (a Food on every recipe jams the table)
  if (process.env.CATS && !process.env.RECANY && nr * k >= n) for (let t = 0; t < 2000 && (new Set(sh.slice(0, nr).flat()).size < n || onN(sh.slice(0, nr)) > mx); t++) sh = shuffle(all);   // every category is on at least one dealt recipe, so no Food is useless (22 Dec)
   if (g) g._recPool = sh.slice(nr, process.env.RECPOOL ? +process.env.RECPOOL : sh.length); return sh.slice(0, nr); }
function takeFromAlley(g, ratId) {
  if (ratId === 'light') { let j = 0; g.alley.forEach((c, k) => { if (c.rat.w < g.alley[j].rat.w || (c.rat.w === g.alley[j].rat.w && c.rat.heat > g.alley[j].rat.heat)) j = k; }); ratId = g.alley[j] && g.alley[j].rat.id; }
  let i = ratId ? g.alley.findIndex(c => c.rat && c.rat.id === ratId) : -1;
  if (i < 0) {   // no choice given: heaviest rat, then coolest
    i = 0;
    g.alley.forEach((c, k) => { const x = g.alley[i].rat; if (c.rat.w > x.w || (c.rat.w === x.w && c.rat.heat < x.heat)) i = k; });
  }
  const c = g.alley.splice(i, 1)[0];
  if (c && c.rat) c.rat._fresh = true; c.rat._home = null;   // drawn from the rat deck: a food-baited Rat Trap may catch it
  refillAlley(g);
  return c || null;
}
function ratToBins(g, p, rat) {
  p.rats = p.rats.filter(r => r.id !== rat.id);
  g.bins.push({ id: rat.id, rat });
}

// ── inspections ──────────────────────────────────────────────────────────────
function fireMole(g, owner, t, label) {
  if (tryWok(g, t)) { logAdd(g, process.env.BLOCKSWAP && !process.env.WOKALL ? `${t.name} greases the inspector's palm: the inspection is cancelled.` : `${t.name} wok-blocks the inspection.`); return; }
  logAdd(g, label ? `${label} inspects ${t.name}: -1 star.` : `Naked Mole Rat inspects ${t.name}: -1 star.`);
  damage(g, t, 1); if (label && process.env.INSPSNAP) inspTake(g, owner, t, null, label);
  tollPay(g, owner, t);
}
// INSPTAKE (test, 24 Dec): an inspection that finds something also takes 1 rat away, back into the rat deck with its Food to the discard pile.
// owner = the inspected stall picks any of its rats; ownbreed = it picks one of the breed inspected; rival = whoever sent the inspector picks one of that breed
function inspTake(g, owner, t, cols, label, chosen) {
  const m = process.env.INSPTAKE; if (!m || !t.alive || g.over) return;
  if (chosen) { const r = t.rats.find(x => x.id === chosen); if (r) takeAway(g, t, r); return; }
  const br = cols || COLOURS.filter(c => (label || '').includes(c)), pool = t.rats.filter(r => r.kind !== 'trap' && (m === 'owner' || (r.col && br.includes(r.col)))); if (!pool.length) return;
  const by = m === 'rival' && owner && owner !== t ? owner : t, want = g._inspPick; g._inspPick = null;
  if (by === t && !t.bot && g.players[g.active] === t && pool.length > 1) { (t._giveUp = t._giveUp || []).push(pool.map(r => r.id)); return; }   // a person who drew a Snap picks the rat they lose
  const open = pool.filter(r => !r._catShield), from = open.length ? open : pool;
  takeAway(g, t, pool.find(x => x.id === want) || (hooks.pickLoss ? hooks.pickLoss(g, t, from, by) : from[0]));
}
function takeAway(g, t, r) {
  if (tryCat(g, t, r)) { logAdd(g, `A Cat hides ${t.name}'s ${r.name} from the inspector.`); return; }
  ratToBins(g, t, r); logAdd(g, `The inspector takes ${t.name}'s ${r.name} away.`); if (global.__v5) global.__v5.taken1 = (global.__v5.taken1 || 0) + 1;
}
function fireScheduled(g, owner, t, cols) {
  if (tryWok(g, t)) { logAdd(g, process.env.BLOCKSWAP && !process.env.WOKALL ? `${t.name} greases the inspector's palm: the inspection is cancelled.` : `${t.name} wok-blocks the inspection.`); return; }
  const d = heatOf(t, cols);
  logAdd(g, d > 0 ? `Scheduled inspection hits ${t.name} for ${d} (${cols.join('/')}).` : `Scheduled inspection finds no ${cols.join('/')} heat at ${t.name}.`);
  damage(g, t, d); if (d > 0) inspTake(g, owner, t, cols);
  // CATCH (test, 15 Dec): an inspection that finds CATCH+ heat also catches the heaviest rat of that breed: it goes back into the rat deck
  if (process.env.CATCH && d >= +process.env.CATCH && t.alive) {
    const pool = t.rats.filter(r => cols.includes(r.col) && r.col);
    if (pool.length) { pool.sort((a, b) => b.w - a.w || b.heat - a.heat); const r = pool[0]; t.rats = t.rats.filter(x => x !== r); g.bins.push({ id: r.id, rat: r }); logAdd(g, `The inspector catches ${t.name}'s ${r.name}: it goes back into the rat deck.`); if (global.__v5) global.__v5.caught = (global.__v5.caught || 0) + 1; }
  }
  tollPay(g, owner, t);
}
// Toll Rat: a RIVAL who inspects you gives you a card (not a Snap you draw yourself)
function tollPay(g, owner, t) {
  if (owner && owner !== t && t.alive && t.rats.some(r => r.prop === 'tax') && owner.hand.length) {
    const ti = process.env.PANTRY ? owner.hand.findIndex(c => c.card !== 'food') : process.env.ONEDISH ? owner.hand.findIndex(c => !c.dish) : 0; if (ti < 0) return;   // Food in a pantry isn't a hand card
    const c = owner.hand.splice(ti, 1)[0];
    t.hand.push(c);
    logAdd(g, `Toll Rat: ${owner.name} pays ${t.name} a card.`);
  }
}
function tryWok(g, t) {
  // 22 Nov swap (BLOCKSWAP): Grease the Palm is the inspection block; Wok Block blocks every other attack
  let i = t.hand.findIndex(c => c.card === (process.env.BLOCKSWAP ? 'grease' : 'wok')); if (i < 0 && process.env.WOKALL) i = t.hand.findIndex(c => c.card === 'wok');   // WOKALL (test, 23 Dec): Wok Block cancels any one card aimed at you, an inspection too, so Grease the Palm can go
  if (i >= 0) { g.discard.push(t.hand.splice(i, 1)[0]); return true; }
  return false;
}
function tryCat(g, t, rat) {
  // Cat is now a buff pre-placed on a rat. If that rat carries a shield, consume it.
  if (rat && rat._catShield) { rat._catShield = false; return true; }
  if (rat && (process.env.FOODFX || '').includes('D') && (rat._menu || []).includes(2)) { rat._menu.splice(rat._menu.indexOf(2), 1); logAdd(g, `The ${rat.name} drops its Dessert and gets away.`); return 'dessert'; }
  return false;
}

function damage(g, t, d, src) {
  if (d <= 0) return;
  t.stars = Math.max(0, t.stars - d);
  if (t.stars <= 0) eliminate(g, t);
}
function eliminate(g, t) {
  if (g._firstElimTurn == null) g._firstElimTurn = g.turn;
  // Inheritance: whoever PLACED an Inheritance marker on this specific
  // player takes 2 of their cards at random when they fall.
  if (t._inheritBy) {
    const q = g.players.find(x => x.id === t._inheritBy);
    if (q && q.alive && process.env.INHERIT === 'rats') {
      // test variant: loot the stall's stock — the inheritor takes its 2 heaviest rats
      const loot = t.rats.slice().sort((a, b) => b.w - a.w).slice(0, 2);
      for (const r of loot) { t.rats = t.rats.filter(x => x.id !== r.id); q.rats.push(r); }
      if (global.__v5) global.__v5.inh = (global.__v5.inh || 0) + 1;
      logAdd(g, `${q.name}'s Inheritance pays off — they loot ${loot.length} rats from ${t.name}'s stall.`);
    } else if (q && q.alive) {
      if (global.__v5) global.__v5.inh = (global.__v5.inh || 0) + 1;
      for (let k = 0; k < 2 && t.hand.length; k++) {
        const i = Math.floor(Math.random() * t.hand.length);
        const ic = t.hand.splice(i, 1)[0]; if (ic.dish) ic.dish = false; q.hand.push(ic);
      }
      logAdd(g, `${q.name}'s Inheritance pays off — they take from ${t.name}'s fallen stall.`);
    }
  }
  if (process.env.REOPEN) {   // REOPEN (test, 21 Dec): no elimination — the inspector shuts the stall, every rat goes back to the rat deck, and it reopens with REOPEN stars (spoons, Food and cards kept)
    for (const r of t.rats) g.bins.push({ id: r.id, rat: r }); for (const r of (t.traps || [])) g.bins.push({ id: r.id, rat: r }); t.traps = []; t.rats = []; t.armed = null;
    t.stars = +process.env.REOPEN; t._reopened = (t._reopened || 0) + 1; if (global.__v5) global.__v5.reopen = (global.__v5.reopen || 0) + 1;
    logAdd(g, `${t.name} is shut down by the inspector, clears out every rat and reopens with ${t.stars} stars.`); return;
  }
  t.alive = false;
  if (g._roundSeen && !g._roundSeen[t.id] && (g._roundCounter || 0) > 0) g._roundCounter--;   // their turn this round won't come
  for (const r of t.rats) g.bins.push({ id: r.id, rat: r });   // rats to rat-bin
  for (const r of (t.traps || [])) g.bins.push({ id: r.id, rat: r }); t.traps = [];
  t.rats = [];
  for (const c of t.hand) if (c.dish) c.dish = false; if (t._claim) { if (g._recPool) g._recPool.push(t._claim); t._claim = null; }   // ONEDISH: a closed stall's recipe goes back to the bottom of the box
  if (process.env.SHEET && !process.env.TUCK) { g.closed = g.closed || []; for (const c of t.hand) g.closed.push(c); }   // the closed stall's cards stay on the table, face-up
  else for (const c of t.hand) g.discard.push(c);   // spent/held cards to discard
  t.hand = [];
  t.armed = null;
  logAdd(g, `${t.name} is shut down!`);
  // Last stall standing is decided the moment the second-last stall closes, so a
  // shared Market Day or a Snap can never knock out everyone at once (no-winner games).
  const left = g.players.filter(x => x.alive);
  if (left.length === 1 && !g.over) { g.over = true; g.winner = left[0].id; logAdd(g, `${left[0].name} is the last stall standing!`); }
}

// Alpha is a defensive rat only — no win condition. While it's in a kitchen,
// none of that kitchen's rats can be Poached (see ratEnters/poach handling).
function checkWin(g, p) {
  // v4.1: Rat King is only crowned at the START of the holder's own turn
  // (startTurn sets g._crown). Everyone gets one round to knock them down.
  // CROWNDECL (test, 13 Dec): you must also have ENDED your previous turn on Rat King weight (you took the crown token)
  // RKDROP (test, 15 Dec): Rat King needs 1 less weight for each closed stall (min 5), so the end game can't stall
  const RKNEED = process.env.RKDROP ? Math.max(5, THR() - g.players.filter(x => !x.alive).length) : THR();
  if (p.alive && g._crown === p.id && winWeight(p, g.turn) >= RKNEED && (!process.env.CROWNDECL || p._crownReady)) {
    // CROWNS (test, 16 Dec): each crowned turn earns a badge; the game ends at CROWNS badges (total, not in a row)
    if (+process.env.CROWNS > 1) { p._badges = (p._badges || 0) + 1; logAdd(g, `${p.name} holds the crown: Golden Spoon ${p._badges} of ${process.env.CROWNS}.`); if (!spoonWin(p)) {
      if (process.env.CROWNPAY && p.rats.length) { const tie = crownTie(p), r = tie.find(x => x.id === g._leave) || (process.env.FEDCOUNT && hooks.pickLoss ? hooks.pickLoss(g, p, tie, p) : tie.slice().sort((a, b) => b.heat - a.heat)[0]); g._leave = null; ratToBins(g, p, r); logAdd(g, `The ${r.name} has eaten its fill and wanders back into the rat deck.`); }   // CROWNPAY (test, 22 Dec): a crown spoon costs your heaviest rat, as a dish costs its Food
      return false; } }
    g.over = true; g.winner = p.id;
    logAdd(g, +process.env.CROWNS > 1 ? `${p.name} wins with ${p._badges} Golden Spoons!` : `${p.name} becomes RAT KING with weight ${weight(p)}!`);
    return true;
  }
  const alive = g.players.filter(x => x.alive);
  if (alive.length <= 1 && g.players.length > 1) {
    g.over = true; g.winner = alive[0] ? alive[0].id : null;
    if (alive[0]) {
      // Only call it "last kitchen standing" if eliminations actually happened.
      const anyElim = g._firstElimTurn != null;
      logAdd(g, anyElim
        ? `${alive[0].name} is the last kitchen standing — everyone else was shut down!`
        : `${alive[0].name} wins.`);
    }
    return true;
  }
  return false;
}

const KINDCOURSE = { boardup: 0, cat: 0, backdoor: 0, lastresort: 0, deepclean: 0, grease: 0, wok: 0, delivery: 1, hotratato: 1, poach: 1, fight: 1, inherit: 1 };
const hooks = {};
module.exports = { crownTie, hooks, spoonWin, foodCol, foodLeft, FOODCOLS,
  // CARDFOOD (test, 21 Dec): every market card is also 1 Food of the category printed on it. 'cook' = only for cooking recipes; 'all' = also for paying Food
  isCardFood: c => !!((process.env.CARDFOOD || process.env.TUCK) && process.env.RECIPES && c && c.card && c.card !== 'food' && c.card !== 'feast' && !c.mdcard && c.card !== 'wd_snap' && c.card !== 'wd_mole'),
  // TUCK (test, 23 Dec): one deck. No Food cards: any market card can be tucked under a rat as the course printed on it. COURSEBY=kind: your own kitchen's cards are Starters, cards that move rats are Mains, nasties and inspections are Desserts
  catOf: c => { if (c.fcat == null) c.fcat = process.env.COURSEBY === 'kind' ? (KINDCOURSE[c.card] ?? (c.ratcard ? 1 : 2)) : Math.floor(Math.random() * ING_N()); return c.fcat; },
  foodIng: c => c.card === 'food' ? c.ing : process.env.TUCK && module.exports.isCardFood(c) ? module.exports.catOf(c) : undefined,
  tidyTuck: g => { if (!process.env.TUCK) return;   // cards whose Food was served or eaten, or whose rat has left, go to the discard pile
    for (const b of [...g.bins, ...g.alley]) if (b.rat && b.rat._pouch) { const j = b.rat._pouch; b.rat._pouch = null; g.bins.push({ id: j.id, rat: j }); }   // the rat in its pouch goes back too, and drops its Food
    for (const b of [...g.bins, ...g.alley]) if (b.rat && b.rat._tuck) { g.discard.push(...b.rat._tuck); b.rat._tuck = null; b.rat._menu = null; }
    for (const p of g.players) for (const r0 of p.rats) for (const r of [r0, r0._pouch]) if (r && r._tuck) { const left = (r._menu || []).slice(); r._tuck = r._tuck.filter(c => { const i = left.indexOf(module.exports.catOf(c)); if (i >= 0) { left.splice(i, 1); return true; } g.discard.push(c); return false; }); } },
  foodVal: c => c.card === 'food' ? 1 : c.card === 'feast' ? 2 : ((process.env.CARDFOOD === 'all' || process.env.TUCK) && module.exports.isCardFood(c)) ? 1 : 0,
  COLOURS, get THRESHOLD() { return THR(); }, STARS, HAND, RATS, CARDS,
  newGame, drawCard, weight, winWeight, heat, heatOf, hasCol, opponents, tribCols, TRIB,
  refillAlley, takeFromAlley, ALLEY_SIZE,
  inspTake, foodW, fedW, beltN, ratEnters, ratToBins, fireMole, fireScheduled, tryCat, damage,
  eliminate, checkWin, logAdd, shuffle, rid, makeRat, deckConfig,
  buildMarketDeck, MARKET_EVENTS, INGREDIENTS, foodCol,
};
