"use strict";
const assert=require("node:assert/strict");
const {visitSchedule,visitTrace}=require("../src/visit_access");
const {jointUpdate}=require("../src/joint_update");
const anchor={week:18,sizes:[149,125,26]};
const base={anchor,step:4,persistence:.5,spread:3,noise:3,headAbdomen:.8,headFemur:.6,residual:.5};
const visits=[22,26,30,34,38].map((week,j)=>({week,sizes:[195+30*j,172+33*j,40+6*j]}));
const weeks=visits.map(v=>v.week);
const sample={visits};
for(const counts of [[0,0,0,0],[1,0,500,450],[127,31,87,229],[500,500,500,500]]){
 const masks=visitSchedule(73,counts,weeks);
 assert.deepEqual(masks,visitSchedule(73,counts,weeks));
 for(const key of ["rotate","repeat"])for(const [site,n] of counts.entries()){
   const paths=masks.filter((_,i)=>i%4===site).map(m=>m[key]);
   for(let j=0;j<4;j++)assert.equal(paths.filter(m=>m[j]).length,n);
   assert.equal(paths.filter(m=>m.some(Boolean)).length,key==="repeat"?n:Math.min(500,4*n));
   if(key==="rotate")for(const m of paths)assert.ok(Math.abs(m.filter(Boolean).length-4*n/500)<1);
 }
}
assert.throws(()=>visitSchedule(1,[0,501,10,90],weeks),RangeError);
assert.throws(()=>visitTrace(base,sample,[true]),RangeError);
const none=visitTrace(base,sample,Array(4).fill(false));
const free=jointUpdate({...base,scans:[anchor],now:18}).future;
assert.deepEqual(none.map(t=>t.forecast),free.map(t=>t.updated));
const all=visitTrace(base,sample,Array(4).fill(true));
for(let j=0;j<5;j++){
 const scans=[anchor,...visits.slice(0,j)];
 const next=jointUpdate({...base,scans,now:scans.at(-1).week}).future[0];
 assert.deepEqual(all[j].forecast,next.updated);
}
const mask=[false,false,true,false];
const limited=visitTrace(base,sample,mask);
assert.deepEqual(limited[2].forecast,free[2].updated);
assert.notDeepEqual(limited[3].forecast,none[3].forecast);
for(let j=0;j<5;j++){
 const altered=structuredClone(sample);
 altered.visits[j].sizes[1]+=100;
 const replay=visitTrace(base,altered,mask);
 if(!mask[j])assert.deepEqual(replay,limited);
 else{
   assert.deepEqual(replay.slice(0,j+1),limited.slice(0,j+1));
   assert.notDeepEqual(replay[j+1],limited[j+1]);
 }
}
assert.throws(()=>jointUpdate({...base,scans:[anchor,{week:22,sizes:null}],now:22}),RangeError);
console.log("Balanced rotation, complete and missing histories, original cadence, withheld readings and prefix invariance passed");

// Independently consume each site's seeded queue across outages and wraparound.
const {scanAllocation}=require("../src/joint_models");
const ceiling=[500,450,305,90];
const calendar=[[500,0,200,0],[0,410,305,0],[125,450,7,0],[488,225,222,0]];
const order=scanAllocation(Array(2000).fill(0),2000,73).lottery;
const actual=visitSchedule(73,ceiling,weeks,calendar);
for(let site=0;site<4;site++){
 const initial=order.filter(id=>(id-1)%4===site),queue=[...initial];
 for(const [j,row] of calendar.entries()){
   const n=row[site],next=queue.splice(0,n);
   queue.push(...next);
   for(const key of ["repeat","rotate"]){
     const observed=initial.filter(id=>actual[id-1][key][j]);
     assert.deepEqual(new Set(observed),new Set(key==="repeat"?initial.slice(0,n):next));
   }
 }
}
for(const invalid of [calendar.slice(1),[...calendar,ceiling],
 ...[[-1,0,0,0],[0,0,0,91],[1.5,0,0,0],[0,0,0],Array(4)].map(row=>[row,...calendar.slice(1)])]){
 assert.throws(()=>visitSchedule(73,ceiling,weeks,invalid),RangeError);
}
assert.deepEqual(visitSchedule(73,ceiling,weeks,Array(4).fill(ceiling)),visitSchedule(73,ceiling,weeks));
console.log("Weekly queue consumption, outages, recovery, wraparound, malformed inputs and constant supply parity passed");
