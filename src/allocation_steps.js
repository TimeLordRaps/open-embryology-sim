"use strict";
const {setup}=require("./cohort_calibration");
const {replayReservations,priceReservations,replayDeadline,reviewAccess,reviewSwaps,jointExchanges,calibrateIntervals}=require("./shared_pregnancies");

function forecast(report,replay,scenario,moves,i){
 const trial={scenario,selected:0,candidates:[{moves}]};
 const steps=calibrateIntervals(report,replay,trial,11,i,0,82,2);
 let step;
 do{step=steps.next();}while(!step.done);
 return step.value.metrics.map(m=>({
   metric:m.metric,width:m.buffered.blocks[0].rows[0].buffered.width,
   minimum:Math.min(...m.buffered.blocks.flatMap(b=>b.rows.map(r=>r.buffered.covered/r.paths)))
 }));
}

function experiment({extra=17,duration=2,surge=0,pause=0}={}){
 for(const [name,value,min,max] of [["extra",extra,0,50],["duration",duration,0,4],["surge",surge,0,7],["pause",pause,-4,7]]){
   if(!Number.isInteger(value)||value<min||value>max)throw RangeError(name+" must be an integer from "+min+" to "+max);
 }
 const context=setup();
 // Replay existing reservations under changed demand without repricing the shortlist.
 return {...context,paid:{...context.paid,extra,duration},scenario:{surge,pause}};
}

function search(labLag=4,scanLag=2,resources,workload){
 if(resources!==undefined)priceReservations(resources);
 return solve(experiment(workload),new Map(),labLag,scanLag,resources);
}

