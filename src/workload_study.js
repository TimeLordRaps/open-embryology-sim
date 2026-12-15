"use strict";
const assert=require("node:assert/strict");
const {jointCohort,sequencePlan,bookingWindows}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
function summary(run){
 const events=run.rounds.flatMap(r=>r.revisions);
 const visits=run.rounds.reduce((n,r)=>n+r.served,0);
 assert.equal(visits,run.cases.reduce((n,c)=>n+c.masks.filter(Boolean).length,0));
 assert.equal(run.spent,run.cases.reduce((n,c)=>n+c.spent,0));
 return {visits,spent:run.spent,reached:run.cases.filter(c=>c.masks.some(Boolean)).length,
   moves:events.reduce((n,e)=>n+e.moves.length,0)};
}
// Undo each admission and check that ordinary bookings used the smallest free tail.
function audit(round,usual){
 const jobs=structuredClone(round.bookings),events=round.revisions.slice();
 const position=b=>[b.day,b.pair,b.start];
 function free(){
   const windows=bookingWindows({...usual,pairs:Math.min(usual.operators,usual.scanners)});
   for(const b of jobs.slice().sort((a,b)=>a.start-b.start)){
     const w=windows.find(x=>x.day===b.day&&x.pair===b.pair&&x.start===b.start&&x.end>=b.end);
     assert(w);
     assert(eligible(b.pair,b.mask,usual));
     w.start=b.end;
   }
   return windows;
 }
 free();
 while(jobs.length){
   const b=jobs.pop(),duration=b.end-b.start;
   const event=events.at(-1);
   const revised=event&&event.admitted===b.path;
   if(revised){
     events.pop();
     assert.equal(new Set(event.moves.map(m=>m.path)).size,event.moves.length);
     for(const move of event.moves){
       const old=jobs.find(j=>j.path===move.path);
       assert.deepEqual(position(old),move.to);
       assert.notDeepEqual(move.from,move.to);
       const length=old.end-old.start;
       [old.day,old.pair,old.start]=move.from;
       old.end=old.start+length;
     }
   }
   const fits=free().filter(w=>w.end-w.start>=duration&&eligible(w.pair,b.mask,usual));
   if(revised)assert.equal(fits.length,0);
   else{
     fits.sort((a,b)=>(a.end-a.start)-(b.end-b.start)||a.day-b.day||a.start-b.start||a.pair-b.pair);
     assert.deepEqual(position(b),position(fits[0]));
   }
 }
 assert.equal(events.length,0);
}
function eligible(pair,mask,usual){
 const code=(pair%2?usual.oddSkills:usual.evenSkills)??7;
 return [code,usual.operatorSkills?.[pair-1]??7,usual.scannerSkills?.[pair-1]??7]
   .every(limit=>[1,2,4].every(bit=>!(mask&bit)||Boolean(limit&bit)));
}
const restricted=process.argv[3]==="restricted",profiles=process.argv[3]==="profiles";
assert(!process.argv[3]||restricted||profiles);
const rows=[];
const batchBlock=Number(process.argv[2]??1);
assert([1,2].includes(batchBlock),"Choose batch block 1 or 2");
for(const batch of block(batchBlock)){
 const base={...inputs,...batch,sequenceBudget:10,hospitalSlots:65};
 const cohort=jointCohort(base);
 for(const arrivalWeeks of [3,6,9])for(const hospitalBudget of [1800,3750])
 for(const [stagger,extraMinutes,shiftMinutes] of [[360,15,360],[300,20,340],[240,25,390],[180,35,420]]){
   const usual={operators:2,scanners:2,hours:8,days:5,minutes:30,breakMinutes:30,stagger,extraMinutes,shiftMinutes};
   if(restricted)Object.assign(usual,{oddSkills:7,evenSkills:batch.batch%2?1:3});
   if(profiles)Object.assign(usual,{days:3,operators:3,scanners:3,operatorSkills:[7,3,6],scannerSkills:[7,5,7]});
   const config={...base,arrivalWeeks,hospitalBudget,operatingResources:{usual,weeks:{}}};
   const h=sequencePlan({...cohort,inputs:config}).hospital;
   for(const order of ["rotation","fixed"]){
     for(const variant of [h,h.single,h.repacked,h.tightest,h.retained,h.firstAccess,h.followUp]){
       for(const r of variant[order].rounds){
         for(const job of r.bookings)assert(eligible(job.pair,job.mask,usual));
       }
     }
     const a=h.single[order],b=h.repacked[order];
     for(const round of a.rounds)if(round.revisions.length)audit(round,usual);
     const single=summary(a),repacked=summary(b),gained=[],lost=[],changed=[];
     assert.equal(a.cases.length,b.cases.length);
     a.cases.forEach((c,i)=>{
       const d=b.cases[i];
       assert.equal(c.path,d.path);
       assert.deepEqual(c.calendarWeeks,d.calendarWeeks);
       if(c.masks.some(Boolean)!==d.masks.some(Boolean))
         (c.masks.some(Boolean)?gained:lost).push(c.path);
       if(c.masks.some((m,t)=>m!==d.masks[t]))changed.push(c.path);
     });
     assert.equal(single.reached-repacked.reached,gained.length-lost.length);
     assert.deepEqual(h.accessChanges[order],{gained,lost,changed});
     const matched=h.retained[order],retained=summary(matched);
     assert.deepEqual(matched.cases,b.cases);
     const slots=r=>r.bookings.map(x=>[x.day,x.pair,x.start,x.end].join("/")).sort();
     matched.rounds.forEach((r,i)=>{
       const baseline=b.rounds[i];
       if(r.revisions.length||baseline.revisions.length){
         audit(r,usual);
         audit(baseline,usual);
       }
       assert.deepEqual(slots(r),slots(baseline));
       assert.deepEqual(r.revisions.map(e=>e.admitted),baseline.revisions.map(e=>e.admitted));
       assert.deepEqual(r.bookings.map(x=>[x.path,x.mask,x.week,x.end-x.start]),
         baseline.bookings.map(x=>[x.path,x.mask,x.week,x.end-x.start]));
     });
     const follow=h.followUp[order],first=h.firstAccess[order];
     const continuity=follow.coverageChanges;
     for(const [n,plus,minus] of [[1,"firstGained","firstLost"],[2,"gained","lost"],[3,"thirdGained","thirdLost"]]){
       const visits=run=>{
         const counts=new Map();
         for(const r of run.rounds)for(const job of r.bookings)counts.set(job.path,(counts.get(job.path)??0)+1);
         return new Set([...counts].filter(([,v])=>v>=n).map(([p])=>p));
       };
       const prior=visits(first),next=visits(follow);
       assert.deepEqual(new Set(continuity[plus]),new Set([...next].filter(p=>!prior.has(p))));
       assert.deepEqual(new Set(continuity[minus]),new Set([...prior].filter(p=>!next.has(p))));
     }
     const plan=h.coveragePlan[order];
     const additions=h.additions[order],selectedPaths=new Set();
     const costs=[0,3,4,6,5,7,8,10];
     let balance=first.remaining;
     const realized=[];
     const records=cohort.selection.horizons.map(h=>h.recoveryData.evaluation);
     const dates=[cohort.updateWeek,...cohort.selection.horizons.map(h=>h.week)];
     for(const o of additions.chosen){
       assert(!selectedPaths.has(o.path));
       selectedPaths.add(o.path);
       const c=first.cases.find(c=>c.path===o.path);
       const r=first.rounds.find(r=>r.calendarWeek===o.calendarWeek);
       const booking=r.bookings.find(b=>b.path===o.path);
       assert.deepEqual([o.week,o.day,o.pair,o.start,o.originalMask],[booking.week,booking.day,booking.pair,booking.start,booking.mask]);
       assert.equal(o.end,booking.end+extraMinutes);
       assert(eligible(o.pair,o.mask,usual));
       assert.equal(o.mask&o.originalMask,o.originalMask);
       assert([1,2,4].includes(o.mask^o.originalMask));
       assert.equal(o.price,costs[o.mask]-costs[o.originalMask]);
       assert(costs[o.mask]<=6&&c.spent+o.price<=10);
       assert(bookingWindows({...usual,pairs:Math.min(usual.operators,usual.scanners)}).some(w=>
         w.day===o.day&&w.pair===o.pair&&w.start<=o.start&&o.end<=w.end));
       assert(!r.bookings.some(b=>b.day===o.day&&b.pair===o.pair&&b.start>o.start&&b.start<o.end));
       // Replay actual fictional readings only after the optimizer has made its choices.
       const index=records[0].findIndex(x=>x.path===o.path);
       function replay(masks){
         const scans=[config.anchor,...dates.map((week,t)=>{
           const readings=t?records[t-1][index].reading:records[0][index].firstScan;
           return {week,sizes:readings.map((v,m)=>masks[t]&(1<<m)?v:null)};
         })];
         const result=require("./joint_update").jointUpdate({...config,scans,now:dates.at(-1),partial:true});
         const errors=[],widths=[];
         result.trace.slice(1).forEach((step,t)=>step.forecast.forEach((p,m)=>{
           errors.push(Math.abs(p.mean-records[t][index].latent[m]));
           widths.push(p.high-p.low);
         }));
         return {error:errors.reduce((n,x)=>n+x,0)/errors.length,widths};
       }
       const changed=c.masks.slice();
       changed[c.calendarWeeks.indexOf(o.calendarWeek)]=o.mask;
       const prior=replay(c.masks),after=replay(changed);
       assert(Math.abs(prior.error-c.errors.reduce((n,x)=>n+x,0)/c.errors.length)<1e-8);
       const gains=prior.widths.map((v,j)=>v-after.widths[j]);
       assert(Math.min(...gains)>=-1e-9);
       assert(Math.abs(gains.reduce((n,x)=>n+x,0)/gains.length-o.gain)<1e-9);
       realized.push(after.error-prior.error);
       balance-=o.price;
       assert(balance>=0&&o.gain>0);
     }
     assert.equal(balance,additions.remaining);
     const widths=c=>h.measurementHistories[c.masks.join(",")].widths;
     for(const history of Object.values(h.measurementHistories)){
       for(const item of history.omissions){
         item.increase.forEach((v,i)=>{
           assert(Number.isFinite(v)&&v>=-1e-9);
           if(history.weeks[Math.floor(i/3)]<=item.week)assert(Math.abs(v)<1e-9);
         });
       }
     }
     for(const [key,sign] of [["wider",1],["narrower",-1]]){
       const ids=follow.cases.filter((c,i)=>{
         const baseWidths=widths(first.cases[i]);
         return widths(c).some((v,k)=>sign*(v-baseWidths[k])>1e-9);
       }).map(c=>c.path);
       assert.deepEqual(ids,plan[key]);
     }
     const history=run=>{
       const weeks=new Map();
       for(const r of run.rounds)for(const b of r.bookings){
         if(!weeks.has(b.path))weeks.set(b.path,[]);
         weeks.get(b.path).push(r.calendarWeek);
       }
       return weeks;
     };
     const ref=history(first),test=history(follow);
     const delays=[];
     for(const [path,weeks] of ref){
       for(const [t,week] of weeks.slice(0,2).entries()){
         const later=test.get(path)?.[t];
         if(later>week)delays.push({path,visit:t+1,week,later});
       }
     }
     assert.deepEqual(delays.sort((a,b)=>a.path-b.path),plan.delayed);
     const selected=h[plan.selected][order];
     const prefix=new Map(),candidate=new Map();
     let unsafe=false;
     first.rounds.forEach((r,i)=>{
       for(const [run,counts] of [[first,prefix],[follow,candidate]]){
         assert.equal(run.rounds[i].calendarWeek,r.calendarWeek);
         for(const b of run.rounds[i].bookings)counts.set(b.path,Math.min(2,(counts.get(b.path)??0)+1));
       }
       for(const [p,n] of prefix)if((candidate.get(p)??0)<n)unsafe=true;
     });
     const improves=[...candidate].some(([p,n])=>n>(prefix.get(p)??0));
     assert.equal(plan.selected,!unsafe&&improves?"followUp":"firstAccess");
     assert(selected.spent<=hospitalBudget);
     rows.push({config,order,single,repacked,retained,gained,lost,changed,continuity,plan,additions,realized,errorChange:follow.meanError-first.meanError});
   }
 }
}
const count=f=>rows.filter(f).length;
console.log(JSON.stringify({summary:{batchBlock,restricted,profiles,total:rows.length,active:count(r=>r.single.moves||r.repacked.moves),
 changed:count(r=>r.changed.length),turnover:count(r=>r.gained.length||r.lost.length),
 hidden:count(r=>r.gained.length&&r.gained.length===r.lost.length),
 moreReached:count(r=>r.single.reached>r.repacked.reached),lessReached:count(r=>r.single.reached<r.repacked.reached),
 addedImproved:rows.flatMap(r=>r.realized).filter(v=>v< -1e-9).length,
 addedWorsened:rows.flatMap(r=>r.realized).filter(v=>v>1e-9).length,
 withAdditions:count(r=>r.additions.chosen.length),
 totalAdded:rows.reduce((n,r)=>n+r.additions.chosen.length,0),
 selectedFollowUp:count(r=>r.plan.selected==="followUp"),
 selectedWider:count(r=>r.plan.selected==="followUp"&&r.plan.wider.length),
 selectedNarrower:count(r=>r.plan.selected==="followUp"&&r.plan.narrower.length),
 delayed:count(r=>r.plan.delayed.length),
 selectedThirdLoss:count(r=>r.plan.selected==="followUp"&&r.continuity.thirdLost.length),
 firstLoss:count(r=>r.continuity.firstLost.length),
 secondLoss:count(r=>r.continuity.lost.length),
 secondNetGain:count(r=>r.continuity.gained.length>r.continuity.lost.length),
 secondNetLoss:count(r=>r.continuity.gained.length<r.continuity.lost.length),
 errorHigher:count(r=>r.errorChange>0),errorLower:count(r=>r.errorChange<0),
 matchedFewer:count(r=>r.retained.moves<r.repacked.moves),
 matchedMore:count(r=>r.retained.moves>r.repacked.moves),
 originalMoves:rows.reduce((n,r)=>n+r.repacked.moves,0),
 retainedMoves:rows.reduce((n,r)=>n+r.retained.moves,0),
 fewerMoves:count(r=>r.single.moves<r.repacked.moves)},rows}));
