"use strict";
const {jointUpdate}=require("./joint_update");
const {interval}=require("./velocity");
const {measurements}=require("./growth");

function factor(cov){
 const L=cov.map(row=>row.map(()=>0));
 for(let i=0;i<L.length;i++)for(let j=0;j<=i;j++){
   let x=cov[i][j];
   for(let k=0;k<j;k++)x-=L[i][k]*L[j][k];
   if(!Number.isFinite(x)||i===j&&x< -1e-9)throw Error("Invalid posterior covariance");
   if(i===j)L[i][j]=Math.sqrt(Math.max(0,x));
   else if(L[j][j]>0)L[i][j]=x/L[j][j];
   else if(Math.abs(x)>1e-9)throw Error("Invalid singular covariance");
 }
 return L;
}

function ensemble(inputs,weeks,revision,count=1024,scanLag=0,queue,comparison,variants={}){
 return run(inputs,weeks,revision,count,scanLag,queue,comparison,variants,false);
}
function baselineSamples(inputs,weeks,visible,count){
 return run(inputs,weeks,{week:weeks[1],visible},count,0,null,null,{},true);
}
function run(inputs,weeks,revision,count,scanLag,queue,comparison,variants,baselineOnly){
 if(!Number.isInteger(count)||count<12||count>65536)throw RangeError("Invalid path count");
 const {anchor,step,persistence:p,headAbdomen:a,headFemur:b,residual:c}=inputs;
 const scans=[anchor,...weeks.slice(0,2).map((week,i)=>({week,sizes:revision.visible[i]}))];
 const {scannerForecast:model}=jointUpdate({...inputs,now:revision.week,partial:true,scans});
 if(model.status!=="AVAILABLE"||model.future[0]?.week!==weeks[2])throw Error("Missing scanner forecast");
 const {mean,cov,week}=model.posterior,L=factor(cov);
 const seed=(inputs.seed^0x5739af81)>>>0;
 let state=seed;
 function uniform(){
   state=(state+0x6d2b79f5)>>>0;
   let x=state;
   x=Math.imul(x^x>>>15,x|1);
   x^=x+Math.imul(x^x>>>7,x|61);
   return ((x^x>>>14)>>>0)/4294967296;
 }
 const normal=()=>Math.sqrt(-2*Math.log(1-uniform()))*Math.cos(2*Math.PI*uniform());
 const free=x=>Math.sqrt(1-x*x);
 const refs=model.future.map(r=>measurements.map(m=>interval(m,r.week-step,r.week)));
 const examples=[];
 function simulate(key,keep,settings={}){
   state=key;
   const columns=model.future.map(()=>[[],[],[]]);
  
   for(let draw=0;draw<count;draw++){
     const z=mean.map(normal);
     const x=mean.map((v,i)=>L[i].reduce((s,w,j)=>s+w*z[j],v));
     const path=[];
     for(const [k,ref] of refs.entries()){
       // Switch after the first projected visit without resetting the latent rates.
       const {persistence=p,spread=1,shift=0}=k>0&&settings.after?settings.after:settings;
       const h=normal(),u=normal(),v=normal();
       const shock=[h,a*h+free(a)*u,b*h+free(b)*(c*u+free(c)*v)];
       for(let j=0;j<3;j++){
         x[j+3]=persistence*x[j+3]+free(persistence)*shock[j];
         x[j]+=step*(ref[j].mean+ref[j].spread*(shift+spread*x[j+3]));
         columns[k][j].push(x[j]);
       }
       if(keep&&draw<12)path.push(x.slice(0,3));
     }
     if(keep&&draw<12)examples.push(path);
   }
   return columns;
 }
 const columns=simulate(seed,true);
 const visits=model.future.map(({week,updated},k)=>({week,metrics:updated.map((m,j)=>{
   const values=columns[k][j].slice().sort((x,y)=>x-y);
   const q=f=>values[Math.ceil(count*f)-1];
   return {...m,p10:q(.1),median:q(.5),p90:q(.9),sampleMean:values.reduce((s,x)=>s+x,0)/count};
 })}));
 // The generator advances by an odd constant. Flipping the high bit
 // separates these bounded draw sequences by half the state cycle.
 const checkSeed=(seed^0x80000000)>>>0;
 // Pair future shocks and current posterior draws across scenarios.
 // No check paths enter the fitted visit bounds or scale factors.
 const scenarios=[
   ["baseline",p,1,0],["independent",0,1,0],["persistent",.9,1,0],
   ["variable",p,1.5,0],["slower",p,1,-.5],["faster",p,1,.5]
 ].map(([id,persistence,spread,shift])=>({id,persistence,spread,shift}));
 // Use the original marginal centers and widths for every fitting world.
 // Optimize a single multiplier, never a separate width per check scenario.
 const pairs=[],triples=[];
 for(const [prefix,persistence] of [["independent",0],["persistent",.9]]){
   pairs.push({id:prefix+"Variable",persistence,spread:1.5,shift:0});
   for(const [suffix,shift] of [["Slower",-.5],["Faster",.5]]){
     pairs.push({id:prefix+suffix,persistence,spread:1,shift});
     triples.push({id:prefix==="persistent"&&shift<0?"combined":prefix+"Variable"+suffix,
       persistence,spread:1.5,shift});
   }
 }
 for(const [suffix,shift] of [["Slower",-.5],["Faster",.5]])
   pairs.push({id:"variable"+suffix,persistence:p,spread:1.5,shift});
 const settingsById=new Map([...scenarios,...pairs,...triples].map(s=>[s.id,s]));
 const transitions=[
   ["lateChange","baseline","combined"],
   ["returnToBaseline","combined","baseline"],
   ["reverseShift","combined","persistentVariableFaster"],
   ["risingPersistence","independentVariableSlower","combined"]
 ].map(([id,before,after])=>({...settingsById.get(before),id,before,
   switchAfterWeek:visits[0].week,after:settingsById.get(after)}));
 if(baselineOnly){
   const truth=simulate(checkSeed,false);
   const noiseSeed=(seed^0x40000000)>>>0;
   state=noiseSeed;
   const errors=visits.map(v=>v.metrics.map(()=>Float64Array.from({length:count},()=>normal()*inputs.noise)));
   return {columns,visits,truth,errors,checkSeed,noiseSeed,
     worlds:()=>[...scenarios,...pairs,...triples,...transitions].map(setting=>({
       id:setting.id,truth:setting.id==="baseline"?truth:simulate(checkSeed,false,setting)
     }))};
 }
 const bands=fitBands(visits,columns);
 function fit(settings){
   const joint=settings.id==="baseline"?bands.joint:
     fitBands(structuredClone(visits),simulate(seed,false,settings)).joint;
   return {id:settings.id,joint};
 }
 const fits=scenarios.map(fit);
 const interactionFits=[...fits,...pairs.map(fit)];
 const gridFits=[...interactionFits,...triples.map(fit)];
 const gridScale=Math.max(...gridFits.map(f=>f.joint));
 const interactionScale=Math.max(...interactionFits.map(f=>f.joint));
 const scale=Math.max(...fits.map(f=>f.joint));
 for(const visit of visits)for(const m of visit.metrics){
   const extra=(scale-1)*(m.p90-m.p10)/2;
   m.robustBand=[m.p10-extra,m.p90+extra];
   const padding=(interactionScale-1)*(m.p90-m.p10)/2;
   m.pairBand=[m.p10-padding,m.p90+padding];
   const gridPadding=(gridScale-1)*(m.p90-m.p10)/2;
   m.gridBand=[m.p10-gridPadding,m.p90+gridPadding];
 }
 const robust={fits,scale,widthRatio:scale/bands.joint,
   limiting:fits.filter(f=>f.joint===scale).map(f=>f.id)};
 const sequential=require("./allocation_sequential");
 const filter=sequential.prepare(columns,visits,inputs.noise);
 if(!Number.isInteger(scanLag)||scanLag<0||scanLag>6)throw RangeError("Invalid scan delay");
 const delayedWeeks=visits.map(v=>v.week+scanLag);
 const schedules={
   delayed:sequential.schedule(filter,delayedWeeks),
   missing:sequential.schedule(filter,delayedWeeks.map((w,i)=>i===0?null:w)),
   reordered:sequential.schedule(filter,delayedWeeks.map((w,i)=>i===0?w+step+1:w))
 };
 if(queue){
   if(queue.length!==visits.length||queue.some(row=>row.length!==3))throw Error("Invalid queue horizon");
   schedules.queued=filter.map((model,j)=>sequential.schedule([model],queue.map(row=>row[j]))[0]);
 }
 const changed=comparison&&JSON.stringify(queue)!==JSON.stringify(comparison);
 if(changed){
   if(!queue||comparison.length!==visits.length||comparison.some(row=>row.length!==3))
     throw Error("Invalid comparison horizon");
   schedules.counterpart=filter.map((model,j)=>sequential.schedule([model],comparison.map(row=>row[j]))[0]);
 }
 for(const [name,dates] of Object.entries(variants)){
   if(!/^prefix[1-9][0-9]*$/.test(name)||dates.length!==visits.length||dates.some(row=>row.length!==3))
     throw Error("Invalid partial schedule");
   schedules[name]=filter.map((model,j)=>sequential.schedule([model],dates.map(row=>row[j]))[0]);
 }
 const noiseSeed=(seed^0x40000000)>>>0;
 state=noiseSeed;
 const errors=visits.map(v=>v.metrics.map(()=>Float64Array.from({length:count},()=>normal()*inputs.noise)));
 function evaluate(settings){
   const check=simulate(checkSeed,false,settings);
   const paths=Array.from({length:12},(_,i)=>check.map(row=>row.map(col=>col[i])));
   const coverage=checkBands(visits,check);
   const followups=Object.fromEntries(Object.entries(schedules).map(([id,plan])=>
     [id,sequential.delayed(filter,plan,check,errors)]));
   // Reuse exactly the same simulated truth and measurement noise for both queues.
   // Retain the full alternate replay for the error limit control.
   if(comparison){
     const other=followups.counterpart||followups.queued;
     followups.paired=other;
     delete followups.counterpart;
   }
   return {...settings,paths,coverage,followups,updates:sequential.replay(filter,check,errors)};
 }
 const stresses=scenarios.map(evaluate);
 const interactions={fits:interactionFits,scale:interactionScale,widthRatio:interactionScale/scale,
   limiting:interactionFits.filter(f=>f.joint===interactionScale).map(f=>f.id),
   pairs:pairs.map(evaluate),excluded:triples.map(evaluate)};
 const withheld=interactions.excluded.find(s=>s.id==="combined");
 const switches=transitions.map(evaluate);
 const grid={fits:gridFits,scale:gridScale,widthRatio:gridScale/interactionScale,
   limiting:gridFits.filter(f=>f.joint===gridScale).map(f=>f.id),switches};
 return {seed,count,fromWeek:week,visits,examples,sequential:{noiseSeed,noise:inputs.noise,filter,scanLag,schedules},bands:{...bands,grid,robust,interactions,withheld,checkSeed,coverage:stresses[0].coverage,stresses}};

}
function fitBands(visits,columns){
 const count=columns[0][0].length;
 const maxima=visits[0].metrics.map(()=>new Float64Array(count));
 visits.forEach((v,k)=>v.metrics.forEach((m,j)=>{
   const half=(m.p90-m.p10)/2;
   if(!(half>0))throw RangeError("Cannot expand a zero-width interval");
   const center=m.p10+half;
   // Keep the same path index across every visit and measurement.
   columns[k][j].forEach((value,i)=>{
     maxima[j][i]=Math.max(maxima[j][i],Math.abs(value-center)/half);
   });
 }));
 const scale=scores=>Math.max(1,scores.slice().sort((a,b)=>a-b)[Math.ceil(.8*count)-1]);
 const individual=maxima.map(scale);
 const joint=scale(maxima[0].map((_,i)=>Math.max(...maxima.map(a=>a[i]))));
 for(const v of visits)v.metrics.forEach((m,j)=>{
   function expand(factor){
     const extra=(factor-1)*(m.p90-m.p10)/2;
     return [m.p10-extra,m.p90+extra];
   }
   m.pathBand=expand(individual[j]);
   m.jointBand=expand(joint);
 });
 return {target:.8,individual,joint};
}

function checkBands(visits,columns){
 const count=columns[0][0].length;
 const results={count,firstExit:{}};
 const modes=["perVisit","pathBand","jointBand"];
 if(visits[0].metrics[0].robustBand)modes.push("robustBand");
 if(visits[0].metrics[0].pairBand)modes.push("pairBand");
 if(visits[0].metrics[0].gridBand)modes.push("gridBand");
 for(const mode of modes){
   const byMetric=visits[0].metrics.map(()=>0);
   const exits=visits.map(()=>0);
   let all=0;
   for(let i=0;i<count;i++){
     let first=visits.length;
     for(let j=0;j<byMetric.length;j++){
       const outside=visits.findIndex((v,k)=>{
         const m=v.metrics[j],value=columns[k][j][i];
         const [lo,hi]=mode==="perVisit"?[m.p10,m.p90]:m[mode];
         return !(lo<=value&&value<=hi);
       });
       if(outside===-1)byMetric[j]++;
       else first=Math.min(first,outside);
     }
     if(first===visits.length)all++;
     else exits[first]++;
   }
   results.firstExit[mode]=exits;
   results[mode]={byMetric,all};
 }
 return results;
}
module.exports={baselineSamples,ensemble,factor,fitBands,checkBands};
