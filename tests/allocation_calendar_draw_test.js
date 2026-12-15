"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const live=Array.from({length:120},(_,i)=>i<15?[1]:[]);
const entries=[{planned:13,arrival:null,closed:null,status:"cancelled",cohort:1}];
function simulate(interval){
 const draw=(site,trial,r,attempt,day)=>day===16?0:.9;
 return standby({entries,live},{id:19,cap:1,reserve:false},0,1,2,.5,draw,"oldest",null,interval).log.map(x=>[x.day,x.accepted]);
}
assert.deepEqual(simulate(false),[[16,true]]);
assert.deepEqual(simulate(14),[[14,false],[16,true]]);
live[14]=[];
assert.deepEqual(simulate(false),[[15,false],[16,true]]);
assert.deepEqual(simulate(14),[[14,false],[15,false]]);
console.log("Same-day consistency and displaced return passed");
const rows=require("../fixtures/allocation_calendar_draw.json");
const previous=require("../fixtures/allocation_interval.json");
assert.equal(rows.length,2016);
for(const interval of [28,14,7]){
 const totals=[0,0,0,0,0,0];
 rows.forEach((r,i)=>{
   const old=previous[i];
   assert.deepEqual(r.key,old.key);
   assert.equal(r.n,old.n);
   const c=r.counts[interval],b=r.counts[0];
   const waits=r.waits[interval];
   assert.equal(c[6],waits[1][4]+waits[3][4]);
   for(const [j,w] of waits.entries()){
     const size=a=>a.slice(0,6).reduce((x,y)=>x+y,0);
     assert.equal(size(w),size(old.waits[interval][j]));
     const matched=w[0]+w[1]+w[2];
     assert.equal(matched+w[4],r.waits[0][j][1]);
     if(j%2){
       assert.equal(matched+w[3],c[j]);
       assert.equal(matched+w[4],b[j]);
       totals.forEach((_,k)=>totals[k]+=w[k]);
     }
   }
 });
 console.log(interval,totals);
}
