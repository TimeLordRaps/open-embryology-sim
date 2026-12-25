"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies,jointAvailability}=require("../src/shared_pregnancies");
const {sharedBlood}=require("../src/shared_blood");
const {cases}=require("../src/trajectory");
const {readMaternal}=require("../src/maternal");
const setup={step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,batch:1,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:4,profiles:"varied",
 hospital:{capacity:6,backlog:6,other:3,closed:0}};
const sample=sharedPregnancies({...setup,blood:{capacity:1,hold:2}});
assert.deepEqual(sharedPregnancies(JSON.parse(JSON.stringify(sample.inputs))),sample);
assert.deepEqual(sample.schedules,sharedPregnancies(setup).schedules);
assert.deepEqual(sample.blood.curve.slice(0,3).map(c=>[c.due,c.released]),[[13,0],[13,7],[13,9]]);
assert.equal(sample.blood.minimumForAll,null);
const clover=sample.blood.histories[1].snapshots;
assert.deepEqual(clover.map(r=>r.rows[1].observed),[null,null,null,114]);
assert.equal(clover[3].rows[1].release,28);
const never=()=>{throw Error("Read a hidden value");};
sharedBlood(sample.people,4,{capacity:0,hold:0},never);
const missing=sharedBlood(sample.people,4,{capacity:16,hold:0},()=>null);
assert.equal(missing.histories[0].snapshots[0].rows[0].status,"No recorded value");
assert.throws(()=>sharedBlood(sample.people,4,{capacity:16,hold:0},()=>-1),RangeError);
for(const settings of [null,{}, {capacity:-1,hold:0},{capacity:1.2,hold:1},{capacity:17,hold:0},{capacity:1,hold:7},{capacity:0,hold:-1}])
 assert.throws(()=>sharedBlood(sample.people,4,settings),RangeError);
let checked=0;
// Independent recurrence: the nth job cannot start before the job one
// capacity block earlier has vacated its slot, or before its own submission.
for(const [step,pairs,offset,interval] of [[4,4,0,0],[5,1,-5,2],[6,8,6,2],[4,8,-3,1]]){
 const {people}=sharedPregnancies({...setup,step,pairs,offset,interval});
 const horizon=Math.max(...people.map(p=>p.start+2*step-1));
 const samples=people.flatMap((p,i)=>cases.find(c=>c.name===p.profile).visits
   .map(([week])=>({i,week,submitted:p.start+week-p.first}))
   .filter(t=>t.week>=p.first-step&&t.week<p.first+2*step)).sort((a,b)=>a.submitted-b.submitted||a.i-b.i);
 for(const hold of [0,1,2,6]){
   const curve=[];
   for(let capacity=0;capacity<=16;capacity++){
     const b=sharedBlood(people,step,{capacity,hold});
     const times=[];
     let due=0,released=0;
     const seen=new Set();
     for(const [k,j] of samples.entries()){
       const when=capacity?Math.max(j.submitted,k<capacity?-Infinity:times[k-capacity]+1):Infinity;
       times.push(when);
       const release=when>horizon?null:j.week+when-j.submitted+hold;
       assert.deepEqual(b.work[k],{...j,processed:when>horizon?null:when,release});
       const p=people[j.i];
       if(j.week<=p.first+step){
         due++;
         if(release!==null&&release<=p.first+step){released++;seen.add(j.i);}
       }
     }
     curve.push({slots:capacity,due,released,casesWithRelease:seen.size});
     assert.deepEqual(b.curve[capacity],curve[capacity]);
     for(const [i,h] of b.histories.entries()){
       const p=people[i];
       for(const s of h.snapshots){
         const rows=b.work.filter(j=>j.i===i&&j.week<=s.week);
         assert.equal(s.rows.length,rows.length);
         for(const [k,j] of rows.entries()){
           const visible=j.release!==null&&j.release<=s.week;
           const observed=visible?readMaternal(p.profile,j.week):null;
           assert.deepEqual(s.rows[k],{sample:j.week,observed,release:visible?j.release:null,
             status:!visible?"Pending":observed===null?"No recorded value":"Available"});
         }
       }
     }
     if(capacity===16)assert.equal(b.minimumForAll,curve.find(c=>c.due&&c.due===c.released)?.slots??null);
     checked++;
   }
 }
}
console.log(checked,"laboratory calendars, release cutoffs, missing records and scan invariance passed");

