"use strict";
const {run}=require("./allocation_reliability_shift");
const baseline=require("../fixtures/allocation_reliability_shift.json");
const assert=require("node:assert/strict");
function build(){
 const expanded=run(12,true);
 assert.deepEqual(expanded.map(({origin,released,week,used,...rest})=>rest),baseline);
 return expanded.map(({origin,released,week,used,cohort,pattern,direction,every,outage,j,start})=>({origin,released,week,used,cohort,pattern,direction,every,outage,j,start}));
}
if(require.main===module){
 const data=build();
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_width_expiry.json"),JSON.stringify(data));
 console.log(data.length,"baseline rows reproduced");
}
