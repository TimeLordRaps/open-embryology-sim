"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {summarize}=require("./allocation_queue_priority");
const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const data=require("../fixtures/allocation_contact_access.json");
const key=r=>JSON.stringify([r.id,r.kind,r.rate,r.shock,r.cap,r.reserve,r.every]);
const index=new Map(data.map(r=>[key(r),r]));
const rows=new Map();
const ledger=build((result,plan,rule,trial,context)=>{
 if(rule!=="hold")return;
 const {id,cap,reserve,every}=plan;
 const spec={id,cap,reserve,every,...context},k=key(spec);
 assert(index.has(k));
 if(!rows.has(k))rows.set(k,{...spec,n:0,stats:{}});
 const row=rows.get(k);
 row.n++;
 for(const scenario of ["contact","both"]){
   const {log}=standby(result,plan,trial,1,2,.5,availability,"window",profile(id,scenario));
   const current=summarize(result.entries,log);
   const prev=row.stats[scenario];
   if(!prev)row.stats[scenario]=current;
   else current.forEach((c,i)=>{for(const f in c)prev[i][f]+=c[f];});
 }
});
assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
assert.equal(rows.size,data.length);
const output=data.map(r=>{
 const row=rows.get(key(r));
 assert.equal(row.n,r.n);
 for(const scenario of Object.keys(row.stats)){
   row.stats[scenario].forEach((c,i)=>{
     const base=r.stats[scenario].oldest[i];
     assert.equal(c.open,base.open);
     assert.equal(c.eligible,base.eligible);
   });
 }
 return row;
});
require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_window.json"),JSON.stringify(output));
console.log(output.reduce((n,r)=>n+2*r.n,0),"window runs");