function solve({report,data,paid,schedule,scenario},cache,labLag,scanLag,resources){
 const selection={...schedule,choice:1,scanLag,labLag};
 const replay=resources===undefined?replayDeadline(report,data,paid,selection):
   replayReservations(report,data,paid,selection,resources);
 const access=reviewAccess(replay,scenario).sort((a,b)=>a.person-b.person);
 const options=access.filter(a=>a.bloodAfter&&!a.interrupted).map(({person})=>
   reviewSwaps(report,replay,{...scenario,person}).flatMap(t=>t.options
    .filter(o=>o.losesReading&&access[o.person].interrupted>1)
    .map(o=>({person,index:t.index,donor:o.person,other:o.other}))));
 const levels=new Map();
 const original=replay.scans.find(s=>s.surge===scenario.surge).releases;
 function metrics(i,weeks,moves){
   const key=JSON.stringify([i,weeks]);
   if(!cache.has(key))cache.set(key,forecast(report,replay,scenario,moves,i));
   return cache.get(key);
 }
 const baseline=access.map((a,i)=>{
   const weeks=original[i].flat().map(w=>w!==null&&w<=a.due?w:null);
   return {name:a.name,blood:a.bloodAfter,weeks,metrics:metrics(i,weeks,[])};
 });
 function score(moves){
   const weeks=baseline.map(b=>b.weeks.slice());
   for(const {person,index,donor,other} of moves){
     weeks[person][index]=weeks[donor][other];
     weeks[donor][other]=null;
   }
   const cases=weeks.map((w,i)=>{
     const b=baseline[i];
     return {name:b.name,both:b.blood&&w.some(v=>v!==null),weeks:w,
       metrics:metrics(i,w,moves).map((m,j)=>({...m,change:m.width/b.metrics[j].width-1}))};
   });
   const both=cases.filter(c=>c.both).length;
   const changes=cases.flatMap(c=>c.metrics.map(m=>Math.max(0,m.change)));
   const worst=Math.max(...changes),sum=changes.reduce((a,b)=>a+b,0);
   const old=levels.get(both);
   const tested=(old?.tested??0)+1;
   if(!old||worst<old.worst||(worst===old.worst&&sum<old.sum))
     levels.set(both,{both,tested,worst,sum,moves,cases});
   else old.tested=tested;
 }
 function visit(i,moves){
   if(i===options.length)return score(moves);
   visit(i+1,moves);
   for(const m of options[i]){
     const used=moves.filter(v=>v.donor===m.donor);
     if(used.length+1>=access[m.donor].interrupted||used.some(v=>v.other===m.other))continue;
     visit(i+1,[...moves,m]);
   }
 }
 visit(0,[]);
 const results=[...levels.values()].sort((a,b)=>a.both-b.both);
 for(const r of results){
   const plan=jointExchanges(report,replay,scenario,r.moves);
   for(const [i,c] of r.cases.entries()){
     const visible=plan.releases[i].flat().map(w=>w!==null&&w<=access[i].due?w:null);
     if(visible.some((w,j)=>w!==c.weeks[j])||plan.cases.find(a=>a.person===i).jointAfter!==c.both)
       throw Error("Exchange replay disagrees with search");
   }
 }
 return {selection:replay.selection,plan:replay.plan,scenario,workload:{...scenario,extra:paid.extra,duration:paid.duration},baseline,results,
   scope:"Synthetic grouped forward schedule with the exported reservations. One restored reading per newly served case with blood available. Every donor retains a reading. Minimize largest fractional width increase then sum of positive fractional increases within each joint access count. Widths in millimetres. Weeks use the hospital clock. Baseline growth, 82 percent fit on block 11, minimum coverage on blocks 12 and 13. Coverage does not select moves."};
}
function budgetSearch(credits,labLag,scanLag,capPercent,progress=()=>{},workload,allStarts=false){
 if(!Number.isInteger(credits)||credits<1||credits>30||!Number.isFinite(capPercent)||capPercent<0||capPercent>20)
   throw RangeError("Check budget and widening limit");
 const plans=[];
 for(let scan=4;scan<=10;scan++)for(let laboratory=1;laboratory<=6;laboratory++)
   for(let backup=0;backup<=Math.min(3,laboratory);backup++){
     const plan=priceReservations({scan,laboratory,backup,credits:30});
     if(plan.total<=credits)plans.push({scan,laboratory,backup,credits});
   }
 if(!plans.length)throw RangeError("No affordable plan. The minimum is 10 credits.");
 const context=experiment(workload),cache=new Map(),groups=new Map(),ranking=[];
 const {report,data,paid,schedule}=context;
 for(const [index,resources] of plans.entries()){
   progress(index,plans.length);
   const replay=replayReservations(report,data,paid,{...schedule,labLag,scanLag},resources);
   const scenarios=allStarts?replay.scans.filter(s=>s.surge!==null).flatMap(s=>
     replay.labs.filter(l=>l.pause!==null).map(l=>({surge:s.surge,pause:l.pause}))):[context.scenario];
   const outcomes=scenarios.map(scenario=>{
     const mask=reviewAccess(replay,scenario).sort((a,b)=>a.person-b.person).map(a=>+a.bloodAfter);
     // Include late releases too. They affect which exchanges are feasible.
     const releases=replay.scans.find(s=>s.surge===scenario.surge).releases;
     const identity=JSON.stringify([resources.scan,releases,mask]);
     if(!groups.has(identity)){
       const result=solve({...context,scenario},cache,labLag,scanLag,resources);
       const picked=result.results.filter(r=>100*r.worst<=capPercent).at(-1);
       groups.set(identity,{result,key:groups.size,summary:{
         both:picked.both,worst:picked.worst,
         readings:result.baseline.reduce((n,c)=>n+c.weeks.filter(w=>w!==null).length,0),
         blood:mask.reduce((a,b)=>a+b,0),served:picked.cases.filter(c=>c.both).map(c=>c.name)}});
     }
     const {key,summary}=groups.get(identity);
     return {...scenario,key,...summary};
   });
   const both=Math.min(...outcomes.map(o=>o.both));
   const witness=outcomes.filter(o=>o.both===both).sort((a,b)=>b.worst-a.worst||a.readings-b.readings)[0];
   const row={plan:replay.plan,both,key:witness.key,worst:Math.max(...outcomes.map(o=>o.worst)),
     readings:Math.min(...outcomes.map(o=>o.readings)),blood:Math.min(...outcomes.map(o=>o.blood))};
   if(allStarts)Object.assign(row,{outcomes,witness,
     always:witness.served.filter(name=>outcomes.every(o=>o.served.includes(name)))});
   ranking.push(row);
 }
 ranking.sort((a,b)=>b.both-a.both||a.worst-b.worst||b.readings-a.readings||a.plan.total-b.plan.total);
 const first=ranking[0];
 const selected=[...groups.values()][first.key].result;
 const scenario=allStarts?{surge:first.witness.surge,pause:first.witness.pause}:context.scenario;
 return {...selected,scenario,workload:{...selected.workload,...scenario},plan:first.plan,budgetSearch:{credits,capPercent,ranking,allStarts,
   distinctQueues:groups.size,rule:allStarts?
   "Fixed staffing with exchanges adapted separately to each start pair. Maximize minimum joint access, then minimize peak widening, maximize minimum readings and minimize cost. Access, readings and blood are separate minima. Details show one lowest-access pair.":
   "Most cases with both results, then least worst widening against each plan's own baseline, then most visible scan readings, then lowest cost. Remaining ties follow ascending scan, laboratory and standby slots."}};
}
if(require.main===module){
 const args=process.argv.slice(2).map(Number);
 if(args.length>2&&![6,10].includes(args.length))throw RangeError("Supply both delays then scan, laboratory, standby and budget, optionally extra requests, duration, surge week and pause week");
 const [lab,scanLag,scan,laboratory,backup,credits,extra,duration,surge,pause]=args;
 console.log(JSON.stringify(search(lab,scanLag,args.length>=6?{scan,laboratory,backup,credits}:undefined,{extra,duration,surge,pause})));
}
module.exports={search,forecast,budgetSearch};
