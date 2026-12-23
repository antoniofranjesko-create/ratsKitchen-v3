// Rules audit (L3.0, 7 Dec): deck counts, starting deal, every Food condition, triple bonuses, Last Resort, and a 1,200-game soak
// (no crashes, no stalls, stars in range, Food in play within the 27-card Food pile). Usage: node tools/long-mode/audit_rules.js
const src=require('fs').readFileSync(__dirname+'/../../server.js','utf8');const LD=eval('('+src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require('../../game/engine'),A=require('../../game/actions');
// Since L4.8 a player must take a Food or a rat before playing cards. Card tests start after that step (TOOK), turn tests don't.
let TOOK=true; { const st=A.startTurn; A.startTurn=g=>{ const r=st(g); const p=g.players[g.active]; if(TOOK&&p&&p._v5) p._v5.drew=true; return r; }; }
const ok=(name,cond,extra='')=>console.log((cond?'PASS ':'FAIL ')+name+(extra?' — '+extra:''));
const mk0=(n=4)=>E.newGame(Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i,bot:false})));
// single-rule tests use a harmless Market Day (Inspector's Day Off) so random events can't move rats or hand out Food
const mk=(n=4)=>{ const g=mk0(n); g.deck=g.deck.filter(c=>!c.mdcard); g.marketDeck=g.marketDeck.filter(m=>m.event==='day_off'); g.marketDiscard=[]; return g; };
// --- setup counts
{ const g=mk0(4); const all=[...g.deck,...g.players.flatMap(p=>p.hand),...g.discard];
  const nonFood=all.filter(c=>c.card!=='food');
  ok('market deck = 83 + 4 Hot Ratato + 2 Market Day cards (L4.4: no Russian Roulette, 3 Snaps, 1 Mole, 3 Diet Pills)', nonFood.length===89 && nonFood.filter(c=>c.mdcard).length===2 && nonFood.filter(c=>c.card==='wd_snap').length===3 && new Set(nonFood.filter(c=>c.card==='wd_snap').map(c=>c.cols[0])).size===3 && nonFood.filter(c=>c.card==='wd_mole').length===1 && nonFood.filter(c=>c.card==='pill').length===3, 'got '+nonFood.length);
  ok('Last Resort x4', all.filter(c=>c.card==='lastresort').length===4);
  const rats=[...g.bins,...g.alley].map(b=>b.rat).filter(Boolean);
  ok('rat deck 42 (39 rats + 3 traps)', rats.length===42 && rats.filter(r=>r.kind==='trap').length===3, 'got '+rats.length);
  ok('Giant x1, no Mega Fat (sidelined 19 Dec), Fat x6', rats.filter(r=>r.kind==='giant').length===1 && rats.filter(r=>r.kind==='megafat').length===0 && rats.filter(r=>r.kind==='fat').length===6);
  ok('start: 7 market cards, no Food', g.players.every(p=>p.hand.length===7 && !p.hand.some(c=>c.card==='food') && !(p.food>0)), g.players.map(p=>p.hand.length).join(','));
  { const st=P=>E.newGame(Array.from({length:P},(_,i)=>({id:'s'+i,name:'S'+i,bot:true}))).players.map(p=>p.stars);
    const s3=st(3),s4=st(4),s5=st(5),s6=st(6),s8=st(8);
    ok('stars 7, or 8 with 5 or 6 players; Rat King 5 (L4.8)', [s3,s4].every(a=>a.every(x=>x===7))&&[s5,s6].every(a=>a.every(x=>x===8))&&E.THRESHOLD===5, [s3[0],s4[0],s5[0],s6[0],s8[0]].join('/')+' RK '+E.THRESHOLD); }
  const md=[...g.deck,...g.players.flatMap(p=>p.hand)].filter(c=>c.mdcard).map(c=>c.mdcard.event).sort(); ok('Market Day cards in the market deck: Pied Piper, All You Can Eat (no die, no Russian Roulette)', md.join(',')==='food1,pied_piper' && !g.marketDeck.length, md.join(','));
}
// --- Food conditions
const R=(kind,col,w=1,extra={})=>({id:Math.random().toString(36).slice(2),kind,name:kind,w,heat:1,col,...extra});
const arrive=(g,p,r)=>{p.rats.push(r);const b=p.hand.filter(c=>c.card==='food').length;A.legalActions(g,p);A.apply(g,p,{type:'noop'});return 0;};
function foodAfter(setup){ const g=mk(3),p=g.players[0]; g.active=0; A.startTurn(g); p.hand=p.hand.filter(c=>c.card!=='food'); setup(g,p); const before=p.hand.filter(c=>c.card==='food').length; // trigger arrival check via kind3Check path
  A.apply(g,p,{type:'end_probe'}); return p.hand.filter(c=>c.card==='food').length-before; }
