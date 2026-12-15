"use strict";
const assert=require("node:assert/strict");
const {intakeBound}=require("../src/observation_deadline");
const {routeReports}=require("../src/observation_routing");
const {records}=require("../fixtures/observation_deadline.json");
// Exhaust all admissions and local service choices, including deliberate idling.
// Each of the two origins has one guaranteed processor outside its outage.
function minimumLate(rows,intake,d){
 const n=rows.length;
 let best=n;
 function visit(t,waiting,inside,late){
   if(late>=best)return;
   if(t>n+d){best=Math.min(best,late+waiting.length);return;}
   if(t<=n)waiting=[...waiting,t];
   for(let mask=0;mask<2**waiting.length;mask++){
     const admitted=waiting.filter((_,i)=>mask&(1<<i));
     const q=inside.concat(admitted);
     if(q.length>intake)continue;
     const rest=waiting.filter((_,i)=>!(mask&(1<<i)));
     const nextLate=late+rest.filter(i=>i+d===t).length;
     const pending=rest.filter(i=>i+d>t);
     for(let used=0;used<2**q.length;used++){
       const sites=q.filter((_,i)=>used&(1<<i)).map(i=>rows[i-1].site);
       if(new Set(sites).size!==sites.length||t<=4&&sites.includes(19))continue;
       visit(t+1,pending,q.filter((_,i)=>!(used&(1<<i))),nextLate);
     }
   }
 }
 visit(1,[],[],0);
 return best;
}
let proved=0;
for(let bits=0;bits<32;bits++)for(const intake of [1,2])for(const d of [0,1,2]){
 const rows=Array.from({length:5},(_,i)=>({site:19+((bits>>i)&1)}));
 const witness=intakeBound(rows,[19],1,4,4,"local",{intake},d,5+d);
 const min=minimumLate(rows,intake,d);
 if(witness){proved++;assert.ok(witness.shortfall<=min);}
}
assert.ok(proved>0);
assert.equal(records.length,432);
for(const r of records){
 if(r.witness)for(const x of [r.base,r.guarded])assert.ok(r.witness.shortfall<=x.late);
}
const rows=[19,19,19,19,19,20,19].map(site=>({site}));
const run=guard=>routeReports(rows,[19],1,6,4,"local",0,{intake:4,reserve:1,lend:true,guard});
assert.equal(run(null).admitted[4],9);
assert.equal(run(3).admitted[4],8);
assert.throws(()=>run(-1));
const unavailable=rows.slice();
Object.defineProperty(unavailable,5,{get(){throw Error("unreleased request")}});
intakeBound(unavailable,[19],1,6,4,"local",{intake:1},1,5);
console.log("Exhaustive cases",192,"positive bounds",proved);
