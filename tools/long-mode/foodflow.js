// Food flow in L4.x: where Food comes from, where it goes, and what turns players choose.
const RK='/home/claude/ratskitchen-v3';const src=require('fs').readFileSync(RK+'/server.js','utf8');const m=src.match(/const LONG_DEFAULTS = (\{[\s\S]*?\});/);const LD=eval('('+m[1]+')');for(const[k,v]of Object.entries(LD))if(process.env[k]===undefined)process.env[k]=v;
const E=require(RK+'/game/engine'),A=require(RK+'/game/actions');const N=+process.argv[2]||300,P=+process.argv[3]||4;global.__v5={};global.__rc={dish:0,faceup:0,blind:0};
let G=0,turns=0,rounds=0,held=[],zero=0;
for(let n=0;n<N;n++){const g=E.newGame(Array.from({length:P},(_,i)=>({id:'p'+i,name:'B'+i,bot:true})));let gu=0;
 while(!g.over&&gu++<6000){const p=g.players[g.active];A.startTurn(g);if(g.over)break;if(p.alive){turns++;const f=p.hand.filter(c=>c.card==='food').length;held.push(f);if(!f)zero++;}A.botTurn(g);if(g.over)break;A.endTurn(g);}
 G++;rounds+=g.turn/P;}
const v=global.__v5,pg=x=>((x||0)/G).toFixed(1),ppr=x=>((x||0)/(G*P)/(rounds/G)).toFixed(2);
const fg=Object.entries(v).filter(([k])=>k.startsWith('fg_')).map(([k,x])=>`${k.slice(3)} ${pg(x)}`).join(', ');
const sp=Object.entries(v).filter(([k])=>k.startsWith('spend_')).sort((a,b)=>b[1]-a[1]).map(([k,x])=>`${k.slice(6)} ${pg(x)}`).join(', ');
const income=(v.mkfood||0)+(v.forage||0)+(v.ayce||0);
console.log(`${P}P, ${G} games, ${(rounds/G).toFixed(1)} rounds`);
console.log(`Food in per game: ${pg(income)} = market ${pg(v.mkfood)} + rat conditions ${pg(v.forage)} + All You Can Eat ${pg(v.ayce)} | per player per round ${ppr(income)}`);
console.log(`  rat conditions by kind: ${fg}`);
console.log(`Food out per game: ${pg(v.spent)} spent (${sp}) + ${pg(global.__rc.dish*3)} cooked (${pg(global.__rc.dish)} dishes)`);
console.log(`Turn choices per player-turn: market ${((v.act_v5card||0)/turns*100).toFixed(0)}%, take a rat ${((v.act_v5rat||0)/turns*100).toFixed(0)}%, rest play cards | Food held at turn start: mean ${(held.reduce((a,b)=>a+b,0)/held.length).toFixed(1)}, none ${(100*zero/turns).toFixed(0)}%`);