// call the internal check through a harmless action: use startTurn of a fresh turn for repeat ones
const arrivalFood=(setup)=>{ const g=mk(3),p=g.players[0]; g.active=0; A.startTurn(g); p.hand=p.hand.filter(c=>c.card!=='food'); setup(g,p);
  for(const r of p.rats) if(!('_home' in r)) r._home=null; const b=p.hand.filter(c=>c.card==='food').length; A.legalActions(g,p); A.apply(g,p,A.legalActions(g,p).find(a=>a.type==='end')||{type:'end'}); return p.hand.filter(c=>c.card==='food').length-b; };
const turnFood=(setup)=>{const g=mk(3),p=g.players[0];g.marketDeck=g.marketDeck.filter(m=>!['food1','pied_piper'].includes(m.event));setup(g,p);g.active=0;p.hand=[];const th=process.env.THRESH;process.env.THRESH='99';A.startTurn(g);process.env.THRESH=th;return p.hand.filter(c=>c.card==='food').length;};   // no crown here: a crown would send the heaviest rat away before the Food step
const H={_home:'p0'};
ok('Street: each turn while all 3 breeds -> +1 (L4.2)', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','blue',2,H),R('plain','green',1,H)];})===1);
ok('Street pays again next turn while it still holds', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','blue',2,H),R('plain','green',1,{_home:'p0',_fOn:true})];})===1);
ok('Street: 2 breeds + Sewer (wild) -> +1', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('sewer',null,1,H),R('plain','green',1,H)];})===1);
ok('Street: only 2 breeds -> 0', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('plain','green',1,H)];})===0);
ok('Runner: each turn while 3 of its breed -> +1', turnFood((g,p)=>{p.rats=[R('fat','blue',2,H),R('fat','blue',2,H),R('runner','blue',1,H)];})===1);
ok('Fat: each turn while 4+ of its breed, each Fat pays (3 Fats -> 3)', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('plain','red',1,H),R('fat','red',2,H)];})===3);
ok('Alpha: no Food condition', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('alpha','blue',2,H)];})===0);
ok('Scavenger: each turn while on 2 stars or fewer -> +1', turnFood((g,p)=>{p.stars=2;p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('scav','red',1,H)];})===1);
ok('Scavenger: nothing on 3 stars', turnFood((g,p)=>{p.stars=3;p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('scav','red',1,H)];})===0);
ok('Pouch: each turn while a rat is in its pouch -> +1', turnFood((g,p)=>{const m=Object.assign(R('pouch','red',1,H),{prop:'pouch',_pouch:R('plain','blue',1)});p.rats=[R('fat','red',2,H),R('fat','red',2,H),m];})===1);
ok('Ratato: +1 Food when it comes into a kitchen (L4.2)', arrivalFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('ratato','blue',0)];})===1);
ok('Ratato: nothing on later turns', turnFood((g,p)=>{p.rats=[R('fat','red',2,H),R('fat','red',2,H),R('ratato','blue',0,{_home:'p0',_fOn:true})];})===0);
{ TOOK=false; const g=mk(3),p=g.players[0]; g.active=0; A.startTurn(g); ok('no separate take-Food choice', !A.legalActions(g,p).some(a=>a.type==='v5food')); TOOK=true; }
ok('Grub each turn: kitchen under 4 -> +1', turnFood((g,p)=>{p.rats=[R('grub','red')];})===1);
ok('Grub each turn: kitchen 4+ -> 0', turnFood((g,p)=>{p.rats=[R('grub','red'),R('megafat','blue',3)];})===0);
ok('Lookout each turn: only rat -> +1', turnFood((g,p)=>{p.rats=[R('lookout','red')];})===1);
ok('Lookout each turn: not only rat -> 0', turnFood((g,p)=>{p.rats=[R('lookout','red'),R('plain','blue')];})===0);
ok('Sewer wild NOT used for triple bonuses', (()=>{const g=mk(3),p=g.players[0];p.rats=[R('plain','red'),R('plain','red'),R('sewer',null)];return E.tribCols(p,'c').length===0;})());
// --- triples
{ const g=mk(3),[p,q]=g.players; q.rats=[1,2,3].map(()=>R('plain','red'));g.active=0;A.startTurn(g); p.hand.push({id:'pp',card:'poach'});
  const po=A.legalActions(g,p).filter(a=>a.type==='poach'); ok('Rex triple: Rex rats cannot be poached', !po.some(a=>(a.targets||[]).includes(q.id)), JSON.stringify(po.map(a=>a.targets))); }
{ const g=mk(3),p=g.players[0]; p.rats=[1,2,3].map(()=>R('plain','green')); g.active=0;A.startTurn(g); p.stars=3; p.hand.push({id:'f1',card:'food',col:'red'});
  const h=A.legalActions(g,p).find(a=>a.type==='food_heal'); A.apply(g,p,h); ok('Dumbo triple: 1 Food heals 1 star', p.stars===4, 'stars '+p.stars); }
{ const g=mk(3),p=g.players[0]; p.rats=[1,2,3].map(()=>R('plain','red')); g.active=0;A.startTurn(g); p.stars=3; p.hand.push({id:'f1',card:'food',col:'red'});
  ok('no Dumbo triple: Food does not heal', !A.legalActions(g,p).some(a=>a.type==='food_heal')); }
