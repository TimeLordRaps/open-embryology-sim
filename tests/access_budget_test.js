"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {resourceStudy,accessBudgets}=require("../src/resource_study");
const seq=periodStudy({metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false});
const base={signal:"noise",lag:1,first:1,sites:3,start:3,duration:4,extra:8,variation:6,slots:12,packs:8};
function run(over={},step=4,required=90){
 const search=accessBudgets(seq,{...base,...over},step,required);
 let r,i=0;
 while(!(r=search.next()).done)assert.equal(r.value.tested,++i);
 assert.equal(r.value.grid.length,i);
 return r.value;
}
const b=run();
assert.equal(b.grid.length,81);
assert.deepEqual(b.frontier.map(r=>[r.slots,r.packs,r.screen.successes,r.validation.successes]),[[24,24,61,119],[28,20,58,116]]);
for(const row of [b.grid[0],...b.frontier]){
 for(const [stage,offset,n] of [["screen",0,64],["validation",64,128]]){
   let success=0,short=0,miss=0,pending=0;
   for(let i=0;i<n;i++){
     const m=resourceStudy(seq,{...base,slots:row.slots,packs:row.packs,demandSeed:42+offset+i}).methods.target;
     const deficits=m.access.map(s=>Math.max(0,Math.ceil(s.demand*.6)-s.onTime));
     if(!deficits.some(Boolean))success++;
     short+=deficits.reduce((a,b)=>a+b,0);miss+=m.totals.missed;pending+=m.totals.pending;
   }
   assert.deepEqual(row[stage],{count:n,successes:success,meets:success/n>=.9,
     averageShortfall:short/n,averageMissed:miss/n,averagePending:pending/n});
 }
}
assert.equal(b.frontier[1].repeat.meets,false);
assert.equal(run({target:0,demandSeed:69999}).grid[0].repeat.seed,71000);
const fixed=run({variation:0,target:0});
assert.deepEqual(fixed.frontier,[fixed.grid[0]]);
assert.equal(fixed.grid[0].validation,null);
assert.equal(fixed.grid[0].screen.count,1);
assert.equal(run({target:100,extra:100,variation:0},1).frontier.length,0);
assert.equal(run({slots:499,packs:500,variation:0}).grid.length,1);
const failed=run({},4,95);
console.log(failed.frontier.map(r=>[r.slots,r.packs,r.screen.successes,r.validation.successes]));
assert.ok(failed.frontier.some(r=>!r.validation.meets));
for(const pair of [[0,90],[1,101],[1.2,50],[61,100]])assert.throws(()=>run({},...pair),RangeError);
console.log("Screening and held-out replays, tradeoffs, capped budgets, no solution and validation failures passed");
if(process.argv.includes("--repeat")){
 for(const row of [b.grid[0],...b.frontier]){
   const batches=[];
   for(let j=0;j<4;j++){
     let pass=0;
     for(let i=0;i<128;i++){
       const m=resourceStudy(seq,{...base,slots:row.slots,packs:row.packs,demandSeed:70000+j*128+i}).methods.target;
       pass+=Number(m.shortfall===0);
     }
     batches.push(pass);
   }
   assert.deepEqual(row.repeat.batches,batches);
   console.log(row.slots,row.packs,batches,batches.reduce((x,y)=>x+y)/512);
 }
}
