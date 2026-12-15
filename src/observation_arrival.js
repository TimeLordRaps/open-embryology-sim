"use strict";
const {build}=require("./observation_shift");
const {scheduleReports,replayArrivals}=require("./observation_alarm");
const {seeds,scenarios,onset,size}=require("../fixtures/observation_alarm.json");
const {rows}=build(seeds),records=[];
for(const [i,seed] of seeds.entries()){
 const cohort=rows.slice(i*size,(i+1)*size);
 for(const profile of ["instant","fixed","jitter","loss"]){
   const schedule=scheduleReports(size,seed+47,profile);
   for(const mode of ["same","rotate","once"])for(const threshold of [4,6,8])
     for(const [name,scenario] of Object.entries(scenarios)){
       const {trace,...result}=replayArrivals(cohort,mode,"all",scenario,onset,threshold,size+20,schedule);
       records.push({seed,profile,mode,threshold,name,...result});
     }
 }
}
console.log(JSON.stringify({seeds,scenarios,onset,size,records}));