let jointChecks=0;
function compareJoint(report){
 const {people,schedules,blood,availability,inputs}=report;
 assert.equal(availability.orders.length,4);
 for(const [j,o] of availability.orders.entries()){
   const s=schedules[j];
   assert.equal(o.reviews.length,inputs.step);
   assert.equal(o.interleave,s.interleave);
   assert.equal(o.reverse,s.reverse);
   for(const [k,r] of o.reviews.entries()){
     const totals={both:0,scanOnly:0,bloodOnly:0,neither:0,complete:0,noSample:0};
     for(const [i,p] of people.entries()){
       const hospitalWeek=p.review+k,week=p.first+inputs.step+k;
       const scan=s.tickets.filter(t=>t.i===i&&t.released!==null&&t.released<=hospitalWeek).length;
       const due=blood.work.filter(t=>t.i===i&&t.submitted<=hospitalWeek);
       const released=due.filter(t=>t.processed!==null&&t.processed+blood.settings.hold<=hospitalWeek);
       const values=released.filter(t=>readMaternal(p.profile,t.week)!==null).length;
       const category=["neither","scanOnly","bloodOnly","both"][Number(scan>0)+2*Number(values>0)];
       const complete=scan===6&&values>0&&values===due.length;
       assert.deepEqual(r.cases[i],{name:p.name,week,hospitalWeek,scan,samples:due.length,values,
         pending:due.length-released.length,missing:released.length-values,category,complete});
       totals[category]++;
       totals.complete+=Number(complete);
       totals.noSample+=Number(!due.length);
       jointChecks++;
     }
     assert.deepEqual(r.counts,totals);
   }
 }
}
compareJoint(sample);
assert.deepEqual(sample.availability.orders.map(o=>o.reviews[0].counts.both),[5,5,6,6]);
for(const [capacity,lab,hold,offset,interval,step] of [[0,0,0,-4,1,4],[0,16,0,1,2,5],[50,16,0,6,2,6],[7,1,4,-2,2,5],[9,2,0,0,1,4]]){
 const r=sharedPregnancies({...setup,step,offset,interval,hospital:{...setup.hospital,capacity},blood:{capacity:lab,hold}});
 compareJoint(r);
 if(capacity===50){
   const review=r.availability.orders[0].reviews[0];
   assert.equal(review.counts.both,8);
   assert.equal(review.counts.complete,4);
   assert.deepEqual(review.cases.map(c=>c.missing),[1,0,1,0,1,0,1,0]);
   assert.ok(review.cases.every(c=>c.scan===6&&!c.pending));
   for(const h of r.blood.histories.filter(h=>h.profile==="Aster"))
     assert.deepEqual(h.snapshots[0].rows.find(row=>row.sample===26),
       {sample:26,release:26,observed:null,status:"No recorded value"});
 }
}
const joint=(b,s=sample.schedules)=>jointAvailability(sample.people,s,b,4);
assert.deepEqual(joint({...sample.blood,histories:sample.blood.histories.slice().reverse()},
 sample.schedules.map(s=>({...s,results:s.results.slice().reverse()}))),sample.availability);
const gaps=joint(missing).orders[0].reviews[0];
assert.equal(gaps.counts.both+gaps.counts.bloodOnly,0);
assert.ok(gaps.cases.some(c=>c.missing>0&&c.pending===0));
const noSamples=structuredClone(sample.blood);
noSamples.histories[0].snapshots[0].rows=[];
assert.equal(joint(noSamples).orders[0].reviews[0].counts.noSample,1);
for(const change of [
 b=>b.histories[0].name=b.histories[1].name,
 b=>b.histories[0].snapshots[0].week++,
 b=>b.histories[0].snapshots[0].rows[0].release=40,
 b=>b.histories[1].snapshots[0].rows[1].observed=114
]){
 const b=structuredClone(sample.blood);
 change(b);
 assert.throws(()=>joint(b));
}
console.log(jointChecks,"case reviews matched raw releases, roster permutation, missing and invalid observations passed");

