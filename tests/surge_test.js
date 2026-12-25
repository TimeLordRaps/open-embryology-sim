const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {surgePlan,compareSchedule}=require("../src/surge");
const required=access("Harbor",24).map(s=>s.name);
const make=(origin,arrival,deadline,budget)=>({origin,arrival,deadline,budget,required});
const wrap=cases=>({cases,lanes:{Harbor:1,Valley:1,Ridge:1},delay:0,outage:null});
const trade=surgePlan(wrap([make("Valley",1,12,40),make("Valley",0,8,30),make("Harbor",1,12,30)]),access);
assert.deepEqual([trade.search.prior.cost,trade.search.prior.late,trade.exact.cost,trade.exact.late],[87,2,74,3]);
assert.equal(compareSchedule(trade.selected,trade.exact),0);
assert.equal(trade.search.changes.filter(c=>c.before<=c.due&&c.after>c.due).length,1);
function validate(input,out){
 assert.deepEqual(out.unavailable,input.cases.flatMap((c,i)=>c.budget===0?[i+1]:[]));
 for(const schedule of [out.baseline,out.selected]){
   for(const bound of out.bounds){
     for(const p of [schedule,out.exact].filter(Boolean)){
       assert(p.late>=bound.minLate);
       assert(p.maxLate>=bound.minWorstDelay);
     }
   }
   const missing=new Set(out.unavailable),queues=new Map();
   let cost=0,late=0,maxLate=0,elapsed=0;
   for(const c of schedule.encounters){
     assert(!missing.has(c.caseNumber));missing.add(c.caseNumber);
     const req=input.cases[c.caseNumber-1];
     assert.deepEqual(c.items.map(j=>j.name),req.required);
     assert(c.cost<=req.budget);
     assert.equal(c.cost,c.items.reduce((sum,j)=>sum+j.cost,c.fee));
     assert.equal(c.complete,Math.max(...c.items.map(j=>j.finish)));
     cost+=c.cost;late+=Number(c.complete>c.due);maxLate=Math.max(maxLate,c.complete-c.due);elapsed+=c.complete-req.arrival;
     for(const j of c.items){
       assert.equal(j.caseNumber,c.caseNumber);
       assert.notEqual(j.site,input.outage);
       const key=j.site+"/"+j.name;
       if(!queues.has(key))queues.set(key,[]);
       queues.get(key).push(j);
     }
   }
   assert.equal(missing.size,input.cases.length);
   assert.deepEqual([cost,late,maxLate,elapsed],[schedule.cost,schedule.late,schedule.maxLate,schedule.totalElapsed]);
   // With one-hour service slots the earliest start is determined by the prior job one lane-count back.
   for(const jobs of queues.values()){
     jobs.sort((a,b)=>a.eligible-b.eligible||a.caseNumber-b.caseNumber);
     jobs.forEach((j,i)=>{
       const prior=jobs[i-input.lanes[j.site]];
       assert.equal(j.start,Math.max(j.eligible,prior?prior.start+1:0));
       assert.equal(j.finish,j.start+j.hours);
     });
   }
 }
 assert(compareSchedule(out.selected,out.baseline)<=0);
 const {prior,changes,tested}=out.search;
 assert(compareSchedule(out.selected,prior)<=0);
 assert(tested<=2400);
 assert.equal(out.selected.cost-prior.cost,changes.reduce((sum,c)=>sum+c.costChange,0));
 assert.equal(out.selected.late-prior.late,changes.reduce((sum,c)=>sum+(c.after>c.due)-(c.before>c.due),0));
 assert.equal(out.selected.totalElapsed-prior.totalElapsed,changes.reduce((sum,c)=>sum+c.after-c.before,0));
}
for(const n of [100,1000]){
 const input=wrap(Array.from({length:n},(_,i)=>make("Harbor",Math.floor(i*(n===100?20:24)/n),24,40)));
 const out=surgePlan(input,access);
 validate(input,out);
 console.log(n,out.comparisons);
 input.cases[1].budget=0;input.lanes.Ridge=3;input.outage="Valley";
 validate(input,surgePlan(input,access));
}
assert.throws(()=>surgePlan(wrap(Array(1001).fill(make("Harbor",0,24,40))),access));
assert.equal(surgePlan(wrap([make("Harbor",0,24,0)]),access).selected,null);
let seed=411,matched=0;
const pick=a=>a[((seed=Math.imul(1664525,seed)+1013904223>>>0)>>>8)%a.length];
for(let i=0;i<100;i++){
 const input=wrap(Array.from({length:3},()=>make(pick(["Harbor","Valley","Ridge"]),pick([0,1,2]),pick([8,12,24,26]),pick([30,40]))));
 const out=surgePlan(input,access);
 validate(input,out);
 const gap=compareSchedule(out.selected,out.exact);
 assert(gap>=0);
 if(gap===0)matched++;
}
console.log("Exact objective matches in 100 seeded three-case comparisons",matched);


