const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {scanReading}=require("../src/growth");
const {surgePlan}=require("../src/surge");
const {surgeProjection}=require("../src/surge_projection");
const required=access("Harbor",24).map(s=>s.name);
const input={cases:Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required})),
 lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
const out=surgePlan(input,access);
const choice={number:100,name:"Aster",visit:3,metric:"Head Circumference",hour:24};
const {individualBlood}=require("../src/individual_blood");
const {supplyReplay}=require("../src/supply_replay");
const packs=(opening,depot)=>supplyReplay(out.selected,input.lanes,{opening,depot,dispatch:12});
const delayed=packs(0,100),empty=packs(0,0),local=packs(100,0);
const project=(number,hour,visit=3)=>surgeProjection(input,out,{...choice,number,hour,visit});
const never=()=>assert.fail("Unreleased value was read");
for(const number of [1,2,6,25,60,93,100]){
 const row=delayed.rows.find(r=>r.caseNumber===number);
 const job=out.selected.encounters[number-1].items.find(s=>s.name==="Blood count");
 const due=row.start+job.hours-input.cases[number-1].arrival;
 const after=project(number,due);
 assert.equal(individualBlood(project(number,due-1),delayed,never).observed,null);
 assert.equal(individualBlood(after,delayed).observed,118);
 assert.equal(individualBlood(after,empty,never).status,"No pack");
 assert.equal(individualBlood(after,local).release,job.finish-input.cases[number-1].arrival);
 assert.throws(()=>individualBlood(after,{rows:[]}));
}
assert.equal(individualBlood(project(1,21,2),delayed).status,"No recorded value");
assert.equal(individualBlood(project(1,12),delayed).status,"Delayed");
assert.equal(individualBlood(project(1,13),delayed).status,"Reporting");
assert.equal(individualBlood(project(1,21),delayed).status,"Available");
assert.equal(individualBlood(project(1,21),delayed).release,21);
const unassigned={...input,cases:[{...input.cases[0],budget:0}]};
assert.equal(individualBlood(surgeProjection(unassigned,surgePlan(unassigned,access),{...choice,number:1}),null,never).status,"Unassigned");
console.log("Individual blood report withholding, queue offsets, pack delays and missing values passed");
{
 const {diagnosticReadiness}=require("../src/individual_blood");
 const r=project(1,20),b=individualBlood(r,delayed,never);
 const result=diagnosticReadiness(r,b,20,24);
 console.log(result);
 assert.equal(result.current.both+result.current.bloodOnly,0);
 assert.equal(result.lost,result.planned.both);
 assert.equal(result.lost,0);
 const shortage=diagnosticReadiness(r,individualBlood(r,empty,never),36,24);
 assert.equal(shortage.lost,13);
 assert.equal(shortage.planned.both,13);
 assert.equal(shortage.constrained.both,0);
 console.log(shortage);
 assert.equal(result.bloodStatus,"Reporting");
 const exact=diagnosticReadiness(r,b,result.earliestBoth,0);
 assert.equal(exact.constrained.both,1);
 assert.equal(diagnosticReadiness(r,b,result.earliestBoth-1,0).constrained.both,0);
 assert.equal(diagnosticReadiness(r,individualBlood(r,empty,never),24,0).earliestBoth,null);
 const missing=project(1,21,2);
 assert.equal(diagnosticReadiness(missing,individualBlood(missing,delayed),24,0).bloodStatus,"No recorded value");
 assert.throws(()=>diagnosticReadiness(r,b,24,-1),RangeError);
 for(const number of [1,6,25,93,100])for(const stock of [empty,local,delayed]){
   const replay=project(number,24),blood=individualBlood(replay,stock);
   for(const hold of [0,24,168]){
     const x=diagnosticReadiness(replay,blood,24,hold);
     for(const key of ["current","planned","constrained"]){
       const counts=x[key],lab=key==="planned"?blood.plannedRelease:blood.release;
       assert.equal(Object.values(counts).reduce((a,b)=>a+b),hold+1);
       const scans=Math.max(0,Math.min(hold+1,25-replay.selected.release));
       assert.equal(counts.both+counts.scanOnly,scans);
       assert.equal(counts.both,lab!==null&&lab<=24?scans:0);
     }
     assert(x.lost>=0);
   }
 }
}
{
 const {networkReadiness,diagnosticReadiness}=require("../src/individual_blood");
 const cases=input.cases.slice(0,36).map((r,i)=>({...r,origin:["Harbor","Valley","Ridge"][i%3],deadline:[24,30,36,42][i%4],budget:i%11===0?0:40}));
 const mixed={...input,cases};
 const plan=surgePlan(mixed,access);
 const stock=supplyReplay(plan.selected,mixed.lanes,{opening:1,depot:12,dispatch:12});
 const replay=max=>networkReadiness(mixed,plan,stock,max);
 for(const max of [0,24,168]){
   const result=replay(max);
   assert.deepEqual(result,networkReadiness(mixed,plan,{rows:stock.rows.slice().reverse()},max));
   assert.equal(result.origins.length,3);
   assert.equal(result.origins.reduce((n,g)=>n+g.unassigned,0),4);
   assert(result.origins.some(g=>g.referred));
   assert(result.origins.some(g=>g.noPack));
   for(const g of result.origins){
     const rows=result.rows.filter(r=>r.origin===g.origin&&r.assigned);
     assert.equal(g.encounters,12);
     assert.equal(rows.length,g.encounters-g.unassigned);
     assert.equal(g.both+g.scanOnly+g.bloodOnly+g.neither,rows.length*(max+1));
     assert.equal(g.planned,g.both+g.lost);
     for(const key of ["both","scanOnly","bloodOnly","neither","lost","planned"])
       assert.equal(g[key],rows.reduce((n,r)=>n+r.counts[key],0));
   }
   for(const row of result.rows.filter(r=>r.assigned)){
     const one=surgeProjection(mixed,plan,{...choice,number:row.number});
     const x=diagnosticReadiness(one,individualBlood(one,stock),cases[row.number-1].deadline,max);
     assert.deepEqual(row.counts,{...x.constrained,lost:x.lost,planned:x.planned.both});
   }
   if(max===24)console.log(result.origins);
 }
 const {compareOpeningStock}=require("../src/individual_blood");
 const settings={opening:1,depot:12,dispatch:12};
 const baseline=JSON.stringify([mixed,plan,settings]);
 const study=compareOpeningStock(mixed,plan,settings,24);
 assert.equal(JSON.stringify([mixed,plan,settings]),baseline);
 assert.equal(study.tested,10);
 assert(study.exhaustive);
 assert.equal(study.current.both,190);
 const original=replay(24);
 const candidates=[];
 for(let a=0;a<=3;a++)for(let b=0;b<=3-a;b++){
   const opening={Harbor:a,Valley:b,Ridge:3-a-b};
   const packs=supplyReplay(plan.selected,mixed.lanes,{...settings,opening});
   let both=0,bloodLost=0;
   for(const old of original.rows.filter(r=>r.assigned)){
     const one=surgeProjection(mixed,plan,{...choice,number:old.number});
     const lab=individualBlood(one,packs);
     const due=cases[old.number-1].deadline;
     both+=diagnosticReadiness(one,lab,due,24).constrained.both;
     if(old.blood!==null&&old.blood<=old.due&&(lab.release===null||lab.release>due))bloodLost++;
   }
   candidates.push({both,bloodLost});
 }
 assert.equal(study.best.both,Math.max(...candidates.map(x=>x.both)));
 assert.equal(study.protectedPlan.both,Math.max(...candidates.filter(x=>!x.bloodLost).map(x=>x.both)));
 for(const p of [study.best,study.protectedPlan]){
   assert.equal(Object.values(p.opening).reduce((a,b)=>a+b),3);
   assert.equal(p.both,study.current.both+p.gained-p.lost);
   assert.equal(p.changes.filter(x=>!x.after).length,p.bloodLost);
   console.log("placement",JSON.stringify(p));
 }
 const trade=compareOpeningStock(mixed,plan,{...settings,depot:2},24);
 assert.deepEqual([trade.current.both,trade.best.both,trade.best.gained,trade.best.lost,trade.best.bloodLost],[55,85,36,6,1]);
 assert.deepEqual(trade.best.changes.filter(t=>!t.after).map(t=>t.number),[10]);
 assert.equal(trade.protectedPlan.both,78);
 assert.equal(trade.protectedPlan.bloodLost,0);
 assert.equal(trade.protectedPlan.lost,0);
 const {stressOpeningStock}=require("../src/individual_blood");
 for(const [placement,depot] of [[study,12],[trade,2]]){
   const stress=stressOpeningStock(mixed,plan,{...settings,depot},placement,5,0);
   for(const t of stress.rows){
     const [base,,candidate]=t.results;
     console.log(depot,t.label,base.both,candidate.both,candidate.lost,base.extraFilled,candidate.extraFilled);
     for(const [i,r] of t.results.entries()){
       const routes=stress.plans[i].ledger;
       assert.equal(routes.reduce((n,l)=>n+l.opening,0),3);
       assert(routes.reduce((n,l)=>n+l.ship,0)<=depot);
       assert.equal(r.lost.length-r.gained.length,base.timely.length-r.timely.length);
       assert.deepEqual(r.lost,base.timely.filter(n=>!r.timely.includes(n)));
       assert.deepEqual(r.gained,r.timely.filter(n=>!base.timely.includes(n)));
       assert.equal(r.both,original.rows.filter(x=>r.timely.includes(x.number)).reduce((sum,x)=>sum+x.counts.both+x.counts.scanOnly,0));
       assert(32-r.unfilled+r.extraFilled<=3+depot);
     }
   }
 }
 const cfg={...settings,opening:2,depot:17};
 const basePlacement=compareOpeningStock(mixed,plan,cfg,24);
 const burstStudy=stressOpeningStock(mixed,plan,cfg,basePlacement,5,0);
 assert.equal(burstStudy.rows.length,8);
 const simultaneous=burstStudy.rows.find(t=>t.label==="Harbor + Ridge burst");
 assert.equal(simultaneous.results[0].extraTotal,10);
 console.log("concurrent",JSON.stringify(simultaneous.results.map(x=>[x.key,x.both,x.timely.length,x.extraFilled,x.lost])));
 const ridge=burstStudy.rows.find(t=>t.label==="Ridge burst");
 assert.deepEqual(ridge.results[2].lost,[5]);
 for(const t of burstStudy.rows){
   assert.deepEqual(t.results[3].lost,[]);
   assert(t.results[3].extraFilled>=t.results[0].extraFilled);
 }
 assert(burstStudy.resilient.both>=basePlacement.current.both);
 console.log("resilient",burstStudy.resilient.opening,burstStudy.resilient.both,ridge.results.map(r=>r.both));
 const trials=require("../src/demand").requestTrials(plan.selected,mixed.lanes,5,0,true);
 function independent(opening,config=cfg,delayHours=0){
   const inventory=supplyReplay(plan.selected,mixed.lanes,{...config,opening}).ledger;
   return trials.map(t=>{
     let extra=0,both=0;
     const served={};
     const timely=new Set();
     for(const site of inventory){
       served[site.site]=0;
       let next=0,stock=site.opening,shipment=site.ship;
       for(const q of t.requests[site.site]){
         if(!stock&&!shipment)break;
         const start=Math.max(next,q.eligible,stock?0:site.arrival+delayHours);
         next=start+1;
         if(stock)stock--;else shipment--;
         if(q.burstNumber){extra++;served[site.site]++;continue;}
         const encounter=plan.selected.encounters.find(e=>e.caseNumber===q.caseNumber);
         const job=encounter.items.find(j=>j.name==="Blood count");
         if(start+job.finish-job.start>encounter.due)continue;
         timely.add(q.caseNumber);
         const scan=encounter.items.find(j=>j.name==="Ultrasound");
         for(let delay=0;delay<=24;delay++)if(scan.finish+delay<=encounter.due)both++;
       }
     }
     return {timely,extra,both,served};
   });
 }
 const initial=independent(2);
 let optimum=-1;
 for(let h=0;h<=6;h++)for(let v=0;v<=6-h;v++){
   const outcomes=independent({Harbor:h,Valley:v,Ridge:6-h-v});
   if(outcomes.every((r,i)=>Object.keys(r.served).every(k=>r.served[k]>=initial[i].served[k])&&[...initial[i].timely].every(n=>r.timely.has(n))))
     optimum=Math.max(optimum,outcomes[0].both);
 }
 assert.equal(basePlacement.tested,28);
 assert.equal(optimum,burstStudy.resilient.both);
 independent(burstStudy.resilient.opening).forEach((r,i)=>{
   const actual=burstStudy.rows[i].results[3];
   assert.deepEqual(new Set(actual.timely),r.timely);
   assert.equal(actual.extraFilled,r.extra);
   for(const s of actual.bySite)assert.equal(s.extraFilled,r.served[s.site]);
   assert.equal(actual.both,r.both);
 });
 verifyDelays(mixed,plan,burstStudy,24);
 const scenario={opening:2,depot:4,dispatch:12};
 const transient=stressOpeningStock(mixed,plan,scenario,compareOpeningStock(mixed,plan,scenario,24),5,0);
 assert.deepEqual(transient.rows[0].results[3].displacementWindows.find(w=>w.caseNumber===10),{caseNumber:10,from:10,through:10});
 for(const [config,study] of [[scenario,transient],[cfg,burstStudy]]){
   const references=Array.from({length:169},(_,hour)=>independent(2,config,hour));
   let best=-1,feasible=0;
   for(let h=0;h<=6;h++)for(let v=0;v<=6-h;v++){
     const opening={Harbor:h,Valley:v,Ridge:6-h-v};
     let safe=true;
     for(let hour=0;hour<=168;hour++){
       const trial=independent(opening,config,hour);
       for(const [i,ref] of references[hour].entries()){
         if([...ref.timely].some(n=>!trial[i].timely.has(n))||
            Object.keys(ref.served).some(k=>ref.served[k]>trial[i].served[k]))safe=false;
       }
     }
     if(safe){
       feasible++;
       best=Math.max(best,independent(opening,config)[0].both);
     }
   }
   assert.equal(study.delayProtected.both,best);
   assert.equal(study.delayProtected.bloodLost,0);
   assert(study.rows.every(t=>!t.results[4].displacementWindows.length));
   console.log("verified",config.depot,feasible,study.rows[0].results[0].both,study.resilient.both,best,study.delayProtected.opening);
 }
 for(const test of [burstStudy,transient]){
   const {independentDepotRoutes}=require("../src/individual_blood");
   const failed=independentDepotRoutes(test,{Harbor:null,Valley:0,Ridge:6});
   console.log("route",test.routeProtected.opening,failed.rows[0].results.map(p=>[p.both,p.timely.length,p.bySite.reduce((n,s)=>n+s.unfilled,0)].join("/")));
 }
 verifyDelays(mixed,plan,transient,24);
 for(const h of [0,1,6,12,24]){
   const t=require("../src/individual_blood").sharedDepotDelay(burstStudy,h).rows.find(t=>t.label==="Harbor + Ridge burst");
   console.log("delay",h,t.results.map(r=>[r.both,r.timely.length,r.lost.length,r.displaced.length].join("/")).join(" "));
 }
 const bounded=compareOpeningStock(mixed,plan,{...settings,opening:{Harbor:1000,Valley:0,Ridge:0}},24,2);
 assert(!bounded.exhaustive);
 assert.equal(bounded.tested,6);
 assert.equal(compareOpeningStock(mixed,plan,settings,24,0).tested,1);
 assert.throws(()=>compareOpeningStock(mixed,plan,settings,24,9));
 assert.throws(()=>networkReadiness(mixed,plan,{rows:stock.rows.slice(1)},24));
 assert.throws(()=>networkReadiness(mixed,plan,{rows:[...stock.rows,stock.rows[0]]},24));
 assert.throws(()=>replay(169));
}
{
 const sites=["Harbor","Valley","Ridge"];
 const cases=sites.map((origin,i)=>({origin,arrival:i+2,deadline:12}));
 const model={cases,lanes:{Harbor:1,Valley:2,Ridge:3}};
 const encounters=cases.map(({origin:site,arrival},i)=>({
   caseNumber:i+1,arrival,due:arrival+12,complete:arrival+6,
   items:[{name:"Blood count",eligible:arrival,start:arrival,finish:arrival+3,hours:3,site},
          {name:"Ultrasound",eligible:arrival,start:arrival,finish:arrival+6,hours:6,site}]
 }));
 const out={selected:{encounters},unavailable:[]};
 const {compareOpeningStock,stressOpeningStock}=require("../src/individual_blood");
 const settings={opening:{Harbor:1,Valley:2,Ridge:3},depot:0,dispatch:0};
 const placement=compareOpeningStock(model,out,settings,12);
 const run=n=>stressOpeningStock(model,out,settings,placement,n,0);
 const stress=run(3);
 assert.equal(run(0).rows.length,2);
 assert.equal(stress.rows.length,16);
 assert.equal(new Set(stress.rows.map(r=>r.label)).size,16);
 for(const [i,t] of stress.rows.entries()){
   for(const p of t.results){
     assert.equal(p.both,p.bySite.reduce((n,s)=>n+s.both,0));
     assert.equal(p.timely.length,p.bySite.reduce((n,s)=>n+s.timely,0));
     assert.equal(p.extraFilled,p.bySite.reduce((n,s)=>n+s.extraFilled,0));
     assert.equal(p.unfilled,p.bySite.reduce((n,s)=>n+s.unfilled,0));
     for(const s of p.bySite){
       assert.equal(s.extraTotal,t.label.includes(s.site)?3:0);
       if(p.key==="current"){
         const stock=settings.opening[s.site];
         assert.equal(s.extraFilled,s.extraTotal?stock-i%2:0);
         assert.equal(s.timely,s.extraTotal?i%2:1);
       }
     }
   }
   for(const s of t.results[3].bySite)
     assert(s.extraFilled>=t.results[0].bySite.find(b=>b.site===s.site).extraFilled);
 }
 assert.deepEqual(stress.rows.at(-2).results[0].bySite.map(s=>s.extraFilled),[1,2,3]);
 assert.equal(stress.rows.at(-2).results[0].extraTotal,9);
 verifyDelays(model,out,stress,12);
 const supplied={opening:0,depot:3,dispatch:0};
 const stocked=stressOpeningStock(model,out,supplied,compareOpeningStock(model,out,supplied,12),1,1);
 {
   const {backupDispatch,independentDepotRoutes}=require("../src/individual_blood");
   const canceled={Harbor:null,Valley:null,Ridge:null};
   function backup(depot,capacity,wait,routes=canceled,extra=1,slack=0){
     const config={...supplied,depot};
     const p=compareOpeningStock(model,out,config,12);
     p.stress=stressOpeningStock(model,out,config,p,extra,1);
     p.routeStudy=independentDepotRoutes(p.stress,routes);
     return backupDispatch(model,out,config,p,capacity,wait,slack);
   }
   assert.equal(backup(3,24,0).sent,0);
   assert.equal(backup(6,0,0).sent,0);
   assert.equal(backup(6,24,0,{Harbor:1,Valley:3,Ridge:0}).sent,0);
   assert.throws(()=>backup(6,25,0),RangeError);
   assert.throws(()=>backup(6,2,169),RangeError);
   const trials=require("../src/demand").requestTrials(out.selected,model.lanes,1,1,true);
   for(const wait of [0,8,9,10,11,168])for(const cap of [1,2,3,24]){
     const b=backup(6,cap,wait);
     assert.equal(b.sent,Math.min(3,cap));
     assert.equal(b.left+b.sent+3,6);
     assert.equal(b.tested,cap<3?3:1);
     assert(b.shipments.every(x=>x.replacement<=x.committed));
     const splits=[];
     for(let mask=0;mask<8;mask++){
       const served=sites.filter((_,i)=>mask&(1<<i));
       if(served.length!==b.sent)continue;
       const rows=trials.map(t=>{
         const restored=[];
         let extraGain=0;
         for(const site of served){
           const q=t.requests[site][0];
           if(q.burstNumber){extraGain++;continue;}
           const routeHour={Harbor:1,Valley:4,Ridge:3}[site]+wait;
           if(Math.max(q.eligible,routeHour)+3<=encounters[q.caseNumber-1].due)restored.push(q.caseNumber);
         }
         return {restored,extraGain,after:restored.length*7};
       });
       splits.push(rows.reduce((n,r)=>n+r.after,0));
       if(served.every(s=>b.shipments.find(x=>x.site===s).replacement)){
         rows.forEach((r,i)=>{
           assert.equal(b.rows[i].before,0);
           assert.equal(b.rows[i].after,r.after);
           assert.deepEqual(b.rows[i].restored,r.restored);
           assert.equal(b.rows[i].extraGain,r.extraGain);
           assert.equal(b.rows[i].filledGain,b.sent-r.extraGain);
         });
       }
     }
     assert.equal(b.rows.reduce((n,r)=>n+r.after,0),Math.max(...splits));
     assert.deepEqual(b.splits.map(s=>s.both),splits.sort((a,b)=>b-a));
     assert.equal(b.tied,splits.filter(n=>n===splits[0]).length);
     if(cap===2)console.log("backup",wait,b.shipments.map(s=>s.replacement),b.rows[0].after,b.rows.reduce((n,r)=>n+r.after,0));
   }
   const u=backup(6,2,8,canceled,1,24).uncertainty;
   assert.deepEqual(u.allocation,[1,0,1]);
   assert.equal(u.nominalGap,84);
   assert.equal(u.preservation.sameGap,84);
   assert.deepEqual(u.preservation.floors,[0,1,1]);
   assert.deepEqual(u.preservation.minimum.allocation,[1,1,1]);
   assert.equal(u.preservation.minimum.extra,1);
   assert.equal(u.preservation.minimum.gap,0);
   assert.equal(backup(5,2,8,canceled,1,24).uncertainty.preservation.minimum,null);
   assert.equal(backup(6,2,11,canceled,1,24).uncertainty.preservation.minimum.extra,0);
   assert.equal(backup(6,0,8,canceled,1,24).uncertainty.preservation.minimum.sent,0);
   assert.equal(u.scenariosPerEncounter,16*25*13);
   assert.deepEqual(u.encounters.map(r=>[r.caseNumber,r.nominal,r.fixed,r.change]),
     [[1,0,252,252],[2,84,0,-84],[3,252,252,0]]);
   assert.equal(u.worstGap,0);
   for(const h of u.hours){
     const replay=backup(6,2,h.wait).splits;
     assert.equal(h.best,replay[0].both);
     assert.equal(h.fixed,replay.find(s=>s.allocation[0]&&s.allocation[2]).both);
     assert.equal(h.nominal,replay.find(s=>!s.allocation[0]).both);
   }
   assert.equal(backup(6,2,167,canceled,1,24).uncertainty.hours.length,2);
   assert.throws(()=>backup(6,2,0,canceled,1,25),RangeError);
   {
     const many={...model,cases:Array.from({length:6},()=>cases).flat()};
     const batch={selected:{encounters:many.cases.map((_,i)=>({...encounters[i%3],caseNumber:i+1}))},unavailable:[]};
     const cfg={opening:1,depot:30,dispatch:0};
     const p=compareOpeningStock(many,batch,cfg,12);
     p.stress=stressOpeningStock(many,batch,cfg,p,2,1);
     p.routeStudy=independentDepotRoutes(p.stress,canceled);
     const replay=(hour,span)=>backupDispatch(many,batch,cfg,p,9,hour,span);
     const b=replay(0,24);
     assert(b.tested>3);
     const gaps=b.splits.map(()=>0);
     for(const h of b.uncertainty.hours){
       const scores=replay(h.wait,0).splits;
       const score=a=>scores.find(s=>s.allocation.join()===a.join()).both;
       assert.equal(h.best,scores[0].both);
       assert.equal(h.nominal,score(b.splits[0].allocation));
       assert.equal(h.fixed,score(b.uncertainty.allocation));
       b.splits.forEach((s,i)=>gaps[i]=Math.max(gaps[i],h.best-score(s.allocation)));
     }
     const demand=require("../src/demand");
     const queues=demand.requestTrials(batch.selected,many.lanes,2,1,true);
     for(const [field,split] of [["nominal",b.splits[0].allocation],["fixed",b.uncertainty.allocation]]){
       const counts=Array(many.cases.length).fill(0);
       for(const t of queues)for(let hour=0;hour<=24;hour++)sites.forEach((site,j)=>{
         const shipment={opening:1,ship:split[j],arrival:[1,4,3][j]+hour};
         demand.packStarts(t.starts[site],many.lanes[site],shipment).forEach((start,i)=>{
           const q=t.requests[site][i];
           if(q.burstNumber)return;
           const c=batch.selected.encounters[q.caseNumber-1];
           for(let delay=0;delay<=12;delay++)
             if(start+3<=c.due&&c.arrival+6+delay<=c.due)counts[q.caseNumber-1]++;
         });
       });
       for(const r of b.uncertainty.encounters)assert.equal(r[field],counts[r.caseNumber-1]);
     }
     // Replay each site independently and compare exact encounter membership.
     const direct=sites.map((site,j)=>Array.from({length:6},(_,ship)=>
       b.uncertainty.hours.map(({wait})=>{
         const ids=new Set();
         queues.forEach((t,index)=>{
           const starts=demand.packStarts(t.starts[site],many.lanes[site],{opening:1,ship,arrival:[1,4,3][j]+wait});
           starts.forEach((start,i)=>{
             const q=t.requests[site][i];
             if(!q.burstNumber&&start+3<=batch.selected.encounters[q.caseNumber-1].due)
               ids.add(index+"-"+q.caseNumber);
           });
         });
         return ids;
       })));
     const candidates=[];
     for(let x=0;x<=5;x++)for(let y=0;y<=5;y++)for(let z=0;z<=5;z++){
       const a=[x,y,z],sent=x+y+z;
       if(sent<9)continue;
       if(!a.every((q,j)=>direct[j][b.splits[0].allocation[j]].every((ids,h)=>
         [...ids].every(id=>direct[j][q][h].has(id)))))continue;
       const scores=b.uncertainty.hours.map((_,h)=>a.reduce((s,q,j)=>s+7*direct[j][q][h].size,0));
       const gap=Math.max(0,...scores.map((s,h)=>b.uncertainty.hours[h].best-s));
       candidates.push({sent,extra:sent-9,allocation:a,gap,scores});
     }
     candidates.sort((a,b)=>a.sent-b.sent||a.gap-b.gap);
     assert.equal(b.uncertainty.preservation.sameGap,candidates[0].gap);
     assert.deepEqual(b.uncertainty.preservation.minimum,candidates.find(c=>c.gap<=b.uncertainty.worstGap)??null);
     assert.equal(b.uncertainty.worstGap,Math.min(...gaps));
     assert.deepEqual(b.uncertainty.allocation,b.splits[gaps.indexOf(Math.min(...gaps))].allocation);
   }
   const mixed=backup(5,2,0,{Harbor:null,Valley:168,Ridge:null},0);
   assert.equal(mixed.rows[0].after,14);
   assert.equal(mixed.rows[0].filledGain,2);
   assert.deepEqual(mixed.rows[0].restored,[1,3]);
 }
 verifyDelays(model,out,stocked,12);
 assert.equal(stress.rows.at(-2).results[0].unfilled,3);
}


