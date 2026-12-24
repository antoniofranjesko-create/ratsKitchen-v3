// Move events for the table client: what moved where, so the board can animate it.
// mark(g, info) compares where every rat and market card is now with the last mark
// and records the differences as one event. Cheap: ~150 ids per snapshot.
'use strict';

function snap(g) {
  const loc = {};   // id -> place: player id | 'deck' | 'discard' | 'ratdeck'
  const key = {};   // id -> card key (market cards) or rat summary
  const rat = {};
  for (const p of g.players) {
    for (const c of p.hand) { loc[c.id] = 'h:' + p.id; key[c.id] = c.ratcard ? 'hotrat' : c.card; }
    for (const r0 of p.rats) for (const r of [r0, r0._pouch]) if (r) for (const c of r._tuck || []) { loc[c.id] = 'k:' + p.id; key[c.id] = c.card; }   // a card fed to a rat lies face up under it
    for (const r of p.rats) { loc[r.id] = 'k:' + p.id; rat[r.id] = { kind: r.kind, name: r.name, w: r.w, heat: r.heat, col: r.col || null }; }
  }
  for (const c of g.deck) { loc[c.id] = 'deck'; key[c.id] = c.rat ? 'hotrat' : c.card; }
  for (const c of g.discard) { loc[c.id] = 'discard'; key[c.id] = c.rat ? 'hotrat' : c.card; }
  for (const b of g.bins) if (b.rat) { loc[b.rat.id] = 'ratdeck'; rat[b.rat.id] = { kind: b.rat.kind, name: b.rat.name, w: b.rat.w, heat: b.rat.heat, col: b.rat.col || null }; }
  for (const b of (g.alley || [])) if (b.rat) { loc[b.rat.id] = 'ratdeck'; rat[b.rat.id] = { kind: b.rat.kind, name: b.rat.name, w: b.rat.w, heat: b.rat.heat, col: b.rat.col || null }; }
  const stars = {}, alive = {};
  for (const p of g.players) { stars[p.id] = p.stars; alive[p.id] = p.alive; }
  return { loc, key, rat, stars, alive, market: g.market ? g.market.event + ':' + (g._round || 0) : null, discardN: g.discard.length };
}

// where an id that vanished went: Food goes back to its pile, anything else to the discard
function placeOf(s, id) { return s.loc[id] || (s.key[id] === 'food' ? 'food' : 'gone'); }

function diff(a, b, g) {
  const moves = [];
  const ids = new Set([...Object.keys(a.loc), ...Object.keys(b.loc)]);
  for (const id of ids) {
    const from = a.loc[id] || (b.key[id] === 'food' ? 'food' : (b.rat[id] ? 'ratdeck' : 'deck'));
    const to = b.loc[id] || (a.key[id] === 'food' ? 'food' : (a.rat[id] ? 'ratdeck' : 'gone'));
    if (from === to) continue;
    if (a.rat[id] || b.rat[id]) {
      if (from === 'ratdeck' && to === 'gone') continue;
      moves.push({ t: 'rat', id, from, to: to === 'gone' ? 'ratdeck' : to, rat: b.rat[id] || a.rat[id] });
    } else {
      // a market card leaving the deck because of a reshuffle is not a move worth showing
      if (from === 'discard' && to === 'deck') continue;
      moves.push({ t: 'card', id, from, to: to === 'gone' ? 'discard' : to, key: b.key[id] || a.key[id] });
    }
  }
  // cards first (the play), then rats, in a stable order
  moves.sort((x, y) => (x.t === y.t ? 0 : x.t === 'card' ? -1 : 1));
  for (const pid of Object.keys(b.stars)) {
    const d = (b.stars[pid] || 0) - (a.stars[pid] || 0);
    if (d) moves.push({ t: 'stars', pid, d });
    if (a.alive[pid] && !b.alive[pid]) moves.push({ t: 'out', pid });
  }
  if (b.market && b.market !== a.market && g.market) moves.push({ t: 'market', event: g.market.event, name: g.market.name, desc: g.market.desc });
  return moves;
}

function mark(g, info) {
  if (!g._evOn) return;   // only the online server records events; sims skip this
  const now = snap(g);
  if (!g._snap) { g._snap = now; return; }
  const moves = diff(g._snap, now, g);
  g._snap = now;
  if (!moves.length && (!info || info.k === 'sync') && !(g._forageQ && g._forageQ.length)) return;
  g._ev = g._ev || [];
  g._evSeq = (g._evSeq || 0) + 1;
  const forage = g._forageQ && g._forageQ.length ? g._forageQ.splice(0) : null;   // Food from rats' Food conditions, shown on the rat
  g._ev.push(Object.assign({ seq: g._evSeq, round: g._round || 0 }, info || {}, { moves }, forage ? { forage } : {}));
  if (g._ev.length > 80) g._ev.splice(0, g._ev.length - 80);
}

// One viewer's copy: a card in someone else's hand stays face-down.
function forViewer(ev, viewerId, since) {
  const out = [];
  for (const e of ev || []) {
    if (since != null && e.seq <= since) continue;
    const moves = e.moves.map(m => {
      if (m.t !== 'card') return m;
      const seen = m.to.startsWith('k:') || m.from.startsWith('k:') || m.to === 'discard' || m.from === 'discard' || m.to === 'h:' + viewerId || m.from === 'h:' + viewerId || m.key === 'food';
      return seen ? m : Object.assign({}, m, { key: null });
    });
    out.push(Object.assign({}, e, { moves }));
  }
  return out;
}

module.exports = { mark, forViewer };
