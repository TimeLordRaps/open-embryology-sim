"use strict";
const assert=require("node:assert/strict");
const {indexSections}=require("../src/middle_index");
const {scanEnvelope}=require("../src/envelope_scan");
const {scanByDepth}=require("../src/envelope_view");
const dims=[4,3,83],area=12,plane=30;
const grid=Uint8Array.from({length:area*83},(_,i)=>1+(i%4+Math.floor(i/area))%2);
const {result:records}=indexSections(grid,dims,{1:{axis:0},2:{axis:1}},(v,n,d,f)=>{
 for(let i=0;i<d;i++)f(v.subarray(i*n,(i+1)*n),i);
});
const locations=[];
for(let z=0;z<83;z++){
 locations.push(3*(z*area+1));
 if(z)locations.push(3*z*area+2);
}
const job={records,dims,locations,selected:1,params:{a:1,b:0,ka:0,kb:0,speed:1,seconds:1},
 pitches:{centres:[4,4,4],edges:[9,7,5],table:[4,4,2]},
 bounds:{centres:{low:.01,high:.95},edges:{low:.9,high:1},table:{low:0,high:.01}}};
function run(fn,job,cap){
 const values={},report=fn(job,(k,i,a,b)=>{(values[k]??=[]).push([i,a,b])},null,cap);
 return {values,report};
}
for(const selected of [1,2]){
 job.selected=selected;
 const expected=run(scanEnvelope,job);
 const first=expected.values.table[0][1];
 job.bounds.table={low:first,high:first};
 const original=run(scanEnvelope,job);
 assert(original.report.cases.table.ambiguous.length>0);
 for(const width of [1,5,19,40]){
   const cap=(width+35)*plane;
   const actual=run(scanByDepth,job,cap);
   assert(actual.report.depthScan.peakLabelBytes<=cap);
   delete actual.report.depthScan;
   assert.deepEqual(actual,original);
 }
}
assert.throws(()=>scanByDepth({...job,locations:locations.slice().reverse()},null,null,36*plane),/depth order/);
assert.throws(()=>scanByDepth(job,null,null,35*plane),/budget/);
assert.deepEqual(run(scanByDepth,job),run(scanEnvelope,job));
console.log("PASS both orientations, 4 section widths, full-frame fallback, ambiguous and outside addresses, cap and ordering checks");
const {scanSteps}=require("../src/envelope_scan");
for(const [seconds,want] of [[1,16],[1.0001,24],[3,24]]){
 job.params.seconds=seconds;
 assert.equal(scanSteps(job.pitches,job.params),want);
}
assert.throws(()=>scanSteps(job.pitches,{speed:1,seconds:3.0001}),/mean jump/);
for(const selected of [1,2]){
 job.selected=selected;
 const expected=run(scanEnvelope,job);
 for(const core of [1,7,29]){
   const actual=run(scanByDepth,job,(core+51)*plane);
   assert.equal(actual.report.depthScan.lowerHalo,25);
   assert.equal(actual.report.depthScan.upperHalo,24);
   delete actual.report.depthScan;
   assert.deepEqual(actual,expected);
 }
}
console.log("PASS 24-step section boundaries and both mean jump thresholds");
