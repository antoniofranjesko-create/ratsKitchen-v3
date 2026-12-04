// Game flow, round by round, from the same move events the table client animates.
// Usage: [levers…] node tools/long-mode/flow.js [games] [players]   → JSON on stdout
// Per round (averaged per game that reached it, per alive player where noted):
//   cards: market cards drawn / played; rats: taken in, moved between kitchens, sent back (by cause);
//   attacks aimed at rivals, and how many were blocked; stars lost / won (by cause);
//   kitchen at the end of the round: rats, weight, heat, stars (alive players); turn choices.
const src = require('fs').readFileSync(__dirname + '/../../server.js', 'utf8');
const m = src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);
if (m && !process.env.NODEFAULTS) { const LD = eval('(' + m[1] + ')'); for (const [k, v] of Object.entries(LD)) if (process.env[k] === undefined) process.env[k] = v; }
const E = require('../../game/engine'), A = require('../../game/actions'), EV = require('../../game/events');
const N = +process.argv[2] || 300, P = +process.argv[3] || 4, MAXR = 22;
const ATT = new Set(['mole', 'sched1', 'sched2', 'poach', 'fight', 'klepto', 'hotratato', 'play_ratato', 'muzzle', 'disease', 'stink', 'eartag', 'chilli', 'territorial', 'inherit', 'fire', 'switch', 'snatch']);
const DEF = new Set(['boardup', 'eat_lastresort', 'cat', 'backdoor', 'deepclean', 'food_heal']);
const R = Array.from({ length: MAXR + 1 }, () => ({ games: 0, alivePT: 0, drawn: 0, played: 0, playedAtt: 0, playedDef: 0, ratIn: {}, ratMove: {}, ratOut: {}, starsLost: {}, starsWon: {}, attacks: 0, blocked: 0, choice: {}, kRats: 0, kW: 0, kHeat: 0, kStars: 0, kMaxW: 0, hand: 0, food: 0 }));
const add = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const tot = { games: 0, rounds: 0, last: 0 };
for (let n = 0; n < N; n++) {
  const g = E.newGame(Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'B' + i, bot: true })));
  g._evOn = true; EV.mark(g);
  let guard = 0, lastRound = 0;
  const seen = new Set();
  while (!g.over && guard++ < 1500) {
    const r = Math.min(MAXR, Math.floor(g.turn / P) + 1);
    if (!seen.has(r)) { seen.add(r); R[r].games++; }
    A.startTurn(g); if (g.over) { EV.mark(g, { k: 'sync' }); }
    else {
      const p = g.players[g.active];
      if (p.alive) { R[r].alivePT++; A.botTurn(g); }
      if (!g.over) A.endTurn(g);          // always pass the turn on (a Snap can knock the active player out)
      EV.mark(g, { k: 'sync' });
    }
    // read this turn's events
    for (const e of g._ev || []) {
      const cause = e.k === 'play' ? (e.type || 'play') : e.k === 'wok' ? 'wok' : e.k;
      if (e.k === 'play') {
        if (['v5rat', 'v5card', 'v5food'].includes(e.type)) add(R[r].choice, e.type);
        else if (e.type !== 'end' && e.type !== 'feed') {
          R[r].played++;
          if (ATT.has(e.type)) { R[r].playedAtt++; if (e.target && e.target !== e.by) R[r].attacks++; }
          if (DEF.has(e.type)) R[r].playedDef++;
          if (e.moves.some(mv => mv.t === 'card' && (mv.key === 'grease') && mv.from !== 'h:' + e.by)) R[r].blocked++;
        }
      }
      if (e.k === 'wok') { R[r].attacks++; R[r].blocked++; }
      for (const mv of e.moves) {
        if (mv.t === 'card' && mv.from === 'deck' && mv.to.startsWith('h:')) R[r].drawn++;
        if (mv.t === 'rat') {
          if (mv.from === 'ratdeck' && mv.to.startsWith('k:')) add(R[r].ratIn, cause);
          else if (mv.from.startsWith('k:') && mv.to.startsWith('k:')) add(R[r].ratMove, cause);
          else if (mv.from.startsWith('k:') && mv.to === 'ratdeck') add(R[r].ratOut, cause === 'sync' || cause === 'endturn' ? 'kitchen full' : cause);
        }
        if (mv.t === 'stars') { if (mv.d < 0) add(R[r].starsLost, cause === 'draw' ? 'snap (drawn)' : cause, -mv.d); else add(R[r].starsWon, cause, mv.d); }
      }
    }
    g._ev = [];
    // end of round snapshot
    const r2 = Math.floor(g.turn / P) + 1;
    if (r2 !== r || g.over) {
      const al = g.players.filter(x => x.alive);
      for (const x of al) { R[r].kRats += x.rats.length; const w = E.weight(x); R[r].kW += w; R[r].kHeat += x.rats.reduce((s, y) => s + y.heat, 0); R[r].kStars += x.stars; R[r].hand += x.hand.filter(c => c.card !== 'food').length; R[r].food += x.hand.filter(c => c.card === 'food').length; }
      R[r].kMaxW += Math.max(0, ...al.map(x => E.weight(x)));
      R[r].alive = (R[r].alive || 0) + al.length;
      lastRound = r;
    }
  }
  tot.games++; tot.rounds += g.turn / P;
  const w = g.players.find(x => x.id === g.winner); if (w && E.weight(w) < E.THRESHOLD) tot.last++;
}
const out = { P, N, meanRounds: +(tot.rounds / tot.games).toFixed(1), last: Math.round(100 * tot.last / tot.games), rounds: [] };
for (let r = 1; r <= MAXR; r++) {
  const x = R[r]; if (!x.games) continue;
  const pg = v => +(v / x.games).toFixed(2), pa = v => +(v / Math.max(1, x.alive || 0)).toFixed(2);
  const obj = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, pg(v)]));
  out.rounds.push({ r, games: x.games, alive: +((x.alive || 0) / x.games).toFixed(2), drawn: pg(x.drawn), played: pg(x.played), playedAtt: pg(x.playedAtt), playedDef: pg(x.playedDef), attacks: pg(x.attacks), blocked: pg(x.blocked),
    choice: obj(x.choice), ratIn: obj(x.ratIn), ratMove: obj(x.ratMove), ratOut: obj(x.ratOut), starsLost: obj(x.starsLost), starsWon: obj(x.starsWon),
    kRats: pa(x.kRats), kW: pa(x.kW), kHeat: pa(x.kHeat), kStars: pa(x.kStars), kMaxW: pg(x.kMaxW), hand: pa(x.hand), food: pa(x.food) });
}
console.log(JSON.stringify(out));
