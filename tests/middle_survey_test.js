"use strict";
const assert=require("node:assert/strict");
const {middleSpread,middleSpreadRange,middleCoverage}=require("../src/middle_survey");
const dims=[13,9,7],pitch=[2,3,5];
const packed=[];
for(let z=1;z<7;z++)for(let y=1;y<9;y++)for(let x=1;x<13;x++)
 for(let k=0;k<3;k++)packed.push(3*(x+13*(y+9*z))+k);
// Independent exhaustive pair distances, including three normals at one grid cell.
for(const n of [1,2,3,8,9,20,packed.length]){
 const locations=packed.slice(0,n);
 const points=locations.map(a=>{
   const p=Math.floor(a/3),c=[p%13,Math.floor(p/13)%9,Math.floor(p/117)];
   c[a%3]-=.5;
   return c.map((v,i)=>v*pitch[i]);
 });
 const r=middleSpread(locations,dims,pitch);
 const chosen=[];
 function distances(){
   return points.map(p=>Math.min(...chosen.map(q=>Math.sqrt(p.reduce((s,v,i)=>s+(v-q[i])**2,0)))));
 }
 assert.equal(r.sites.length,Math.min(9,n));
 for(const s of r.sites){
   const dist=distances();
   assert.equal(s.face,1+dist.indexOf(Math.max(...dist)));
   assert.deepEqual(s.midpoint.map((v,i)=>v*pitch[i]),points[s.face-1]);
   chosen.push(points[s.face-1]);
 }
 assert.equal(r.coverRadiusMicrometres,Math.max(...distances()));
}
function row(low,high,label=2){
 return {status:high-low>.001?"UNRESOLVED":"WITHIN_TARGET",
   history:[{intervals:[{label,low,high},{label:1,low:0,high:1}]}]};
}
assert.deepEqual(middleSpreadRange([row(0,1)],1),{label:2,low:0,high:0,unresolved:1});
assert.deepEqual(middleSpreadRange([row(0,1),row(.5,.5)],1),{label:2,low:0,high:.5,unresolved:1});
assert.deepEqual(middleSpreadRange([row(0,.25),row(.75,1)],1),{label:2,low:.5,high:1,unresolved:2});
assert.throws(()=>middleSpreadRange([row(.1,.2),row(.3,.4,3)],1));
assert.throws(()=>middleSpread([5,5],dims,pitch));
// Compare every prefix to direct distances in physical coordinates.
const dense=middleSpread(packed,dims,pitch,18);
assert.deepEqual(dense.sites.slice(0,9),middleSpread(packed,dims,pitch).sites);
for(const scales of [[27,45,100],[30,60,90],[60,60,60]]){
 const stages=middleCoverage(packed,dims,dense.sites,scales);
 assert.deepEqual(stages.map(t=>t.samples),[3,9,18]);
 for(const stage of stages){
   let near=0,total=0,max=0;
   for(const address of packed){
     const p=Math.floor(address/3),axis=address%3;
     const point=[p%13,Math.floor(p/13)%9,Math.floor(p/117)];
     point[axis]-=.5;
     const area=scales.reduce((a,v,j)=>j===axis?a:a*v,1);
     const distance=Math.min(...dense.sites.slice(0,stage.samples).map(site=>
       Math.hypot(...point.map((v,i)=>(v-site.midpoint[i])*scales[i]))));
     max=Math.max(distance,max);
     total+=area;
     if(distance<=250)near+=area;
   }
   assert.equal(stage.totalSquareMicrometres,total);
   assert.equal(stage.within250SquareMicrometres,near);
   assert.equal(stage.areaFractionWithin250,near/total);
   assert(Math.abs(stage.coverRadiusMicrometres-max)<1e-9);
 }
}
const cut=middleCoverage([0,3,6],[3,1,1],[{midpoint:[-.5,0,0]}],[250,1,1]);
assert.equal(cut[0].areaFractionWithin250,2/3);
assert.equal(middleCoverage([3],[2,1,1],[{midpoint:[.5,0,0]}],pitch)[0].areaFractionWithin250,1);
assert.throws(()=>middleCoverage([],dims,dense.sites,pitch));
console.log("PASS spatial selection, coverage radius, interval extremes and invalid samples");
const {middleAdaptiveSurvey}=require("../src/middle_survey");
const scenarios={centres:[100,100,100],edges:[80,300,98],table:[120,95,200]};
const gap=middleAdaptiveSurvey([3,3+3*13],dims,scenarios,1);
assert.equal(gap.stop,"SAMPLE_LIMIT");
assert.equal(gap.coverage.centres[0].uncoveredFaces,0);
assert.equal(gap.coverage.edges[0].uncoveredFaces,1);
const full=middleAdaptiveSurvey([3,3+3*13],dims,scenarios);
assert.equal(full.stop,"GEOMETRIC_TARGET_MET");
assert.equal(full.sites.length,2);
const line=Array.from({length:129},(_,i)=>3*(1+4*i));
const limited=middleAdaptiveSurvey(line,[520,1,1],scenarios);
assert.equal(limited.stop,"SAMPLE_LIMIT");
assert.equal(limited.sites.length,128);
assert.equal(limited.coverage.edges.at(-1).uncoveredFaces,1);
assert.throws(()=>middleAdaptiveSurvey(line,dims,scenarios,129));
const check=middleAdaptiveSurvey(packed,dims,scenarios,24);
assert.deepEqual(check.sites.slice(0,18),middleSpread(packed,dims,scenarios.centres,18).sites);
assert.equal(check.sites.length,24);
const coordinates=packed.map(addr=>{
 const p=Math.floor(addr/3),v=[p%13,Math.floor(p/13)%9,Math.floor(p/117)];
 v[addr%3]-=.5;
 return v;
});
for(let i=18;i<check.sites.length;i++){
 let largest=-1,site=-1;
 for(const scale of Object.values(scenarios)){
   for(const [j,p] of coordinates.entries()){
     const nearest=Math.min(...check.sites.slice(0,i).map(({midpoint})=>
       p.reduce((sum,x,k)=>sum+((x-midpoint[k])*scale[k])**2,0)));
     if(nearest>largest){largest=nearest;site=j+1}
   }
 }
 assert.equal(check.sites[i].face,site);
}
console.log("PASS adaptive worst gap, early stop, spacing disagreement and budget exhaustion");
