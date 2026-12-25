"use strict";
const assert=require("node:assert/strict");
const {forecastTrial,searchEffects,preserveAccess,compareExchanges,exchangeForecasts,jointExchanges,reviewSwaps,reviewAccess,deadlineForecast,replayDeadline,paidStandby,priceDeadlines,stressAccess,accessBudget,repeatRoster,rosterImpact,rosterSweep,pairedRoster,sharedPregnancies,compareRoster,rosterFrontier}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
const base={step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,batch:1,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:4,profiles:"varied",
 hospital:{capacity:6,backlog:6,other:3,closed:0}};
{
 const r=sharedPregnancies({...base,profiles:"fixtures",blood:{capacity:4,hold:0}});
 const test=stressAccess(r,compareRoster(r),{credits:16,scanPrice:2,labPrice:1},{extra:1,duration:4,backup:1,returnDelay:6});
 const run=test.laboratoryRuns[0].runs.find(v=>v.pause===-4);
 const overtaken=run.rows.find(a=>a.standby&&a.recorded&&run.rows.some(b=>b.name===a.name&&!b.standby&&b.recorded&&b.release<a.release));
 assert.ok(overtaken);
 for(const plan of test.plans){
   const jobs=compareRoster(r).schedules.find(s=>s.name===plan.name).tickets;
   let expected=0;
   for(let week=4;week<=7;week++)for(const [i,p] of r.people.entries()){
     if(jobs.some(j=>j.i===i&&j.released!==null&&j.released<=week)&&
       run.rows.some(v=>v.recorded&&v.name===p.name&&v.release<=week))expected++;
   }
   assert.equal(plan.counts[0][1],expected);
 }
}
for(const capacity of [0,1,16]){
 const settings={...base,blood:{capacity,hold:capacity===1?2:0}};
 if(capacity===16)settings.hospital={...base.hospital,capacity:50};
 const report=sharedPregnancies(settings),result=compareRoster(report,true);
 for(const [j,order] of result.access.orders.entries()){
   for(const [i,c] of order.cases.entries()){
     const dates=result.schedules[j].cases[i].dates.flat();
     const lab=report.blood.histories[i].snapshots;
     const both=[],complete=[];
     for(const [k,row] of c.reviews.entries()){
       const {week,rows}=lab[k];
       const scan=dates.filter(w=>w!==null&&w<=week).length;
       const values=rows.filter(r=>Number.isFinite(r.observed)).length;
       if(scan&&values)both.push(week);
       if(scan===6&&values&&values===rows.length)complete.push(week);
       assert.equal(row.scan,scan);
       assert.equal(row.values,values);
       assert.equal(row.pending+row.missing+row.values,rows.length);
       if(j<4)assert.deepEqual(row,report.availability.orders[j].reviews[k].cases[i]);
     }
     assert.equal(c.firstBoth,both[0]??null);
     assert.equal(c.firstComplete,complete[0]??null);
   }
 }
 for(const [j,order] of report.capacityGrid.orders.entries()){
   const cases=result.access.orders[j].cases;
   for(const {offset,both} of order.reviews){
     for(let scan=settings.hospital.capacity;scan<=50;scan++)for(let lab=capacity;lab<=16;lab++){
       const count=cases.filter(c=>{
         const v=c.minimumSlots[offset];
         return v.scan!==null&&v.scan<=scan&&v.laboratory!==null&&v.laboratory<=lab;
       }).length;
       assert.equal(count,both.grid[scan][lab]);
     }
   }
 }
 if(capacity===1){
   for(const offset of [0,1,2,3]){
     const prices={credits:14,scanPrice:2,labPrice:1};
     const b=accessBudget(result,offset,prices);
     const best=b.frontier[b.selected];
     assert.equal(best.count,[7,7,8,8][offset]);
     assert.equal(accessBudget(result,offset,{...prices,credits:12}).selected,-1);
     assert.throws(()=>accessBudget(result,offset,{...prices,scanPrice:0}),RangeError);
     const winners=[];
     for(const o of result.access.orders)for(let scan=6;scan<=50;scan++)for(let lab=1;lab<=16;lab++){
       const cost=2*scan+lab;
       if(cost>14)continue;
       const ok=o.cases.filter(c=>{
         const v=c.minimumSlots[offset];
         return (v.scan??Infinity)<=scan&&(v.laboratory??Infinity)<=lab;
       }).map(c=>c.name);
       if(!b.baseline.every(n=>ok.includes(n)))continue;
       assert.ok(ok.length<best.count||ok.length===best.count&&cost>=best.cost);
       if(ok.length===best.count&&cost===best.cost)winners.push([o.name,scan,lab]);
     }
     assert.deepEqual(best.choices.map(c=>[c.name,c.scan,c.lab]),winners);
   }
   const fixed=accessBudget(result,"all",{credits:14,scanPrice:2,labPrice:1});
   assert.equal(fixed.baseline.length,26);
   assert.deepEqual(fixed.frontier.map(v=>[v.cost,v.count,v.choices.length]),[[13,27,64],[14,30,64]]);
   for(const point of fixed.frontier)for(const choice of point.choices){
     assert.deepEqual(choice.reviews.map(v=>v.covered.length),point.cost===13?[6,7,7,7]:[7,7,8,8]);
     for(const r of choice.reviews)for(const c of result.access.orders[0].cases)
       if(c.reviews[r.offset].category==="both")assert.ok(r.covered.includes(c.name));
   }
   for(const extra of [4,17]){
     const stress=stressAccess(report,result,fixed.prices,{extra,duration:2});
     assert.equal(stress.plans.length,64);
     const {readMaternal}=require("../src/maternal");
     const candidates=[];
     if(extra===17)for(const {name} of result.schedules)for(let scan=6;scan<=7;scan++)
       for(let lab=1;2*scan+lab<=16;lab++)candidates.push({name,scan,lab,cost:2*scan+lab,valid:true,minimum:Infinity});
     for(const p of [...stress.plans,...candidates]){
       const tickets=result.schedules.find(s=>s.name===p.name).tickets;
       p.firsts=report.people.map(()=>[]);
       for(const [j,surge] of stress.surges.entries()){
         const queue=Array(6).fill(null),seen=new Set(),scan=[];
         for(let w=0;w<=7;w++){
           queue.push(...Array(3+(w===surge?extra:0)).fill(null),...tickets.filter(t=>t.submitted===w));
           for(const t of queue.splice(0,p.scan))if(t)seen.add(t.i);
           scan.push(new Set(seen));
         }
         for(const [k,pause] of stress.pauses.entries()){
           const jobs=[...report.blood.work],available=new Set();
           let count=0;
           for(let w=-4;w<=7;w++){
             if(pause!==null&&w>=pause&&w<pause+2)continue;
             for(let n=0;n<p.lab&&jobs.length&&jobs[0].submitted<=w;n++){
               const job=jobs.shift();
               if(Number.isFinite(readMaternal(report.people[job.i].profile,job.week)))available.add([job.i,w+2]);
             }
           }
           for(let w=4;w<=7;w++)for(const i of scan[w])
             if([...available].some(([owner,release])=>owner===i&&release<=w))count++;
           for(const [i,records] of p.firsts.entries()){
             const w=scan.findIndex((seen,index)=>index>=4&&seen.has(i)&&[...available].some(([owner,release])=>owner===i&&release<=index));
             records.push({surge,pause,offset:w<0?4:w-4});
           }
           if(p.counts)assert.equal(p.counts[j][k],count);
           else{
             p.minimum=Math.min(p.minimum,count);
             if(!j&&!k){
               p.normal=count;
               for(let w=4;w<=7;w++)for(const [i,c] of result.access.orders[0].cases.entries()){
                 if(c.reviews[w-4].category==="both"&&(!scan[w].has(i)||![...available].some(([owner,release])=>owner===i&&release<=w)))p.valid=false;
               }
             }
           }
         }
       }
       if(!p.counts)continue;
       assert.equal(p.worst,Math.min(...p.counts.flat()));
       assert.equal(p.witness.reviews.reduce((sum,r)=>sum+r.lost.length,0),p.ordinary-p.worst);
       if(extra===4)assert.deepEqual([p.ordinary,p.minimumScanOnly,p.minimumPauseOnly,p.worst],[30,30,28,28]);
     }
     if(extra===17){
       assert.deepEqual(stress.pricing.map(r=>r.status),["Unmet","Unknown","Unknown"]);
       const paidRun=paidStandby(report,result,{...fixed.prices,credits:16},{extra,duration:2,limit:3,slotPrice:1,premiums:{0:1,1:1}});
       let next;
       do{next=paidRun.next();}while(!next.done);
       const paid=next.value,ordersForSecond=paid.rows[1].deadlines[1].orders;
       assert.equal(ordersForSecond.length,64);
       const profiles=new Set();
       for(const order of ordersForSecond){
         const trace=replayDeadline(report,result,paid,{offset:1,choice:0,order});
         assert.ok(trace.pass);
         assert.equal(trace.scenarios,117);
         for(const [scanLag,labLag] of [[1,0],[0,1],[1,1]]){
           const delayed=replayDeadline(report,result,paid,{offset:1,choice:0,order,scanLag,labLag});
           assert.equal(delayed.pass,false);
           for(const [i,c] of delayed.cases.entries()){
             const s=trace.scans.filter(v=>v.first[i]+scanLag>c.due).length;
             const l=trace.labs.filter(v=>v.first[i]+labLag>c.due).length;
             assert.deepEqual(c.late,{scanOnly:s*(13-l),labOnly:(9-s)*l,both:s*l});
             assert.equal(c.misses,117-(9-s)*(13-l));
             assert.equal(c.scanMargin,trace.cases[i].scanMargin-scanLag);
             assert.equal(c.labMargin,trace.cases[i].labMargin-labLag);
           }
           if(!scanLag)assert.deepEqual(delayed.cases.map(c=>c.misses),[0,0,0,0,0,0,18,0]);
         }
         profiles.add(trace.cases.map(c=>c.margin).join());
         for(const [i,c] of trace.cases.entries()){
           assert.equal(c.misses,0);
           assert.equal(c.latest,Math.max(...trace.scans.map(s=>s.first[i]),...trace.labs.map(s=>s.first[i])));
         }
       }
       assert.deepEqual(profiles,new Set(["1,1,1,1,0,0,0,0","0,0,0,0,1,1,0,1"]));
       const selection={offset:1,choice:0,order:ordersForSecond[0]};
       for(const value of [-1,7,0.2,null])for(const key of ["scanLag","labLag"])
         assert.throws(()=>replayDeadline(report,result,paid,{...selection,[key]:value}),RangeError);
       for(const [scanLag,labLag,earliest] of [[1,0,2],[0,1,2],[1,1,2],[6,6,null]]){
         const g=paidStandby(report,result,paid.prices,{...paid,scanLag,labLag});
         let item;
         do{item=g.next();}while(!item.done);
         const delayed=item.value;
         assert.equal(delayed.combined.earliest,earliest);
         assert.deepEqual(delayed.winners,paid.winners);
         for(const r of delayed.combined.reviews){
           if(r.minimum===null)assert.equal(Object.values(r.excluded).reduce((a,b)=>a+b),12);
           for(const [choice,c] of r.choices.entries()){
             for(const order of delayed.rows[c.backup].deadlines[r.offset].orders){
               const trace=replayDeadline(report,result,delayed,{offset:r.offset,choice,order});
               assert.equal(trace.selection.scanLag,scanLag);
               assert.equal(trace.selection.labLag,labLag);
               assert.ok(trace.pass);
             }
           }
         }
       }
       for(const activation of [-1,1.5,5])assert.throws(()=>stressAccess(report,result,fixed.prices,{extra,duration:2,activation}),RangeError);
       for(const activation of [1,2,4]){
         const trial=stressAccess(report,result,paid.prices,{extra,duration:2,backup:2,activation,optimize:true});
         assert.equal(trial.plans[0].worst,activation===1?29:28);
         for(const {slots,runs} of trial.laboratoryRuns)for(const run of runs){
           const queue=[];
           for(const v of run.weeks){
             queue.push(...report.blood.work.filter(j=>j.submitted===v.week));
             const elapsed=run.pause===null?-1:v.week-run.pause;
             const capacity=elapsed<0||elapsed>=2?slots:elapsed<activation?0:Math.min(2,slots);
             const served=queue.splice(0,capacity);
             assert.deepEqual([v.available,v.processed,v.waiting],[capacity,served.length,queue.length]);
             assert.deepEqual(run.rows.filter(r=>r.processed===v.week).map(r=>r.name),served.map(j=>report.people[j.i].name));
           }
         }
         const g=paidStandby(report,result,paid.prices,{...paid,activation});
         let item;
         do{item=g.next();}while(!item.done);
         const delayed=item.value;
         assert.equal(delayed.combined.earliest,2);
         assert.deepEqual(delayed.rows.map(r=>r.standbyCost),[0,1,2,3]);
         assert.deepEqual(delayed.rows.map(r=>r.worst),activation===1?[28,26,26,23]:[28,25,25,22]);
         const missed=replayDeadline(report,result,{...paid,activation},selection);
         assert.equal(missed.pass,false);
         assert.ok(missed.cases.some(c=>c.misses>0));
       }
       const replay=replayDeadline(report,result,paid,selection);
       for(const s of replay.scans){
         const queue=Array(6).fill(null);
         const expected=report.people.map(()=>[Array(3).fill(null),Array(3).fill(null)]);
         for(let w=0;w<=7;w++){
           queue.push(...Array(3+(w===s.surge?17:0)).fill(null));
           for(let m=0;m<3;m++)for(let i=0;i<8;i++)if(w===0||w===4)queue.push({i,m,visit:w===0?0:1});
           for(const t of queue.splice(0,6))if(t)expected[t.i][t.visit][t.m]=w;
         }
         assert.deepEqual(s.releases,expected);
       }
       const scenario={person:0,surge:0,pause:0};
       const accessRows=reviewAccess(replay,scenario);
       const moves=[{person:2,index:1,donor:0,other:0},{person:3,index:1,donor:0,other:1}];
       const original=structuredClone(replay.scans[1].releases);
       const combine=m=>jointExchanges(report,replay,scenario,m);
       const plan=combine(moves);
       const find=(requests,limit)=>preserveAccess(report,replay,scenario,requests,limit);
       const repair=find(moves);
       const trialSteps=forecastTrial(report,replay,scenario,moves);
       let trialStep,testing=false;
       do{
         trialStep=trialSteps.next();
         if(!trialStep.done){
           if(trialStep.value.batch>3)testing=true;
           else assert.ok(!testing);
         }
       }while(!trialStep.done);
       const trial=trialStep.value;
       assert.equal(trial.candidates.length,17);
       const verifyScore=(score,batches)=>{
         let worst=0;
         for(const row of score.rows){
           assert.deepEqual(row.pairs.map(p=>p.batch),batches);
           for(let i=0;i<3;i++){
             const delta=row.pairs.map(p=>p.metrics[i]).reduce((s,m)=>s+(m.scheduled-m.original),0)/batches.length;
             worst=Math.max(worst,delta);
           }
         }
         assert.ok(Math.abs(worst-score.worst)<1e-10);
       };
       for(const c of trial.candidates)verifyScore(c.training,[1,2,3]);
       assert.equal(trial.candidates[trial.selected].training.worst,Math.min(...trial.candidates.map(c=>c.training.worst)));
       verifyScore(trial.reference,[4,5]);
       verifyScore(trial.evaluation,[4,5]);
       const ranked=preserveAccess(report,replay,scenario,moves,50000,true);
       assert.ok(ranked.exhausted);
       const protectedSearch=metrics=>preserveAccess(report,replay,scenario,moves,50000,true,metrics);
       const guarded=protectedSearch([0]);
       assert.equal(guarded.status,"FOUND");
       assert.equal(guarded.feasible,2);
       assert.ok(guarded.plan.moves.every(m=>m.other===1));
       assert.deepEqual(guarded.protectedMetrics,[0]);
       assert.equal(protectedSearch([1,0]).status,"INFEASIBLE");
       assert.deepEqual(protectedSearch([2]).plan,ranked.plan);
       for(const bad of [[3],[1,1],["0"],[-1],null])assert.throws(()=>protectedSearch(bad),RangeError);
       const laterReview=structuredClone(replay);
       laterReview.cases[0].due=7;
       laterReview.scans[1].releases[2][0][1]=7;
       const delayed=preserveAccess(report,laterReview,scenario,[moves[0]],50000,true,[0,1,2]);
       assert.equal(delayed.status,"FOUND");
       assert.equal(delayed.plan.releases[0][0][0],7);
       assert.deepEqual(ranked.first.moves,repair.plan.moves);
       const auditSteps=searchEffects(report,replay,scenario,moves);
       let auditStep;
       do{auditStep=auditSteps.next();}while(!auditStep.done);
       const audit=auditStep.value;
       assert.deepEqual(audit.search,ranked);
       assert.ok(audit.cases.length>=2);
       for(const c of audit.cases){
         assert.equal(c.batches.length,5);
         assert.notDeepEqual(c.batches[0].metrics,c.batches[4].metrics);
         const source=report.schedules[0].results[c.person].study,p=report.people[c.person];
         const reportWeeks=ranked.plan.releases[c.person].map(row=>row.map(w=>w===null||w>c.due?null:w+p.first-p.start));
         const direct=scannerStudy({...source.inputs,batch:5,reportWeeks}).example.revisions.findLast(r=>r.week<=replay.cases[c.person].gestationalDeadline);
         assert.deepEqual(c.batches[4].metrics.map(m=>m.selected),direct.metrics.map(m=>m.absolute));
         for(const [i,m] of c.metrics.entries())assert.equal(m.worseThanFirst,c.batches.filter(b=>b.metrics[i].selected>b.metrics[i].first).length);
       }
       const partial=preserveAccess(report,replay,scenario,moves,repair.examined,true);
       assert.equal(partial.exhausted,false);
       assert.equal(partial.feasible,1);
       assert.deepEqual(partial.plan,repair.plan);
       const alternatives=moves.map(m=>reviewSwaps(report,replay,{...scenario,person:m.person})
         .find(t=>t.index===m.index).options.map(o=>({...m,donor:o.person,other:o.other})));
       const scores=[];
       for(const a of alternatives[0])for(const b of alternatives[1]){
         if(a.donor===b.donor&&a.other===b.other)continue;
         const {cases}=combine([a,b]);
         if(cases.some(c=>c.before&&!c.after))continue;
         scores.push([cases.reduce((sum,c)=>sum+c.after,0),Math.max(0,...cases.map(c=>c.before-c.after)),
           [a,b].filter((m,i)=>m.donor!==moves[i].donor||m.other!==moves[i].other).length]);
       }
       scores.sort((a,b)=>b[0]-a[0]||a[1]-b[1]||a[2]-b[2]);
       assert.equal(ranked.feasible,scores.length);
       assert.deepEqual([ranked.best.readings,ranked.best.worstLoss,ranked.best.changes],scores[0]);
       assert.equal(repair.status,"FOUND");
       assert.ok(repair.plan.cases.every(c=>c.after>0));
       assert.deepEqual(repair.plan.moves.map(m=>m.person).sort(),[2,3]);
       assert.deepEqual(combine(repair.plan.moves),repair.plan);
       assert.equal(find(moves,1).status,"UNKNOWN");
       assert.equal(find(moves,1).plan,null);
       assert.throws(()=>find([moves[0],moves[0]]),RangeError);
       const rotation=find([2,3,4].map(person=>({person,index:1})));
       assert.equal(rotation.status,"FOUND");
       assert.ok(rotation.plan.cases.every(c=>c.after>0));
       assert.ok(rotation.plan.moves.some(m=>[2,3,4].includes(m.donor)));
       const scarce=structuredClone(replay);
       for(const row of scarce.scans[1].releases)row[0][1]=null;
       const shortage=preserveAccess(report,scarce,scenario,[moves[0]]);
       assert.equal(shortage.status,"INFEASIBLE");
       assert.equal(shortage.plan,null);
       const studyPlan=exchangeForecasts(report,replay,scenario,moves);
       assert.deepEqual(studyPlan.plan,plan);
       const comparison=compareExchanges(report,replay,scenario,[],moves);
       assert.equal(comparison.cases.length,8);
       assert.equal(comparison.summary.pinned.joint-comparison.summary.current.joint,1);
       assert.equal(comparison.summary.pinned.readings,comparison.summary.current.readings);
       for(const c of comparison.cases){
         const row=studyPlan.forecasts.find(r=>r.person===c.person);
         if(row){
           assert.deepEqual(c.pinned,row.before);
           assert.deepEqual(c.current,row.after);
         }else assert.deepEqual(c.pinned,c.current);
       }
       for(const side of ["pinned","current"])for(const [i,m] of comparison.summary[side].errors.entries()){
         const sum=comparison.cases.reduce((total,c)=>total+c[side].metrics[i].absolute,0);
         assert.equal(m.absolute,sum/8);
       }
       assert.deepEqual(studyPlan.forecasts.map(f=>f.person).sort(),[0,2,3]);
       const changed=structuredClone(replay);
       changed.scans[1].releases=plan.releases;
       for(const pair of studyPlan.forecasts){
         const settings={...scenario,person:pair.person};
         assert.deepEqual(pair.before,deadlineForecast(report,replay,settings).interrupted);
         assert.deepEqual(pair.after,deadlineForecast(report,changed,settings).interrupted);
       }
       assert.equal(studyPlan.forecasts.find(f=>f.person===0).after.visible,0);
       assert.deepEqual(exchangeForecasts(report,replay,scenario,[]).forecasts,[]);
       assert.deepEqual(plan.releases.flat(2).sort(),original.flat(2).sort());
       assert.deepEqual(combine([...moves].reverse()).cases,plan.cases);
       assert.deepEqual(replay.scans[1].releases,original);
       assert.equal(plan.cases.find(c=>c.person===0).jointAfter,false);
       for(const move of moves)assert.equal(combine([move]).cases.find(c=>c.person===0).jointAfter,true);
       assert.throws(()=>combine([moves[0],{...moves[1],other:0}]),/two exchanges/);
       assert.throws(()=>combine([moves[0],{...moves[0],other:1}]),/two exchanges/);
       assert.throws(()=>combine([{...moves[0],index:0}]),/unavailable/);
       const [exchange]=reviewSwaps(report,replay,scenario);
       assert.equal(exchange.index,2);
       assert.equal(exchange.options.length,36-6-3-17-2);
       assert.ok(exchange.options.every(o=>o.person!==0&&o.losesReading));
       for(const o of exchange.options){
         const trial=structuredClone(replay);
         const slots=trial.scans[1].releases;
         slots[0][0][2]=o.earlier;
         slots[o.person][Math.floor(o.other/3)][o.other%3]=o.later;
         assert.deepEqual(slots.flat(2).sort(),replay.scans[1].releases.flat(2).sort());
         const after=reviewAccess(trial,scenario);
         assert.equal(after.find(r=>r.person===0).interrupted,3);
         const donor=after.find(r=>r.person===o.person);
         assert.equal(donor.interrupted,accessRows.find(r=>r.person===o.person).interrupted-1);
         assert.equal(o.losesJoint,donor.interrupted===0&&donor.bloodAfter);
       }
       assert.deepEqual(reviewSwaps(report,replay,{...scenario,surge:null}),[]);
       assert.equal(accessRows.length,8);
       for(const [index,row] of accessRows.entries()){
         const pair=deadlineForecast(report,replay,{...scenario,person:row.person});
         assert.deepEqual([row.ordinary,row.interrupted,row.bloodBefore,row.bloodAfter],
           [pair.ordinary.visible,pair.interrupted.visible,pair.ordinary.blood,pair.interrupted.blood]);
         assert.equal(row.ordinary-row.interrupted,row.lost.length-row.gained.length);
         if(index)assert.ok(accessRows[index-1].lost.length>=row.lost.length);
       }
       const swapped=structuredClone(replay);
       swapped.scans[1].releases[0]=[[0,0,null],[5,null,null]];
       const swap=reviewAccess(swapped,scenario).find(r=>r.person===0);
       assert.deepEqual([swap.lost,swap.gained],[[2],[3]]);
       const f=deadlineForecast(report,replay,scenario);
       assert.deepEqual([f.review,f.target,f.ordinary.visible,f.interrupted.visible],[25,28,3,2]);
       assert.deepEqual(f.timeline.map(t=>t.change),["Retained","Retained","Lost","Unavailable","Unavailable","Unavailable"]);
       assert.deepEqual(f.timeline[2].restored,f.ordinary.metrics);
       assert.equal(f.timeline.filter(t=>t.restored).length,1);
       const mixed=deadlineForecast(report,swapped,scenario);
       assert.equal(mixed.timeline[3].change,"Gained");
       const patched=structuredClone(swapped);
       patched.scans[1].releases[0][0][2]=patched.scans[0].releases[0][0][2];
       assert.deepEqual(mixed.timeline[2].restored,deadlineForecast(report,patched,scenario).interrupted.metrics);
       assert.equal(swapped.scans[1].releases[0][0][2],null);
       const control=deadlineForecast(report,replay,{...scenario,surge:null,pause:null});
       assert.deepEqual(control.ordinary,control.interrupted);
       const hidden=structuredClone(replay);
       hidden.scans[1].releases[0][1][0]=6;
       assert.deepEqual(deadlineForecast(report,hidden,scenario),f);
       const noBlood=structuredClone(replay);
       noBlood.labs.find(l=>l.pause===0).first[0]=null;
       assert.deepEqual(deadlineForecast(report,noBlood,scenario).interrupted.metrics,f.interrupted.metrics);
       assert.throws(()=>deadlineForecast(report,replay,{...scenario,surge:100}),RangeError);
       const invalid=structuredClone(paid);
       invalid.combined.reviews[1].choices[0].laboratory=0;
       assert.equal(replayDeadline(report,result,invalid,selection).pass,false);
       assert.throws(()=>replayDeadline(report,result,paid,{...selection,order:"invalid"}),RangeError);
       for(const slotPrice of [0,1,2]){
         const run=paidStandby(report,result,{...fixed.prices,credits:16},{extra,duration:2,limit:3,slotPrice});
         let step=run.next();
         while(!step.done)step=run.next();
         const {rows,winners,combined}=step.value;
         for(const review of combined.reviews){
           const expected=[];
           for(const row of rows){
             const d=row.deadlines[review.offset];
             for(const option of d.rows){
               if(option.cost===null||option.cost+row.standbyCost>16)continue;
               expected.push([row.backup,option.hold,option.cost+row.standbyCost]);
             }
           }
           const known=expected.filter(v=>v[1]===2);
           const minimum=known.length?Math.min(...known.map(v=>v[2])):null;
           assert.equal(review.minimum,minimum);
           assert.deepEqual(review.choices.map(c=>[c.backup,c.hold,c.total]),known.filter(v=>v[2]===minimum));
           assert.deepEqual(review.unknown.map(c=>[c.backup,c.hold,16-c.ceiling]),expected.filter(v=>v[1]!==2));
         }
         if(slotPrice===1)assert.deepEqual([combined.earliest,combined.possible],[2,1]);
         assert.deepEqual(winners,slotPrice===0?[2,3]:[0]);
         assert.deepEqual(rows.map(r=>r.worst),[[28,29,30,30],[28,27,27,24],[28,26]][slotPrice]);
         for(const row of rows){
           assert.equal(row.localPrices.credits,16-row.backup*slotPrice);
           assert.ok(row.total<=16);
           for(const c of row.choices)assert.equal(row.total,2*c.scan+c.lab+row.backup*slotPrice);
         }
       }
       for(const slotPrice of [null,-1,.25,661])assert.throws(()=>paidStandby(report,result,fixed.prices,{extra,duration:2,limit:3,slotPrice}).next(),RangeError);
       const fees={1:2,0:3};
       const priced=priceDeadlines(stress.deadline,16,fees);
       assert.deepEqual(priced[1],{hold:1,premium:2,ceiling:2,total:16,status:"Within budget",shortfall:0});
       assert.deepEqual(priced[2],{hold:0,premium:3,ceiling:2,total:17,status:"Over budget",shortfall:1});
       assert.equal(priceDeadlines(stress.deadline,14,{0:0})[2].status,"Within budget");
       assert.equal(priceDeadlines(stress.deadline,13)[1].status,"Over budget");
       for(const invalid of [{1:-1},{1:0.5},{2:0},{0:""},{0:Infinity},null])
         assert.throws(()=>priceDeadlines(stress.deadline,16,invalid),RangeError);
       const {scan,orders,rows}=stress.deadline;
       assert.equal(scan,6);
       assert.equal(orders.length,65);
       assert.deepEqual(rows.map(r=>[r.hold,r.laboratory,r.cost]),[[2,null,null],[1,2,14],[0,2,14]]);
       assert.deepEqual(rows[0].blocked,[{name:"Aster 4",pause:4}]);
       assert.equal(stress.timing.earliest,null);
       assert.equal(stress.timing.possible,2);
       assert.deepEqual(stress.deadlines.map(d=>d.scan),[7,6,6,6]);
       assert.deepEqual(stress.deadline,stress.deadlines.at(-1));
       for(const backup of [-1,1.5,17])assert.throws(()=>stressAccess(report,result,fixed.prices,{extra,duration:2,backup}),RangeError);
       for(const returnDelay of [-1,1.5,7])assert.throws(()=>stressAccess(report,result,fixed.prices,{extra,duration:2,returnDelay}),RangeError);
       for(const backup of [0,1,2,16])for(const returnDelay of [0,1,6]){
         const trial=stressAccess(report,result,{...fixed.prices,credits:16},{extra,duration:2,optimize:true,backup,returnDelay});
         if(returnDelay===1&&backup===1)assert.equal(trial.plans[0].worst,28);
         if(!returnDelay||!backup){
         assert.equal(trial.plans[0].worst,28+Math.min(2,backup));
         assert.equal(trial.timing.earliest,backup===0?null:backup===1?3:2);
         assert.equal(trial.timing.possible,Math.max(0,2-backup));
         if(backup>=2)for(const plan of trial.plans)
           for(const counts of plan.counts)assert.ok(counts.every(n=>n===counts[0]));
         }
         for(const {scan,orders,rows,offset} of trial.deadlines){
           // Independently replay the laboratory queue using explicit waiting lists.
           for(const row of rows){
             const feasible=[];
             for(let slots=1;slots<=16;slots++){
               const passes=stress.pauses.every(pause=>{
                 const waiting=[],seen=new Set();
                 for(let w=-4;w<=7;w++){
                   waiting.push(...report.blood.work.filter(j=>j.submitted===w));
                   const paused=pause!==null&&w>=pause&&w<pause+2;
                   for(const job of waiting.splice(0,paused?Math.min(slots,backup):slots)){
                     const deadline=pause===null?(result.access.orders[0].cases[job.i].reviews.find(r=>r.category==="both")?.hospitalWeek??7):7;
                     if(w+row.hold+(paused?returnDelay:0)<=Math.min(deadline,4+offset)&&Number.isFinite(readMaternal(report.people[job.i].profile,job.week)))seen.add(job.i);
                   }
                 }
                 return seen.size===8;
               });
               if(passes)feasible.push(slots);
             }
             assert.equal(row.laboratory,feasible[0]??null);
           }
           const expected=result.schedules.filter(s=>stress.surges.every(surge=>{
             const q=Array(6).fill(null),seen=new Set();
             for(let w=0;w<=4+offset;w++){
               q.push(...Array(3+(w===surge?extra:0)).fill(null),...s.tickets.filter(t=>t.submitted===w));
               for(const ticket of q.splice(0,scan))if(ticket)seen.add(ticket.i);
               if(surge===null&&w>=4&&result.access.orders[0].cases.some((c,i)=>c.reviews[w-4].category==="both"&&!seen.has(i)))return false;
             }
             return seen.size===8;
           })).map(s=>s.name);
           assert.deepEqual(orders,expected);
         }
       }
     }
     if(extra===17)for(const credits of [14,15,16]){
       const optimized=stressAccess(report,result,{...fixed.prices,credits},{extra,duration:2,optimize:true});
       const affordable=candidates.filter(c=>c.cost<=credits);
       const eligible=affordable.filter(c=>c.valid).sort((a,b)=>b.minimum-a.minimum||b.normal-a.normal||a.cost-b.cost);
       assert.equal(optimized.tested,affordable.length);
       assert.equal(optimized.eligible,eligible.length);
       for(const p of optimized.plans){
         const match=eligible.find(c=>c.name===p.name&&c.scan===p.scan&&c.lab===p.lab);
         for(const [i,r] of p.individuals.entries()){
           const records=match.firsts[i],latest=Math.max(...records.map(v=>v.offset));
           assert.equal(r.ordinaryOffset,records[0].offset);
           assert.equal(r.latestOffset,latest);
           assert.equal(r.latestWeek,latest===4?null:report.people[i].first+4+latest);
           assert.equal(r.lostReviews,latest-records[0].offset);
           assert.equal(r.delayedStarts,records.filter(v=>v.offset>records[0].offset).length);
           assert.equal(r.unseenStarts,records.filter(v=>v.offset===4).length);
           assert.deepEqual(r.startsByOffset,[0,1,2,3,4].map(k=>records.filter(v=>v.offset===k).length));
           assert.ok(records.some(v=>v.surge===r.example.surge&&v.pause===r.example.pause&&v.offset===latest));
         }
       }
       const top=eligible[0];
       const ties=eligible.filter(c=>c.minimum===top.minimum&&c.normal===top.normal&&c.cost===top.cost);
       assert.deepEqual(optimized.plans.map(p=>[p.name,p.scan,p.lab,p.worst,p.ordinary,p.cost]).sort(),
         ties.map(c=>[c.name,c.scan,c.lab,c.minimum,c.normal,c.cost]).sort());
     }
   }
   const rerun=compareRoster(sharedPregnancies({...settings,blood:{capacity:2,hold:2}}),true);
   for(const choice of fixed.frontier[1].choices){
     const order=rerun.access.orders.find(o=>o.name===choice.name);
     for(const r of choice.reviews)
       assert.deepEqual(r.covered,order.cases.filter(c=>c.reviews[r.offset].category==="both").map(c=>c.name));
   }
   const aster=result.access.orders[4].cases[6];
   assert.deepEqual(aster.minimumSlots.map(v=>v.laboratory),[null,null,2,2]);
   assert.deepEqual(aster.minimumSlots.map(v=>v.withoutHold),[2,2,2,1]);
   for(const [slots,hold,first] of [[1,0,33],[2,2,32],[2,0,30]]){
     const changed=sharedPregnancies({...settings,blood:{capacity:slots,hold}});
     assert.equal(compareRoster(changed).access.orders[4].cases[6].firstBoth,first);
   }
 }
 if(capacity===0){
   const outage=stressAccess(report,result,{credits:12,scanPrice:2,labPrice:1},{extra:1,duration:1});
   for(const r of outage.plans[0].individuals){
     assert.equal(r.ordinaryWeek,null);
     assert.equal(r.latestWeek,null);
     assert.equal(r.unseenStarts,117);
     assert.equal(r.delayedStarts,0);
   }
 }
 if(capacity===16)assert.ok(result.access.orders[0].cases.some(c=>c.firstComplete!==null));
 if(capacity===1)assert.deepEqual(result.access.orders[4].cases.map(c=>c.firstBoth),[24,25,26,28,28,29,null,24]);
}
let checks=0;
for(const settings of [base,{...base,interval:2},{...base,pairs:2,offset:4,interval:1,hospital:{...base.hospital,closed:2,
 partner:{capacity:3,backlog:2,other:2,limit:1,shared:true}}},
 {...base,pairs:1,hospital:{...base.hospital,capacity:0}},
 {...base,pairs:1,hospital:{...base.hospital,capacity:50}}]){
 const source=sharedPregnancies(settings),snapshot=JSON.stringify(source);
 const expanded=compareRoster(source,true);
 assert.equal(expanded.access,undefined);
 const sequences=new Set();
 const baseTickets=source.schedules[2].tickets;
 for(let mask=0;mask<64;mask++){
   sequences.add(baseTickets.map(t=>{
     const block=baseTickets.filter(b=>b.submitted===t.submitted&&b.visit===t.visit&&b.m===t.m);
     if(mask&(1<<(3*t.visit+t.m)))block.reverse();
     return block[baseTickets.filter(b=>b.submitted===t.submitted&&b.visit===t.visit&&b.m===t.m&&b.rank<t.rank).length].i;
   }).join(","));
 }
 // The original reverse order can also swap visits in a mixed week.
 const generated=expanded.schedules.slice(2).filter(s=>s.tickets.every((t,j)=>t.visit===baseTickets[j].visit));
 assert.ok(expanded.schedules.slice(2).every(s=>generated.includes(s)||s.name==="Alternating reverse"));
 assert.deepEqual(new Set(generated.map(s=>s.tickets.map(t=>t.i).join(","))),sequences);
 for(const s of generated){
   assert.deepEqual(s.tickets.map(({i,...rest})=>rest),baseTickets.map(({i,...rest})=>rest));
   assert.equal(s.totalWait,expanded.schedules[0].totalWait);
 }
 if(settings===base){
   assert.equal(expanded.schedules.length,66);
   const best=expanded.frontiers[0][0].filter(r=>!r.dominatedBy.length);
   assert.equal(best.length,6);
   for(const row of best)assert.deepEqual(row.objectives,[24,0,23684,25917]);
   for(const [order,visit,persistence,correlation] of [[0,1,0,1],[4,0,-.8,0],[20,1,.8,.25]]){
     const options={order,visit,persistence,correlation,offset:3,person:0,metric:0};
     const pair=pairedRoster(source,expanded,options);
     for(const [key,index] of [["baseline",0],["selected",order]]){
       const study=scannerStudy({...source.schedules[0].results[0].study.inputs,reportWeeks:expanded.schedules[index].cases[0].dates});
       const stat=study.example.revisions.findLast(v=>v.week<=pair.review).metrics[0];
       const branch=stat.growth.find(v=>v.after===study.weeks[visit]&&v.persistence===persistence);
       const trial=branch.combined.find(v=>v.correlation===correlation);
       assert.equal(pair.summary[key],trial.covered);
     }
     const x=pair.summary;
     assert.equal(x.baseline-x.lost+x.gained,x.selected);
     assert.equal(x.closer+x.farther+x.tied,pair.paths.length);
     for(const [key,field] of [["baseline","baseline"],["selected","trial"]]){
       const score=x.intervals[key];
       assert.ok(score.penalty>=0&&score.width>0);
       const total=pair.paths.reduce((sum,path)=>{
         const {low,high}=path[field],y=path.outcome;
         return sum+(high-low)+10*(y<low?low-y:y>high?y-high:0);
       },0);
       assert.ok(Math.abs(total/pair.paths.length-score.score)<1e-9);
     }
     if(!order){
       assert.equal(x.tied,pair.paths.length);
       assert.deepEqual(x.intervals.baseline,x.intervals.selected);
     }
   }
   for(const persistence of [-.8,0]){
     const impact=rosterImpact(source,expanded,{order:4,offset:3,metric:0,visit:0,persistence,correlation:0});
     for(let i=1;i<=8;i++)assert.equal(impact.next().value,i);
     const result=impact.next().value;
     assert.deepEqual(result.counts,persistence===0?{lower:3,higher:1,tied:4}:{lower:1,higher:3,tied:4});
     assert.deepEqual(result.rows.map(r=>r.waitChange),[12,6,6,0,0,-6,-6,-12]);
     assert.equal(result.meanDifference,result.rows.reduce((n,r)=>n+r.difference,0)/8);
     assert.ok(result.meanDifference*result.rows[0].difference<0);
   }
   const setting={order:4,person:0,offset:3,metric:0,visit:0,persistence:-.8,correlation:0};
   for(const persistence of [-.8,0]){
     const repeat=repeatRoster(source,expanded,{...setting,persistence,batch:4});
     for(let i=1;i<=5;i++)assert.equal(repeat.next().value,i);
     const check=repeat.next().value;
     assert.equal(check.reversal,false);
     assert.equal(new Set(check.rows.map(r=>r.difference)).size,5);
     assert.ok(check.rows.every(r=>persistence===0?r.difference>0:r.difference<0));
     assert.equal(check.minimum,Math.min(...check.rows.map(r=>r.difference)));
     assert.equal(check.maximum,Math.max(...check.rows.map(r=>r.difference)));
     if(persistence===0)continue;
     const other=sharedPregnancies({...base,batch:5});
     const replay=pairedRoster(other,compareRoster(other),setting);
     assert.deepEqual(replay.summary,check.rows[4].summary);
     assert.deepEqual(replay.paths,pairedRoster(source,expanded,{...setting,batch:5}).paths);
   }
   assert.throws(()=>pairedRoster(source,expanded,{...setting,batch:6}),RangeError);
   const sweep=rosterSweep(source,expanded,{order:4,person:0,offset:3,metric:0});
   for(let n=1;n<=30;n++)assert.deepEqual(sweep.next(),{done:false,value:n});
   const result=sweep.next().value;
   assert.deepEqual(result.counts,{lower:10,higher:20,tied:0});
   for(const [i,row] of result.rows.entries()){
     assert.equal(row.visit,Math.floor(i/15));
     assert.equal(row.persistence,[-.8,0,.8][Math.floor(i/5)%3]);
     assert.equal(row.correlation,(i%5)/4);
     const scores=row.summary.intervals;
     assert.equal(row.difference,scores.selected.score-scores.baseline.score);
     assert.equal(Math.sign(row.difference),row.persistence<0?-1:1);
   }
   const winner=expanded.schedules.find(s=>s.name===best[0].name);
   for(const [i,c] of winner.cases.entries()){
     const run=scannerStudy({...source.schedules[0].results[i].study.inputs,reportWeeks:c.dates});
     for(const review of c.reviews){
       const rev=run.example.revisions.findLast(v=>v.week<=review.week);
       assert.deepEqual(review.metrics,rev.metrics.map(({metric,width,absolute,covered,stress})=>({metric,width,absolute,covered,stress})));
     }
   }
 }
 const r=compareRoster(source);
 assert.equal(JSON.stringify(source),snapshot);
 assert.equal(r.schedules.length,5);
 assert.equal(r.resources.localUsed+r.resources.partnerUsed,r.ledger.reduce((s,w)=>s+w.completed,0));
 assert.equal(r.resources.localOffered,r.ledger.reduce((s,w)=>s+w.local,0));
 assert.equal(r.resources.partnerUsed,r.ledger.reduce((s,w)=>s+w.help,0));
 const slots=r.ledger.flatMap(w=>Array(w.completed).fill(w.week));
 const end=r.ledger.at(-1).week;
 for(const [idx,s] of r.schedules.entries()){
   const expected=source.schedules[idx===4?2:idx].tickets;
   assert.deepEqual(s.tickets.map(t=>t.rank).sort((a,b)=>a-b),expected.map(t=>t.rank));
   for(const t of s.tickets){
     assert.equal(t.released,slots[t.rank-1]??null);
     const original=expected.find(v=>v.rank===t.rank);
     assert.equal(t.submitted,original.submitted);
     if(idx!==4)assert.deepEqual(t,original);
     else{
       assert.equal(t.visit,original.visit);
       assert.equal(t.m,original.m);
       const group=expected.filter(v=>v.visit===t.visit&&v.m===t.m&&v.submitted===t.submitted);
       const at=group.indexOf(original);
       assert.equal(t.i,group[(t.m+t.visit)%2?group.length-1-at:at].i);
     }
   }
   const waits=[];
   for(const [i,c] of s.cases.entries()){
     const p=source.people[i],jobs=s.tickets.filter(t=>t.i===i);
     assert.equal(jobs.length,6);
     let wait=0;
     for(let w=0;w<=end;w++)wait+=jobs.filter(t=>t.submitted<=w&&(t.released===null||t.released>w)).length;
     waits.push(wait);
     assert.equal(c.wait,wait);
     assert.equal(c.pending,jobs.filter(t=>t.released===null).length);
     const dates=[0,1].map(v=>[0,1,2].map(m=>{
       const t=jobs.find(j=>j.m===m&&j.visit===v);
       const w=p.first+t.released-p.start;
       return t.released===null||w>40?null:w;
     }));
     assert.deepEqual(c.dates,dates);
     const study=idx===4?scannerStudy({...source.schedules[0].results[i].study.inputs,reportWeeks:dates}):source.schedules[idx].results[i].study;
     for(const [offset,row] of c.reviews.entries()){
       assert.equal(row.week,p.first+settings.step+offset);
       const rev=study.example.revisions.findLast(v=>v.week<=row.week);
       assert.equal(row.visible,dates.flat().filter(w=>w!==null&&w<=row.week).length);
       for(const [m,stat] of row.metrics.entries()){
         assert.equal(stat.width,rev.metrics[m].width);
         assert.equal(stat.absolute,rev.metrics[m].absolute);
         assert.equal(stat.covered,rev.metrics[m].covered);
         assert.deepEqual(stat.stress,rev.metrics[m].stress);
         for(const v of stat.stress){
           assert.equal(v.covered,stat.covered-v.lost+v.gained);
           assert.ok(v.lost<=stat.covered&&v.gained<=study.count-stat.covered);
         }
         checks++;
       }
     }
   }
   assert.equal(s.maximum,Math.max(...waits));
   assert.equal(s.totalWait,waits.reduce((n,w)=>n+w,0));
   assert.equal(s.waitGap,Math.max(...waits)-Math.min(...waits));
   assert.equal(s.finalGap,s.cases.some(c=>c.pending)?null:s.waitGap);
   assert.equal(s.totalWait,r.schedules[0].totalWait);
 }
 for(let offset=0;offset<settings.step;offset++)for(let metric=0;metric<3;metric++){
   const rows=r.frontiers[offset][metric];
   assert.ok(rows.some(v=>!v.dominatedBy.length));
   const objective=r.schedules.map(plan=>{
     const w=plan.cases.map(c=>c.reviews[offset].metrics[metric].width);
     return [plan.maximum,plan.waitGap,Math.round(w.reduce((a,b)=>a+b)*1000/w.length),Math.round(Math.max(...w)*1000)];
   });
   for(const [i,row] of rows.entries()){
     assert.deepEqual(row.objectives,objective[i]);
     const better=[];
     for(const [j,other] of objective.entries()){
       const delta=other.map((v,k)=>v-objective[i][k]);
       if(Math.max(...delta)<=0&&Math.min(...delta)<0)better.push(r.schedules[j].name);
     }
     assert.deepEqual(row.dominatedBy,better);
     assert.equal(row.changes.reduce((n,c)=>n+c.wait,0),0);
   }
 }
 const altered=structuredClone(r.schedules);
 for(const s of altered)for(const c of s.cases){
   c.reviews[0].metrics[0].absolute=999;
   c.reviews[0].metrics[0].covered=0;
 }
 assert.deepEqual(rosterFrontier(altered,0,0),r.frontiers[0][0]);
 if(settings.hospital.capacity===50)assert.ok(r.frontiers[0][0].every(x=>!x.dominatedBy.length));
 if(settings.interval===2){
   assert.deepEqual(r.schedules.map(s=>[s.totalWait,s.maximum,s.finalGap]),[
     [120,24,18],[120,21,12],[120,21,12],[120,20,10],[120,21,12]]);
 }
 if(settings===base){
   assert.deepEqual(r.schedules.map(s=>[s.totalWait,s.maximum,s.finalGap]),[
     [192,36,24],[192,36,24],[192,28,8],[192,28,8],[192,24,0]]);
   assert.deepEqual(r.schedules[4].cases.map(c=>c.reviews[0].visible),[3,3,3,3,3,2,2,2]);
   assert.deepEqual(compareRoster(sharedPregnancies(JSON.parse(JSON.stringify(r.inputs)))),r);
   console.log(r.schedules.map(s=>[s.name,s.totalWait,s.waitGap,s.cases.map(c=>c.wait)]));
 }
}
console.log(checks,"roster forecast results matched release dates and equivalent studies");
