const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {scanReading}=require("../src/growth");
const {surgePlan}=require("../src/surge");
const {surgeProjection}=require("../src/surge_projection");
const required=access("Harbor",24).map(s=>s.name);
const input={cases:Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required})),
 lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
const out=surgePlan(input,access);
const choice={number:100,name:"Aster",visit:3,metric:"Head Circumference",hour:24};
const {firstPlan}=require("../src/continuity");
const {reportDelayStudy}=require("../src/surge_projection");
const priorPlans=Array.from({length:3},()=>({...firstPlan}));
function compare(weeks,shared,hour=50){
 const config={...choice,name:"Clover",priorPlans,hour};
 const replay=surgeProjection(input,out,config);
 const original=structuredClone(replay);
 const study=reportDelayStudy(replay,6,weeks,shared);
 assert.deepEqual(replay,original);
 const patterns=shared?[[],[18,24]]:[[],[18],[24],[18,24]];
 assert.deepEqual(study.eligible,[18,24]);
 assert.equal(study.total,7*patterns.length);
 assert.equal(study.groups.reduce((n,g)=>n+g.count,0),study.total);
 const direct=[];
 for(const held of patterns){
   // At 16 weeks both held reports would still be pending. Withholding
   // access gives the same observable history for the forecast.
   const plans=[12,18,24].map(w=>!held.includes(w)?firstPlan:
     weeks===16?{...firstPlan,budget:0}:{...firstPlan,hold:weeks});
   const queue=structuredClone(out);
   for(let delay=0;delay<=6;delay++){
     const rows=study.groups.filter(g=>g.from<=delay&&delay<=g.to&&g.held.join()===held.join());
     assert.equal(rows.length,1);
     const r=surgeProjection(input,queue,{...config,priorPlans:plans});
     direct.push(r);
     assert.deepEqual(rows[0].visible,r.earlier.filter(v=>v.observed!==null).map(v=>v.week));
     for(const key of ["baseline","selected"]){
       const {scanStatus,anchor,forecast}=r[key].snapshot;
       assert.deepEqual(rows[0][key],{status:scanStatus,anchor,forecast});
       queue[key].encounters.find(e=>e.caseNumber===100).items.find(j=>j.name==="Ultrasound").finish++;
     }
   }
 }
 for(const key of ["baseline","selected"]){
   const snaps=direct.map(d=>d[key].snapshot);
   assert.equal(study[key].withoutAnchor,snaps.filter(s=>s.anchor===null).length);
   assert.equal(study[key].available,snaps.filter(s=>s.scanStatus==="Available").length);
   for(const f of study[key].forecasts){
     const rows=snaps.flatMap(s=>s.forecast.filter(v=>v.week===f.week));
     assert.equal(f.count,rows.length);
     if(rows.length!==direct.length)assert.equal(f.mean,null);
     else assert.ok(Math.abs(f.mean-rows.reduce((n,v)=>n+v.center,0)/rows.length)<1e-9);
   }
 }
 return study;
}
for(const shared of [true,false]){
 compare(8,shared);
 compare(12,shared,105);
 const d=compare(16,shared);
 assert.equal(d.selected.withoutAnchor,3);
 assert.equal(d.baseline.withoutAnchor,7);
 assert.equal(d.selected.available,shared?8:16);
 console.log({shared,total:d.total,noScan:d.selected.withoutAnchor});
}
const sparse=surgeProjection(input,out,{...choice,priorPlans:priorPlans.map(p=>({...p,budget:0}))});
for(const shared of [true,false])assert.equal(reportDelayStudy(sparse,168,16,shared).total,169);
for(const invalid of [-1,17,1.5,null,NaN])assert.throws(()=>reportDelayStudy(sparse,1,invalid),RangeError);
assert.throws(()=>reportDelayStudy(sparse,1,3,"false"),RangeError);
console.log("Paired prior holds and forecast coverage passed");
const {scanWorkload}=require("../src/surge_projection");
for(const shared of [false,true]){
 const replay=surgeProjection(input,out,{...choice,name:"Clover",priorPlans,hour:50});
 const study=reportDelayStudy(replay,6,16,shared);
 const w=scanWorkload(replay,study);
 for(const route of ["baseline","selected"]){
   const rows=w.rows.filter(r=>r.route===route);
   assert.equal(rows.length,4);
   const last=rows.at(-1);
   assert.equal((last.anchors.none??0)*study.total,study[route].withoutAnchor*w.total);
   for(const r of rows){
     assert.equal(r.pending.reduce((a,b)=>a+b),w.total);
     assert.equal(Object.values(r.anchors).reduce((a,b)=>a+b),w.total);
   }
 }
 console.log({shared,eligible:w.eligible,total:w.total,peaks:w.peaks});
}
{
 const earlier=[{week:10,release:10*168+1,observed:20},{week:12,release:12*168+2,observed:null}];
 const plan={release:1,snapshot:{week:14,history:[{observed:30}]}};
 const replay={choice:{hour:1},earlier,baseline:plan,selected:plan};
 const study={maxHours:1,priorWeeks:4,shared:false};
 const w=scanWorkload(replay,study);
 assert.deepEqual(w.rows[0].anchors,{10:4,none:4});
 assert.deepEqual(w.rows[1].pending,[0,4,4]);
 assert.deepEqual(w.rows[2].anchors,{10:4,14:4});
 assert.deepEqual(w.rows[2].pending,[2,4,2,0]);
 assert.deepEqual(w.peaks.selected,[0,3,5,0]);
 earlier[1].observed=25;
 assert.deepEqual(scanWorkload(replay,study).rows.slice(0,2),w.rows.slice(0,2));
 assert.deepEqual(scanWorkload(replay,study).rows[2].anchors,{10:2,12:2,14:4});
}
