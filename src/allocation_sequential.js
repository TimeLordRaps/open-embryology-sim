"use strict";

// Each measurement is filtered separately. Fit on baseline simulations only.
function prepare(columns,visits,noise){
 if(!(noise>0&&Number.isFinite(noise)))throw RangeError("Expected positive reading noise");
 const n=columns[0][0].length;
 return columns[0].map((_,j)=>{
   const means=visits.map(v=>v.metrics[j].mean);
   const centered=columns.map((row,k)=>row[j].map(x=>x-means[k]));
   const cov=centered.map(a=>centered.map(b=>a.reduce((s,x,i)=>s+x*b[i],0)/n));
   const prior=cov.map(row=>row.slice());
   const steps=means.map((_,k)=>{
     const variance=cov[k][k]+noise*noise;
     const gain=cov[k].map(x=>x/variance);
     for(let a=k+1;a<means.length;a++)for(let b=k+1;b<means.length;b++)
       cov[a][b]-=gain[a]*cov[k][b];
     return {week:visits[k].week,deviation:Math.sqrt(variance),gain:gain.slice(k+1)};
   });
   return {means,steps,prior,noise};
 });
}

// One visit's pass over the paths. Like score() below, it lives in its own
// function so the row objects are built outside the hot loop: on Node 24 the
// Maglev compiler, optimising this loop mid-replay, could give every row of a
// measurement the same later average for both fixed and updated.
function replayStep(means,predictions,k,j,deviation,gain,truth,errors,count){
 let fixed=0,updated=0,flags=0,example;
 for(let i=0;i<count;i++){
   const target=truth[k][j][i],prediction=predictions[k][i];
   const observation=target+errors[k][j][i];
   if(!Number.isFinite(observation))throw RangeError("Invalid simulated observation");
   // Record both errors before the current reading can affect a forecast.
   fixed+=Math.abs(target-means[k]);
   updated+=Math.abs(target-prediction);
   const residual=observation-prediction,flag=Math.abs(residual)>2*deviation;
   if(flag)flags++;
   if(i===0)example={prediction,observation,flag};
   for(let t=0;t<gain.length;t++)predictions[k+t+1][i]+=gain[t]*residual;
 }
 return [fixed/count,updated/count,flags,example];
}
function replay(model,truth,errors){
 const count=truth[0][0].length;
 return model.map(({means,steps},j)=>{
   const predictions=means.map(m=>new Float64Array(count).fill(m));
   // Steps run in order: each one's readings update the later predictions.
   const results=[];
   for(const [k,{deviation,gain}] of steps.entries())
     results.push(replayStep(means,predictions,k,j,deviation,gain,truth,errors,count));
   return steps.map(({week},k)=>{
     const [fixed,updated,flags,example]=results[k];
     return {week,fixed,updated,flags,example};
   });
 });
}
// A forecast is frozen at the start of the visit. Reports arriving that
// week enter subsequent forecasts only. Recondition from the original
// covariance so a late release can enter without revising earlier scores.
function schedule(model,releases){
 const weeks=model[0].steps.map(s=>s.week);
 if(!Array.isArray(releases)||releases.length!==weeks.length||
   weeks.some((w,k)=>releases[k]!==null&&(!Number.isInteger(releases[k])||releases[k]<w)))
   throw RangeError("Invalid follow-up release weeks");
 return model.map(({prior,noise,means})=>weeks.map((week,k)=>{
   const used=weeks.map((_,i)=>i).filter(i=>releases[i]!==null&&releases[i]<week)
     .sort((a,b)=>releases[a]-releases[b]||a-b);
   const cov=prior.map(row=>row.slice());
   const weights=means.map(()=>means.map(()=>0));
   for(const i of used){
     const variance=cov[i][i]+noise*noise;
     const column=cov[i].slice(),previous=weights[i].slice();
     for(let a=0;a<means.length;a++)for(let b=0;b<means.length;b++){
       cov[a][b]-=column[a]*column[b]/variance;
       weights[a][b]+=column[a]/variance*(Number(b===i)-previous[b]);
     }
   }
   return {week,release:releases[k],used,weights:weights[k],deviation:Math.sqrt(cov[k][k]+noise*noise)};
 }));
}

// The pass over the paths lives in its own function, so the objects for a
// plan's rows are built outside the hot loop. On Node 24 the Maglev compiler,
// when it optimised that loop mid-plan, could give earlier rows the average of
// a later row.
function score(means,k,j,used,weights,release,deviation,truth,errors,count){
 let updated=0,flags=release===null?null:0,example;
 for(let i=0;i<count;i++){
   let prediction=means[k];
   for(const t of used)prediction+=weights[t]*(truth[t][j][i]+errors[t][j][i]-means[t]);
   const target=truth[k][j][i];
   updated+=Math.abs(target-prediction);
   const observation=release===null?null:target+errors[k][j][i];
   if(!Number.isFinite(prediction)||!Number.isFinite(target)||release!==null&&!Number.isFinite(observation))
     throw RangeError("Invalid follow-up replay");
   const flag=release===null?null:Math.abs(observation-prediction)>2*deviation;
   if(flag)flags++;
   if(i===0)example={prediction,observation,flag};
 }
 return [updated/count,flags,example];
}

function delayed(model,plan,truth,errors){
 const count=truth[0][0].length;
 return plan.map((rows,j)=>{
   const scores=rows.map(({release,used,weights,deviation},k)=>
     score(model[j].means,k,j,used,weights,release,deviation,truth,errors,count));
   return rows.map(({week,release,used},k)=>{
     const [updated,flags,example]=scores[k];
     return {week,release,used:used.map(i=>rows[i].week),updated,flags,example};
   });
 });
}
module.exports={prepare,replay,schedule,delayed};
