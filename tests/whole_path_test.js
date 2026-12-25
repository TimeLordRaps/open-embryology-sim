"use strict";
const assert=require("node:assert/strict");
const {wholePath}=require("../src/whole_path");
const {scenarios,interval}=require("../src/velocity");
const history=[{week:12,observed:null},{week:18,observed:149}];
const metric="Head Circumference";
const run=(rho=0,spread=0,h=history,step=4)=>wholePath(metric,h,step,73,rho,spread);
assert.equal(run(0,0,history.slice(0,1)),null);
assert.equal(run(0,0,[{week:37,observed:324}]),null);
assert.equal(run(0,0,[{week:36,observed:317}]).padding,0);
for(const rho of [-1,-.6,0,.6,1])for(const spread of [0,5])for(const step of [4,5,6]){
 const r=run(rho,spread,history,step);
 assert.ok(r.fit.insideJointBand>=1600);
 assert.notEqual(r.seed,r.checkSeed);
 const sorted=[];
 scenarios(metric,history,step,r.checkSeed,rho,spread,(w,a)=>sorted.push(a));
 const exits=r.rows.map(()=>0);
 let joint=0;
 for(const path of r.checkPaths){
   let inside=true,first=true;
   path.forEach((v,j)=>{
     const row=r.rows[j];
     if(first&&(v<row.low||v>row.high)){exits[j]++;first=false;}
     if(v<row.lower||v>row.upper)inside=false;
   });
   joint+=Number(inside);
 }
 assert.deepEqual(exits,r.check.firstWeeklyExitCounts);
 assert.equal(2000-exits.reduce((a,b)=>a+b),r.check.insideEveryWeeklyRange);
 assert.equal(joint,r.check.insideJointBand);
 assert.ok(joint>=r.check.insideEveryWeeklyRange);
 sorted.forEach((a,j)=>assert.deepEqual(r.checkPaths.map(p=>p[j]).sort((a,b)=>a-b),a));
 if(!spread&&Math.abs(rho)===1){
   // Every standardized increment must retain or reverse the preceding draw.
   for(const p of r.checkPaths){
     let prev=149,z;
     p.forEach((v,j)=>{
       const ref=interval(metric,18+j*step,18+(j+1)*step);
       const next=((v-prev)/step-ref.mean)/ref.spread;
       if(j)assert.ok(Math.abs(next-rho*z)<1e-10);
       prev=v;z=next;
     });
   }
 }
}
const base=run(),missing=run(0,0,[...history,{week:24,observed:null}]);
assert.deepEqual(missing.checkPaths,base.checkPaths.map(p=>p.slice(1)));
assert.deepEqual(base,run());
console.log(base.check,base.padding);