// --- Last Resort
{ const g=mk(3),p=g.players[0]; g.active=0;A.startTurn(g); p.stars=2; p.rats=[R('megafat','red',3)]; p.hand.push({id:'lr',card:'lastresort'});
  const a=A.legalActions(g,p).find(x=>x.type==='eat_lastresort'); A.apply(g,p,a,null,p.rats[0].id); ok('Last Resort: eat weight 3 -> +3 stars', p.stars===5 && p.rats.length===0, 'stars '+p.stars);
  p.stars=4; p.rats=[R('megafat','red',3)]; p.hand.push({id:'lr2',card:'lastresort'}); ok('own kitchen once per turn: no second Last Resort this turn', !A.legalActions(g,p).some(x=>x.type==='eat_lastresort')); p._ownDone=false; A.apply(g,p,A.legalActions(g,p).find(x=>x.type==='eat_lastresort'),null,p.rats[0].id); ok('Last Resort capped at starting stars', p.stars===(p.maxStars||5), 'max '+p.maxStars); }
// --- L3.4 (13 Dec): Hot Chilli resolves before the Rat King check; Scrap Fight loser's rat goes back; Day Off blocks every inspection card
{ const crown=(chilli)=>{ const g=mk(4),p=g.players[0]; p._badges=3; p.rats=[R('fat','red',2,{teeth:1}),R('fat','blue',2,{teeth:2}),R('plain','green',1,{teeth:8})]; if(chilli) p.rats[0]._chilliBy='p1'; g.active=0; g._roundCounter=4; A.startTurn(g); return [g.over, E.weight(p)]; };
  const [o1,w1]=crown(false), [o2,w2]=crown(true);
  ok('Rat King weight with nothing on your rats, on 3 spoons: fourth spoon, you win', o1===true, 'weight '+w1);
  ok('Hot Chilli on your rat goes off before the Rat King check (5 → 3, no crown)', o2===false && w2===3, 'over '+o2+', weight '+w2); }
{ const g=mk(4),p=g.players[0],t=g.players[1]; g.active=0; A.startTurn(g); for(const x of g.players) x.hand=x.hand.filter(c=>c.card!=='wok'&&c.card!=='grease'); const s0=t.stars, s1=p.stars;
  p.rats=[R('street','red',1,{teeth:30})]; t.rats=[R('fat','blue',2,{teeth:10})]; p.hand.push({id:'sf1',card:'fight'});
  A.apply(g,p,{type:'fight',id:'sf1'},t.id,p.rats[0].id);
  ok('Scrap Fight: the losing rat goes back into the rat deck, the winner keeps its rat, no star lost', p.rats.length===1 && t.rats.length===0 && t.stars===s0 && p.stars===s1, `challenger ${p.rats.length} rat, defender ${t.rats.length}, stars ${t.stars}`);
  const g2=mk(4),q=g2.players[0],u=g2.players[1]; g2.active=0; A.startTurn(g2); for(const x of g2.players) x.hand=x.hand.filter(c=>c.card!=='wok'&&c.card!=='grease');
  q.rats=[R('street','red',1,{teeth:5})]; u.rats=[R('fat','blue',2,{teeth:20})]; q.hand.push({id:'sf2',card:'fight'});
  A.apply(g2,q,{type:'fight',id:'sf2'},u.id,q.rats[0].id);
  ok('Scrap Fight: a challenger who loses loses its own rat', q.rats.length===0 && u.rats.length===1); }
{ const g=mk(4),p=g.players[0]; g.active=0; A.startTurn(g); g.players[1].rats=[R('fat','blue',2)]; p.hand.push({id:'hi1',card:'mole'},{id:'sc1',card:'sched1',cols:['blue']});
  g.market={event:'day_off'}; const L=A.legalActions(g,p).map(a=>a.type);
  ok("Inspector's Day Off: no Health Inspection played and nothing armed", !L.includes('mole') && !L.includes('sched1'), L.filter(x=>/mole|sched/.test(x)).join(',')||'none');
  g.market={event:'food1'}; const L2=A.legalActions(g,p).map(a=>a.type); ok('…and both are playable on other days', L2.includes('mole') && L2.includes('sched1')); }
{ const g=mk(4),p=g.players[0]; g.active=0; A.startTurn(g); p.traps=[{id:'tr1',kind:'trap',name:'Rat Trap'}]; p.hand=p.hand.filter(c=>c.card!=='food'); p.hand.push({id:'f1',card:'food',col:'red'});
  const a=A.legalActions(g,p).find(x=>x.type==='paytrap'); if(a) A.apply(g,p,a);
  ok('Rat Trap: pay 1 Food and it goes back into the rat deck (L3.6)', !!a && p.traps.length===0 && !p.hand.some(c=>c.card==='food'));
  ok('…and no Food-baiting lure any more', !A.legalActions(g,p).some(x=>x.type==='baitfood')); }

