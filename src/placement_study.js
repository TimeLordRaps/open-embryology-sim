"use strict";
const {jointCohort,sequencePlan,bookingWindows}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const base={...inputs,...block(0)[0],sequenceBudget:10,hospitalSlots:65,hospitalBudget:2500,arrivalWeeks:6};
const result=jointCohort(base),rows=[];
function summarize(run){
 const total=k=>run.rounds.reduce((a,r)=>a+r[k],0);
 return {served:total("served"),requested:total("requested"),shortMinutes:total("shortMinutes"),
   unserved:run.unserved,spent:run.spent,error:run.meanError};
}
for(const stagger of [0,90,180,240,300,360])for(const extraMinutes of [15,30,45,60]){
 const usual={operators:2,scanners:2,hours:8,days:5,minutes:30,shiftMinutes:360,breakMinutes:30,stagger,extraMinutes};
 const hospital=sequencePlan({...result,inputs:{...base,operatingResources:{usual,weeks:{}}}}).hospital;
 for(const order of ["rotation","fixed"]){
   const early=summarize(hospital[order]),tight=summarize(hospital.tightest[order]);
   const run=hospital.repacked[order],repacked=summarize(run);
   const revisions=run.rounds.flatMap(r=>r.revisions);
   let matchedMoves=0;
   const singleMoves=[];
   for(const round of run.rounds){
     const assert=require("node:assert/strict");
     const paths=round.bookings.map(b=>b.path);
     assert.equal(paths.length,round.served);
     assert.equal(new Set(paths).size,paths.length);
     const ends=new Map();
     for(const b of [...round.bookings].sort((a,b)=>a.start-b.start)){
       const key=[b.day,b.pair].join("/");
       const start=b.pair===1?0:stagger,end=Math.min(480,start+360);
       const pause=start+Math.floor((end-start-30)/2);
       assert(b.day>=1&&b.day<=5&&[1,2].includes(b.pair));
       assert(b.start>=(ends.get(key)??start)&&b.end<=end);
       assert(b.end<=pause||b.start>=pause+30);
       assert.equal(b.end-b.start,30+extraMinutes*(b.mask.toString(2).split("1").length-2));
       ends.set(key,b.end);
     }
     // Shadow comparison restricted to one revision so earlier moves cannot affect the count.
     if(round.revisions.length===1){
       const event=round.revisions[0];
       const prefix=round.bookings.slice(0,paths.indexOf(event.admitted)+1);
       const beforeBookings=prefix.slice(0,-1).map(b=>{
         const move=event.moves.find(m=>m.path===b.path);
         const [day,pair,start]=move?move.from:[b.day,b.pair,b.start];
         return {...b,day,pair,start,end:start+(b.end-b.start)};
       });
       const needed=prefix.at(-1).end-prefix.at(-1).start;
       const free=bookingWindows({...usual,pairs:2});
       for(const b of beforeBookings.slice().sort((a,b)=>a.start-b.start)){
         const w=free.find(w=>w.day===b.day&&w.pair===b.pair&&w.start===b.start&&w.end>=b.end);
         assert(w);
         w.start=b.end;
       }
       assert(free.every(w=>w.end-w.start<needed));
       for(const b of beforeBookings){
         const source=free.find(w=>w.day===b.day&&w.pair===b.pair&&w.start===b.end&&w.end-b.start>=needed);
         if(!source)continue;
         const dest=free.find(w=>w!==source&&w.end-w.start>=b.end-b.start);
         if(!dest)continue;
         singleMoves.push({calendarWeek:round.calendarWeek,path:b.path,from:[b.day,b.pair,b.start,b.end],to:[dest.day,dest.pair,dest.start,dest.start+b.end-b.start],admitted:event.admitted,interval:[b.start,b.start+needed]});
         break;
       }
       const slots=new Set(prefix.map(b=>JSON.stringify([b.day,b.pair,b.start,b.end-b.start])));
       assert.equal(slots.size,prefix.length);
       for(const b of prefix.slice(0,-1)){
         const move=event.moves.find(m=>m.path===b.path);
         if(move)assert.deepEqual(move.to,[b.day,b.pair,b.start]);
         const before=move?move.from:[b.day,b.pair,b.start];
         if(!slots.delete(JSON.stringify([...before,b.end-b.start])))matchedMoves++;
       }
     }else if(round.revisions.length>1)matchedMoves=NaN;
     for(const event of [...round.revisions].reverse()){
       assert(paths.includes(event.admitted));
       for(const move of event.moves){
         assert(paths.includes(move.path)&&paths.indexOf(move.path)<paths.indexOf(event.admitted));
       }
     }
   }
   const limited=hospital.single[order],single=summarize(limited);
   const changes=limited.rounds.flatMap(r=>r.revisions);
   for(const r of limited.rounds){
     const assert=require("node:assert/strict");
     const free=bookingWindows({...usual,pairs:2});
     assert.equal(new Set(r.bookings.map(b=>b.path)).size,r.served);
     assert.equal(r.bookings.length,r.served);
     for(const b of r.bookings.slice().sort((a,b)=>a.start-b.start)){
       const w=free.find(x=>x.day===b.day&&x.pair===b.pair&&x.start===b.start&&x.end>=b.end);
       assert(w);
       assert.equal(b.end-b.start,30+extraMinutes*(b.mask.toString(2).split("1").length-2));
       w.start=b.end;
     }
     for(const event of r.revisions)assert.equal(event.moves.length,1);
   }
   rows.push({usual,order,early,tight,single,changes,sameCases:JSON.stringify(limited.cases)===JSON.stringify(run.cases),change:tight.served-early.served,repacked,
     admitted:revisions.length,moves:revisions.reduce((sum,r)=>sum+r.moves.length,0),
     singleMoves,matchedMoves:Number.isFinite(matchedMoves)?matchedMoves:null,net:repacked.served-tight.served});
 }
}
console.log(JSON.stringify({base,rows}));
