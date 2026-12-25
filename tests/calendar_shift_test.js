"use strict";
const assert=require("node:assert/strict");
const {reportShiftTrace,calendarShiftStudy}=require("../src/calendar_bias");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const rows=Array.from({length:10},(_,i)=>({id:String(i),released:i,deadline:20,errors:[1,0,i<4?0:2]}));
assert.equal(reportShiftTrace(rows)[0].score,1);
assert.deepEqual(reportShiftTrace(rows.slice().reverse()),reportShiftTrace(rows));
rows[9].released=8;
rows[8].errors=[-50,40,0];
assert.deepEqual(reportShiftTrace(rows).map(x=>x.score),[1,1]);
rows[8].deadline=8;
assert.equal(reportShiftTrace(rows).length,1);
rows[7].released=8;
assert.equal(reportShiftTrace(rows).length,0);
rows[7].released=7;
rows[7].errors[2]=0;
assert(Math.abs(reportShiftTrace(rows)[0].score-.6)<1e-12);
const plans=[0,1].map(()=>Array(4).fill(firstPlan));
const study=calendarShiftStudy(scanCalendar(plans,-2,50,6,0,false,null,20),2,2);
assert.equal(new Set([...study.calibration,...study.testing]).size,200);
assert.equal(study.threshold,Math.max(...study.fits.map(x=>x.limit)));
for(const g of study.groups){
 assert.deepEqual(g.runs.map(r=>r.seed),study.testing);
 for(const r of g.runs){
   assert.equal(r.checks,12);
   assert.equal(r.eligible,9);
   assert.equal(r.after,!!r.first);
   if(r.first){
     assert(r.first.score>study.threshold);
     assert.equal(r.first.inputs.length,8);
     assert(!r.first.inputs.includes(r.first.id));
   }
 }
 console.log(g.key,["any","before","after"].map(k=>g.runs.filter(r=>r[k]).length));
}
for(const [a,b] of [[0,2],[1,3]])
 assert.deepEqual(study.groups[a].runs.map(r=>r.before),study.groups[b].runs.map(r=>r.before));
const sparse=calendarShiftStudy(scanCalendar(plans,0,24,6,0,false,null,8),2,2);
assert.equal(sparse.threshold,null);
assert(sparse.groups.every(g=>g.runs.every(r=>r.any===null&&r.after===null)));
const {cumulativeShiftScore}=require("../src/calendar_bias");
const sample=Array.from({length:17},(_,i)=>({released:i,errors:[Math.sin(i),i%4,i>7?2:0]}));
const mean=a=>a.reduce((s,x)=>s+x)/a.length;
for(let n=8;n<=17;n++){
 const prior=sample.slice(0,n);
 const score=cumulativeShiftScore(prior);
 const independent=[];
 for(let j=4;j<=n-4;j++){
   const component=[0,1,2].map(m=>{
     const a=prior.map(x=>x.errors[m]);
     const variance=mean(a.map(x=>(x-mean(a))**2));
     if(!variance)return 0;
     return (mean(a.slice(0,j))-mean(a.slice(j)))**2/(variance*(1/j+1/(n-j)));
   });
   independent.push(component.reduce((a,b)=>a+b));
 }
 assert(Math.abs(score.score-Math.max(...independent))<1e-10);
}
sample[4].released=3;
assert.equal(cumulativeShiftScore(sample.slice(0,8)),null);
const paired=study.comparison;
assert.equal(new Set([...study.calibration,...study.testing,...paired.testing,...paired.calibration]).size,400);
assert(sparse.comparison.thresholds.every(t=>t===null));
for(const [j,g] of paired.groups.entries()){
 for(const run of g.runs){
   assert.equal(run.checks,12);
   assert.equal(run.eligible,9);
   for(const [i,f] of run.flags.entries()){
     assert.equal(f.after,!!f.first);
     if(f.first){
       assert(f.first[paired.methods[i]]>paired.thresholds[i]);
       assert(f.first.boundary<f.first.issued);
       assert(f.any);
     }
   }
 }
 console.log(g.key,["any","after"].map(k=>[0,1].map(i=>g.runs.filter(r=>r.flags[i][k]).length)));
}
const {shiftPlanning}=require("../src/calendar_bias");
const fixture={methods:["rolling"],thresholds:[1],groups:[{key:"stable",runs:
 [100,101,268,null].map(t=>({firstReport:5,firstCheck:25,flags:[{first:t===null?null:{issued:t}}]}))}]};
