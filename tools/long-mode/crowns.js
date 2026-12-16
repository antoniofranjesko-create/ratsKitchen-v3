// Crown badges / fair game sims. Usage: ENV... node crowns.js N P
const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;
let G=0,last=0,R=[],early=0,stale=0,kingTurns=0,kingStops=0,badgeLosers=[],nonWinBadges=0;
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));let gu=0;
 while(!g.over&&gu++<6000){const p=g.players[g.active];const on=p.alive&&E.weight(p)>=E.THRESHOLD;const b0=p._badges||0;A.startTurn(g);
  if(on){kingTurns++;}
  if(g.over)break;A.botTurn(g);if(g.over)break;A.endTurn(g);}
 if(!g.over||!g.winner){stale++;continue;}G++;const rr=g.turn/P;R.push(rr);if(rr<6)early++;
 if(g.players.filter(x=>x.alive).length===1)last++;
 for(const x of g.players)if(x.id!==g.winner)badgeLosers.push(x._badges||0);}
const q=(a,f)=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*f))]};
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
console.log(`${(process.env.TAG||'').padEnd(34)} ${P}P | last standing ${Math.round(100*last/G)}% | rounds med ${q(R,.5).toFixed(1)} p90 ${q(R,.9).toFixed(1)} | ends<r6 ${Math.round(100*early/G)}% | losers' badges ${mean(badgeLosers).toFixed(2)}${stale?' | stale '+stale:''}`);