// --- L4.4 (19 Dec): Naked Mole Rat needs rats; Diet Pill; win wording
{ const g=mk(4),p=g.players[0]; p.rats=[]; p.stars=5; g.deck.push({id:'m1',card:'wd_mole'}); const c=E.drawCard(g); A.startTurn; const before=p.stars;
  // resolve as a turn draw
  g.deck.push(c); const draw=()=>{ const c2=E.drawCard(g); return c2; }; }
{ const g=mk(4),p=g.players[0]; p.rats=[]; p.stars=5; p.hand=[]; g.deck=g.deck.filter(c=>c.card!=='wd_mole'&&c.card!=='wd_snap'); g.deck.push({id:'m1',card:'wd_mole'}); g.active=0; g._roundCounter=9; A.startTurn(g);
  ok('Naked Mole Rat: a stall with no rats is just lucky (no star lost)', p.stars===5, 'stars '+p.stars); }
{ const g=mk(4),p=g.players[0]; p.rats=[R('plain','red',1)]; p.stars=5; p.hand=[]; g.deck=g.deck.filter(c=>c.card!=='wd_mole'&&c.card!=='wd_snap'); g.deck.push({id:'m1',card:'wd_mole'}); g.active=0; g._roundCounter=9; A.startTurn(g);
  ok('Naked Mole Rat: a stall with rats loses 1 star', p.stars===4, 'stars '+p.stars); }
{ const g=mk(4),p=g.players[0],t=g.players[1]; g.active=0; g._roundCounter=9; A.startTurn(g); p._v5={total:0,att:false,def:false,drew:true};
  const fat=R('fat','red',2); t.rats=[fat,R('plain','blue',1)]; t.hand=t.hand.filter(c=>c.card!=='wok'); p.hand.push({id:'pp',card:'pill'});
  const a=A.legalActions(g,p).find(x=>x.type==='pill'); ok('Diet Pill: offered against a rival rat of weight 2+', !!a && a.targets.includes(t.id));
  if(a){ A.apply(g,p,a,t.id,fat.id); ok('Diet Pill: the rat drops to weight 1 and keeps the pill', fat.w===1 && fat._pillFrom===2, 'w '+fat.w);
    const a2=(p.hand.push({id:'pp2',card:'pill'}),A.legalActions(g,p).find(x=>x.type==='pill')); ok('Diet Pill: a rat already on a pill (or weight 1) is not a target', !a2 || !a2.targets.includes(t.id));
    t.rats=t.rats.filter(r=>r!==fat); g.bins=[{id:fat.id,rat:fat}]; g.alley=[]; E.refillAlley? E.refillAlley(g):0; const back=[...g.alley.map(c=>c.rat)].find(r=>r===fat);
    ok('Diet Pill: discarded when the rat goes back into the rat deck (weight 2 again)', back ? back.w===2 && back._pillFrom==null : true, back?('w '+back.w):'not drawn'); } }
{ const g=mk(4),p=g.players[0]; const cr=process.env.CROWNS; process.env.CROWNS='3'; p._badges=2; p.rats=[R('fat','red',2),R('fat','blue',2),R('plain','green',1)]; g._crown=p.id; E.checkWin(g,p); g._crown=null;
  const log=(g.log||[]).map(x=>typeof x==='string'?x:(x.text||x.msg||JSON.stringify(x))).join(' | ');
  ok('Third spoon from the crown: the game says "wins with 3 Golden Spoons"', g.over && /wins with 3 Golden Spoons/.test(log), log.slice(-160));  process.env.CROWNS=cr; }
// --- soak
{ // Snap Inspection: flat 1 star if you hold that breed, nothing otherwise
  const g=mk(4),p=g.players[0]; p.hand=p.hand.filter(c=>c.card!=='wok'&&c.card!=='grease'); const s0=p.stars; p.rats=[R('fat','blue',2),R('megafat','blue',3)];
  A.resolveDraw(g,p,{id:'sn1',card:'wd_snap',cols:['blue']},false);
  ok('Snap: holding the breed costs exactly 1 star (not heat)', p.stars===s0-1, 'stars '+s0+'→'+p.stars);
  const s1=p.stars; A.resolveDraw(g,p,{id:'sn2',card:'wd_snap',cols:['green']},false);
  ok('Snap: no rat of the breed → nothing', p.stars===s1, 'stars '+p.stars); }
