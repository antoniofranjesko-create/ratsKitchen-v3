const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;
const q=(a,f)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.min(s.length-1,Math.floor(s.length*f))]:NaN};
let G=0,R=[],last=0,firstOut=[],sit=[],duel=[];
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));let gu=0,fo=null,ds=null;const out={};
 while(!g.over&&gu++<4000){A.startTurn(g);if(g.over)break;A.botTurn(g);if(g.over)break;A.endTurn(g);const r=g.turn/P;for(const x of g.players)if(!x.alive&&out[x.id]==null)out[x.id]=r;if(fo==null&&Object.keys(out).length)fo=r;if(ds==null&&g.players.filter(x=>x.alive).length===2)ds=r;}
 if(!g.winner)continue;G++;const rr=g.turn/P;R.push(rr);if(E.weight(g.players.find(x=>x.id===g.winner))<E.THRESHOLD-(process.env.RKDROP?9:0))last++;for(const v of Object.values(out))sit.push(rr-v);if(ds!=null)duel.push(rr-ds);}
console.log(`${P}P n=${G} | rounds med ${q(R,.5).toFixed(1)} p90 ${q(R,.9).toFixed(1)} | knocked-out sit-out med ${q(sit,.5).toFixed(1)} p90 ${q(sit,.9).toFixed(1)} | 2-stall end game: ${Math.round(100*duel.length/G)}% of games, lasts med ${q(duel,.5).toFixed(1)} p90 ${q(duel,.9).toFixed(1)} rounds`);
