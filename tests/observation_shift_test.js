"use strict";
const assert=require("node:assert/strict");
const {study,modes}=require("../src/observation_replay");
const {population,score}=require("../src/observation_coverage");
const {outcomes,target,summarize}=require("../src/observation_shift");
const text=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_shift.html"),"utf8");
const {rows,seeds}=JSON.parse(text.split("const data=")[1].split(/;\r?\n/)[0]);
const cases=study();
assert.equal(rows.length,1055);
for(const [k,seed] of seeds.entries()){
 const samples=population(cases,seed);
 for(const p of [-1,-.65,0,.5,.9,1]){
   const paths=outcomes(samples,seed,p);
   samples.forEach((s,i)=>{
     const row=rows[k*cases.length+i];
     const expected=paths[i][2][0]+s.settings.anchor.sizes[0]-samples[0].settings.anchor.sizes[0];
     assert.ok(Math.abs(target(row,p,1,0)-expected)<1e-10);
     if(p===.5)assert.ok(Math.abs(s.target-expected)<1e-10);
     assert.equal(target(row,p,0,7),row.base+7);
   });
 }
}
assert.throws(()=>target(rows[0],1.01,1,0));
for(const mode of modes){
 for(const args of [[.5,1,0],[-.5,1,0],[.5,1.5,0],[.5,1,10]]){
   const r=summarize(rows,mode,"all",...args);
   const check=score(rows.map(x=>[target(x,...args),x[mode].forecast]));
   assert.equal(check.coverage,r.coverage);
   assert.equal(check.absoluteError,r.error);
   assert.equal(r.missing,0);
   for(const key of ["n","below","above"])
     assert.equal(r[key],summarize(rows,mode,"both",...args)[key]+summarize(rows,mode,"later",...args)[key]);
   console.log(mode,args,r.coverage.toFixed(4),r.error.toFixed(2));
 }
}

const {transfer,learnResiduals}=require("../src/observation_shift");
assert.deepEqual(learnResiduals([-2,-1,0,1,2]),{correction:0,radius:2});
assert.throws(()=>learnResiduals([1,2,3,4,NaN]));
const pair=rows.slice(0,422);
const trial=(data,regime)=>transfer(data,211,"same","all",[.5,1,10],211,regime);
const a=trial(pair,"continued"),b=trial(pair,"ended");
assert.deepEqual(a.models,b.models);
const perturbed=trial(pair.map((row,i)=>i<211?row:{...row,base:row.base+100}),"continued");
assert.deepEqual(a.models,perturbed.models);
assert.notEqual(a.original.absoluteError,perturbed.original.absoluteError);
assert.throws(()=>trial(rows.slice(0,421),"continued"));
for(const regime of ["continued","ended","started"]){
 const r=trial(rows,regime);
 assert.equal(r.original.n,844);
 assert.equal(r.missing,0);
 assert.ok(Math.abs(r.original.width-r.translated.width)<1e-10);
 assert.equal(r.translated.absoluteError,r.refitted.absoluteError);
 console.log(regime,...[r.original,r.translated,r.refitted].map(v=>[v.coverage,v.absoluteError,v.intervalScore].map(x=>x.toFixed(4))));
}

const {selectForecast,alternatives}=require("../src/observation_shift");
const options=alternatives({low:-1,high:1,mean:0},{correction:10,radius:2});
assert.equal(selectForecast(Array(4).fill([10,options])).choice,"original");
assert.equal(selectForecast(Array(5).fill([10,options])).choice,"translated");
assert.equal(selectForecast(Array(5).fill([12,options])).choice,"refitted");
assert.equal(selectForecast(Array(5).fill([0,options])).choice,"original");
assert.equal(selectForecast([10,10,10,0,0].map(x=>[x,options])).choice,"original");
const replay=(data,regime,n)=>transfer(data,211,"same","all",[.5,1,10],211,regime,n);
assert.throws(()=>replay(pair,"continued",211));
const earlier=replay(pair,"continued",25);
const delayed=replay(pair.map((x,i)=>i<236?x:{...x,base:x.base+100}),"continued",25);
assert.deepEqual(earlier.models,delayed.models);
assert.notEqual(earlier.selected.absoluteError,delayed.selected.absoluteError);
const reviewChanged=replay(pair.map((x,i)=>i>=211&&i<236?{...x,base:x.base+100}:x),"continued",25);
for(const key of ["original","translated","refitted"])assert.deepEqual(earlier[key],reviewChanged[key]);
for(const regime of ["continued","ended","started"]){
 const control=replay(rows,regime,0);
 assert.deepEqual(control.selected,control.original);
 for(const n of [10,25,50]){
   const r=replay(rows,regime,n);
   assert.equal(r.selected.n,4*(211-n));
   console.log(regime,n,r.models.map(x=>x.selection.choice).join("/"),...[r.original,r.translated,r.selected].map(x=>x.intervalScore.toFixed(2)));
 }
}
for(const scenario of [[.5,1,0],[.5,1.5,0],[-.5,1,0]]){
 let changed=0,worse=0;
 for(const mode of modes){
   const r=transfer(rows,211,mode,"all",scenario,211,"continued",25);
   changed+=r.models.filter(x=>x.selection.choice!=="original").length;
   worse+=Number(r.selected.intervalScore>r.original.intervalScore);
   assert.equal(r.selected.n,744);
   assert.equal(r.selected.missing,0);
 }
 console.log(scenario,{changed,worse});
}
