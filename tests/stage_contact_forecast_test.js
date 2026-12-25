"use strict";
const assert=require("node:assert/strict");
const {contactShares,contactPrediction,contactScore}=require("../src/stage_contact_forecast");
const entries={7:{name:"A"},2:{name:"B"},9:{name:"C"}};
const faces={7:{2:[1,0,0],256:[5,0,0]},2:{7:[1,0,0],0:[0,5,0]},9:{256:[2,2,2]}};
const first=contactShares(entries,faces);
assert.equal(first[0].share,1/6);
assert.equal(first[1].share,0);
assert.equal(first.length,3);
const second=first.map((r,i)=>({...r,share:[0,.75,.25][i]}));
const frozen=contactPrediction(first,second);
assert.deepEqual(frozen.map(r=>r.trend),[0,1,.5]);
const snapshot=JSON.stringify(frozen);
const score=contactScore(frozen,first);
assert.equal(score.gains,1);
assert.equal(score.losses,2);
assert.equal(score.retained,0);
assert.ok(score.persistence<score.trend);
contactScore(frozen,second);
assert.equal(JSON.stringify(frozen),snapshot);
assert.throws(()=>contactShares(entries,{...faces,9:{}}));
assert.throws(()=>contactShares(entries,{...faces,2:{7:[0,1,0]}}));
assert.throws(()=>contactPrediction(first,second.slice().reverse()));
assert.throws(()=>contactScore(frozen,[]));
console.log("PASS contact fractions, trend bounds, separate scoring, missing and asymmetric grids");
const {contactMargins}=require("../src/stage_contact_forecast");
const weighted=contactShares(entries,faces,[2,1,1]);
assert.equal(weighted[0].shared,1);
assert.equal(weighted[0].share,1/8.5);
assert.deepEqual(weighted,contactShares(entries,faces,[4,2,2]));
for(const pitch of [[1,2],[0,1,2],[1,NaN,1],[1,Infinity,1],[-1,1,1]])
 assert.throws(()=>contactShares(entries,faces,pitch));
const gaps=contactMargins(score);
assert.deepEqual(gaps.omitted.map(([n])=>n),["A","B","C"]);
for(const [name,value] of gaps.omitted){
 const r=score.rows.find(x=>x.a!==name&&x.b!==name);
 assert.equal(value,100*(r.error-r.baseError));
}
assert.throws(()=>contactMargins({rows:score.rows.slice(0,1)}));
console.log("PASS anisotropic area, scale invariance, invalid spacing and candidate omissions");
const {stageFaces}=require("../src/stage_faces");
const {replacementReader,replacementMargins}=require("../src/stage_contact_forecast");
{
 const entries={1:{name:"Z"},3:{name:"A"},9:{name:"M"}};
 const pitch=[2,5,11],dims=[6,4,8],grid={entries,dims};
 const build=planes=>{
   const counter=stageFaces([6,4,planes.length],entries);
   planes.forEach((plane,z)=>counter.visit(plane,z));
   return {faces:counter.result(),samples:counter.samples,replacement:counter.replacement};
 };
 const cases=[1,5,8].map(seed=>Array.from({length:8},(_,z)=>Uint8Array.from({length:24},
   (_,i)=>[1,0,1,9,3,0,255,3,9,1,3][(seed*i+z*z+3*i*z+i*i)%11])));
 const outputs=cases.map(build),readers=outputs.map(o=>replacementReader(grid,o,pitch));
 const margins=replacementMargins(cases.map(()=>grid),outputs,cases.map(()=>pitch));
 for(let s=0;s<3;s++){
   const gaps=[];
   for(let z=1;z<7;z++)for(const side of [-1,1]){
     const rebuilt=cases[s].slice();rebuilt[z]=rebuilt[z+side].slice();
     const grids=outputs.slice();grids[s]=build(rebuilt);
     const rows=grids.map(o=>contactShares(entries,o.faces,pitch));
     const observed=readers[s](z,side);
     rows[s].forEach(({a,b,share},j)=>{
       assert.equal(a,observed[j].a);assert.equal(b,observed[j].b);
       assert.ok(Math.abs(share-observed[j].share)<1e-13);
     });
     const score=contactScore(contactPrediction(rows[0],rows[1]),rows[2]);
     gaps.push(100*(score.trend-score.persistence));
   }
   assert.equal(margins[s].n,gaps.length);
   assert.ok(Math.abs(margins[s].min.gap-Math.min(...gaps))<1e-12);
   assert.ok(Math.abs(margins[s].max.gap-Math.max(...gaps))<1e-12);
 }
 const flat=n=>new Uint8Array(24).fill(n);
 const tiny={entries,dims:[6,4,4]};
 const bridge=replacementReader(tiny,build([flat(1),flat(0),flat(3),flat(9)]),pitch);
 assert.ok(bridge(1,-1).find(r=>r.a==="A"&&r.b==="Z").share>0);
 assert.equal(bridge(2,1),null);
 assert.throws(()=>bridge(0,1));
 assert.throws(()=>bridge(1,0));
}
console.log("PASS 36 rebuilt forecast comparisons, new contact, vanished candidate and fixed end caps");
