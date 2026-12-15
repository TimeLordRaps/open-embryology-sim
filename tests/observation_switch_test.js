"use strict";
const assert=require("node:assert/strict");
const {selectForecast,transfer,build}=require("../src/observation_shift");
const {seeds,records,scenarios,size,holdoutStart}=require("../fixtures/observation_switch.json");
const {modes}=require("../src/observation_replay");
assert.equal(new Set(seeds.flatMap(x=>[x,x+1,x+2,x+3])).size,160);
assert.equal(size-holdoutStart,161);
assert.equal(records.length,3240);
assert.equal(new Set(records.map(r=>[r.pair,r.mode,r.name,r.weight,r.review].join("/"))).size,3240);
assert.throws(()=>selectForecast([],4));
const {rows}=build(seeds.slice(0,2));
const run=(data,review,weight,start=50)=>transfer(data,size,"same","all",[.5,1,10],size,"continued",review,weight,start);
assert.throws(()=>run(rows,25,1,24));
const reference=run(rows,10,1);
const changed=rows.map((r,i)=>i>=size+10&&i<size+50?{...r,base:1e6}:r);
assert.deepEqual(run(changed,10,1),reference);
for(const weight of [1,2,3])for(const review of [10,25,50]){
 const r=run(rows,review,weight);
 assert.deepEqual(r.original,reference.original);
 const stored=records.find(v=>v.pair===0&&v.mode==="same"&&v.name==="sustained"&&v.review===review&&v.weight===weight);
 assert.equal(stored.selected,r.selected.intervalScore);
 assert.equal(stored.choice,r.models[0].selection.choice);
}
for(const name of Object.keys(scenarios)){
 const group=records.filter(x=>x.name===name);
 for(const mode of modes)for(let i=0;i<20;i++){
   const pair=group.filter(x=>x.mode===mode&&x.pair===i);
   assert.equal(pair.length,9);
   assert.equal(new Set(pair.map(x=>x.baseline)).size,1);
   for(const r of pair)if(r.choice==="original")assert.equal(r.selected,r.baseline);
 }
 for(const review of [10,25,50]){
   const line=[];
   for(const weight of [1,2,3]){
     const cases=group.filter(x=>x.review===review&&x.weight===weight);
     assert.equal(cases.length,60);
     const switches=cases.filter(x=>x.choice!=="original").length;
     const gain=cases.reduce((t,x)=>t+x.baseline-x.selected,0)/cases.length;
     line.push([switches,gain.toFixed(3)]);
   }
   console.log(name,review,...line);
 }
}