const timed=shiftPlanning(fixture,[{hour:436},{hour:268}]).rows[0];
assert.equal(timed.runs,4);
assert.equal(timed.flagged,3);
assert.equal(timed.totalVisits,8);
assert.equal(timed.medianDelay,96);
assert.equal(timed.medianAfterCheck,76);
assert.deepEqual(timed.windows.map(w=>[w.first,w.visits]),[[2,5],[1,4],[0,1],[0,0]]);
assert(sparse.comparison.planning.rows.every(r=>r.flagged===null&&r.windows.every(w=>w.first===null)));
assert(shiftPlanning(fixture,[]).rows[0].windows.every(w=>w.visits===null));
for(const r of paired.planning.rows){
 const runs=paired.groups.find(g=>g.key===r.key).runs;
 const i=paired.methods.indexOf(r.method);
 assert.equal(r.totalVisits,1000);
 const times=runs.map(run=>run.flags[i].first?.issued??Infinity);
 for(const w of r.windows){
   const counts=times.map(t=>Array.from({length:10},(_,j)=>(40+j)*168-t).filter(h=>h>=Math.max(1,w.hours)).length);
   assert.equal(w.first,counts.filter(k=>k===10).length);
   assert.equal(w.visits,counts.reduce((a,b)=>a+b));
 }
}
console.log("Calendar lead times and missed-run denominators passed");
const {warningSupplyReplay}=require("../src/calendar_bias");
const trial={methods:["rolling"],thresholds:[1],groups:[{key:"stable",runs:[
 {flags:[{first:{issued:10}}]},{flags:[{first:null}]}]}],
 planning:{scheduled:[["A",15],["B",14],["A",12],["B",16],[null,20],["B",17],["A",18]].map(([site,hour])=>({site,hour}))}};
const ledger=[{site:"A",opening:1,capacity:1,arrival:3},{site:"B",opening:0,capacity:4,arrival:3}];
const fixtureState=JSON.stringify([trial,ledger]);
const play=(depot,dock,prep=2)=>warningSupplyReplay(trial,ledger,depot,dock,prep).rows[0].counts;
assert.deepEqual(play(10,1),{local:2,delivered:2,unassigned:2,noWarning:5,late:1,empty:0,routeFull:1,dockFull:1});
assert.equal(play(0,1).empty,4);
assert.equal(play(1,2).delivered,1);
assert.equal(play(10,0).dockFull,4);
assert.equal(play(10,1,3).late,2);
assert.equal(play(10,1,672).late,5);
assert.throws(()=>play(-1,1));
assert.equal(JSON.stringify([trial,ledger]),fixtureState);
assert.equal(warningSupplyReplay({...trial,thresholds:[null]},ledger,10,1,2).rows[0].counts,null);
const {supplyReplay}=require("../src/supply_replay");
const dispatch=supplyReplay({encounters:[]},{Harbor:1,Valley:1,Ridge:1},{opening:0,depot:10,dispatch:0});
for(const dock of [3,10]){
 const reserve=warningSupplyReplay(paired,dispatch.ledger,10,dock,168);
 for(const r of reserve.rows){
   assert.equal(Object.values(r.counts).reduce((a,b)=>a+b),r.total);
   const flags=paired.groups.find(g=>g.key===r.key).runs.map(x=>x.flags[paired.methods.indexOf(r.method)].first);
   const expected=flags.reduce((s,f)=>s+(f?Math.min(dock,paired.planning.scheduled.filter(v=>v.hour-f.issued>=171).length):0),0);
   assert.equal(r.counts.delivered,expected);
   if(r.method==="cumulative")console.log(dock,r.key,r.counts.delivered);
 }
}
const stress={life:168,extra:1,interval:168};
const weekly={methods:["rolling"],thresholds:[1],groups:[{key:"stable",runs:[{flags:[{first:{issued:0}}]}]}],
 planning:{scheduled:[10,178,346].map(hour=>({site:"A",hour}))}};
