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

function replay(model,truth,errors){
 const count=truth[0][0].length;
 return model.map(({means,steps},j)=>{
   const predictions=means.map(m=>new Float64Array(count).fill(m));
   return steps.map(({week,deviation,gain},k)=>{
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
     return {week,fixed:fixed/count,updated:updated/count,flags,example};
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

function delayed(model,plan,truth,errors){
 const count=truth[0][0].length;
 return plan.map((rows,j)=>rows.map(({week,release,used,weights,deviation},k)=>{
   const means=model[j].means;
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
   return {week,release,used:used.map(i=>rows[i].week),updated:updated/count,flags,example};
 }));
}
module.exports={prepare,replay,schedule,delayed};
