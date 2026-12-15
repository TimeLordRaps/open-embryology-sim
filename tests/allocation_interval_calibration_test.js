"use strict";
const assert=require("node:assert/strict");
const {calibrate,scaleFor}=require("../src/allocation_interval_calibration");
const {training,test,rows,holdout,stress,adaptive}=calibrate();
const html=require("node:fs").readFileSync("pages/allocation_queue.html","utf8");
assert.deepEqual(JSON.parse(html.split("const calibration=").at(-1).split(";")[0]),rows);
assert.equal(training.length,160);
assert.equal(test.length,160);
assert.equal(rows.length,9);
assert.deepEqual([...new Set(training.map(c=>c.block))],[89,90,91,92]);
assert.deepEqual([...new Set(test.map(c=>c.block))],[93,94,95,96]);
const all=training.concat(test,holdout);
assert.equal(new Set(all.map(c=>c.seed)).size,440);
assert.equal(new Set(all.flatMap(c=>[c.firstNoise,c.noiseSeed])).size,880);
const previous=new Set(require("../fixtures/allocation_capacity.json").groups.flatMap(g=>g.rows.map(r=>r.seed)));
assert.ok(all.every(c=>!previous.has(c.seed)));
assert.throws(()=>scaleFor([]),RangeError);
for(const r of rows){
 const j=training[0].fits[0].metrics.findIndex(f=>f.metric===r.metric);
 const scores=training.map(c=>{
   assert.equal(c.fits.length,1);
   assert.equal(c.fits[0].shift,0);
   const f=c.fits[0].metrics[j];
   return 2*Math.abs(c.outcome[j]-f.mean)/(f.high-f.low);
 }).sort((a,b)=>a-b);
 assert.ok(Math.abs(r.scale-scores[128])<1e-10);
 for(const stage of ["original","adjusted"]){
   let covered=0,interval=0,width=0;
   for(const c of test){
     const f=c.fits.find(v=>v.shift===r.shift).metrics[j];
     const radius=(f.high-f.low)/2*(stage==="original"?1:scores[128]);
     const error=Math.abs(f.mean-c.outcome[j]);
     if(error<=radius)covered++;
     width+=2*radius;
     interval+=2*radius+(error>radius?10*(error-radius):0);
   }
   assert.equal(r[stage].covered,covered);
   assert.ok(Math.abs(r[stage].width-width)<1e-8);
   assert.ok(Math.abs(r[stage].interval-interval)<1e-8);
 }
}
assert.equal(holdout.length,120);
assert.deepEqual([...new Set(holdout.map(c=>c.block))],[97,98,99]);
assert.equal(stress.length,54);
assert.deepEqual(JSON.parse(html.split("const stress=").at(-1).split(";")[0]),stress);
const ratios=training.flatMap(c=>c.fits[0].metrics.map((f,j)=>2*Math.abs(c.outcome[j]-f.mean)/(f.high-f.low)));
const pool=ratios.sort((a,b)=>a-b)[384];
const keys=new Set();
for(const b of stress){
 const key=[b.method,b.metric,b.factor,b.shift].join("/");
 assert.ok(!keys.has(key));keys.add(key);
 const j=training[0].fits[0].metrics.findIndex(f=>f.metric===b.metric);
 const individual=rows.find(r=>r.metric===b.metric).scale;
 const scale={individual,half:(individual+1)/2,pooled:pool}[b.method];
 assert.ok(Math.abs(b.scale-scale)<1e-10);
 assert.equal(b.n,120);
 for(const [stage,multiplier] of [["original",1],["adjusted",scale]]){
   let width=0,covered=0,penalty=0;
   for(const c of holdout){
     const f=c.fits.find(v=>v.shift===b.shift&&v.factor===b.factor).metrics[j];
     const radius=multiplier*(f.high-f.low)/2;
     const delta=Math.abs(c.outcome[j]-f.mean)-radius;
     width+=2*radius;
     if(delta<=0)covered++;else penalty+=10*delta;
   }
   assert.equal(b[stage].covered,covered);
   assert.ok(Math.abs(b[stage].width-width)<1e-8);
   assert.ok(Math.abs(b[stage].interval-width-penalty)<1e-8);
 }
}
for(const c of holdout){
 const [normal,doubled]=c.fits.filter(v=>v.shift===0);
 assert.ok(normal.metrics.some((m,j)=>m.mean!==doubled.metrics[j].mean));
}
console.log("Original 9 and additional 54 score groups reproduced, 440 distinct growth seeds");
const {priorVariance,replayNoise}=require("../src/allocation_interval_calibration");
assert.deepEqual(JSON.parse(html.split("const adaptiveScores=").at(-1).split(";")[0]),adaptive);
assert.equal(adaptive.length,24);
assert.throws(()=>priorVariance([{noise:1,pair:[[0,1,2],[0,1,NaN]]}]));
for(const row of adaptive){
 const {shift,factor,every}=row;
 const runs=replayNoise(holdout,shift,factor,every);
 let pairs=0,squares=0,covered=0,width=0,interval=0;
 for(const [i,c] of holdout.entries()){
   const f=c.fits.find(v=>v.factor===factor&&v.shift===shift);
   const variance=pairs?squares/(6*pairs):1;
   assert.equal(runs[i].prior,pairs);
   assert.ok(Math.abs(runs[i].ratio-variance)<1e-9);
   for(const [m,b] of f.metrics.entries()){
     const a=runs[i].revised[m];
     assert.equal(a.mean,b.mean);
     const radius=Math.sqrt(((b.high-b.low)/2)**2+1.2815515655446004**2*f.gain[m]*f.noise**2*Math.max(0,variance-1));
     assert.ok(Math.abs(a.high-b.mean-radius)<1e-9&&Math.abs(b.mean-a.low-radius)<1e-9);
     const gap=Math.abs(c.outcome[m]-b.mean)-radius;
     if(gap<=0)covered++;
     width+=2*radius;interval+=2*radius+10*Math.max(0,gap);
   }
   if(every&&(i+1)%every===0){
     pairs++;
     for(let m=0;m<3;m++)squares+=(f.pair[0][m]-f.pair[1][m])**2/f.noise**2;
   }
 }
 assert.equal(row.covered,covered);
 assert.ok(Math.abs(row.interval-interval)<1e-7&&Math.abs(row.width-width)<1e-7);
}
const original=replayNoise(holdout,0,2,4);
const changed=structuredClone(holdout);
changed[7].fits.find(v=>v.factor===2&&v.shift===0).pair[1][0]+=100;
const rerun=replayNoise(changed,0,2,4);
assert.deepEqual(original.slice(0,8),rerun.slice(0,8));
assert.notEqual(original[8].ratio,rerun[8].ratio);
const masked=holdout.map(c=>new Proxy(c,{get(t,key){
 if(key==="outcome")throw Error("Future outcome accessed");
 return t[key];
}}));
assert.deepEqual(replayNoise(masked,0,2,4),original);
console.log("24 paired-reading summaries and delayed update boundaries passed");
