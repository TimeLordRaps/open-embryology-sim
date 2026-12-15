const assert=require("node:assert/strict");
const {cases}=require("../src/trajectory");
const {scanReading,measurements}=require("../src/growth");
const {encounterSnapshot,scheduleEncounter}=require("../src/encounter");
const input={count:3,origin:"Harbor",starts:1,outage:null,delay:0,budget:40,deadline:24};
const schedules=scheduleEncounter(input);
for(const mode of ["queued","best"]){
 const plan=schedules[mode],finish=plan.items.find(s=>s.name==="Ultrasound").finish;
 assert.equal(finish,mode==="best"?11:26);
 for(const person of cases)for(const [index,[week]] of person.visits.entries())for(const metric of measurements){
   const snapshot=(hour,reader)=>encounterSnapshot(person,index,metric,hour,plan,reader);
   const before=snapshot(finish-1,(name,w,m)=>{
     assert(w<week,"Hidden observation requested early");return scanReading(name,w,m);
   });
   assert.equal(before.scanStatus,"Pending");
   assert.equal(before.history.at(-1).observed,null);
   assert.deepEqual(before,snapshot(finish-1,(name,w,m)=>w>=week?9999:scanReading(name,w,m)));
   const after=snapshot(finish,(name,w,m)=>{
     assert(w<=week);return scanReading(name,w,m);
   });
   const released=scanReading(person.name,week,metric);
   assert.equal(after.history.at(-1).observed,released);
   assert.equal(after.scanStatus,released===null?"No recorded value":"Available");
   if(released===null)assert.deepEqual(before.forecast,after.forecast);
   else assert.equal(after.anchor.week,week);
   assert.deepEqual(snapshot(finish-1,scanReading),before);
   assert.deepEqual(snapshot(48,scanReading).forecast,after.forecast);
 }
}
const none=scheduleEncounter({...input,budget:0});
assert.equal(none.best,null);
const unavailable=encounterSnapshot(cases[1],2,measurements[0],48,none.best,scanReading);
assert.equal(unavailable.scanStatus,"Unassigned");
assert.equal(unavailable.anchor.week,18);
const different=encounterSnapshot(cases[1],2,measurements[0],11,schedules.best,(n,w,m)=>w===24?227:scanReading(n,w,m));
const original=encounterSnapshot(cases[1],2,measurements[0],11,schedules.best,scanReading);
assert.equal(different.forecast[0].center-original.forecast[0].center,10);
console.log("48 release boundaries, missing scans, no access, withholding, rewind and changed result passed");