// Independently reconstruct scan queues with explicit tickets and lab releases
// by the first available service slot. Compare every grid cell and frontier.
let gridChecks=0;
function checkGrid(report){
 const {people,inputs,capacityGrid}=report;
 const {hospital:h,blood:{hold},step}=inputs;
 const samples=people.flatMap((p,i)=>cases.find(c=>c.name===p.profile).visits
   .map(([week])=>({i,week,submitted:p.start+week-p.first}))
   .filter(t=>t.week>=p.anchor.week&&t.week<p.first+2*step)).sort((a,b)=>a.submitted-b.submitted||a.i-b.i);
 const labs=Array.from({length:17},(_,slots)=>{
   const next=Array(slots).fill(-step);
   return samples.map(t=>{
     const open=Math.min(...next);
     const service=Math.max(t.submitted,open);
     if(slots)next[next.indexOf(open)]=service+1;
     return {...t,released:service+hold,recorded:readMaternal(people[t.i].profile,t.week)!==null};
   });
 });
 for(const order of capacityGrid.orders){
   const sequence=people.map((_,i)=>i);
   if(order.reverse)sequence.reverse();
   const jobs=order.interleave?[...sequence,...sequence,...sequence]:sequence.flatMap(i=>[i,i,i]);
   const scans=Array.from({length:51},(_,slots)=>{
     const line=Array(h.backlog).fill(null),dates=people.map(()=>[]);
     let remote=h.partner?.backlog??0;
     for(let w=0;w<=Math.max(...people.map(p=>p.review+step-1));w++){
       line.push(...Array(h.other).fill(null),...jobs.filter(i=>people[i].start===w||people[i].review===w));
       const done=line.splice(0,w<h.closed?0:slots);
       if(h.partner){
         remote+=h.partner.other;
         const used=Math.min(remote,h.partner.capacity);
         remote-=used;
         done.push(...line.splice(0,Math.min(h.partner.capacity-used,h.partner.limit)));
       }
       for(const i of done)if(i!==null)dates[i].push(w);
     }
     return dates;
   });
   for(const r of order.reviews){
     const cutoffs=people.map(p=>p.review+r.offset);
     const evidence=labs.map(rows=>cutoffs.map((w,i)=>{
       const due=rows.filter(t=>t.i===i&&t.submitted<=w);
       const values=due.filter(t=>t.recorded&&t.released<=w);
       return {some:values.length>0,all:values.length>0&&values.length===due.length};
     }));
     for(const key of ["both","complete"]){
       const {grid,minimumPairs,maximum}=r[key];
       const alternatives=[];
       let peak=0;
       for(const [scan,dates] of scans.entries())for(const [lab,results] of evidence.entries()){
         const count=results.filter((b,i)=>{
           const available=dates[i].filter(w=>w<=cutoffs[i]).length;
           return key==="both"?available&&b.some:available===6&&b.all;
         }).length;
         assert.equal(grid[scan][lab],count);
         if(count>peak){peak=count;alternatives.length=0;}
         if(count&&count===peak)alternatives.push({scan,lab});
         gridChecks++;
       }
       assert.equal(maximum,peak);
       assert.deepEqual(minimumPairs,alternatives.filter(p=>!alternatives.some(q=>p!==q&&q.scan<=p.scan&&q.lab<=p.lab)));
     }
   }
 }
}
checkGrid(sample);
checkGrid(sharedPregnancies({...setup,step:6,interval:2,offset:-3,blood:{capacity:3,hold:0},
 hospital:{...setup.hospital,closed:3,partner:{capacity:7,backlog:15,limit:4,other:4,shared:false}}}));
checkGrid(sharedPregnancies({...setup,step:5,profiles:"fixtures",offset:1,pairs:2,blood:{capacity:0,hold:6},
 hospital:{capacity:0,closed:4,other:50,backlog:100}}));
console.log(gridChecks,"capacity counts and minimum combinations matched independent schedules");

