"use strict";
const {sharedPregnancies,compareRoster,paidStandby,replayDeadline,calibrateIntervals}=require("./shared_pregnancies");

function finish(generator){
 let step;
 do {step=generator.next();} while(!step.done);
 return step.value;
}

function setup(){
 const inputs={profiles:"varied",noise:3,step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,
   residual:.5,batch:1,scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:4,
   hospital:{capacity:6,backlog:6,other:3,closed:0},blood:{capacity:1,hold:2}};
 const report=sharedPregnancies(inputs),data=compareRoster(report,true);
 const prices={credits:16,scanPrice:2,labPrice:1};
 const standby={extra:17,duration:2,limit:3,slotPrice:1,premiums:{0:1,1:1}};
 const paid=finish(paidStandby(report,data,prices,standby));
 const schedule={offset:3,choice:0,order:"Grouped forward"};
 return {report,data,paid,schedule,inputs,prices,standby};
}

function audit(fitPercent=82,blocks=2,branch=0){
 const {report,data,paid,schedule,inputs,prices,standby}=setup();
 const scenarios=[];
 for(const [name,surge,scanLag] of [["ordinary",null,0],["surge",0,0],["delayed",0,2]]){
   const replay=replayDeadline(report,data,paid,{...schedule,scanLag});
   const trial={scenario:{surge,pause:null},selected:0,candidates:[{moves:[]}]};
   const cases=report.people.map((p,i)=>{
     const result=finish(calibrateIntervals(report,replay,trial,11,i,branch,fitPercent,blocks));
     const readings=result.reportWeeks.flat().filter(w=>w!==null).length;
     return {name:p.name,readings,reportWeeks:result.reportWeeks,metrics:result.metrics.map(m=>({
       metric:m.metric,extra:m.buffered.extra,blocks:m.buffered.blocks
     }))};
   });
   const groups=["none","partial","all"].map(access=>{
     const subset=cases.filter(c=>(c.readings===0?"none":c.readings===6?"all":"partial")===access);
     return {access,count:subset.length,summary:subset.length?summarize(subset):null};
   });
   scenarios.push({name,surge,scanLag,cases,summary:summarize(cases),groups});
 }
 return {reservedScanSlotsPerWeek:paid.combined.reviews[schedule.offset].choices[schedule.choice].scan,inputs,prices,standby,schedule,fitBlock:11,fitPercent,blocks,branch,scenarios,
   scope:"Synthetic paired scenarios without exchanges. Refit separately per case and schedule on block 11. Shared uses 80 percent. Each comparison counts one measurement, scanner setting, case and evaluation block. Counts are dependent. None means no scan readings available by review and no individual scan update. Empty groups have null summaries. Widths are in millimetres. Delays are in weeks."};
}

function summarize(cases){
 const rows=cases.flatMap(c=>c.metrics.flatMap(m=>m.blocks.flatMap(b=>b.rows.map(r=>({
   ...r,name:c.name,metric:m.metric,block:b.block
 })))));
 const summary={readings:cases.reduce((n,c)=>n+c.readings,0),comparisons:rows.length};
 for(const key of ["shared","buffered"]){
   const worst=rows.reduce((a,b)=>a[key].covered/a.paths<=b[key].covered/b.paths?a:b);
   const meanWidth={};
   for(const metric of new Set(rows.map(r=>r.metric))){
     const selected=rows.filter(r=>r.metric===metric);
     meanWidth[metric]=selected.reduce((n,r)=>n+r[key].width,0)/selected.length;
   }
   summary[key]={meanWidth,below:rows.filter(r=>5*r[key].covered<4*r.paths).length,
     minimum:worst[key].covered/worst.paths,name:worst.name,metric:worst.metric,
     block:worst.block,correlation:worst.correlation};
 }
 return summary;
}
if(require.main===module)console.log(JSON.stringify(audit(...process.argv.slice(2).map(Number)),null,2));
module.exports={audit,summarize,setup};
