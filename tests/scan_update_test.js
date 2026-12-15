const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {scanReading}=require("../src/growth");
const {surgePlan}=require("../src/surge");
const {surgeProjection}=require("../src/surge_projection");
const required=access("Harbor",24).map(s=>s.name);
const input={cases:Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required})),
 lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
const out=surgePlan(input,access);
const choice={number:100,name:"Aster",visit:3,metric:"Head Circumference",hour:24};
const {firstPlan}=require("../src/continuity");
const {reportDelayStudy}=require("../src/surge_projection");
const priorPlans=Array.from({length:3},()=>({...firstPlan}));
const {combineVisibleScans,interval}=require("../src/velocity");
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b].join(" vs "));
const opts={...choice,name:"Clover",hour:50,priorPlans};
const replay=surgeProjection(input,out,opts);
const history=replay.selected.snapshot.history;
const fit=combineVisibleScans(choice.metric,history,5);
assert.deepEqual(fit.map(t=>t.steps),[[],[6],[4,4]]);
// Solve all three states together using the normal equations for scan
// residuals and two growth increments. Last column gives terminal variance.
const mat=[149,217,295].map((v,i)=>[0,1,2].map(j=>i===j?1/25:0).concat(v/25,Number(i===2)));
for(const [i,steps] of [[0,[[18,24]]],[1,[[24,28],[28,32]]]]){
 let shift=0,q=0;
 for(const [a,b] of steps){
   const r=interval(choice.metric,a,b);
   shift+=(b-a)*r.mean;q+=((b-a)*r.spread)**2;
 }
 mat[i][i]+=1/q;mat[i+1][i+1]+=1/q;
 mat[i+1][i]-=1/q;mat[i][i+1]-=1/q;
 mat[i][3]-=shift/q;mat[i+1][3]+=shift/q;
}
for(let k=0;k<3;k++){
 const pivot=mat[k][k];
 mat[k]=mat[k].map(x=>x/pivot);
 for(let i=0;i<3;i++)if(i!==k)mat[i]=mat[i].map((x,j)=>x-mat[i][k]*mat[k][j]);
}
near(fit[2].mean,mat[2][3]);near(fit[2].spread**2,mat[2][4]);
const run=(r,spread=5,hold=0)=>reportDelayStudy(r,6,hold,false,spread,true);
const d=run(replay),base=reportDelayStudy(replay,6,0,false,5);
assert.deepEqual(d.groups[0].selected.trace,fit);
assert.deepEqual(d.groups[1].selected.trace,fit.slice(0,2));
assert.deepEqual(d.groups[0].baseline.trace,fit.slice(0,2));
for(const [i,row] of d.selected.forecasts.entries()){
 const old=base.selected.forecasts[i];
 assert.deepEqual(row.latest,old.band);
 assert.equal(row.latestMean,old.mean);
 assert.notEqual(row.mean,old.mean);
}
const changed=run(surgeProjection(input,out,opts,(n,w,m)=>w===32?400:scanReading(n,w,m)));
assert.deepEqual(changed.groups[1].selected,d.groups[1].selected);
assert.notEqual(changed.groups[0].selected.trace[2].mean,fit[2].mean);
const missing=run(replay,5,16);
assert.ok(missing.groups.some(g=>!g.selected.trace.length&&g.selected.forecast.length===0));
const zero=run(replay,0);
for(const row of zero.selected.forecasts){assert.deepEqual(row.band,row.latest);assert.equal(row.mean,row.latestMean);}
const reset=combineVisibleScans(choice.metric,[{week:18,observed:140},{week:25,observed:220}],3);
assert.equal(reset[1].reset,true);assert.equal(reset[1].spread,3);
assert.throws(()=>combineVisibleScans(choice.metric,history.slice().reverse(),5),RangeError);
assert.throws(()=>reportDelayStudy(replay,0,0,false,5,"false"),RangeError);
console.log(fit[2],d.selected.forecasts[0]);
