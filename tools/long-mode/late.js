// when a stall that is one spoon short is ready to win, how often does the table stop it? by how many ways it is ready (menu, crown, both) and hand sizes
const fs=require('fs'),ROOT=process.env.RKROOT||'/home/claude/ratskitchen-v3';const src=fs.readFileSync(ROOT+'/server.js','utf8').match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/)[1];for(const [k,v] of Object.entries(eval('('+src+')')))if(process.env[k]===undefined)process.env[k]=v;for(const k of Object.keys(process.env))if(process.env[k]==='OFF')delete process.env[k];
const E=require(ROOT+'/game/engine'),A=require(ROOT+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4,W=+process.env.CROWNS;const st={menu:[0,0],crown:[0,0],both:[0,0]};let hand=[],acts=[],fed=0,played=0,turns=0,rounds=0,first=0;
for(let i=0;i<N;i++){const g=E.newGame(Array.from({length:P},(_,j)=>({id:'b'+j,name:'P'+j,bot:true})));const pend={};let t=0;A.startTurn(g);
 while(!g.over&&t++<900){const p=g.players[g.active];if(pend[p.id]){const k=pend[p.id];st[k][1]++;delete pend[p.id];}/*still not over at start => was stopped*/
  if(p.alive){hand.push(p.hand.length);const h0=p.hand.length;A.botTurn(g);turns++;}if(g.over)break;A.endTurn(g);
  if(p.alive&&(p._badges||0)>=W-1){const c=new Set(p.rats.flatMap(r=>[...(r._menu||[]),...((r._pouch||{})._menu||[])])),m=c.size>=3,w=E.weight(p)>=E.THRESHOLD;const k=m&&w?'both':m?'menu':w?'crown':null;if(k){st[k][0]++;pend[p.id]=k;}}
  if(g.over)break;A.startTurn(g);if(g.over)break;}
 rounds+=g._round;}
console.log(P+'P','ready to win and stopped:',Object.entries(st).map(([k,[a,b]])=>`${k} ${a} times, stopped ${Math.round(100*b/(a||1))}%`).join(' | '),'| cards in hand after drawing',(hand.reduce((a,b)=>a+b)/hand.length).toFixed(1),'| rounds',(rounds/N).toFixed(1));