assert.equal(matched,100);
seed=968341;
let eligible=0,before=0,after=0,moreLate=0,fewerLate=0;
for(let i=0;i<300;i++){
 const input=wrap(Array.from({length:4},()=>({
   ...make(pick(["Harbor","Valley","Ridge"]),pick([0,0,1,3,5]),pick([5,9,15,24,36]),pick([32,40,55])),
   required:pick([required,required.slice(1),required.slice(0,2),required.slice(2)])
 })));
 input.outage=pick([null,null,null,"Harbor","Valley","Ridge"]);
 input.delay=pick([0,1,3]);
 input.lanes.Ridge=pick([1,2]);
 const out=surgePlan(input,access);
 if(!out.exact)continue;
 eligible++;
 validate(input,out);
 assert(compareSchedule(out.selected,out.exact)>=0);
 before+=Number(compareSchedule(out.search.prior,out.exact)===0);
 after+=Number(compareSchedule(out.selected,out.exact)===0);
 moreLate+=Number(out.search.prior.late<out.selected.late);
 fewerLate+=Number(out.search.prior.late>out.selected.late);
}
console.log({eligible,before,after,moreLate,fewerLate});
assert(eligible>150&&after>=before);
seed=103451;
let evaluated=0,misses=0,protectedMisses=0,initialMisses=0;
for(let i=0;i<200;i++){
 const input=wrap(Array.from({length:4},()=>make(pick(["Harbor","Valley","Ridge"]),pick([0,0,1]),pick([9,10,11,12,13,24]),40)));
 const out=surgePlan(input,access);
 const guarded=surgePlan({...input,protect:true},access);
 validate(input,out);validate(input,guarded);
 assert(!guarded.search.changes.some(c=>c.before<=c.due&&c.after>c.due));
 assert(compareSchedule(guarded.selected,out.exact)>=0);
 assert(compareSchedule(out.selected,out.exact)>=0);
 evaluated++;
 initialMisses+=Number(compareSchedule(out.search.prior,out.exact)>0);
 misses+=Number(compareSchedule(out.selected,out.exact)>0);
 protectedMisses+=Number(compareSchedule(guarded.selected,out.exact)>0);
}
console.log({evaluated,initialMisses,misses,protectedMisses});
const contested=wrap([
 {...make("Harbor",1,26,40),required:required.slice(1)},
 {...make("Ridge",0,26,40),required:required.slice(2)},
 {...make("Ridge",2,11,29),required:required.slice(1,2)},
 {...make("Ridge",0,26,35),required:required.slice(1)}
]);
const paired=surgePlan(contested,access);
validate(contested,paired);
assert(paired.search.pairsAccepted>0);
assert.equal(paired.selected.cost,81);
assert.equal(compareSchedule(paired.selected,paired.exact),0);
console.log("Contested slot resolved by a paired change");
