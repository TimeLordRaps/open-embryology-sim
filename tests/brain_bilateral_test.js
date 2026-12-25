"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
// Atlas-derived values are built locally into data/derived/ (licence not cleared); without them: SKIP.
const registry=require("../src/derived_registry"),{derivedSource}=require("../src/derived");
for(const name of ["brain_grid","chn_grid","brain_weeks","brain_centres","brain_trend","brain_band_data","brain_bilateral_data","brain_band"])
 vm.runInThisContext(name+".js" in registry?derivedSource(name+".js"):fs.readFileSync(__dirname+"/../src/"+name+".js","utf8"));
// The CHN template grid size, built locally (data/derived/chn_grid.js); not written here.
setBrainGrid(chnGrid.dims);
const sum=a=>a.reduce((s,v)=>s+v,0);
for(const h of [1,2,4]){
 const results=[];
 for(let w=26+h;w+h<=38;w++)for(const m of [0,1]){
   const step=brainWeeks[w].step;
   const base=historicalSurfaceBand(w,h,5,m,step).squared;
   const test=bilateralBands.records[h][w][m];
   const compare=[[base,base]];
   for(const share of [false,true]){
     const {limits,pair}=bilateralRadii(w,h,m,step,share);
     assert.deepEqual(pair,test.pair);
     compare.push(limits);
     for(const side of [0,1]){
       const counts=[];
       for(let i=26;i+h<=w;i++){
         const parts=bilateralBands.records[h][i][m].parts;
         for(const k of [0,1])parts[k].forEach((n,j)=>{
           counts[j]=(counts[j]||0)+n*((k===side?2*(w-h-25):0)+Number(share));
         });
       }
       let q=0;
       while(sum(counts.slice(0,q+1))*10<9*sum(counts))q++;
       assert.equal(q,limits[side]);
     }
   }
   const total=sum(test.parts.map(sum));
   results.push(compare.map(r=>[sum(test.parts.map((p,i)=>sum(p.slice(0,r[i]+1))))/total,
      sum(test.parts.map((p,i)=>sum(p)*Math.sqrt(r[i])*step))/total]));
   if(h===4&&w===30)console.log("sample",m,compare);
 }
 console.log(h,results.length,[0,1,2].map(i=>[0,1].map(j=>sum(results.map(r=>r[i][j]))/results.length)));
}
