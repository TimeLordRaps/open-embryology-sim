"use strict";
const assert=require("node:assert/strict");
const {stageNetwork}=require("../src/stage_network");
const {gapBalance}=require("../src/stage_gap_balance");
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10, x+" differs from "+y);
const volumes=[.08,.03,.1,.04],edges=[[0,1,.7],[1,2,.9]];
for(const t of [0,.001,.1,1,2]){
 for(const k of [0,.4,2])for(const r of [0,.1,1.5]){
   const s=gapBalance([.3],[],0,t,1,k,r);
   const rate=k+r;
   const expected=rate?(r+k*Math.exp(-rate*t))/rate:1;
   const integral=rate?(r*t+k*(-Math.expm1(-rate*t))/rate)/rate:t;
   close(s.remaining,expected);close(s.used,k*integral);close(s.supplied,r*(t-integral));
 }
 const closed=stageNetwork(volumes,edges,0,t,.4);
 for(const k of [0,.1,1.5]){
   const s=gapBalance(volumes,edges,0,t,.4,k,0);
   close(s.used,-Math.expm1(-k*t));
   s.mass.forEach((v,i)=>close(v,closed.mass[i]*Math.exp(-k*t)));
 }
}
function midpoint(n){
 const state=[1,0,0,0,0,0,0,0,0];
 const slope=x=>{
   const f=x.map(()=>0);
   for(const [a,b,area] of edges){
     const flux=.4*area*(x[a]-x[b]);
     f[a]-=flux/volumes[a];f[b]+=flux/volumes[b];
   }
   for(let j=0;j<4;j++){f[j]-=.7*x[j];f[j+4]=.7*x[j]*volumes[j]/volumes[0]}
   f[8]=1.3*(1-x[0]);f[0]+=f[8];
   return f;
 };
 for(let i=0;i<n;i++){
   const a=slope(state),b=slope(state.map((v,j)=>v+a[j]/(2*n)));
   for(let j=0;j<9;j++)state[j]+=b[j]/n;
 }
 return state;
}
const exact=gapBalance(volumes,edges,0,1,.4,.7,1.3);
const truth=[...exact.concentration,...exact.consumed,exact.supplied];
const error=n=>Math.max(...midpoint(n).map((v,i)=>Math.abs(v-truth[i])));
const errors=[128,256,512,1024].map(error);
assert.ok(errors[3]<1e-6&&errors.slice(1).every((e,i)=>e<errors[i]/3.8));
assert.equal(exact.mass[3],0);
assert.ok(exact.residual<1e-12);
for(const bad of [-1,NaN,Infinity])assert.throws(()=>gapBalance(volumes,edges,0,1,.4,bad,1));
assert.throws(()=>gapBalance(volumes,edges.concat([[1,0,1]]),0,1,1,1,1));
console.log("PASS independent analytic limits, conservation, isolation and midpoint errors",errors);
