"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const ctx=vm.createContext(require("../src/stage_forecast"));
vm.runInContext(fs.readFileSync("src/stage_report.js","utf8"),ctx);
const grid={specimen:"CS13-836",entries:{1:{name:"Liver"}}};
const records=Array.from({length:6},(_,i)=>[7+i,String(i),0,[["matched",.01*(i+1)]]]);
const testRow=[13,"836",32,[["matched",.12]]];
const report={headings:["Hepatic diverticulum / liver"],rows:[...records,testRow]};
const run=(data=report,g=grid,h=3,paired=false)=>ctx.specimenPrediction(data,g,"Liver","linear",h,paired);
const result=run();
assert.equal(result.observed,.12);
assert.equal(result.cutoff,10);
assert(Math.abs(result.forecast.trend-.07)<1e-14);
assert.equal(run(report,grid,1,true).forecast,null);
assert.equal(run({...report,rows:records}),null);
assert.equal(run({...report,rows:[...report.rows,testRow]}),null);
assert.equal(run({...report,headings:report.headings.concat(report.headings)}),null);
assert.equal(run(report,{...grid,specimen:"CS18-836"}),null);
assert.equal(run(report,{...grid,entries:{1:{name:"Stomach"}}}),null);
const changed=structuredClone(report);
for(const r of changed.rows)if(r[0]>10)r[3][0][1]=.95;
assert.deepEqual(run(changed).forecast,result.forecast);
assert.equal(run(changed).observed,.95);
console.log("PASS specimen linkage, duplicate rejection, cutoff and missing history");
if(process.argv[2]){
 const data=JSON.parse(fs.readFileSync(process.argv[2]));
 for(const specimen of ["CS13-836","CS18-6524","CS23-9226"]){
   const r=run(data,{...grid,specimen},1);
   console.log(specimen,r.observed,r.forecast?.trend,r.counts);
 }
}
