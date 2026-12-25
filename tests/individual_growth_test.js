"use strict";
const assert=require("node:assert/strict");
const {individualGrowth}=require("../src/individual_growth");
const {jointUpdate}=require("../src/joint_update");
const {interval}=require("../src/velocity");
const settings={anchor:{week:18,sizes:[149,125,26]},step:4,noise:3,spread:3,persistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed:73};
const weeks=[22,26,30,34,38];
const scans=weeks.map((week,i)=>({week,sizes:[196+32*i,168+35*i,39+7*i]}));
const close=(x,y,t=1e-8)=>assert.ok(Math.abs(x-y)<t,x+" vs "+y);
const all=scans.slice(0,-1).flatMap(s=>s.sizes.map((value,metric)=>({week:s.week,value,metric})));
for(const p of [-1,-.8,0,.5,1]){
 const input={...settings,persistence:p};
 const r=individualGrowth(input,weeks,all);
 const model=jointUpdate({...input,scans:[input.anchor,...scans.slice(0,-1)],now:34});
 for(const [m,f] of model.future[0].updated.entries()){
   const actual=r.updated.at(-1).sizes[m];
   for(const k of ["mean","low","high"])close(actual[k],f[k]);
 }
}
const observed=[all[0]];
const partial=individualGrowth(settings,weeks,observed);
const h=interval(partial.metrics[0],18,22),a=interval(partial.metrics[1],18,22);
const cov=16*h.spread*a.spread*.8;
const v=9+16*h.spread**2+9;
const innovation=196-149-4*h.mean;
const abdomen=partial.updated[1].sizes[1];
close(abdomen.mean,125+4*a.mean+cov*innovation/v);
close(abdomen.high-abdomen.mean,1.2815515655446004*Math.sqrt(9+16*a.spread**2-cov*cov/v));
close(partial.updated[1].rates[1].mean,a.mean+cov*innovation/(4*v));
const isolated=individualGrowth({...settings,headAbdomen:0},weeks,observed);
close(isolated.updated.at(-1).sizes[1].mean,isolated.prior.at(-1).sizes[1].mean);
const subset=individualGrowth(settings,weeks,[all[0],all[2],all[3],all[4]]);
assert.deepEqual(subset,individualGrowth({...settings,actualPersistence:-.8,transition:{after:26,persistence:-.5}},weeks,[all[0],all[2],all[3],all[4]]));
assert.deepEqual(subset.updates[0].final,partial.updated.at(-1).sizes);
const gap=individualGrowth(settings,weeks.slice(2),[all[6]]);
const skipped=individualGrowth(settings,weeks,[all[6]]);
assert.deepEqual(gap.updated.at(-1),skipped.updated.at(-1));
const mixed=individualGrowth({...settings,readingNoise:[10,5,.5]},weeks,[all[0],all[2],all[3],all[4]]);
assert.deepEqual(partial,individualGrowth({...settings,readingNoise:[3,3,3]},weeks,observed));
const unused=individualGrowth({...settings,readingNoise:[3,10,.5]},weeks,observed);
assert.deepEqual(unused.paths,partial.paths);
assert.deepEqual(unused.updated,partial.updated);
for(const readingNoise of [null,1,[],[3,3],[3,3,3,3],[.49,2,3],[2,3,10.1],[3,,3],[NaN,3,3],[3,"3",3]])
 assert.throws(()=>individualGrowth({...settings,readingNoise},weeks,observed),RangeError);
let previousWeight=1,previousWidth=0;
for(const deviation of [.5,3,10]){
 const r=individualGrowth({...settings,readingNoise:[deviation,3,3]},weeks,observed);
 const weight=(v-9)/(v-9+deviation**2);
 const point=r.updated[1].sizes[0];
 close(r.updates[0].weight,weight);
 close(point.mean,149+4*h.mean+weight*innovation);
 close(point.high-point.mean,1.2815515655446004*Math.sqrt(weight)*deviation);
 assert.ok(weight<previousWeight && point.high-point.low>previousWidth);
 previousWeight=weight;
 previousWidth=point.high-point.low;
}
for(const biasShare of [null,-.01,.951,NaN,"0",Infinity])
 assert.throws(()=>individualGrowth({...settings,biasShare},weeks,observed),RangeError);
assert.deepEqual(partial,individualGrowth({...settings,biasShare:0},weeks,observed));
for(const biasShare of [.25,.8,.95]){
 const once=individualGrowth({...settings,biasShare},weeks,observed);
 close(once.offsets[0].mean,9*biasShare*innovation/v);
 close(once.offsets[1].mean,0);
 for(const [j,row] of once.updated.entries())for(let m=0;m<3;m++)
   for(const key of ["mean","low","high"])close(row.sizes[m][key],partial.updated[j].sizes[m][key]);
}
const repeated=individualGrowth({...settings,readingNoise:[10,5,.5],biasShare:.8},weeks,[all[0],all[2],all[3],all[4]]);
assert.notDeepEqual(repeated.updated,mixed.updated);
const extreme=individualGrowth({...settings,spread:0,headAbdomen:1,headFemur:-1,persistence:1,biasShare:.95},weeks,all);
assert.ok(extreme.paths.flat(2).every(Number.isFinite));
for(const experiment of [subset,mixed,repeated])
for(const [j,row] of experiment.updated.entries())for(let m=0;m<3;m++){
 for(const kind of j?["sizes","rates"]:["sizes"]){
   const stats=row[kind][m];
   const values=experiment.paths.map(p=>kind==="sizes"?p[j][m]:(p[j][m]-p[j-1][m])/4);
   const mean=values.reduce((a,b)=>a+b,0)/values.length;
   const sd=Math.sqrt(values.reduce((n,x)=>n+(x-mean)**2,0)/(values.length-1));
   const target=(stats.high-stats.mean)/1.2815515655446004;
   close(mean,stats.mean,.1*target);
   close(sd,target,.08*target);
 }
}
for(const obs of [[...all,{week:38,value:300,metric:0}],[all[0],all[0]],[all[2],all[1]],
 [{week:22,metric:3,value:40}],[{week:22,metric:0,value:NaN}]])
 assert.throws(()=>individualGrowth(settings,weeks,obs),RangeError);
assert.throws(()=>individualGrowth(settings,[25,29],[]),RangeError);
console.log("Full scans matched five filter settings, partial cross-measurement and rate calculations matched, independent and persistent errors passed 99 ensemble moment pairs");
