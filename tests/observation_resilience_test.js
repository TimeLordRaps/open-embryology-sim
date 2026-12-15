"use strict";
const assert=require("node:assert/strict");
const {stress}=require("../src/observation_resilience");
const {routeReports}=require("../src/observation_routing");
const {interleaveSites}=require("../src/observation_outage");
const {clusterRequests}=require("../src/observation_demand");
const {study}=require("../src/observation_replay");
const cases=require("../fixtures/observation_backup.json");
const {results}=require("../fixtures/observation_resilience.json");
const base=interleaveSites(study());
assert.equal(new Set(results.map(r=>[r.expanded,r.delay,r.sharing,r.failure].join("/"))).size,196);
let transfers=0,runs=0;
for(const [i,c] of cases.entries()){
 const rows=clusterRequests(base,c.site,c.start);
 for(const {expanded,delay,sharing,failure:f,outcomes} of results){
   const p=stress(rows,c,expanded,delay,sharing,f);
   const online=(site,t)=>{
     if(site>=21||t<71||t>=191||(c.period===5&&(t-70)%5===0))return true;
     if(t<71+delay||f==="combined"||f==="sharedLink"||f==="link19"&&site===19)return false;
     return !(f==="repeated"&&((t>=115&&t<=134)||(t>=155&&t<=174)));
   };
   let late=0,worst=0,waiting=0;
   for(let j=0;j<rows.length;j++){
     const t=p.processed[j],site=p.processors[j],origin=rows[j].site,sent=p.arrivals[j];
     assert.ok(t>=j+1&&sent>=t&&online(site,sent));
     if(site<=20&&t>=71&&t<=110){
       assert.ok(t>=71+delay&&f!=="combined"&&f!=="sharedProcessor"&&!(f==="processor19"&&site===19));
     }
     if(site!==origin){
       transfers++;
       assert.ok(sharing&&t>=71+delay&&t<=190&&online(site,t)&&online(origin,t)&&t-j-1>=3);
       assert.ok([1,3].includes(Math.abs(site-origin)));
     }
     const w=sent-j-1;
     late+=Number(w>24);worst=Math.max(worst,w);waiting+=w;
   }
   const old=mask=>c.records.find(x=>x.mask===mask&&x.delay===delay&&x.expanded===expanded);
   const priorLate=old(sharing?7:3).late;
   assert.deepEqual({late,worst,waiting,priorLate},outcomes[i]);
   const reference={available:3,sharedLink:1,sharedProcessor:2,combined:0}[f];
   if(reference!==undefined){
     const b=old(reference+(sharing?4:0));
     assert.deepEqual([late,worst,waiting],[b.late,b.worst,b.waiting]);
   }
   runs++;
 }
}
assert.equal(runs,9408);
assert.throws(()=>routeReports(base,[],1,0,2,"local",0,{standby:{at:1,processor:[],link:[],breaks:[[3,2]]}}));
console.log({runs,transfers});
