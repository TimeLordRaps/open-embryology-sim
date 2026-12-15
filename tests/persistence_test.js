"use strict";
const assert=require("node:assert/strict");
const {measurements}=require("../src/growth");
const {interval,persistentEstimate,preVisitEstimate}=require("../src/velocity");
const {forecastCohort}=require("../src/cohort");
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8, x+" vs "+y);
// Independent calculation by conditioning measured differences, using
// the closed-form inverse of their one- or two-dimensional covariance.
for(const [i,metric] of measurements.entries()){
 const weeks=[18,24,28,32],levels=[[149,217,256],[125,196,243],[26,43,53]][i];
 const shifts=[],sd=[];
 for(let k=0;k<3;k++){
   const length=weeks[k+1]-weeks[k],r=interval(metric,weeks[k],weeks[k+1]);
   shifts.push(length*r.mean);sd.push(length*r.spread);
 }
 for(const late of [false,true])for(const rho of [-0.99,-0.4,0,0.7,0.99])for(const spread of [0,2.5,10]){
   const history=levels.map((v,k)=>({week:weeks[k],status:"Available",
     release:k===2&&late?32*168:weeks[k]*168+1,get observed(){
       if(late&&k===2)throw Error("Premature read");
       return v;
     }}));
   const v=spread**2;
   const cov=(a,b)=>sd[a]*sd[b]*rho**Math.abs(a-b)+(a===b?2:Math.abs(a-b)===1?-1:0)*v;
   const x=levels[1]-levels[0]-shifts[0],y=levels[2]-levels[1]-shifts[1];
   const A=cov(0,0),B=cov(1,1),C=cov(0,1),D=cov(0,2),E=cov(1,2),F=cov(2,2);
   const det=A*B-C*C;
   const wx=(B*D-C*E)/det,wy=(A*E-C*D)/det;
   const mean=late?levels[1]+shifts[1]+shifts[2]+(C+D)*x/A:levels[2]+shifts[2]+wx*x+wy*y;
   const variance=late?B+F+2*E-(C+D)**2/A:F-wx*D-wy*E;
   const r=persistentEstimate(metric,history,32,spread,rho);
   near(r.mean,mean);near(r.deviation**2,variance);
   if(!rho){
     const baseline=preVisitEstimate(metric,history,32,spread).combined;
     near(r.mean,baseline.mean);near(r.deviation,baseline.deviation);
   }
 }
}
const opts={metric:measurements[0],count:8192,seed:42,assumed:5,actual:5,persistence:0.7,late:false};
for(const late of [true,false]){
 const a=forecastCohort({...opts,late});
 const b=forecastCohort({...opts,late,forecastCorrelation:0});
 assert.deepEqual(a.experiment.example.scans,b.experiment.example.scans);
 assert.deepEqual(a.experiment.combined,b.experiment.combined);
 assert.ok(Math.abs(a.experiment.persistent.coverage-.8)<.02);
 near(b.experiment.persistent.absolute,b.experiment.combined.absolute);
 assert.equal(b.experiment.persistent.inside,b.experiment.combined.inside);
 assert.ok(a.experiment.persistentDifference<0&&a.matched.persistentDifference>0);
}
for(const forecastCorrelation of [1,-1,NaN,null])assert.throws(()=>forecastCohort({...opts,forecastCorrelation}),RangeError);
console.log("90 direct covariance checks, zero-correlation parity, hidden scans, coverage and generator isolation passed");
