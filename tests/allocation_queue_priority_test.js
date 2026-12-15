"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const {summarize,policies}=require("../src/allocation_queue_priority");
const item=(cohort,planned)=>({cohort,planned,opens:planned,arrival:null,closed:null,status:"cancelled"});
const input={entries:[item(1,1),item(1,2),item(2,2)],live:Array.from({length:120},()=>[])};
const plan={id:19,cap:1,reserve:false};
const trial=(p,x=input)=>standby(x,plan,0,1,2,.5,()=>1,p);
assert.throws(()=>trial("unknown"));
const trace=p=>trial(p).log.map(x=>[x.day,x.cohort,x.planned]);
assert.deepEqual(trace("oldest").slice(0,2),[[2,1,1],[3,1,1]]);
assert.deepEqual(trace("first").slice(0,3),[[2,1,1],[3,1,2],[4,2,2]]);
assert.deepEqual(trace("rotate").slice(0,2),[[2,1,1],[3,2,2]]);
for(const p of policies){
 const {log,load}=trial(p);
 assert.ok(load.every(n=>n<=1));
 assert.deepEqual(trial(p,{...input,entries:[...input.entries,item(3,50)]}).log.slice(0,log.length),log);
}
const boundary=summarize([item(1,106),item(1,107),item(1,50),item(1,30)],[
 {cohort:1,planned:106,day:120,accepted:true},{cohort:1,planned:30,day:45,accepted:false}])[0];
assert.deepEqual(boundary,{open:4,offered:2,recovered:1,offers:2,eligible:3,within:1,capped:42});
console.log("Priority, arrival isolation, missed offers and horizon checks passed");
const rows=require("../fixtures/allocation_queue_priority.json");
assert.equal(rows.length,8064);
let trials=0;
for(const r of rows)for(const p of policies){
 trials+=r.n;
 assert.equal(r.stats[p].length,12);
 for(const [i,c] of r.stats[p].entries()){
   const ref=r.stats.oldest[i];
   assert.equal(c.open,ref.open);assert.equal(c.eligible,ref.eligible);
   assert.ok(c.offered<=c.open&&c.recovered<=c.offered&&c.offers<=2*c.offered&&c.offers>=c.offered);
   assert.ok(c.within<=c.eligible&&c.within<=c.offered&&c.capped<=14*c.eligible&&c.capped>=14*(c.eligible-c.within)+c.within);
 }
}
console.log(trials,"paired policy runs checked");
const sample=rows.filter(r=>r.kind==="independent"&&r.rate===20&&r.shock==="individual"&&r.cap===2&&r.reserve&&r.every===10&&r.rule==="hold");
for(const p of policies){
 const sum=f=>sample.flatMap(r=>r.stats[p]).reduce((s,c)=>s+c[f],0);
 console.log(p,...["open","offered","offers","recovered","eligible","within","capped"].map(sum));
}