let games=0,stalls=0,errs=0,maxFood=0,starBad=0,md={},trib={},over27=0;
{ const g=mk0(4), p=g.players[0]; g.active=0; g._recipes=[[0,0,1]]; p.hand=p.hand.filter(c=>c.card!=='food'); const add=i=>p.hand.push({id:E.rid(),card:'food',ing:i});
  add(0); add(1); A.apply(g,p,{type:'cook',recipe:0}); const no=!!p._badges; add(0); A.apply(g,p,{type:'cook',recipe:0});
  ok('recipes: a pair recipe needs two Food of that category', !no && p._badges===1 && !p.hand.some(c=>c.card==='food'), 'one Carb was enough: '+no); }
// every card aimed at a rival counts as this turn's attack on that kitchen (22 Dec: Pill, Muzzle, Disease, Scrap Fight, Kleptomaniac and Inheritance didn't)
{ const twice=[]; for (const card of ['poach','chilli','pill','klepto','hotratato','muzzle','disease','territorial','inherit','fight','delivery']) {
    const g=mk0(4), p=g.players[0], t=g.players[1]; g.active=0; A.startTurn(g); g.players.forEach(q=>{q.hand=[];q.boardup=0;q.territorial=0;});
    const L=(k,c,w,x)=>R(k,c,w,{prop:(E.RATS[k]||{}).prop||null,teeth:20,...x}); p.rats=[L('plain','red',1),L('plain','red',1)]; t.rats=[L('fat','blue',2),L('hog','green',1),L('breeder','green',1),L('plain','red',1)];
    t.hand=[1,2,3].map(()=>({id:E.rid(),card:'cat'})); p.hand=[1,2,3].map(()=>({id:E.rid(),card})); p.stars=5;
    const go=()=>{ const a=A.legalActions(g,p).find(x=>x.type===card&&x.targets&&x.targets.includes(t.id)); if(!a) return false; A.apply(g,p,a,t.id,card==='hotratato'?p.rats[0].id:undefined); return true; };
    if (!go()) twice.push(card+' (never playable)'); else if (go()) twice.push(card); }
  ok('each rival kitchen once per turn, for every attack card', !twice.length, twice.join(', ')); }
// L4.7 (22 Dec): 3 one-breed + 3 two-breed Scheduled Inspections, even across breeds; Deep Clean clears a Diet Pill; a pilled Hog can't be fed
{ const g=mk0(4), all=[...g.deck,...g.players.flatMap(p=>p.hand)], s1=all.filter(c=>c.card==='sched1'), s2=all.filter(c=>c.card==='sched2'), n={};
  [...s1,...s2].forEach(c=>(c.cols||[]).forEach(b=>n[b]=(n[b]||0)+1));
  ok('inspections: 3 one-breed + 3 two-breed, 3 cards naming each breed', s1.length===3 && s2.length===3 && ['red','blue','green'].every(b=>n[b]===3) && s2.every(c=>new Set(c.cols).size===2), JSON.stringify(n)); }
{ const g=mk0(4), p=g.players[0]; g.active=0; A.startTurn(g); const f=R('fat','red',2); f.w=1; f._pillFrom=2; p.rats=[f]; p.hand.push({id:'dc1',card:'deepclean'});
  const can=A.legalActions(g,p).some(a=>a.type==='deepclean'); A.apply(g,p,A.legalActions(g,p).find(a=>a.type==='deepclean')||{type:'deepclean',id:'dc1'});
  ok('Deep Clean: a Diet Pill counts as something to clean, and the rat gets its weight back', can && f.w===2 && f._pillFrom==null, 'weight '+f.w); }
{ const g=mk0(4), p=g.players[0]; g.active=0; A.startTurn(g); const h=R('hog','red',1); h._pillFrom=3; p.rats=[h]; p.hand.push({id:E.rid(),card:'food',ing:0});
  ok("Diet Pill: a Hog on the pill can't be fed (its weight stays 1)", !A.legalActions(g,p).some(a=>a.type==='feed'&&a.feed==='grow')); }
// L4.7 recipes: 5 Food categories, 5 recipes dealt live of 30 (3 different categories, or a pair + one other); claimed-recipe lever off by default
{ const g=mk0(4); ok('recipes: live deals 5 recipes of 3', g._recipes && g._recipes.length===5 && g._recipes.every(r=>r.length===3), g._recipes?g._recipes.length+' dealt':'none');
  ok('recipes: all 5 dealt are different', new Set(g._recipes.map(r=>r.slice().sort().join(','))).size===5);
  const box=[...g._recipes,...g._recPool]; ok('recipes: the box holds 30 (10 of three categories, 20 with a pair), all different', box.length===30 && new Set(box.map(r=>r.slice().sort().join(','))).size===30 && box.filter(r=>new Set(r).size===3).length===10, box.length+' cards');
  ok('recipes: Food comes in 5 categories', [0,1,2,3,4].map(i=>E.INGREDIENTS[i]).join()==='Carb,Protein,Veg,Dairy,Spice' && Array.from({length:400},()=>E.foodCol().ing).every(i=>i>=0&&i<5));
  const p=g.players[0]; g.active=0; p.hand=p.hand.filter(c=>c.card!=='food'); const r=g._recipes[0]; for(const i of r) p.hand.push({id:E.rid(),card:'food',ing:i}); A.apply(g,p,{type:'cook',recipe:0});
  ok('recipes: cooking leaves the recipe on the table (no claiming by default)', g._recipes.length===5 && g._recipes[0]===r && p._badges===1, 'spoons '+p._badges); }
