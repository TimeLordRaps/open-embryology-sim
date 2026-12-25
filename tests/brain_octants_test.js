"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
// Atlas-derived values are built locally into data/derived/ (licence not cleared); without them: SKIP.
const registry=require("../src/derived_registry"),{derivedSource}=require("../src/derived");
for(const name of ["brain_grid","chn_grid","brain_weeks","brain_centres","brain_band_data","brain_octants_data","brain_band"])
 vm.runInThisContext(name+".js" in registry?derivedSource(name+".js"):fs.readFileSync(__dirname+"/../src/"+name+".js","utf8"));
// The CHN template grid size, built locally (data/derived/chn_grid.js); not written here.
setBrainGrid(chnGrid.dims);

for(const h of [1,2,4]){
 const scores=[];
 for(let w=26+h;w+h<=38;w++)for(const code of [0,1,2,3,5,6,7,8,9])for(const model of [0,1]){
   const step=brainWeeks[w].step;
   const uniform=historicalSurfaceBand(w,h,code,model,step).squared;
   const limits=octantRadii(w,h,code,model,step);
   const parts=octantBands.records[h][w][code][model];
   const global=tissueBands.records[h][w][code][model];
   const sum=a=>a.reduce((s,n)=>s+n,0);
   assert.equal(sum(parts.map(sum)),sum(global));
   global.forEach((n,i)=>assert.equal(sum(parts.map(a=>a[i]||0)),n));
   assert.ok(limits,[h,w,code,model].join("/"));
   const total=sum(global);
   const evaluate=r=>{
     const hits=sum(parts.map((a,i)=>sum(a.slice(0,r[i]+1))));
     const radius=sum(parts.map((a,i)=>Math.sqrt(r[i])*step*sum(a)));
     return [hits/total,radius/total];
   };
   scores.push([...evaluate(Array(8).fill(uniform)),...evaluate(limits)]);
 }
 console.log(h,scores.length,"mean coverage and radius in millimetres, uniform then regional",
    scores[0].map((_,i)=>sumColumn(i)));
 function sumColumn(i){return scores.reduce((s,row)=>s+row[i],0)/scores.length}
}
