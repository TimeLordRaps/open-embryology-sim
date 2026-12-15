"use strict";
const assert=require("node:assert/strict");
const {run}=require("./allocation_reliability_shift");
const baseline=require("../fixtures/allocation_reliability_shift.json");
const expiry=require("../fixtures/allocation_width_expiry.json");
const keys=["cohort","pattern","direction","every","outage","j","start"];
function build(count=12){
 return run(count,"controls").map((row,i)=>{
   const {spread,weekScaled,spreadScaled,...old}=row;
   assert.deepEqual(old,{...baseline[i],...expiry[i]});
   for(const sample of [spread,weekScaled,spreadScaled])assert.equal(sample.used,old.week.used);
   return {...Object.fromEntries(keys.map(k=>[k,row[k]])),spread,weekScaled,spreadScaled};
 });
}
module.exports={build};
if(require.main===module){
 const rows=build();
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_recency_controls.json"),JSON.stringify(rows));
 console.log(rows.length,"baseline and expiry rows reproduced");
}
