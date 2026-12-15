"use strict";
const assert=require("node:assert/strict");
const {arrivals,match}=require("../src/allocation_irregular");
function brute(opts,cap){
 if(!opts.length)return 0;
 const [first,...rest]=opts;
 return Math.max(brute(rest,cap),...first.filter(d=>cap[d]).map(d=>1+brute(rest,cap.map((n,i)=>n-Number(i===d)))));
}
for(let mask=0;mask<512;mask++)for(const cap of [[1,1,1],[2,0,1]]){
 const options=[0,1,2].map(i=>[0,1,2].filter(j=>mask&(1<<(i*3+j))));
 const slots=match(options,cap,true);
 assert.equal(slots.flat().length,brute(options,cap));
 assert.equal(new Set(slots.flat()).size,slots.flat().length);
 slots.forEach((ids,d)=>assert.ok(ids.length<=cap[d]&&ids.every(i=>options[i].includes(d))));
}
const sites=require("../fixtures/allocation_irregular.json");
const prior=require("../fixtures/allocation_staggered.json").filter(x=>!x.stagger);
assert.equal(sites.length,4);
let replay=0;
for(const {id,rows,counts} of sites){
 assert.equal(rows.length,1296);
 for(const kind in counts){
   assert.deepEqual(counts[kind],arrivals(id,kind));
   counts[kind].forEach(c=>assert.equal(c.reduce((a,b)=>a+b,0),120));
 }
 for(const r of rows){
   const {kind,cap,mode,every,policy,direction,reserve}=r;
   const load=Array(120).fill(0);
   r.days.forEach((days,i)=>{
     assert.equal(new Set(days.map(d=>Math.floor((d-1)/every))).size,days.length);
     days.forEach(d=>{assert.ok(counts[kind][i][d-1]>0);load[d-1]++;});
   });
   assert.deepEqual(load,r.load);
   load.forEach((n,i)=>assert.ok(n+Number(reserve&&[0,2,4].includes(i%7))<=cap));
   if(policy==="match")for(let start=0;start<120;start+=every){
     // Independent alternating-path search from all unmatched requests.
     const owners=Array.from({length:every},(_,j)=>r.days.flatMap((days,i)=>days.includes(start+j+1)?[i]:[]));
     const reachable=new Set(r.days.flatMap((days,i)=>days.some(d=>d>start&&d<=start+every)?[]:[i]));
     for(const i of reachable)for(let j=0;j<every;j++){
       if(!counts[kind][i][start+j])continue;
       const free=cap-Number(reserve&&[0,2,4].includes((start+j)%7))-owners[j].length;
       assert.equal(free,0);
       for(const owner of owners[j])reachable.add(owner);
     }
   }
   if(kind==="steady"&&policy!=="match"){
     const x=prior.find(p=>p.id===id&&p.cap===cap&&p.mode===mode&&p.every===every&&p.direction===direction&&p.reserve===reserve&&p.flex===(policy==="flex"));
     assert.deepEqual(r.days,x.results.map(c=>c.days));
     assert.equal(r.moved,x.moved);
     replay++;
   }
 }
}
console.log("1024 exhaustive small cases, 5184 calendars,",replay,"prior plans");
for(const kind of ["steady","independent","cluster"])for(const policy of ["fixed","flex","match"]){
 const rows=sites.flatMap(s=>s.rows).filter(r=>r.kind===kind&&r.cap===2&&r.every===10&&r.direction==="fall"&&r.mode==="responsive"&&r.reserve&&r.policy===policy);
 console.log(kind,policy,rows.reduce((s,r)=>s+r.days.flat().length,0)/4);
}
