"use strict";
const assert=require("node:assert/strict");
const {replay}=require("../src/observation_backup");
const {interleaveSites}=require("../src/observation_outage");
const {clusterRequests}=require("../src/observation_demand");
const {study}=require("../src/observation_replay");
const base=interleaveSites(study());
const cases=require("../fixtures/observation_backup.json");
assert.equal(new Set(cases.map(c=>[c.site,c.start,c.intake,c.period].join("/"))).size,48);
let checked=0,remote=0;
for(const c of cases){
 const rows=clusterRequests(base,c.site,c.start);
 assert.equal(new Set(c.records.map(r=>[r.expanded,r.delay,r.mask].join("/"))).size,112);
 for(const r of c.records){
   const {expanded,delay,mask}=r;
   const p=replay(rows,{...c,policy:"local"},expanded,mask,delay);
   const activation=71+delay;
   const online=(site,t)=>site>20||t<71||t>=191||Boolean((mask&2)&&t>=activation)||(c.period===5&&(t-70)%5===0);
   const used=new Set(),uploads=new Map();
   let late=0,worst=0,loans=0,waiting=0;
   for(let i=0;i<rows.length;i++){
     const t=p.processed[i],site=p.processors[i],origin=rows[i].site,sent=p.arrivals[i];
     assert.ok(i+1<=p.admitted[i]&&p.admitted[i]<=t&&t<=sent);
     if(site<=20&&t>=71&&t<111)assert.ok((mask&1)&&t>=activation);
     if(!expanded)assert.equal(site<=20,t%2===1);
     const key=t*10+site;
     assert.ok(!used.has(key));used.add(key);
     assert.ok(online(site,sent));
     const uploadKey=sent*10+site;
     uploads.set(uploadKey,(uploads.get(uploadKey)||0)+1);
     assert.ok(uploads.get(uploadKey)<=(expanded?4:1));
     if(site!==origin){
       loans++;
       assert.ok((mask&4)&&t>=activation&&t<191&&online(site,t)&&online(origin,t));
       assert.ok([1,3].includes(Math.abs(site-origin))&&t-i-1>=3);
     }
     const wait=sent-i-1;
     late+=Number(wait>24);worst=Math.max(worst,wait);waiting+=wait;
   }
   assert.deepEqual({late,worst,waiting,remote:loans},{late:r.late,worst:r.worst,waiting:r.waiting,remote:r.remote});
   checked++;remote+=loans;
 }
}
assert.throws(()=>replay(base,{policy:"local"},false,9,0));
assert.throws(()=>replay(base,{policy:"pooled"},false,1,0));
console.log({checked,remote});
