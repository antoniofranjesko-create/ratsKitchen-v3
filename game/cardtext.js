// L5.0: the words and the course of every card in the slim game. Read by the online table (server.js) and the print set (tools/print), so they always say the same.
'use strict';
const COURSES = [
  { name: 'Starter', kind: 'Your own kitchen', color: '#2e7d52', icon: '<svg viewBox="0 0 24 24"><path d="M3 11h18a9 9 0 0 1-18 0z" fill="currentColor"/><path d="M8 21h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8.5 8c-1-1.6 1-2.4 0-4M12.5 8c-1-1.6 1-2.4 0-4M16.5 8c-1-1.6 1-2.4 0-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>' },
  { name: 'Main', kind: 'Moves rats', color: '#b0342a', icon: '<svg viewBox="0 0 24 24"><path d="M3.5 16a8.5 8.5 0 0 1 17 0z" fill="currentColor"/><circle cx="12" cy="5.8" r="1.7" fill="currentColor"/><path d="M2 19.500h20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' },
  { name: 'Dessert', kind: 'Trouble for rivals', color: '#6d4397', icon: '<svg viewBox="0 0 24 24"><path d="M7 12.5 12 22l5-9.500z" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 1 13 0z" fill="currentColor"/><circle cx="12" cy="3.2" r="1.5" fill="currentColor"/></svg>' },
];
const SNAP = { name: 'Fires when drawn', color: '#7d4a1e' };
const CARDS = {
  cat: { t: 'Cat', c: 0, x: 'Put it on one of your rats. The next time a rival\'s card or the inspector would hit that rat, <b>lose the Cat instead</b>.' },
  boardup: { t: 'Board Up', c: 0, x: 'Rivals <b>can\'t attack or inspect</b> your kitchen until your next turn.' },
  wok: { t: 'Wok Block', c: 0, x: 'Play it at any time to <b>cancel one card or inspection</b> aimed at you, a Snap too.' },
  lastresort: { t: 'Last Resort', c: 0, x: '<b>Eat one of your rats:</b> it goes back into the rat deck. Win back stars equal to its <b>printed weight</b>, up to the stars you started with.' },
  delivery: { t: 'Special Delivery', c: 1, x: 'Put the top rat of the rat deck into <b>any kitchen</b> with room. In a rival\'s kitchen it <b>eats 1 Food</b> off one of their rats: you pick which.' },
  hotratato: { t: 'Ratata Quente', c: 1, x: 'Throw one of <b>your rats</b> into a rival\'s kitchen with room. It <b>eats 1 Food</b> off one of their rats: you pick which.' },
  poach: { t: 'Poach', c: 1, x: 'Steal a rat with a <b>printed weight of 1 or 0</b> from a rival, with any Food under it. You need room.' },
  chilli: { t: 'Hot Chilli', c: 2, x: 'Put it on a rival\'s rat. At the start of <b>their</b> next turn, before they score, that rat goes back into the rat deck.' },
  territorial: { t: 'Territorial', c: 2, x: 'Put it on a rival\'s kitchen. <b>No rat can come in</b> until the end of their next turn.' },
  klepto: { t: 'Kleptomaniac', c: 2, x: 'Take a random card from a rival\'s hand.' },
  sched1: { t: 'Scheduled Inspection', c: 2, x: 'Put it in front of you. On your <b>next</b> turn, send the inspector to a rival: they lose stars equal to the <b>heat of their rats of this breed</b>, and you pick 1 of those rats to go back into the rat deck. Not sent that turn? Discard it.' },
  wd_snap: { t: 'Snap Inspection', c: null, x: 'Fires <b>on you</b> as you draw it. If you have rats of this breed: lose <b>1 star</b>, and pick 1 of them to go back into the rat deck.' },
};
const RATS = {
  fat: 'No ability. It just weighs 2.',
  giant: 'No ability. Once it\'s fed, it\'s enough for Rat King by itself.',
  hog: 'Holds up to <b>3 Food</b>. Weighs 1 more for each Food after the first.',
  runner: '<b>When you feed it:</b> draw 1 card.',
  grub: '<b>Start of your turn:</b> if your fed rats weigh less than 4, draw 1 card.',
  plain: '<b>Start of your turn:</b> if you have all 3 breeds, draw 1 card.',
  lookout: '<b>Once a turn:</b> look at the top card of the market deck or the rat deck.',
  breeder: '<b>Once a turn:</b> bring in the top rat of the rat deck as well.',
  pouch: 'One weight-1 rat (not a Hog) can ride in its pouch. There it takes no place and has no heat and no ability. <b>Its weight and Food still count.</b>',
  ratato: 'Weighs nothing. <b>When it comes into a kitchen,</b> its owner draws 1 card.',
  trap: 'Not a rat. It takes one of your places. On your turn, get rid of it: send one of your rats back with it, or discard 1 card.',
};
const plain = h => h.replace(/<[^>]+>/g, '');
module.exports = { COURSES, SNAP, CARDS, RATS, plain };