const {withCapacityPrices}=require("../src/shared_pregnancies");
let priceChecks=0;
function verifyPrices(report,prices){
 const result=withCapacityPrices(report,prices);
 const {credits,scanPrice,labPrice}=prices;
 assert.equal(result.schedules,report.schedules);
 assert.equal(result.capacityGrid,report.capacityGrid);
 for(const [i,order] of report.capacityGrid.orders.entries())for(const [j,r] of order.reviews.entries()){
   for(const key of ["both","complete"]){
     const actual=result.spending.orders[i].reviews[j][key];
     const options=r[key].grid.flatMap((row,scan)=>row.map((count,lab)=>({count,scan,lab,cost:scan*scanPrice+lab*labPrice})));
     const affordable=options.filter(x=>x.cost<=credits);
     const best=Math.max(...affordable.map(x=>x.count));
     const cheapest=Math.min(...affordable.filter(x=>x.count===best).map(x=>x.cost));
     assert.equal(actual.affordable,affordable.length);
     assert.equal(actual.selected.count,best);
     assert.equal(actual.selected.cost,cheapest);
     assert.equal(actual.unspent,credits-cheapest);
     const frontier=[];
     for(let target=0;target<=report.people.length;target++){
       const candidates=options.filter(x=>x.count>=target);
       if(!candidates.length)break;
       const cost=Math.min(...candidates.map(x=>x.cost));
       const count=Math.max(...candidates.filter(x=>x.cost===cost).map(x=>x.count));
       const pairs=candidates.filter(x=>x.count===count&&x.cost===cost).map(({scan,lab})=>({scan,lab}));
       if(frontier.at(-1)?.count!==count)frontier.push({count,cost,pairs});
     }
     assert.deepEqual(actual.frontier,frontier);
     assert.deepEqual(actual.selected,frontier.find(x=>x.count===best));
     assert.deepEqual(actual.next,frontier.find(x=>x.count>best)??null);
     priceChecks++;
   }
 }
 return result;
}
const prices={credits:12,scanPrice:2,labPrice:1};
const budgetReport=verifyPrices(sample,prices);
assert.deepEqual(sharedPregnancies(JSON.parse(JSON.stringify(budgetReport.inputs))),budgetReport);
assert.deepEqual(budgetReport.spending.orders.map(o=>o.reviews[0].both.selected.count),[6,5,7,7]);
assert.ok(!sample.spending&&!sample.inputs.capacityPrices);
for(const [scanPrice,labPrice] of [[1,1],[1,10],[2,1],[10,10],[7,3]]){
 const costed=withCapacityPrices(sample,{credits:0,scanPrice,labPrice});
 const thresholds=new Set([0,1,660]);
 for(const order of costed.spending.orders)for(const r of order.reviews)for(const key of ["both","complete"])
   for(const point of r[key].frontier){
     thresholds.add(point.cost);
     if(point.cost)thresholds.add(point.cost-1);
   }
 for(const credits of thresholds)verifyPrices(sample,{credits,scanPrice,labPrice});
}
const tied={people:[{},{}],capacityGrid:{orders:[{reviews:[{offset:0,both:{grid:[[0,0,0],[0,1,2],[0,2,2]]},complete:{grid:[[0,0,0],[0,0,0],[0,0,0]]}}]}]}};
const tie=verifyPrices(tied,{credits:3,scanPrice:1,labPrice:1}).spending.orders[0].reviews[0];
assert.deepEqual(tie.both.selected.pairs,[{scan:1,lab:2},{scan:2,lab:1}]);
assert.equal(tie.complete.next,null);
assert.equal(tie.complete.unspent,3);
for(const invalid of [null,{}, {...prices,credits:661},{...prices,credits:-1},{...prices,credits:1.5},
 {...prices,scanPrice:0},{...prices,labPrice:11},{...prices,labPrice:null}])
 assert.throws(()=>withCapacityPrices(sample,invalid),RangeError);
assert.throws(()=>withCapacityPrices({},prices),RangeError);
console.log(priceChecks,"weekly budget comparisons, thresholds, ties and replay passed");
