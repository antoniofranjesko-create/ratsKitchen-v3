// Abstract model: how many Food cards must a player collect before they can cook a dish?
// Ingredients: T types x C copies (Food pile). Recipes: R cards, each = 3 different ingredients.
// Available recipes: all R (printed list) or a face-up row of 3 (refilled only when cooked; here: first dish).
// Food row: 0 = blind draw only; 2 or 3 face-up (take a face-up or the blind top). Rivals take OPP cards from the row between your picks.
// Greedy chooser: pick the face-up item that most advances the closest available recipe, else blind.
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;}
function combos(T){const out=[];for(let a=0;a<T;a++)for(let b=a+1;b<T;b++)for(let c=b+1;c<T;c++)out.push([a,b,c]);return out;}
function run({T,C,R,avail,row,opp,N=20000}){
  const all=combos(T);let total=[];
  for(let n=0;n<N;n++){
    const recipes=shuffle(all.slice()).slice(0,R);const live=avail==='all'?recipes:recipes.slice(0,3);
    const pile=shuffle(Array.from({length:T*C},(_,i)=>i%T));const face=[];const fill=()=>{while(face.length<row&&pile.length)face.push(pile.pop());};fill();
    const hand=Array(T).fill(0);let k=0;
    const need=r=>r.filter(x=>hand[x]<1).length;
    const done=()=>live.some(r=>need(r)===0);
    while(!done()&&pile.length+face.length>0&&k<60){
      // pick
      let pickIdx=-1;
      if(row){let best=Infinity;const target=live.slice().sort((a,b)=>need(a)-need(b));
        for(let i=0;i<face.length;i++){for(const r of target){if(r.includes(face[i])&&hand[face[i]]<1){const v=need(r)-1;if(v<best){best=v;pickIdx=i;}break;}}}}
      if(pickIdx>=0){hand[face.splice(pickIdx,1)[0]]++;}else{if(!pile.length){hand[face.shift()]++;}else hand[pile.pop()]++;}
      k++;
      for(let o=0;o<opp&&face.length;o++)face.splice(Math.random()*face.length|0,1);   // rivals take from the row
      fill();
    }
    total.push(k);
  }
  total.sort((a,b)=>a-b);const q=f=>total[Math.floor(total.length*f)];return `median ${q(.5)}, 80% by ${q(.8)}`;
}
const cases=[];
for(const [T,C] of [[6,6],[10,4]]) for(const avail of ['all','3']) for(const row of [0,2,3]){
  const R=12;cases.push([`${T} ingredients x${C} | ${avail==='all'?'all 12 recipes listed':'3 recipes face-up'} | ${row?row+' Food face-up':'blind draw only'}`,run({T,C,R,avail,row,opp:row?1:0})]);
}
for(const [k,v] of cases)console.log(k.padEnd(68),'|',v);
