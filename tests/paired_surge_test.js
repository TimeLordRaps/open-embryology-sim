"use strict";
const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {pairedSurge,surgePlan,surgeLateHours}=require("../src/surge");
const sites=["Harbor","Valley","Ridge"];
const required=access("Harbor",24).map(s=>s.name);
const input={cases:Array.from({length:24},(_,i)=>({origin:sites[i%3],arrival:i%2,deadline:12,budget:i%7===0?0:40,required})),
 lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
const snapshot=JSON.stringify(input);
function status(plan,id){
 if(plan.unavailable.includes(id))return "unassigned";
 const c=plan.selected.encounters.find(e=>e.caseNumber===id);
 return c.late>0?"late":"on time";
}
const original=surgePlan(input,access);
const pairs=new Set();
for(const outage of [null,...sites])for(const starts of [1,2,3,4]){
 const result=pairedSurge(input,access,outage,starts);
 const other=surgePlan({...input,outage,lanes:{Harbor:starts,Valley:starts,Ridge:starts}},access);
 for(const [key,plan] of [["current",original],["alternative",other]]){
   const rows=result.lateHours[key];
   const late=(plan.selected?.encounters??[]).filter(c=>c.late>0);
   assert.deepEqual(rows.map(r=>r.request),late.map(c=>c.caseNumber));
   rows.forEach((r,i)=>{
     assert.equal(r.total,late[i].late);
     const c=late[i];
     const residual=Math.max(0,...c.items.map(j=>j.finish-(j.eligible-c.arrival)-c.due));
     assert.equal(r.referralFirst.referral,c.late-residual);
     assert.equal(r.referralFirst.queue+r.reporting,residual);
     assert(Math.min(r.referralFirst.queue,r.referralFirst.referral)>=0);
     assert.equal(r.total,r.queue+r.referral+r.reporting);
     assert(Math.min(r.queue,r.referral,r.reporting)>=0);
   });
 }
 const seen=new Set();
 for(const t of result.transitions){
   for(const id of t.requests){
     assert(!seen.has(id));seen.add(id);
     assert.equal(t.origin,input.cases[id-1].origin);
     assert.equal(t.before,status(original,id));
     assert.equal(t.after,status(other,id));
     if(!outage&&starts===1)assert.equal(t.before,t.after);
     pairs.add(t.before+" -> "+t.after);
   }
 }
 assert.equal(seen.size,input.cases.length);
 assert.equal(JSON.stringify(input),snapshot);
}
assert(pairs.has("late -> on time"));
assert.throws(()=>pairedSurge(input,access,null,0));
assert.throws(()=>pairedSurge(input,access,"Unknown",1));
// Three different services determine the three successive completion times.
const example={arrival:10,due:15,complete:25,items:[
 {eligible:10,start:24,hours:1,finish:25},
 {eligible:19,start:19,hours:3,finish:22},
 {eligible:10,start:11,hours:8,finish:19}]};
assert.deepEqual(surgeLateHours(example),{total:10,queue:3,referral:4,reporting:3,referralFirst:{queue:7,referral:0}});
assert.deepEqual(surgeLateHours({...example,due:23}),{total:2,queue:2,referral:0,reporting:0,referralFirst:{queue:2,referral:0}});
// Either overhead alone fits the window. The first one removed gets all excess hours.
assert.deepEqual(surgeLateHours({arrival:0,due:8,complete:10,items:[
 {eligible:3,start:6,hours:4,finish:10}]}),
 {total:2,queue:2,referral:0,reporting:0,referralFirst:{queue:0,referral:2}});
assert.throws(()=>surgeLateHours({...example,complete:24}));
console.log("384 paired outcomes passed", [...pairs]);
