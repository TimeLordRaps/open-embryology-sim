"use strict";
const assert=require("node:assert/strict");
const {networkPaths,networkLedger,networkRoads}=require("../src/staff_network");
const {localStaffStudy}=require("../src/local_staff");
const names=networkRoads.map(([a,b])=>a+"-"+b);
const settings={radius:60,deadline:55,delay:10,fee:1};
for(const invalid of [["1-2","1-2"],["1-4"],null])assert.throws(()=>networkPaths(invalid),RangeError);
const states=Array.from({length:81},(_,i)=>[0,1,2,3].map(k=>Math.floor(i/3**k)%3));
let n=0;
for(let mask=0;mask<32;mask++){
 const closed=names.filter((_,k)=>mask&(1<<k));
 const paths=networkPaths(closed);
 const edges=networkRoads.filter((_,k)=>!(mask&(1<<k)));
 function distance(a,b,seen=[]){
   if(a===b)return 0;
   const rest=edges.filter(([i,j])=>a===i||a===j).map(([i,j,d])=>{
     const next=i===a?j:i;
     return seen.includes(next)?Infinity:d+distance(next,b,[...seen,a]);
   });
   return Math.min(...rest);
 }
 const lengths=paths.map((row,i)=>row.map((p,j)=>{
   const d=distance(i+1,j+1);
   assert.equal(p?.distance??Infinity,d);
   if(p){
     let total=0;
     assert.equal(p.via[0],i+1);
     assert.equal(p.via.at(-1),j+1);
     for(let k=1;k<p.via.length;k++){
       const [a,b]=[p.via[k-1],p.via[k]].sort();
       total+=edges.find(([u,v])=>a===u&&b===v)[2];
     }
     assert.equal(total,d);
   }
   return d;
 }));
 for(const capacity of states)for(const counts of states){
   const spare=capacity.map((v,i)=>Math.max(0,v-counts[i]));
   const targets=counts.flatMap((v,i)=>Array(Math.max(0,v-capacity[i])).fill(i));
   function exhaustive(k){
     if(k===targets.length)return 0;
     let best=exhaustive(k+1);
     for(let i=0;i<4;i++)if(spare[i]&&lengths[i][targets[k]]<=45){
       spare[i]--;
       best=Math.max(best,1+exhaustive(k+1));
       spare[i]++;
     }
     return best;
   }
   const ledger=networkLedger(capacity,counts,settings,paths);
   assert.equal(ledger.shared,exhaustive(0));
   const net=capacity.slice();
   for(const t of ledger.transfers){
     net[t.from-1]-=t.units;
     net[t.to-1]+=t.units;
     assert.ok(t.minutes<=55&&t.distance<=60);
   }
   assert.deepEqual(net.map((v,i)=>v-counts[i]),ledger.spare.map((v,i)=>v-ledger.unmet[i]));
   n++;
 }
}
// Donor 1 can reach recipients 2 and 3. Donor 4 can only reach 2.
const rerouted=networkLedger([1,0,0,1],[0,1,1,0],settings,networkPaths(["3-4"]));
assert.deepEqual(rerouted.transfers.map(t=>t.via),[[1,3],[4,2]]);
const samples=Array.from({length:2000},(_,i)=>({score:i%37,absent:[2,3,4],present:[1,2,3]}));
function run(closed,deadline=55){
 return localStaffStudy(samples,73,500,{credits:500,cost:3,limit:100,minimum:50},[6,0,1,1],50,50,
   {...settings,deadline},closed).network;
}
const detour=run(["1-2"]);
assert.deepEqual(detour.current.transfers[0].via,[1,3,2]);
assert.equal(detour.current.transfers[0].minutes,55);
assert.equal(detour.current.plan.scans,250);
assert.equal(run(["1-2"],54).current.plan,null);
// Isolating hospital 1 leaves 100 units shared among hospitals 2, 3 and 4.
assert.equal(run(["1-2","1-3"]).current.maximum,Math.floor(100/3));
assert.equal(run(["1-2","2-3","2-4"]).current.maximum,0);
assert.deepEqual(run([]).current,detour.open);
console.log(n,"small assignments checked across all 32 closure sets, alternative donors and deadline boundaries passed");
