"use strict";
const assert=require("node:assert/strict");
const {corridorLedger}=require("../src/staff_routes");
const {localStaffStudy}=require("../src/local_staff");
const samples=Array.from({length:2000},(_,i)=>({score:(i*13)%101,absent:[i%11,3,1],present:[2,i%7,1]}));
const config={credits:500,cost:3,limit:100,minimum:50};
const full={radius:60,deadline:60,delay:0,fee:0};
function run(options={},shifts=[1,1,2,4],cap=50,c=config){
 return localStaffStudy(samples,73,500,c,shifts,50,cap,{...full,...options});
}
const positions=[0,10,30,60];
const arrays=Array.from({length:81},(_,i)=>positions.map((_,k)=>Math.floor(i/3**k)%3));
function brute(capacity,counts,radius){
 const spare=capacity.map((n,i)=>Math.max(0,n-counts[i]));
 const targets=counts.flatMap((n,i)=>Array(Math.max(0,n-capacity[i])).fill(i));
 function search(k){
   if(k===targets.length)return 0;
   let best=search(k+1);
   for(let j=0;j<4;j++)if(spare[j]&&Math.abs(positions[j]-positions[targets[k]])<=radius){
     spare[j]--;
     best=Math.max(best,1+search(k+1));
     spare[j]++;
   }
   return best;
 }
 return search(0);
}
let checked=0;
for(const radius of [0,9,10,19,20,29,30,49,50,59,60])for(const capacity of arrays)for(const counts of arrays){
 const r=corridorLedger(capacity,counts,{...full,radius});
 assert.equal(r.shared,brute(capacity,counts,radius));
 checked++;
}
for(const bad of [{radius:61},{deadline:-1},{delay:1.2},{fee:11}])assert.throws(()=>run(bad),RangeError);
const scarce=[6,0,1,1];
assert.equal(run({delay:10,deadline:19},scarce).road.plan,null);
assert.equal(run({delay:10,deadline:20},scarce).road.plan.scans,250);
assert.equal(run({radius:9},scarce).road.maximum,0);
assert.equal(run({fee:4},scarce).road.plan.spent,500);
assert.equal(run({fee:5},scarce).road.shortfall.credits,50);
assert.equal(run({fee:5},scarce).road.plan,null);
for(const shifts of [scarce,[1,1,2,4],[0,2,2,4],[0,1,1,6],[1,1,0,0],[4,4,4,4]]){
 for(const cap of [0,49,50,2000]){
   const instant=run({},shifts,cap);
   assert.deepEqual(instant.road.plan,instant.limited.plan);
   for(const fee of [0,1,3])for(const deadline of [10,30,60]){
     const {road,capacity}=run({fee,deadline,delay:10},shifts,cap);
     if(!road.plan)continue;
     const {plan}=road;
     const balances=capacity.slice();
     for(const t of road.transfers){
       assert.equal(t.minutes,10+Math.abs(positions[t.from-1]-positions[t.to-1]));
       assert.ok(t.minutes<=deadline);
       balances[t.from-1]-=t.units;
       balances[t.to-1]+=t.units;
     }
     assert.deepEqual(balances.map((v,i)=>v-plan.counts[i]),road.spare);
     assert.ok(road.shared<=cap&&plan.spent<=config.credits&&plan.counts.every(n=>n>=50));
     assert.equal(plan.spent,plan.scans+2*plan.counts[0]+fee*road.shared);
   }
 }
}
console.log(checked,"route assignments, deadline boundary, fee exhaustion and instantaneous parity passed");