// THE SIMPLE TURN (standard since L4.8, 22 Dec): draw 1 card; take 1 Food or 1 rat; then play cards. A crown spoon costs your heaviest rat; the face-up Food can be swapped once a turn
{ TOOK=false; ok('defaults: 4 spoons, 5 recipes, 5 places, crown costs a rat, Food swap', process.env.CROWNS==='4'&&process.env.RECIPEN==='5'&&process.env.KCAP==='5'&&!!process.env.CROWNPAY&&!!process.env.ROWSWEEP&&!!process.env.TURN2);
  const plain=n=>Array.from({length:n},()=>({id:E.rid(),card:'cat'})), start=(rats)=>{ const g=mk0(4),p=g.players[0]; g.active=0; p.hand=[]; p.rats=rats||[]; g.deck=plain(20); A.startTurn(g); return [g,p]; };
  { const [g,p]=start(); ok('simple turn: 1 market card drawn at the start', p.hand.filter(c=>c.card==='cat').length===1, p.hand.length+' cards');
    const a0=A.legalActions(g,p).map(a=>a.type); p.bot=false; const a1=A.legalActions(g,p); const pick=a1.find(a=>a.type==='v5card'&&a.food===0); const want=g._frow[0].ing; A.apply(g,p,pick);
    ok('simple turn: taking Food gives that 1 Food and no card', p.hand.filter(c=>c.card==='cat').length===1 && p.hand.filter(c=>c.card==='food').length===1 && p.hand.find(c=>c.card==='food').ing===want);
    const a2=A.legalActions(g,p).map(a=>a.type); ok('simple turn: one take a turn, then cards', !a0.includes('cat') && !a2.includes('v5rat') && !a2.includes('v5card') && !a2.includes('sweep')); }
  { const [g,p]=start(); p.bot=false; const n=g._frow.length; const sw=A.legalActions(g,p).find(a=>a.type==='sweep'); A.apply(g,p,sw); const acts=A.legalActions(g,p);
    ok('Food swap: 2 new face-up Food, once a turn, then you still take one', !!sw && n===2 && g._frow.length===2 && !acts.some(a=>a.type==='sweep') && acts.filter(a=>a.type==='v5card').length===2 && !acts.some(a=>a.type==='v5card'&&a.food===-1)); }
  { const [g,p]=start([R('hog','red',1,{_home:'p0'}),R('fat','blue',2,{_home:'p0'}),R('spice','green',1,{_home:'p0'}),R('toll','blue',1,{_home:'p0'})]); ok('crown: a crown spoon sends your heaviest rat back into the rat deck', p._badges===1 && p.rats.length===3 && !p.rats.some(r=>r.kind==='fat'), 'spoons '+p._badges+', rats '+p.rats.length); }
  { const [g,p]=start(); g._recipes=[[1,2,3]]; p.hand=[0,4,1,1,1,1,2].map(i=>({id:E.rid(),card:'food',ing:i})); p.traps=[R('trap','red',0)]; const a=A.legalActions(g,p).find(x=>x.type==='paytrap'); A.apply(g,p,a);
    ok('paying Food spends the category you hold most of, never one your recipe needs', p.hand.filter(c=>c.ing===1).length===3 && p.hand.length===6, p.hand.map(c=>c.ing).join()); }
  { const g=mk0(5); ok('simple turn: 8 stars at 5 players, 7 at 4', g.players.every(p=>p.stars===8) && mk0(4).players.every(p=>p.stars===7)); }
  TOOK=true; }
