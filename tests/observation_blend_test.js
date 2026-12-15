"use strict";
const assert=require("node:assert/strict");
const {blendWeights,blendForecast,build,transfer}=require("../src/observation_shift");
const {records,seeds,scenarios,size}=require("../fixtures/observation_blend.json");
const control=require("../fixtures/observation_switch.json");
assert.equal(new Set([...control.seeds,...seeds].flatMap(s=>[s,s+1,s+2,s+3])).size,320);
assert.equal(records.length,3240);
assert.equal(new Set(records.map(x=>[x.mode,x.name,x.review,x.weight,x.pair].join("/"))).size,3240);
const original={original:1,translated:0,refitted:0};
assert.deepEqual(blendWeights({n:4},1),original);
const trial=gain=>({n:25,evidence:{translated:{gain,uncertainty:0},refitted:{gain:-1,uncertainty:1}}});
assert.deepEqual(blendWeights(trial(-1),1),original);
assert.ok(Math.abs(blendWeights(trial(.2),1).translated-.5)<1e-12);
assert.ok(blendWeights(trial(.2),3).translated<.5);
const base={mean:0,low:-2,high:2};
assert.deepEqual(blendForecast({original:base,translated:{mean:4,low:1,high:7},refitted:base},
 {original:.5,translated:.5,refitted:0}),{mean:2,low:-.5,high:4.5});
for(const r of records){
 const w=Object.values(r.shares);
 assert.ok(w.every(x=>x>=0&&x<=1)&&Math.abs(w.reduce((x,y)=>x+y)-1)<1e-12);
 assert.ok(Number.isFinite(r.blended)&&r.blendCovered>=0&&r.blendCovered<=161);
 if(r.shares.original===1)assert.equal(r.blended,r.baseline);
}
const {rows}=build(seeds.slice(0,2));
const run=data=>transfer(data,size,"same","all",[.5,1,10],size,"continued",25,1,50);
const a=run(rows),b=run(rows.map((r,i)=>i>=size+50?{...r,base:r.base+100}:r));
assert.deepEqual(a.models,b.models);
assert.notEqual(a.blended.intervalScore,b.blended.intervalScore);
const saved=records.find(x=>x.mode==="same"&&x.pair===0&&x.name==="sustained"&&x.review===25&&x.weight===1);
assert.equal(saved.blended,a.blended.intervalScore);
assert.deepEqual(saved.shares,a.models[0].shares);
for(const name of Object.keys(scenarios)){
 for(const review of [10,25,50]){
   const group=records.filter(x=>x.name===name&&x.review===review&&x.weight===1);
   assert.equal(group.length,60);
   console.log(name,review,...["baseline","selected","blended"].map(key=>(group.reduce((s,r)=>s+r[key],0)/60).toFixed(3)));
 }
}
