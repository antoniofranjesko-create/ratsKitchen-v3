const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;global.__md={};
let G=0,last=0,R=[],early=0,stale=0,food=[],zero=0,snaps=0;
const fh=p=>p.hand.filter(c=>c.card==='food').length;
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));let gu=0;
 while(!g.over&&gu++<6000){const p=g.players[g.active];A.startTurn(g);if(g.over)break;if(p.alive){const f=fh(p);food.push(f);if(!f)zero++;snaps++;}A.botTurn(g);if(g.over)break;A.endTurn(g);}
 if(!g.over||!g.winner){stale++;continue;}G++;const rr=g.turn/P;R.push(rr);if(rr<6)early++;if(g.players.filter(x=>x.alive).length===1)last++;}
const q=(a,f)=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*f))]};const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const fires=Object.entries(global.__md).map(([k,v])=>`${k} ${(v/G).toFixed(2)}`).join(', ');
console.log(`${(process.env.TAG||'').padEnd(40)} ${P}P | last standing ${Math.round(100*last/G)}% | rounds med ${q(R,.5).toFixed(1)} | ends<r6 ${Math.round(100*early/G)}% | Food held ${mean(food).toFixed(1)}, turns with none ${Math.round(100*zero/snaps)}%${fires?' | fired/game: '+fires:''}${stale?' | stale '+stale:''}`);
