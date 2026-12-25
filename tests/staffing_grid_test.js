"use strict";
const assert=require("node:assert/strict");
const {staffingGrid}=require("../src/staffing_grid");
const {hospitalStudy}=require("../src/joint_sites");
const samples=Array.from({length:2000},(_,i)=>({score:(i*43)%71,absent:[i%11,3,1],present:[2,i%7,1]}));
const base={credits:500,cost:3,limit:100,minimum:50};
let cells=0;
function check(slots,config,shifts,rate){
 const grid=staffingGrid(samples,73,slots,config,shifts,rate);
 for(const layer of grid.layers)for(const row of layer.rows)for(const c of row){
   cells++;
   function direct(t,b){
     return hospitalStudy(samples,73,Math.min(slots,t*rate),{...config,credits:b,minimum:layer.minimum});
   }
   const r=direct(c.team,c.credits),plan=r.policies.guaranteed;
   assert.deepEqual(c.access,r.access);
   assert.equal(c.staffed,r.slots);
   if(!plan){
     assert.equal(c.plan,null);
     assert.deepEqual(c.gains,{shift:null,funding:null,both:null});
     continue;
   }
   assert.deepEqual(c.plan.counts,plan.counts);
   assert.equal(c.plan.spent,plan.spent);
   assert.equal(c.plan.scans,plan.selected.length);
   c.plan.errors.forEach((g,i)=>g.forEach((v,j)=>assert.ok(Math.abs(v-plan.errors[i][j])<1e-10)));
   for(const [key,t,b] of [["shift",1,0],["funding",0,100],["both",1,100]]){
     const expected=c.team+t>200||c.credits+b>4000?null:
       direct(c.team+t,c.credits+b).policies.guaranteed.selected.length-c.plan.scans;
     assert.equal(c.gains[key],expected);
   }
 }
 return grid;
}
check(500,base,8,50);
check(0,{...base,minimum:0,credits:0},0,1);
check(2000,{minimum:500,limit:500,credits:4000,cost:5},200,200);
check(687,{minimum:11,limit:12,credits:467,cost:2},41,13);
const equal=check(500,{...base,cost:1,credits:400},8,50);
assert.deepEqual(equal.layers[1].rows[2][2].gains,{shift:0,funding:0,both:50});
for(const [t,r] of [[201,5],[-1,10],[3,0],[1,201],[1.1,2]])assert.throws(()=>staffingGrid(samples,73,500,base,t,r),RangeError);
console.log(cells,"staffing cells checked against direct replays");
