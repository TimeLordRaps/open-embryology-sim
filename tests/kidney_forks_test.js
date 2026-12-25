"use strict";
const assert=require("node:assert/strict");
const {forkPlan}=require("../src/kidney_forks");
const {kidneyTree}=require("../src/kidney_tree");
const fs=require("node:fs"),vm=require("node:vm");
function shapes(n){
 if(!n)return [null];
 const trees=[];
 for(let i=0;i<n;i++)for(const l of shapes(i))for(const r of shapes(n-1-i))trees.push([l,r]);
 return trees;
}
function flatten(tree){
 const a=[];
 function visit(t,parent){
   const index=a.push({parent})-1;
   if(t)t.forEach(c=>visit(c,index));
 }
 visit(tree,-1);
 return a;
}
// Enumerate all orientation choices in the later tree independently.
function paths(tree,prefix="",out=[]){
 if(tree){out.push(prefix);tree.forEach((c,i)=>paths(c,prefix+i,out));}
 return out;
}
function orientations(tree){
 if(!tree)return [null];
 const list=[];
 for(const x of orientations(tree[0]))for(const y of orientations(tree[1]))list.push([x,y],[y,x]);
 return list;
}
const small=[0,1,2,3,4].flatMap(shapes);
for(const s of small)for(const t of small){
 const left=new Set(paths(s));
 const optimum=Math.max(...orientations(t).map(o=>paths(o).filter(p=>left.has(p)).length));
 assert.equal(forkPlan(flatten(s),flatten(t)).kept,optimum);
}
const [rows,regional,balanced]=vm.runInNewContext(["data","plans","balanced"].map(
 k=>fs.readFileSync("src/kidney_"+k+".js","utf8")).join("\n")+"[kidneyRows,kidneyPlans,kidneyBalanced]");
let total=0;
for(const [i,r] of rows.entries())for(const [j,plans] of [{},regional,balanced].entries())
 for(const v of [0,1])for(const ordered of [false,true]){
   const a=kidneyTree(Math.round(r.tips),v,r.priorDepth,plans[r.stage-1]);
   const b=kidneyTree(Math.round(r.observedTips),v,r.observedDepth,plans[r.stage]);
   const plan=forkPlan(a,b,ordered);
   if(!ordered)assert.equal(plan.remove.length,[[0,0,0,0,0,0],[0,0,0,0,12,11],[0,0,0,0,13,14]][j][i]);
   let last=plan.before;
   for(let step=0;step<=plan.remove.length+plan.add.length;step++){
     const current=plan.frame(step);
     if(step){
       const bigger=current.size>last.size?current:last,smaller=bigger===current?last:current;
       assert.equal(bigger.size,smaller.size+1);
       for(const p of smaller)assert.ok(bigger.has(p));
     }
     for(const p of current)assert.ok(!p||current.has(p.slice(0,-1)));
     last=current;
     total++;
   }
   assert.deepEqual(last,plan.after);
   assert.equal(last.size+1,Math.round(r.observedTips));
   assert.throws(()=>plan.frame(-1));
 }
assert.throws(()=>forkPlan([{parent:-1},{parent:0}],[{parent:-1}]));
console.log("PASS",small.length**2,"exhaustive pairs and",total,"frames");
