const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;global.__rc={dish:0,faceup:0,blind:0};
let G=0,last=0,R=[],early=0,stale=0,byDish=0,crownSp=0,dishSp=0,firstDish=[];
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));let gu=0;const fd={};
 while(!g.over&&gu++<6000){const p=g.players[g.active];A.startTurn(g);if(g.over)break;A.botTurn(g);if(!fd[p.id]&&p._dishes){fd[p.id]=1;firstDish.push(g.turn/P);}if(g.over)break;A.endTurn(g);}
 if(!g.over||!g.winner){stale++;continue;}G++;const rr=g.turn/P;R.push(rr);if(rr<6)early++;
 const alive=g.players.filter(x=>x.alive).length;if(alive===1)last++;else if(g._winBy==='dish')byDish++;
 for(const x of g.players){dishSp+=x._dishes||0;crownSp+=(x._badges||0)-(x._dishes||0);} }
const q=(a,f)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(s.length*f))]:NaN};
const fu=global.__rc.faceup,bl=global.__rc.blind;
console.log(`${(process.env.TAG||'').padEnd(34)} ${P}P | last standing ${Math.round(100*last/G)}% | rounds ${q(R,.5).toFixed(1)} (p90 ${q(R,.9).toFixed(1)}) | <r6 ${Math.round(100*early/G)}% | spoons/game: crown ${(crownSp/G).toFixed(1)}, dish ${(dishSp/G).toFixed(1)} | won on a dish ${Math.round(100*byDish/G)}% | first dish round ${q(firstDish,.5)?.toFixed(1)}${fu+bl?` | market Food face-up ${Math.round(100*fu/(fu+bl))}%`:''}${stale?' | stale '+stale:''}`);
