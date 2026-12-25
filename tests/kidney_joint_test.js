"use strict";
const assert=require("node:assert/strict");
const {forkPlan}=require("../src/kidney_forks");
const {kidneyTree,regionalDepths}=require("../src/kidney_tree");
const fs=require("node:fs"),vm=require("node:vm");
const [rows,baseline,joint,flexible]=vm.runInNewContext(["data","balanced","joint","flexible"].map(
 k=>fs.readFileSync("src/kidney_"+k+".js","utf8")).join("\n")+"[kidneyRows,kidneyBalanced,kidneyJoint,kidneyFlexible]");
function summary(plan){
 const all=plan.flat();
 return [plan.map(l=>l.length),Math.max(...all),all.reduce((a,b)=>a+b)];
}
for(const v of [0,1]){
 let before=0,after=0,relaxed=0;
 for(const r of rows.filter(r=>r.stage>=19)){
   const pair=p=>[kidneyTree(Math.round(r.tips),v,r.priorDepth,p[r.stage-1]),
                  kidneyTree(Math.round(r.observedTips),v,r.observedDepth,p[r.stage])];
   const old=pair(baseline),trees=pair(joint),free=pair(flexible);
   for(const i of [0,1]){
     const k=r.stage-1+i;
     const [sizes,...depths]=summary(flexible[k]);
     assert.deepEqual(depths,summary(baseline[k]).slice(1));
     assert.equal(Math.max(...sizes)-Math.min(...sizes),[2,2,3,7,42,46][k-18]);
     assert.equal(flexible[k].flat().length,baseline[k].flat().length);
     assert.deepEqual(regionalDepths(free[i]).pairs[0].medians,regionalDepths(old[i]).pairs[0].medians);
     assert.deepEqual(summary(joint[k]),summary(baseline[k]));
     assert.deepEqual(regionalDepths(trees[i]).pairs[0].medians,regionalDepths(old[i]).pairs[0].medians);
   }
   const a=forkPlan(...old,true).remove.length,b=forkPlan(...trees,true).remove.length;
   const c=forkPlan(...free,true).remove.length;
   relaxed+=c;
   console.log(v,r.stage,a,b,c);
   before+=a;after+=b;
 }
 assert.equal(before,32);
 assert.equal(after,15);
 assert.equal(relaxed,9);
}
const sweep=vm.runInNewContext(fs.readFileSync("src/kidney_sweep.js","utf8")+";kidneySweep");
const row=rows.find(r=>r.stage===22);
for(const v of [0,1]){
 const earlier=kidneyTree(74,v,row.priorDepth,flexible[21]);
 for(const m of [5,5.5,6,6.5,7]){
   const later=kidneyTree(125,v,row.observedDepth,sweep[m]);
   const depths=later.filter(s=>s.n===1).map(s=>s.depth);
   assert.deepEqual([depths.length,Math.max(...depths),depths.reduce((a,b)=>a+b,0)],[125,10,938]);
   assert.deepEqual(regionalDepths(later).pairs[0].medians,[8,m]);
   assert.equal(forkPlan(earlier,later,true).remove.length,m<6?9:0);
 }
}
