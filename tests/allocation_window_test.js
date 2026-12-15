"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const {profile}=require("../src/allocation_contact_access");
const live=Array.from({length:120},()=>[]);
const entries=[2,1].map(cohort=>({cohort,planned:1,arrival:null,closed:null,status:"cancelled"}));
const run=(p,access)=>standby({entries,live},{cap:1,id:19,reserve:false},0,1,2,.5,()=>0,p,access);
const access={reachable:(c,d)=>c===1||d===2,attendance:()=>1};
assert.deepEqual(run("window",access).log.map(x=>x.cohort),[2,1]);
assert.deepEqual(run("oldest",access).log.map(x=>x.cohort),[1]);
assert.deepEqual(run("window",profile(19,"baseline")),run("oldest",profile(19,"baseline")));
const data=require("../fixtures/allocation_contact_access.json"),windows=require("../fixtures/allocation_window.json");
assert.equal(windows.length,2016);
for(const scenario of ["contact","both"]){
 const settings=new Map();
 windows.forEach((r,i)=>{
   const k=JSON.stringify([r.kind,r.rate,r.shock,r.cap,r.reserve,r.every]);
   if(!settings.has(k))settings.set(k,[0,0,0,0]);
   const d=settings.get(k);
   r.stats[scenario].forEach((c,j)=>{
     const base=data[i].stats[scenario].oldest[j];
     const offset=profile(r.id,scenario).limited(j+1)?0:2;
     d[offset]+=c.within-base.within;
     d[offset+1]+=c.recovered-base.recovered;
   });
 });
 assert.equal(settings.size,504);
 const rows=[...settings.values()];
 const wins=rows.filter(([a,b])=>a>0&&b>0);
 console.log(scenario,{wins:wins.length,noLoss:wins.filter(([a,b,c,d])=>c>=0&&d>=0).length,otherLoss:rows.filter(([a,b,c,d])=>c<0||d<0).length});
}