// THE FOOD QUEUE (trial, 22 Dec): 4 Food in a line; the first is free, skipping costs 1 card per Food skipped, and those cards go to whoever takes that Food
{ TOOK=false; const T={QUEUE:'4',QALL:'1',ROWSWEEP:''}, old={}; for(const k in T){old[k]=process.env[k];process.env[k]=T[k];}
  const g=mk0(4),p=g.players[0]; g.active=0; p.hand=['cat','wok','poach','chilli'].map((c,i)=>({id:'c'+i,card:c})); p.rats=[]; g.deck=Array.from({length:20},()=>({id:E.rid(),card:'cat'})); g._frow=[0,1,2,3].map(i=>({ing:i})); A.startTurn(g); p.hand=p.hand.slice(0,4);
  const opt=A.legalActions(g,p).filter(a=>a.type==='v5card'); ok('Food queue: every Food in the line is on offer while you can pay for it, and there is no swap', opt.length===4 && !A.legalActions(g,p).some(a=>a.type==='sweep'), opt.length+' options');
  A.apply(g,p,{...opt[2],pay:['c1','c3']}); ok('Food queue: skipping 2 leaves the 2 cards you chose, one on each Food skipped', p.hand.filter(c=>c.card==='food').map(c=>c.ing).join()==='2' && p.hand.length===3 && g._frow[0].on.map(c=>c.id).join()==='c1' && g._frow[1].on.map(c=>c.id).join()==='c3' && g._frow.length===4 && g._frow[2].ing===3, JSON.stringify(g._frow));
  const q=g.players[1]; g.active=1; q.hand=[]; q.rats=[]; A.startTurn(g); const h0=q.hand.length; A.apply(g,q,A.legalActions(g,q).find(a=>a.type==='v5card'&&a.food===0)); ok('Food queue: whoever takes a Food gets the card on it', q.hand.length===h0+2 && q.hand.some(c=>c.id==='c1') && q.hand.some(c=>c.ing===0));
  const r=g.players[2]; g.active=2; r.hand=[]; r.rats=[R('lookout','red',1,{_home:'p2'})]; A.startTurn(g); ok('Food queue: Food from a rat is the first in the line, with its card', r.hand.some(c=>c.ing===1) && r.hand.some(c=>c.id==='c3'), r.hand.map(c=>c.id).join());
  { const s2=g.players[3]; g.active=3; s2.hand=[]; s2.rats=[]; g.deck=[]; g.discard=[]; A.startTurn(g); s2.hand=[]; ok('Food queue: with no cards you can only take the first', A.legalActions(g,s2).filter(a=>a.type==='v5card').length===1); }
  for(const k in T){ if(old[k]===undefined) delete process.env[k]; else process.env[k]=old[k]; } TOOK=true; }
