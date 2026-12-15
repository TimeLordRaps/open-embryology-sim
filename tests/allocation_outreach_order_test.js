"use strict";
const assert=require("node:assert/strict");
const {thirdQueue}=require("../src/allocation_third_queue");
function trial(rotate,budget){
 const calls=[];
 const access={reachable:(c,d)=>{calls.push([c,d]);return c===2||d>=5;},attendance:()=>1};
 const step=thirdQueue(access,()=>0,budget,{contacts:0,limited:0},rotate);
 for(let day=1;day<=2;day++)step(day,[1,2].map(cohort=>({day,cohort,planned:1,accepted:false})),0,false);
 for(let day=3;day<=6;day++)step(day,[],1,false);
 return calls;
}
assert.deepEqual(trial(false,20),[[1,3],[1,4],[1,5],[2,6]]);
assert.deepEqual(trial(true,20),[[1,3],[2,4],[1,5]]);
assert.deepEqual(trial(true,40),[[1,3],[2,3],[1,4],[1,5]]);
console.log("Budget, queue rotation and no same-day repeat passed");
if(process.argv[2]==="--fixture")process.exit(0);
const rows=require("../fixtures/allocation_outreach_order.json");
assert.equal(rows.length,2016);
for(const d of [0,28,14,7])for(const b of [20,40,80,Infinity]){
 const totals=[0,0,0,0,0,0];
 for(const r of rows){
   const {same:s,rotate:t}=r.stats[d][b];
   for(const j of [0,1]){
     assert.equal(t.gains[j]-s.gains[j],t.added[j]-t.lost[j]);
     assert(t.added[j]<=t.gains[j]&&t.lost[j]<=s.gains[j]);
     totals[j*2]+=t.added[j];totals[j*2+1]+=t.lost[j];
   }
   assert(t.contacts>=t.offers&&t.offers>=t.gains[0]+t.gains[1]);
   totals[4]+=5*(t.contacts-s.contacts)+15*(t.offers-s.offers);
   totals[5]+=t.limited-s.limited;
 }
 console.log(d,b,JSON.stringify(totals));
}
