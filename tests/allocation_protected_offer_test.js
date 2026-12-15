"use strict";
const assert=require("node:assert/strict");
const {protect}=require("../src/allocation_protected_offer");
const r={cohort:1,planned:13,arrival:null};
const log=[{...r,day:15,accepted:false},{...r,day:16,accepted:true}];
const access={reachable:()=>true,attendance:()=>.5};
const miss=protect([r],log,14,access,()=>.9);
assert.deepEqual(miss.actual.map(x=>x.day),[14,15,16]);
assert.equal(miss.unused,0);
const hit=protect([r],log,14,access,()=>0);
assert.deepEqual(hit.actual.map(x=>x.day),[14]);
assert.equal(hit.unused,2);
assert.equal(protect([r],log,14,{...access,reachable:()=>false},()=>assert.fail()).bonus.length,0);
assert.equal(protect([r],log,15,access,()=>assert.fail()).bonus.length,0);
assert.equal(protect([r],[],7,access,()=>.9).bonus.length,1);
const rows=require("../fixtures/allocation_protected_offer.json");
const ref=require("../fixtures/allocation_calendar_draw.json");
assert.equal(rows.length,2016);
for(const d of [28,14,7]){
 const totals={earlier:0,new:0,lost:0,offers:0,third:0,unused:0};
 rows.forEach((row,i)=>{
   assert.deepEqual(row.key,ref[i].key);
   const s=row.stats[d];
   assert(s.offers<=row.n*Math.floor(120/d));
   assert(s.third<=s.offers&&s.unused<=2*s.offers);
   for(const k of ["offers","third","unused"])totals[k]+=s[k];
   s.returns.forEach((w,j)=>{
     assert.equal(w[0]+w[1]+w[2]+w[4],ref[i].counts[0][2*j+1]);
     assert.equal(w[2]+w[4],0);
     totals.earlier+=w[0];totals.new+=w[3];totals.lost+=w[4];
   });
 });
 console.log(d,JSON.stringify(totals));
}