function inventory(opening,depot,dock,options=stress){
 return warningSupplyReplay(weekly,[{site:"A",opening,capacity:2,arrival:10}],depot,dock,0,options).inventory.rows[0];
}
assert.equal(inventory(0,6,2).once.shipped,1);
assert.equal(inventory(0,6,2).repeat.shipped,3);
assert.equal(inventory(0,6,2).repeat.departures,3);
assert.equal(inventory(0,6,1).repeat.shipped,0);
assert.equal(inventory(0,6,1).repeat.competing,3);
assert.equal(inventory(4,0,0).once.expired,2);
assert.equal(inventory(0,3,2).repeat.shipped,1);
assert.equal(inventory(0,6,2,{...stress,interval:336}).repeat.missed,1);
assert.throws(()=>inventory(0,6,2,{...stress,life:0}));
for(const life of [168,336,672,1680])for(const extra of [0,1,2])for(const interval of [168,336,672]){
 const ledger=dispatch.ledger.map(r=>({...r,opening:2}));
 const plan=warningSupplyReplay(paired,ledger,10,3,168,{life,extra,interval});
 for(const r of plan.inventory.rows){
   for(const x of [r.once,r.repeat]){
     assert.equal(x.local+x.shipped+x.missed+x.unassigned,1000);
     assert.equal(x.competing+x.competingMissed,(1000-x.unassigned)*extra);
     assert.equal(x.local+x.shipped+x.competing+x.expired+x.unused+x.depotLeft,1600);
     assert(x.departures<=x.shipped+x.competing);
   }
   if(life===336&&extra===1&&interval===168&&r.method==="cumulative"&&r.key==="switched")console.log(r);
 }
}
const {reserveDecisions}=require("../src/calendar_bias");
const timeline=[0,1,2,3].map(i=>({site:"A",hour:i*168,id:String(i)}));
const stock={depot:10,prep:0,receiving:3,routes:[{site:"A",arrival:0,capacity:3,opening:0}]};
const policy={life:168,extra:2,forecast:25,interval:168};
const simulate=(when,adaptive=true)=>reserveDecisions(timeline,stock,policy,{issued:0},adaptive,v=>v.hour>=when);
const none=simulate(Infinity),surprise=simulate(168);
assert.deepEqual(none.decisions.slice(0,2),surprise.decisions.slice(0,2));
assert.notEqual(none.decisions[2].probability,surprise.decisions[2].probability);
assert.equal(surprise.decisions[2].probability,1.5/4);
assert.equal(surprise.decisions[1].seen,1);
assert.equal(none.counts.missed,1);
assert.equal(none.counts.covered,3);
assert.equal(simulate(Infinity,false).counts.expired,2);
assert.equal(simulate(Infinity,false).counts.unused,1);
assert.throws(()=>reserveDecisions(timeline,stock,{...policy,interval:0},{issued:0},true,()=>true));
for(const chance of [0,25,75,100])for(const forecast of [0,25,75,100]){
 const ledger=dispatch.ledger.map(r=>({...r,opening:2}));
 const result=warningSupplyReplay(paired,ledger,10,3,168,{life:336,extra:1,interval:168,chance,forecast});
 const reference=result.uncertain.rows[0].fixed;
 for(const r of result.uncertain.rows){
   for(const x of [r.fixed,r.adaptive,r.blend]){
     assert.equal(x.covered+x.missed+x.unassigned,1000);
     assert.equal(x.other+x.otherMissed,reference.other+reference.otherMissed);
     if(chance===0||chance===100)assert.equal(x.other+x.otherMissed,10*chance);
     assert.equal(x.covered+x.other+x.expired+x.unused+x.depotLeft,1600);
     assert.equal(x.sent+x.depotLeft,1000);
   }
   for(const m of r.strategies){
     const x=r[m.mode];
     assert.equal(m.served,x.covered+x.other);
     assert.equal(m.requests,m.served+x.missed+x.otherMissed);
     assert.equal(m.lost,(m.mode==="fixed"?[]:m.mode==="blend"?r.blendAudit:r.audit).changes?.reduce((n,c)=>n+Math.max(0,c.before-c.after),0)??0);
   }
   const a=r.audit;
   assert.equal(a.unassigned,r.fixed.unassigned);
   for(const g of a.groups){
     assert.equal(g.requests,g.both+g.neither+g.gained+g.lost);
     const changes=a.changes.filter(c=>c.site===g.site&&c.type===g.type);
     assert.equal(g.gained,changes.reduce((n,c)=>n+Math.max(0,c.after-c.before),0));
     assert.equal(g.lost,changes.reduce((n,c)=>n+Math.max(0,c.before-c.after),0));
   }
   for(const [type,key] of [["scheduled","covered"],["competing","other"]]){
     const groups=a.groups.filter(g=>g.type===type);
     assert.equal(groups.reduce((n,g)=>n+g.both+g.lost,0),r.fixed[key]);
     assert.equal(groups.reduce((n,g)=>n+g.both+g.gained,0),r.adaptive[key]);
   }
   if(chance===75&&forecast===25&&r.key==="switched"&&r.method==="cumulative")console.log(r.strategies);
 }
}
{
 const {recordReservePairs}=require("../src/calendar_bias");
 const audit={groups:["A","B"].flatMap(site=>["scheduled","competing"].map(type=>({site,type,requests:0,both:0,gained:0,lost:0,neither:0}))),changes:[],improved:0,improvedWithLoss:0,lossRuns:0};
 const fixed=["A","B"].map((site,id)=>({id,site,hour:10,requests:2,filled:id+1,visit:id}));
 const adaptive=fixed.map(x=>({...x,filled:3-x.filled,visit:1}));
 assert.throws(()=>recordReservePairs(audit,7,fixed,adaptive.slice(1)),/visit counts/);
 assert.throws(()=>recordReservePairs(audit,7,fixed,[...adaptive].reverse()),/Unpaired/);
 recordReservePairs(audit,7,fixed,adaptive);
 assert.equal(audit.improvedWithLoss,1);
 assert.deepEqual(audit.groups.map(g=>[g.both,g.gained,g.lost]),[[0,1,0],[1,1,0],[1,0,0],[1,0,1]]);
}
{
 const {reserveMetrics}=require("../src/calendar_bias");
 assert.equal(reserveMetrics({groups:[]},"blend").worst,null);
 const groups=[["A",100,70],["A",100,100],["B",5,4],["C",0,0]].map(([site,requests,both])=>({site,requests,both,gained:0,lost:0}));
 assert.deepEqual(reserveMetrics({groups},"blend").worst,{site:"B",requests:5,missed:1});
}
{
 const ledger=dispatch.ledger.map(r=>({...r,opening:2}));
 const runWeight=adaptivePercent=>warningSupplyReplay(paired,ledger,10,3,168,{life:336,extra:1,interval:168,chance:75,forecast:25,adaptivePercent}).uncertain;
 const baseline=runWeight(undefined);
 assert.equal(baseline.adaptivePercent,50);
 for(const w of [-1,20,101,"25",null])assert.throws(()=>runWeight(w),/adaptive weight/);
 for(const w of [0,25,50,75,100]){
   const result=runWeight(w);
   for(const [i,r] of result.rows.entries()){
     assert.deepEqual(r.sensitivity,baseline.rows[i].sensitivity);
     assert.deepEqual(r.sensitivity[w/25],{adaptivePercent:w,...r.strategies[2]});
     if(w===0){assert.deepEqual(r.blend,r.fixed);assert.equal(r.blendAudit.changes.length,0);}
     if(w===100){assert.deepEqual(r.blend,r.adaptive);assert.deepEqual(r.blendAudit,r.audit);}
     if(w===50&&r.key==="switched"&&r.method==="cumulative")console.log("weight,served,lost",r.sensitivity.map(x=>[x.adaptivePercent,x.served,x.lost]));
   }
 }
}
{
 const {reserveStress}=require("../src/calendar_bias");
 const settings={life:336,extra:1,interval:168,chance:50,forecast:25};
 const ledger=dispatch.ledger.map(r=>({...r,opening:2}));
 const base=warningSupplyReplay(paired,ledger,10,3,168,settings);
 const index=base.uncertain.rows.findIndex(r=>r.key==="switched"&&r.method==="cumulative");
 const before=JSON.stringify(paired);
 const study=reserveStress(paired,base,settings,index);
 assert.equal(JSON.stringify(paired),before);
 assert.deepEqual(study.cases[1].sensitivity,base.uncertain.rows[index].sensitivity);
 assert.equal(study.cases.length,6);
 assert.equal(reserveStress(sparse.comparison,base,settings,0),null);
 assert.throws(()=>reserveStress(paired,base,settings,-1),RangeError);
 for(const [j,c] of study.cases.entries()){
   const scheduled=paired.planning.scheduled.slice().sort((a,b)=>a.hour-b.hour)
     .map((v,k)=>j<3?v:{...v,site:ledger[k%3].site});
   const replay=warningSupplyReplay({...paired,planning:{...paired.planning,scheduled}},ledger,10,3,168,{...settings,chance:c.chance});
   assert.deepEqual(c.sensitivity,replay.uncertain.rows[index].sensitivity);
   if(j>=3){
     assert.deepEqual(c.sites.map(r=>r.visits),[4,3,3]);
     assert.equal(c.sensitivity[0].requests,study.cases[j-3].sensitivity[0].requests);
   }
   assert.equal(c.sensitivity[0].lost,0);
   assert(c.sensitivity.every(x=>x.requests===c.sensitivity[0].requests));
   assert.equal(c.comparisons.length,10);
   const group=paired.groups.find(g=>g.key===study.key);
   for(const h of c.histories){
     const source=group.runs.find(t=>t.seed===h.seed);
     const single={...paired,groups:[{...group,runs:[source]}],planning:{...paired.planning,scheduled}};
     const check=warningSupplyReplay(single,ledger,10,3,168,{...settings,chance:c.chance});
     const scores=check.uncertain.rows.find(r=>r.method===study.method).sensitivity;
     assert.deepEqual(h.filled,scores.map(x=>x.served));
   }
   assert.equal(new Set(c.histories.map(h=>h.seed)).size,100);
   for(const x of c.sensitivity)
     assert.equal(c.histories.reduce((n,h)=>n+h.filled[x.adaptivePercent/25],0),x.served);
   for(const p of c.comparisons){
     const diff=c.histories.map(h=>h.filled[p.higher/25]-h.filled[p.lower/25]);
     const totals=diff.map((_,k)=>diff.reduce((n,d,i)=>i===k?n:n+d,0));
     assert.deepEqual(p.omitOne,[Math.min(...totals),Math.max(...totals)]);
     assert.deepEqual([p.less,p.same,p.more],[-1,0,1].map(sign=>diff.filter(d=>Math.sign(d)===sign).length));
     assert.equal(p.net,diff.reduce((n,d)=>n+d,0));
   }
   const x=c.comparisons.at(-1);
   console.log(c.layout,c.chance,x.more,x.same,x.less,x.net,x.omitOne);
 }
}

