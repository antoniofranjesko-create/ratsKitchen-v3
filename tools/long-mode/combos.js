// How often candidate rat combos occur in kitchens (L3.6 defaults, bots). Snapshot at the start of each player's turn.
const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;
const C={
 'triple (3 of a breed)':k=>Object.values(k.br).some(n=>n>=3),
 '4 of a breed':k=>Object.values(k.br).some(n=>n>=4),
 'rainbow (1 of each breed)':k=>['red','blue','green'].every(b=>k.br[b]>=1),
 'two pairs (2+ of two breeds)':k=>Object.values(k.br).filter(n=>n>=2).length>=2,
 'full house (3 of one + 2 of another)':k=>{const v=Object.values(k.br).sort((a,b)=>b-a);return v[0]>=3&&v[1]>=2},
 'twins (2 of the same rat)':k=>Object.values(k.kd).some(n=>n>=2),
 '3 of the same rat':k=>Object.values(k.kd).some(n=>n>=3),
 'weight ladder (a 1, a 2 and a 3)':k=>[1,2,3].every(w=>k.ws.includes(w)),
 'heavy pair (two rats of weight 2+)':k=>k.ws.filter(w=>w>=2).length>=2,
 '5 different rats':k=>Object.keys(k.kd).length>=5,
 'mono (3+ rats, all one breed)':k=>k.n>=3&&Object.keys(k.br).length===1&&!k.sewer,
};
const tally={},ever={},first={};for(const c in C){tally[c]=0;ever[c]=0;first[c]=[];}let snaps=0,pg=0,G=0;
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));const seen={};let gu=0;
 while(!g.over&&gu++<4000){const p=g.players[g.active];A.startTurn(g);if(g.over)break;
  if(p.alive){const rats=p.rats.filter(r=>r.kind!=='trap');const k={br:{},kd:{},ws:rats.map(r=>r.w),n:rats.length,sewer:rats.some(r=>!r.col)};
   for(const r of rats){if(r.col)k.br[r.col]=(k.br[r.col]||0)+1;k.kd[r.kind]=(k.kd[r.kind]||0)+1;}
   snaps++;for(const c in C)if(C[c](k)){tally[c]++;const key=p.id+c;if(!seen[key]){seen[key]=1;ever[c]++;first[c].push(g.turn/P);}}}
  A.botTurn(g);if(g.over)break;A.endTurn(g);}
 G++;pg+=P;}
const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.floor(s.length/2)].toFixed(1):'—'};
console.log(`${P}P, ${G} games, ${snaps} turn snapshots`);console.log('combo | % of turns | % of players ever | median round first reached');
for(const c in C)console.log(`${c} | ${(100*tally[c]/snaps).toFixed(0)}% | ${(100*ever[c]/pg).toFixed(0)}% | ${med(first[c])}`);