function verifyDelays(model,plan,stress,maxHours){
 const {sharedDepotDelay}=require("../src/individual_blood");
 const {requestTrials,packStarts}=require("../src/demand");
 const trials=requestTrials(plan.selected,model.lanes,stress.extra,stress.burstHour,true);
 const jobs=new Map(plan.selected.encounters.map(c=>[c.caseNumber,c]));
 const {independentDepotRoutes}=require("../src/individual_blood");
 assert.throws(()=>independentDepotRoutes(stress,{Harbor:0,Valley:0}));
 assert.throws(()=>independentDepotRoutes(stress,{Harbor:0,Valley:-1,Ridge:null}));
 const choices=[null,0,1,10,168];
 for(const Harbor of choices)for(const Valley of choices)for(const Ridge of choices){
   const routes={Harbor,Valley,Ridge},d=independentDepotRoutes(stress,routes);
   for(const [i,t] of trials.entries())for(const [j,p] of stress.plans.entries()){
     const row=d.rows[i].results[j],timely=[];
     let both=0;
     for(const route of p.ledger){
       const site=route.site,delay=routes[site];
       const adjusted=delay===null?{...route,ship:0}:{...route,arrival:route.arrival+delay};
       const starts=packStarts(t.starts[site],model.lanes[site],adjusted);
       let unfilled=0,extraFilled=0;
       t.requests[site].forEach((q,k)=>{
         if(q.burstNumber){if(k<starts.length)extraFilled++;return;}
         if(k>=starts.length){unfilled++;return;}
         const job=jobs.get(q.caseNumber);
         if(starts[k]+job.items.find(x=>x.name==="Blood count").hours>job.due)return;
         timely.push(q.caseNumber);
         const scan=job.items.find(x=>x.name==="Ultrasound").finish;
         both+=Math.max(0,Math.min(maxHours+1,job.due-scan+1));
       });
       const local=row.bySite.find(s=>s.site===site);
       assert.equal(local.unfilled,unfilled);
       assert.equal(local.extraFilled,extraFilled);
       if(p.key==="routeProtected")assert(extraFilled>=d.rows[i].results[0].bySite.find(s=>s.site===site).extraFilled);
     }
     assert.deepEqual(row.timely,timely);
     assert.equal(row.both,both);
     assert.deepEqual(row.displaced,d.rows[i].results[0].timely.filter(n=>!timely.includes(n)));
     if(p.key==="routeProtected")assert.equal(row.displaced.length,0);
   }
 }
 assert.throws(()=>sharedDepotDelay(stress,-1));
 assert.throws(()=>sharedDepotDelay(stress,169));
 for(let h=0;h<=168;h++){
   const d=sharedDepotDelay(stress,h);
   for(const [i,t] of trials.entries())for(const [j,plan] of stress.plans.entries()){
     const row=d.rows[i].results[j],base=stress.rows[i].results[j];
     let both=0;
     const timely=[];
     for(const route of plan.ledger){
       const site=route.site;
       const starts=packStarts(t.starts[site],model.lanes[site],{...route,arrival:route.arrival+h});
       starts.forEach((start,k)=>{
         const job=jobs.get(t.requests[site][k].caseNumber);
         if(!job||start+job.items.find(x=>x.name==="Blood count").hours>job.due)return;
         timely.push(job.caseNumber);
         const scan=job.items.find(x=>x.name==="Ultrasound").finish;
         for(let delay=0;delay<=maxHours;delay++)if(scan+delay<=job.due)both++;
       });
     }
     assert.deepEqual(row.displaced,base.displacementWindows.filter(w=>w.from<=h&&h<=w.through).map(w=>w.caseNumber));
     if(row.key==="delayProtected")assert.deepEqual(row.displaced,[]);
     assert.deepEqual(row.timely,timely);
     assert.equal(row.both,both);
     assert.deepEqual(new Set(row.lost),new Set(base.timely.filter(n=>!timely.includes(n))));
     assert.deepEqual(row.displaced,d.rows[i].results[0].timely.filter(n=>!timely.includes(n)));
     assert.equal(row.lost.length>0,row.firstHour!==null&&row.firstHour<=h);
   }
 }
}
{
 // Harbor's original deadline is impossible. Its opening pack still protects
 // a burst request when the committed Harbor shipment fails.
 const {compareOpeningStock,stressOpeningStock,independentDepotRoutes}=require("../src/individual_blood");
 const cases=["Harbor","Ridge"].map((origin,i)=>({origin,arrival:2,deadline:i?20:1}));
 const input={cases,lanes:{Harbor:1,Valley:1,Ridge:1}};
 const selected={encounters:cases.map(({origin,arrival,deadline},i)=>({
   arrival,due:arrival+deadline,complete:8,caseNumber:i+1,items:[
     {name:"Blood count",site:origin,eligible:2,start:2,finish:6,hours:4},
     {name:"Ultrasound",site:origin,eligible:2,start:2,finish:8,hours:6}
   ]
 }))};
 const out={selected,unavailable:[]};
 const settings={opening:{Harbor:1,Valley:0,Ridge:0},depot:1,dispatch:0,
   routes:{Harbor:{capacity:1,delay:0},Valley:{capacity:0,delay:0},Ridge:{capacity:0,delay:0}}};
 const p=compareOpeningStock(input,out,settings,12);
 const s=stressOpeningStock(input,out,settings,p,1,0);
 console.log("cancel test",s.delayProtected.opening,s.routeProtected.opening);
 assert.equal(s.delayProtected.opening.Ridge,1);
 assert.equal(s.routeProtected.opening.Harbor,1);
 const failed=independentDepotRoutes(s,{Harbor:null,Ridge:0,Valley:0});
 const row=failed.rows.find(t=>t.label==="Harbor burst");
 assert.deepEqual(row.results.map(p=>p.bySite[0].extraFilled).slice(4),[0,1]);
 verifyDelays(input,out,s,12);
}
