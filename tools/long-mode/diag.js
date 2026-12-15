// Structural diagnostics: plateau, burst finish, crown stops, rat churn, inspection efficiency, hand bloat.
const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;
const q=(a,f)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(s.length*f))]:NaN};const mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
let jumps=[],approach=[],G=0,stale=0,R=[],last=0,lw={4:[],8:[],12:[]},burst=[],threats=0,stops=0,crowns=0,moves=0,enters=0,turns=0,fires=0,zero=0,blocked=0,dmg=[],hands=[],early=0,r6lead=0,r6n=0;
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));g._new=[];{const op=Array.prototype.push;g.log.push=function(...a){op.apply(g._new,a);return op.apply(this,a);};}let gu=0;const owner={};const hist={};let r6=null;
 while(!g.over&&gu++<4000){
  const p=g.players[g.active];const wasThreat=p._thr;p._thr=false;
  g._new.length=0;A.startTurn(g);
  if(wasThreat){threats++;if(g.over&&g.winner===p.id)crowns++;else stops++;}
  if(g.over)break;
  const w0=E.weight(p);A.botTurn(g);if(g.over)break;A.endTurn(g);turns++;if(p.alive)jumps.push(E.weight(p)-w0);if(p.alive&&E.weight(p)>=E.THRESHOLD-2&&p._near==null)p._near=g.turn/P;
  for(const l of g._new){const t=typeof l==='string'?l:(l.text||l.msg||'');
   if(/Scheduled inspection (hits|finds no)/.test(t)){fires++;const mm=t.match(/hits \S+ for (\d+)/);if(mm)dmg.push(+mm[1]);else zero++;}
   if(/(wok-blocks|greases|Grease).*inspection|inspection.*(cancel|block)/i.test(t))blocked++;}
  for(const x of g.players){if(x.alive&&E.weight(x)>=E.THRESHOLD)x._thr=true;hands.push(x.alive?x.hand.length:NaN);
   for(const r of x.rats){if(owner[r.id]===undefined)enters++;else if(owner[r.id]!==x.id)moves++;owner[r.id]=x.id;}}
  const rnd=Math.floor(g.turn/P);for(const x of g.players)(hist[x.id]=hist[x.id]||[])[rnd]=x.alive?E.weight(x):0;
  const mx=Math.max(...g.players.filter(x=>x.alive).map(x=>E.weight(x)));for(const k of [4,8,12])if(rnd===k&&lw[k].length<(G+1)*1+0)lw[k].push(mx);
  if(rnd===6&&r6===null){const al=g.players.filter(x=>x.alive);const top=al.filter(x=>E.weight(x)===mx);r6=top.length===1?top[0].id:'tie';}
 }
 if(!g.over||!g.winner){stale++;continue;}G++;const rr=g.turn/P;R.push(rr);if(rr<6)early++;
 const w=g.players.find(x=>x.id===g.winner);if(g.players.filter(x=>x.alive).length===1)last++;else{const h=hist[w.id]||[];const r=Math.floor(rr);burst.push(E.weight(w)-(h[Math.max(0,r-2)]??0));if(w._near!=null)approach.push(rr-w._near);}
 if(r6&&r6!=='tie'&&rr>7){r6n++;if(r6===g.winner)r6lead++;}}
const pct=x=>Math.round(100*x)+'%';
console.log(`${P}P n=${G}${stale?' stale '+stale:''} | last standing ${pct(last/G)} | rounds med ${q(R,.5).toFixed(1)} p90 ${q(R,.9).toFixed(1)} | ends<r6 ${pct(early/G)} | leader weight r4/r8/r12 ${[4,8,12].map(k=>mean(lw[k]).toFixed(1)).join('/')} | Rat King winner's gain in last 2 rounds med ${q(burst,.5)} | own-turn gain of 3+ in ${pct(jumps.filter(x=>x>=3).length/Math.max(1,jumps.length))} of turns | winner's rounds from ${E.THRESHOLD-2} to crown med ${q(approach,.5).toFixed(1)} | round-6 leader wins ${pct(r6lead/Math.max(1,r6n))} | 8-weight threats stopped ${pct(stops/Math.max(1,threats))} | rat moves kitchen-to-kitchen per rat that entered ${(moves/Math.max(1,enters)).toFixed(2)} | inspections fired/game ${(fires/G).toFixed(1)}, zero-damage ${pct(zero/Math.max(1,fires))}, mean hit ${mean(dmg).toFixed(1)} | mean hand ${mean(hands.filter(x=>!isNaN(x))).toFixed(1)}`);