{
 const {reserveStress}=require("../src/calendar_bias");
 const one={...paired,groups:paired.groups.map(g=>({...g,runs:g.runs.slice(0,1)}))};
 const settings={life:336,extra:1,interval:168,chance:25,forecast:25};
 const base=warningSupplyReplay(one,dispatch.ledger,10,3,168,settings);
 const result=reserveStress(one,base,settings,0);
 assert(result.cases.every(c=>c.comparisons.every(p=>p.omitOne===null&&p.more+p.same+p.less===1)));
}
{
 const {replicateReserve,compareShiftDetectors}=require("../src/calendar_bias");
 const settings={life:336,extra:1,interval:168,chance:50,forecast:25};
 const base=warningSupplyReplay(paired,dispatch.ledger.map(r=>({...r,opening:2})),10,3,168,settings);
 const index=base.uncertain.rows.findIndex(r=>r.key==="switched"&&r.method==="cumulative");
 const c=scanCalendar(plans,-2,50,6,0,false,null,20);
 const run=()=>replicateReserve(c,2,2,paired,base,settings,index);
 const batches=run();
 assert.deepEqual(run(),batches);
 const seen=new Set([...paired.calibration,...paired.testing,...study.calibration,...study.testing]);
 for(const batch of batches){
   assert.equal(batch.threshold,paired.thresholds[1]);
   assert.equal(batch.flags.length,100);
   for(const f of batch.flags){
     assert(!seen.has(f.seed));seen.add(f.seed);
     if(f.first)assert(f.first.cumulative>batch.threshold);
   }
   for(const row of batch.study.cases){
     assert.deepEqual(row.histories.map(h=>h.seed),batch.flags.map(f=>f.seed));
     console.log(batch.start,row.layout,row.chance,row.comparisons.at(-1).net);
   }
 }
 assert.equal(seen.size,600);
 const {reserveStress,crossReserveSamples}=require("../src/calendar_bias");
 const original=reserveStress(paired,base,settings,index);
 original.repeats=batches;
 const cross=()=>crossReserveSamples(paired,base,settings,original);
 const grid=cross();
 assert.equal(grid.cells.length,9);
 const samples=[original,...batches.map(b=>b.study)];
 for(const cell of grid.cells){
   if(cell.warning!==cell.demand){
     const source=paired.groups.find(g=>g.key===original.key);
     const runs=source.runs.map((t,k)=>({
       seed:samples[cell.demand].cases[0].histories[k].seed,
       flags:t.flags.map((f,i)=>i===1&&cell.warning?{first:batches[cell.warning-1].flags[k].first}:f)
     }));
     const scheduled=paired.planning.scheduled.slice().sort((a,b)=>a.hour-b.hour)
       .map((v,i)=>({...v,site:base.routes[i%3].site}));
     const mixed={...paired,planning:{...paired.planning,scheduled},groups:[{...source,runs}]};
     const replay=warningSupplyReplay(mixed,base.routes,10,3,168,{...settings,chance:75});
     assert.deepEqual(cell.cases.at(-1).served,replay.uncertain.rows[1].sensitivity.map(s=>s.served));
   }
   for(const [i,x] of cell.cases.entries()){
     const ref=samples[cell.demand].cases[i];
     assert.equal(x.requests,ref.sensitivity[0].requests);
     if(cell.warning===cell.demand)assert.deepEqual(x.served,ref.sensitivity.map(s=>s.served));
   }
   console.log(cell.warning,cell.demand,cell.cases.slice(3).map(x=>x.served[4]-x.served[3]));
 }
 const seed=batches[0].flags[0].seed;
 batches[0].flags[0].seed=batches[1].flags[0].seed;
 assert.throws(cross,/Overlapping/);
 batches[0].flags[0].seed=seed;
 original.cases[0].histories[0].filled[0]++;
 assert.throws(cross,/did not reproduce/);
 assert.throws(()=>compareShiftDetectors(()=>[],()=>false,paired,9000),/overlapping/);
 const calls=new Set();
 const test=compareShiftDetectors(seed=>{calls.add(seed);return [];},()=>false,paired,10000);
 assert.deepEqual([...calls],Array.from({length:100},(_,i)=>10000+i));
 assert.deepEqual(test.thresholds,paired.thresholds);
}
