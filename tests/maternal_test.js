const assert=require("node:assert/strict");
const {cases}=require("../src/trajectory");
const {measurements,scanReading}=require("../src/growth");
const {visitRecord,restoreVisit,firstPlan}=require("../src/continuity");
const {readMaternal}=require("../src/maternal");
let checks=0;
for(const person of cases)for(const mode of ["queued","best"])for(const [index,[week]] of person.visits.entries()){
 const plans=person.visits.map(()=>({...firstPlan,mode}));
 const run=(hour,read)=>visitRecord(person,index,measurements[0],hour,plans,scanReading,read);
 const release=require("../src/encounter").scheduleEncounter({...plans[index],delay:0,deadline:24})[mode].items.find(r=>r.name==="Blood count").finish;
 const before=run(release-1,(name,w)=>{assert(w<week);return readMaternal(name,w)});
 assert.equal(before.maternal.rows.at(-1).status,"Pending");
 assert.equal(before.maternal.rows.at(-1).observed,null);
 assert.deepEqual(before,run(release-1,(name,w)=>w>=week?4567:readMaternal(name,w)));
 const after=run(release);
 const value=readMaternal(person.name,week);
 assert.equal(after.maternal.rows.at(-1).observed,value);
 assert.equal(after.maternal.rows.at(-1).status,value===null?"No recorded value":"Available");
 assert.deepEqual(after.snapshot,run(release,()=>333).snapshot);
 assert.deepEqual(restoreVisit(JSON.stringify(after),cases,measurements,scanReading),after);
 if(week===12)assert.equal(after.maternal.rows.at(-1).reference,null);
 const altered=structuredClone(after);
 altered.maternal.rows.at(-1).observed=777;
 assert.throws(()=>restoreVisit(JSON.stringify(altered),cases,measurements,scanReading));
 const noHold=run(48);
 plans[index].bloodHold=48;
 const held=run(48);
 assert.equal(held.maternal.rows.at(-1).status,"Pending");
 assert.deepEqual(held.snapshot.forecast,noHold.snapshot.forecast);
 if(index+1<plans.length){
   const later=visitRecord(person,index+1,measurements[0],0,plans,scanReading);
   assert.equal(later.maternal.rows[index].observed,value);
 }
 plans[index].budget=0;
 assert.equal(run(48).maternal.rows.at(-1).status,"Unassigned");
 checks++;
}
console.log(checks,"maternal release boundaries, independent readings, unavailable and altered exports passed");

