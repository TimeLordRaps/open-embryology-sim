"use strict";
const {thirdManifest,run}=require("./allocation_adaptive_width");
const {source:third}=require("../fixtures/allocation_adaptive_width.json");
const {fresh:{source:fourth}}=require("../fixtures/allocation_guarded_width.json");
const {priorVariance}=require("./allocation_interval_calibration");
const fifth=()=>thirdManifest("paired-switch-v1",third.concat(fourth));
function choose(readings,every){
 if(!Number.isSafeInteger(every)||every<1)throw RangeError("Invalid cadence");
 const history=[];
 return readings.map((reading,i)=>{
   const choice=history.length>=2&&priorVariance(history)>2?"adaptive":"guarded";
   if((i+1)%every===0)history.push(reading);
   return choice;
 });
}
module.exports={choose,fifth};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_repeat_switch.json"),JSON.stringify(run(12,true,fifth(),choose)));