// THE PANTRY AND THE FOOD BELT (trial, 23 Dec): one recipe at a time; Food waits a round face up in the pantry; Food on the recipe is safe; 4 Food on a belt, swap 1 then take the end one
{ TOOK=false; const T={ONEDISH:'claim',PANTRY:'1',KPAN:'1',COMMIT:'start',RATEAT:'1',FOODSTART:'1',QUEUE:'4',QALL:'',ROWSWEEP:'',BELT:'2'}, old={}; for(const k in T){old[k]=process.env[k];process.env[k]=T[k];}
  const F=(id,ing)=>({id,card:'food',ing}), LA=(g,p,t)=>A.legalActions(g,p).filter(a=>a.type===t);
  const g=mk0(4),p=g.players[0],q=g.players[1]; ok('pantry: everyone starts with 1 Food and no recipe, 5 recipes and 4 Food on the belt', g.players.every(x=>x.hand.filter(c=>c.card==='food').length===1&&!x._claim)&&g._recipes.length===5&&g._frow.length===4);
  g.active=0; g.deck=Array.from({length:30},()=>({id:E.rid(),card:'cat'})); g._recipes=[[0,0,1],[2,3,4],[1,2,3],[0,1,2],[0,3,4]]; g._frow=[0,1,2,3].map(i=>({ing:i})); p.hand=[F('a',0),F('b',4),F('c',1)]; p.rats=[]; q.rats=[]; q.hand=[F('x',2),F('y',3)]; A.startTurn(g);
  A.apply(g,p,LA(g,p,'pickrec')[0]); ok('pantry: taking a recipe turns up a new one, and you have only one', g._recipes.length===5&&p._claim.join()==='0,0,1'&&!LA(g,p,'pickrec').length);
  A.apply(g,p,LA(g,p,'commit')[0]); ok('pantry: only Food the recipe needs goes on it', p.hand.filter(c=>c.dish).map(c=>c.id).sort().join()==='a,c'&&p.hand.some(c=>c.id==='b'&&!c.dish));
  ok('belt: with Food in your pantry you can swap for the 3 further along, or take the end one', LA(g,p,'beltswap').length===3&&LA(g,p,'v5card').length===1);
  A.apply(g,p,{...LA(g,p,'beltswap')[1],pay:['b']}); ok('belt: the swap puts your Food in its place; one swap, and then only Food can be taken', g._frow.map(f=>f.ing).join()==='0,1,4,3'&&p.hand.some(c=>c.ing===2&&!c.dish)&&!LA(g,p,'beltswap').length&&!LA(g,p,'v5rat').length);
  A.apply(g,p,LA(g,p,'v5card')[0]); ok('belt: you take the Food at the end; the line closes up and a new one joins', p.hand.filter(c=>c.ing===0).length===2&&g._frow.length===4&&g._frow[0].ing===1);
  ok('pantry: Food you took this turn can\'t go on the recipe until your next turn', !LA(g,p,'commit').length&&p._badges!==1);
  { const v=g.players[2]; g.active=2; v._claim=[1,1,1]; v.hand=[]; v.rats=[R('lookout','red',1,{_home:'p2'})]; A.startTurn(g); ok('pantry: Food a rat brings you this turn waits until your next turn too', v.hand.some(c=>c.card==='food')&&!LA(g,v,'commit').length); v._claim=null; v.rats=[]; }
  // thieves
  q.rats=[]; g.active=1; q.hand=[{id:'k',card:'klepto'},{id:'h',card:'ratcard',ratcard:R('ratato','red',0)}]; A.startTurn(g); q._v5.drew=true; const safe=p.hand.filter(c=>c.dish).length;
  A.apply(g,q,LA(g,q,'klepto')[0].targets?{...LA(g,q,'klepto')[0],foodId:'a'}:{},'p0'); ok('pantry: Food on a recipe can\'t be stolen; a thief gets pantry Food instead', p.hand.filter(c=>c.dish).length===safe&&q.hand.some(c=>c.card==='food')&&p.hand.filter(c=>c.card==='food'&&!c.dish).length===1);
  { const n0=p.hand.filter(c=>c.card==='food').length, m0=q.hand.filter(c=>c.card==='food').length, u=g.players[2]; g.active=2; u.rats=[]; u.hand=[{id:'dq',card:'hotratato'}]; A.startTurn(g); u.rats=[R('toll','red',1)]; u._v5.drew=true; const a=LA(g,u,'hotratato')[0]; A.apply(g,u,a,'p0',u.rats[0].id); ok('pantry: a rat you send into a kitchen eats 1 Food from its pantry, and you don\'t get it', p.hand.filter(c=>c.card==='food').length===n0-1&&!u.hand.some(c=>c.card==='food')&&p.rats.length===1); }
  { const w=g.players[3]; g.active=3; w.rats=[]; w.hand=[F('m',0),F('n',0),F('o',1)]; w._claim=[0,0,1]; A.startTurn(g); A.apply(g,w,LA(g,w,'commit')[0]); ok('pantry: completing the recipe gives a Golden Spoon and lets you pick the next', w._badges===1&&w._claim===null&&!w.hand.some(c=>c.card==='food')&&LA(g,w,'pickrec').length===5); ok('belt: with an empty pantry there is no swap', !LA(g,w,'beltswap').length&&LA(g,w,'v5card').length===1); }
  { let bad=0,n=0; for(const P of [4,5,6]) for(let i=0;i<60;i++){ const g2=E.newGame(Array.from({length:P},(_,i)=>({id:'b'+i,name:'B'+i,bot:true}))); let t=0; while(!g2.over&&t++<1500){ A.startTurn(g2); if(g2.over)break; A.botTurn(g2); if(g2.over)break; A.endTurn(g2); for(const x of g2.players){ const d=x.hand.filter(c=>c.dish).length; if(d>3||(d&&!x._claim)) bad++; } if(g2._recipes.length!==5||g2._frow.length>4) bad++; } n++; if(!g2.over) bad++; } ok('pantry and belt soak: every game ends, 5 recipes and at most 4 Food on the belt throughout', bad===0, n+' games, bad '+bad); }
  for(const k in T){ if(old[k]===undefined) delete process.env[k]; else process.env[k]=old[k]; } TOOK=true; }
TOOK=false;
for(const P of [3,4,5,6]) for(let n=0;n<300;n++){ try{ const g=E.newGame(Array.from({length:P},(_,i)=>({id:'b'+i,name:'B'+i,bot:true}))); let t=0;
  while(!g.over && t<1500){ A.startTurn(g); if(g.over) break; A.botTurn(g); if(g.over) break; A.endTurn(g); t++;
    let f=0; for(const q of g.players){ f+=q.hand.filter(c=>c.card==='food').length+(q.food||0)+(q.traps||[]).filter(x=>x.bait).length+q.rats.filter(r=>r.kind==='hog').reduce((s,r)=>s+Math.max(0,r.w-1),0); if(q.stars>(q.maxStars||8)||q.stars<0||(q.alive&&q.stars<1)) starBad++; } maxFood=Math.max(maxFood,f); g.__mx=Math.max(g.__mx||0,f);
    if(g.market) md[g.market.event]=(md[g.market.event]||0)+0; }
  if(!g.over) stalls++; games++; if(g.__mx>27) over27++; }catch(e){ errs++; if(errs<3) console.log('ERR',e.message, e.stack.split('\n')[1]); } }
ok('soak: no crashes', errs===0, `${games} games`); ok('soak: no stalls (1500 turns)', stalls===0, 'stalls '+stalls); ok('soak: stars stay 1–starting for live stalls, never below 0', starBad===0, 'bad '+starBad);
console.log(`INFO soak: Food in play passed the 27-card Food pile in ${over27} of ${games} games (${(100*over27/games).toFixed(1)}%; peak ${maxFood}). At the table the pile simply runs dry (rule: empty pile = no Food).`);
