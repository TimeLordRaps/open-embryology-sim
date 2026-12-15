const assert=require("node:assert/strict");
const {capacityPlan}=require("../src/capacity");
const {access}=require("../src/trajectory");
const {links,enumerateAccess}=require("../src/access_plan");
const sites=Object.keys(links),required=access("Harbor",24).map(r=>r.name);
const single={origin:"Harbor",arrival:0,deadline:24,budget:40,required};
const base={cases:[single,single,single],lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
const report=capacityPlan(base,access);
assert.deepEqual(report.independent.map(c=>c.late),[0,0,0]);
assert.deepEqual(report.queued.encounters.map(c=>c.complete),[24,25,26]);
assert.equal(report.best.cost,94);
assert.equal(report.best.maxLate,0);
assert.equal(capacityPlan({...base,outage:"Ridge"},access).best.maxLate,2);
assert.equal(capacityPlan({...base,lanes:{...base.lanes,Harbor:3}},access).best.cost,66);
assert.equal(capacityPlan({...base,cases:[{...single,budget:0}]},access).best,null);
assert.throws(()=>capacityPlan({...base,cases:[]},access));
assert.throws(()=>capacityPlan({...base,lanes:{}},access));
// Independent clock simulation. Candidate service sets are covered by access_test.js.
function tick(input,plans){
 const jobs=plans.flatMap((p,i)=>p.items.map(s=>({i,s,eligible:input.cases[i].arrival+s.ready-s.hours})));
 const finishes=plans.map(()=>0);
 for(let hour=0;jobs.some(j=>j.done===undefined);hour++){
   assert(hour<400);
   const used={};
   const ready=jobs.filter(j=>j.eligible<=hour&&j.done===undefined)
    .sort((a,b)=>a.eligible-b.eligible||a.i-b.i);
   for(const j of ready){
     const key=j.s.site+j.s.name;
     used[key]=(used[key]||0)+1;
     if(used[key]>input.lanes[j.s.site])continue;
     j.done=hour+j.s.hours;
     finishes[j.i]=Math.max(finishes[j.i],j.done);
   }
 }
 const elapsed=finishes.map((t,i)=>t-input.cases[i].arrival);
 return [Math.max(0,...elapsed.map((t,i)=>t-input.cases[i].deadline)),plans.reduce((a,p)=>a+p.cost,0),elapsed.reduce((a,b)=>a+b,0)];
}
let seed=33;
const random=n=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>8)%n;
let tested=0;
for(let i=0;i<200;i++){
 const cases=Array.from({length:2+random(2)},()=>({...single,origin:sites[random(3)],arrival:random(4),deadline:4+random(25),required:[required[random(3)],required[random(3)]].filter((r,j,a)=>a.indexOf(r)===j)}));
 const input={cases,lanes:Object.fromEntries(sites.map(s=>[s,1+random(2)])),delay:random(6),outage:sites[random(5)]??null};
 const options=cases.map(c=>enumerateAccess({...c,delay:input.delay,outage:input.outage},access).plans.filter(p=>p.cost<=c.budget));
 const combinations=options.reduce((list,choices)=>list.flatMap(a=>choices.map(p=>[...a,p])),[[]]);
 const expected=combinations.map(p=>tick(input,p)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2])[0];
 const {best,checked}=capacityPlan(input,access);
 assert.equal(checked,combinations.length);
 assert.deepEqual(best?[best.maxLate,best.cost,best.totalElapsed]:undefined,expected);
 if(!best)continue;
 tested++;
 const occupied=new Set();
 best.encounters.forEach((c,i)=>{
   assert.deepEqual(c.items.map(j=>j.name),cases[i].required);
   for(const j of c.items){
     assert(j.site!==input.outage&&j.start>=j.eligible&&j.lane<=input.lanes[j.site]);
     const key=[j.site,j.name,j.start,j.lane].join("/");
     assert(!occupied.has(key));occupied.add(key);
   }
 });
}
console.log("200 clock comparisons passed including",tested,"with complete assignments");
