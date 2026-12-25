"use strict";
const {setup}=require("./cohort_calibration");
const {replayDeadline,calibrateIntervals}=require("./shared_pregnancies");

function compare(labLag=4,scanLag=2){
 const {report,data,paid,schedule,inputs,prices,standby}=setup();
 const rows=[],cache=new Map();
 const scenario={surge:0,pause:0};
 const trial={scenario,selected:0,candidates:[{moves:[]}]};
 const choices=paid.combined.reviews[schedule.offset].choices;
 for(const [choice,plan] of choices.entries()){
   for(const order of paid.rows[plan.backup].deadlines[schedule.offset].orders){
     const replay=replayDeadline(report,data,paid,{...schedule,choice,order,scanLag,labLag});
     const scan=replay.scans.find(s=>s.surge===scenario.surge);
     const lab=replay.labs.find(l=>l.pause===scenario.pause);
     const cases=replay.cases.map(({name,due},i)=>{
       const weeks=scan.releases[i].flat().map(w=>w!==null&&w<=due?w:null);
       // Calibration depends on the case and visible scan releases, not laboratory timing.
       const key=JSON.stringify([i,weeks]);
       if(!cache.has(key)){
         const steps=calibrateIntervals(report,replay,trial,11,i,0,82,2);
         let step;
         do{step=steps.next();}while(!step.done);
         const metrics=step.value.metrics.map(m=>{
           const tests=m.buffered.blocks.flatMap(b=>b.rows);
           return {metric:m.metric,width:tests[0].buffered.width,
             minimum:Math.min(...tests.map(r=>r.buffered.covered/r.paths))};
         });
         cache.set(key,metrics);
       }
       const blood=lab.first[i]!==null&&lab.first[i]<=due;
       const readings=weeks.filter(w=>w!==null).length;
       return {name,due,weeks,bloodWeek:lab.first[i],blood,readings,both:blood&&readings>0,metrics:cache.get(key)};
     });
     const baseline=rows[0]?.cases??cases;
     const changes=cases.map((c,i)=>{
       const before=baseline[i];
       const changed=(a,b)=>a.flatMap((w,j)=>w!==null&&b[j]===null?[j]:[]);
       return {name:c.name,lost:changed(before.weeks,c.weeks),gained:changed(c.weeks,before.weeks),
         lostBlood:before.blood&&!c.blood,lostBoth:before.both&&!c.both,
         gainedBoth:!before.both&&c.both,
         wider:c.metrics.filter((m,j)=>m.width>before.metrics[j].width+1e-9).map(m=>m.metric)};
     });
     rows.push({choice,order,plan,cases,changes,both:cases.filter(c=>c.both).length,
       blood:cases.filter(c=>c.blood).length,scan:cases.filter(c=>c.readings).length,
       minimum:Math.min(...cases.flatMap(c=>c.metrics.map(m=>m.minimum))),
       meanWidths:cases[0].metrics.map(({metric},j)=>({metric,width:cases.reduce((n,c)=>n+c.metrics[j].width,0)/cases.length})),
       preserves:changes.every(c=>!c.lost.length&&!c.lostBlood&&!c.wider.length)});
   }
 }
 const maximum=Math.max(...rows.map(r=>r.both));
 const preservingMaximum=Math.max(...rows.filter(r=>r.preserves).map(r=>r.both));
 const indices=condition=>rows.flatMap((r,i)=>condition(r)?[i]:[]);
 const summary={maximum,preservingMaximum,leaders:indices(r=>r.both===maximum),
   preservingLeaders:indices(r=>r.preserves&&r.both===preservingMaximum)};
 return {summary,inputs,prices,standby,scenario,labLag,scanLag,offset:schedule.offset,baseline:rows[0].order,rows,
   scope:"Synthetic week-zero interruptions. All qualifying orders of the original priced choices, replayed with additional delays in weeks. Both requires one scan reading and a blood result by review. Preserves compares visible readings, blood availability and interval widths in millimetres against row zero. Timing within the deadline can change. Scan forecasts use baseline growth, 82 percent fit on block 11 and evaluation blocks 12 and 13. Blood affects access only."};
}
if(require.main===module)console.log(JSON.stringify(compare(...process.argv.slice(2).map(Number))));
module.exports={compare};
