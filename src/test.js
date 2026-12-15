const plan=require("./planner.js");
const assert=require("node:assert/strict");
let seed=381;
function pick(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed>>>8)%n}
function sample(){
 return {item:"A",
 lots:[0,1,2].map(i=>({name:"L"+i,depot:i===2?"Y":"X",stock:pick(4),expires:pick(7),released:pick(6)>0})),
 sites:["A","B"].map(name=>({name,need:pick(5),deadline:pick(6)})),
 routes:[0,1,2,3].map(i=>({name:"R"+i,depot:i<2?"X":"Y",site:i%2?"B":"A",hours:1+pick(4),capacity:pick(4),cleared:pick(5)>0}))};
}
// Enumerate feasible integer quantities independently of the flow graph.
function oracle({lots,sites,routes}){
 const pairs=lots.flatMap(l=>routes.map(r=>[l,r,sites.find(s=>s.name===r.site)]));
 let best=[0,0];
 function visit(i,count,time){
  if(i===pairs.length){
   if(count>best[0] || (count===best[0] && time<best[1])) best=[count,time];
   return;
  }
  const [l,r,s]=pairs[i];
  const max=l.released && r.cleared && l.depot===r.depot && l.expires>r.hours && s.deadline>=r.hours ? Math.min(s.need,l.stock,r.capacity):0;
  for(let q=0;q<=max;q++){
   s.need-=q;l.stock-=q;r.capacity-=q;
   visit(i+1,count+q,time+q*r.hours);
   s.need+=q;l.stock+=q;r.capacity+=q;
  }
 }
 visit(0,0,0);return best;
}
for(let i=0;i<2000;i++){
 const x=sample(),y=plan(x);
 assert.deepEqual([y.filled,y.packHours],oracle(structuredClone(x)));
 assert.deepEqual(y,plan(x));
 const remaining=structuredClone(x);
 for(const a of y.allocations){
  const l=remaining.lots.find(l=>l.name===a.lot),r=remaining.routes.find(r=>r.name===a.route),s=remaining.sites.find(s=>s.name===a.site);
  assert(l.released && r.cleared && r.depot===l.depot && r.site===s.name && a.hours===r.hours && a.hours<l.expires && a.hours<=s.deadline);
  assert((l.stock-=a.packs)>=0 && (r.capacity-=a.packs)>=0 && (s.need-=a.packs)>=0);
 }
 assert.deepEqual(remaining.lots.map(l=>l.stock),y.inventory.map(l=>l.remaining));
 assert.deepEqual(remaining.sites.map(s=>s.need),y.demand.map(s=>s.short));
}
const x=sample();
x.lots.forEach(l=>Object.assign(l,{stock:1,expires:4,released:true}));
x.lots[1].stock=0;
x.sites.forEach(s=>Object.assign(s,{need:1,deadline:2}));
x.routes.forEach((r,i)=>Object.assign(r,{hours:i?2:1,capacity:1,cleared:i!==3}));
assert.equal(plan(x).filled,2); // Y must serve A despite X's faster route
x.lots[2].expires=2;
assert.equal(plan(x).filled,1);
for(const patch of [{stock:-1},{stock:1.5},{released:"false"},{name:"L1"},{extra:1}]){
 const bad=structuredClone(x);Object.assign(bad.lots[0],patch);assert.throws(()=>plan(bad));
}
console.log("Passed 2000 exhaustive comparisons, conservation, repeatability and boundary cases");
