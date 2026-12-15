"use strict";

const growthReplay=new WeakMap();
const growthPriors=new WeakMap();

// Gaussian size vector ordered by visit, then measurement. The first three
// entries are the anchor. Future readings never enter the observation list.
function individualGrowth(inputs,weeks,observations,drawPaths=true,hypothesis=null){
 const ref=typeof module==="undefined"?interval:require("./velocity").interval;
 const metrics=typeof module==="undefined"?measurements:require("./growth").measurements;
 const {anchor,step,noise,spread,headAbdomen:a,headFemur:b,residual:c,persistence:p,seed}=inputs;
 if(!anchor||!Array.isArray(anchor.sizes)||anchor.sizes.length!==3||!Array.from(anchor.sizes).every(Number.isFinite)||
    !Number.isInteger(seed)||seed<0||seed>4294967295||![4,5,6].includes(step)||
    ![p,a,b,c].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||!Number.isFinite(noise)||noise<.5||noise>10||
    !Number.isFinite(spread)||spread<0||spread>10||!Array.isArray(weeks)||!weeks.length||
    !Array.isArray(observations))throw RangeError("Invalid individual growth settings");
 const readingNoise=inputs.readingNoise===undefined?[noise,noise,noise]:inputs.readingNoise;
 if(!Array.isArray(readingNoise)||readingNoise.length!==3||
    !Array.from(readingNoise).every(x=>Number.isFinite(x)&&x>=.5&&x<=10))
   throw RangeError("Expected three reading standard deviations in millimetres");
 const {biasShare=0}=inputs;
 if(!Number.isFinite(biasShare)||biasShare<0||biasShare>.95)
   throw RangeError("Persistent variance share must be between zero and 0.95");
 const times=[anchor.week,...weeks];
 const mean=[...anchor.sizes],scale=[0,0,0];
 for(let j=1;j<times.length;j++){
   const end=times[j],start=times[j-1],gap=end-start;
   if(!Number.isInteger(end)||!Number.isInteger(start)||start<14||gap<=0||gap%step||end>40)throw RangeError("Invalid growth calendar");
   // Keep intermediate steps even when the first projected scan follows a gap.
   if(gap>step)times.splice(j,0,start+step);
   for(const [m,name] of metrics.entries()){
     const v=ref(name,start,times[j]);
     if(!v)throw RangeError("Outside growth reference");
     mean.push(mean[3*(j-1)+m]+step*v.mean);
     scale.push(step*v.spread);
   }
 }
 const size=mean.length;
 // A forecast hypothesis is explicit and separate from inputs.transition,
 // which is reserved for the synthetic generator.
 if(hypothesis!==null&&(!times.slice(2,-1).includes(hypothesis.after)||
   !Number.isFinite(hypothesis.persistence)||Math.abs(hypothesis.persistence)>1))
   throw RangeError("Invalid change hypothesis");
 const link=j=>hypothesis&&times[j-1]>=hypothesis.after?hypothesis.persistence:p;
 function serial(j,k){
   const low=Math.floor(Math.min(j,k)/3),high=Math.floor(Math.max(j,k)/3);
   if(!hypothesis)return p**(high-low);
   let product=1;
   for(let h=low+1;h<=high;h++)product*=link(h);
   return product;
 }
 const free=x=>Math.sqrt(1-x*x);
 const ab=a*b+free(a)*free(b)*c;
 const corr=[[1,a,b],[a,1,ab],[b,ab,1]];
 const cov=mean.map((_,i)=>mean.map((_,k)=>{
   let v=i%3===k%3?spread**2:0;
   for(let j=i;j>=3;j-=3)for(let l=k;l>=3;l-=3)
     v+=scale[j]*scale[l]*corr[i%3][k%3]*serial(j,l);
   return v;
 }));
 const initial=mean.slice();
 let state=(seed^0xa3c59ac3)>>>0;
 function uniform(){
   state=(state+0x6d2b79f5)>>>0;
   let x=Math.imul(state^(state>>>15),state|1);
   x^=x+Math.imul(x^(x>>>7),x|61);
   return (((x^(x>>>14))>>>0)+.5)/4294967296;
 }
 const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
 const paths=Array.from({length:drawPaths?2000:0},()=>{
   const values=anchor.sizes.map(x=>x+spread*normal());
   let rate=[0,0,0];
   for(let j=3;j<size;j+=3){
     const h=normal(),u=normal(),v=normal();
     const z=[h,a*h+free(a)*u,b*h+free(b)*(c*u+free(c)*v)];
     const coefficient=link(j/3);
     rate=rate.map((r,m)=>j===3?z[m]:coefficient*r+free(coefficient)*z[m]);
     for(let m=0;m<3;m++)values.push(values[j+m-3]+initial[j+m]-initial[j+m-3]+scale[j+m]*rate[m]);
   }
   return values;
 });
 // Append one unknown, constant offset per metric to the joint state.
 // A separate stream keeps the original growth and visit draws paired.
 const dimension=size+3;
 const saved=state;
 state=(seed^0x79d1ab65)>>>0;
 for(const row of cov)row.push(0,0,0);
 for(const [m,d] of readingNoise.entries()){
   mean.push(0);
   const row=Array(dimension).fill(0);
   row[size+m]=d**2*biasShare;
   cov.push(row);
   for(const path of paths)path.push(Math.sqrt(row[size+m])*normal());
 }
 state=saved;
 const summary=(x,variance)=>{
   const half=1.2815515655446004*Math.sqrt(Math.max(0,variance));
   return {mean:x,low:x-half,high:x+half};
 };
 const rows=()=>[anchor.week,...weeks].map(week=>{
   const j=times.indexOf(week)*3;
   return {week,sizes:metrics.map((_,m)=>summary(mean[j+m],cov[j+m][j+m])),
     rates:j?metrics.map((_,m)=>{
       const k=j+m;
       return summary((mean[k]-mean[k-3])/step,(cov[k][k]+cov[k-3][k-3]-2*cov[k][k-3])/(step*step));
     }):null};
 });
 const prior=rows(),updates=[],steps=[];
 let last=-1;
 for(const {week,metric,value} of observations){
   const k=3*times.indexOf(week)+metric;
   if(!weeks.includes(week)||week===weeks.at(-1)||!Number.isInteger(metric)||metric<0||metric>2||
      !Number.isFinite(value)||k<=last)throw RangeError("Expected unique ordered readings before final week");
   last=k;
   const deviation=readingNoise[metric];
   const offset=size+metric;
   const independentVariance=deviation**2*(1-biasShare);
   const column=cov.map(row=>row[k]+row[offset]);
   const variance=column[k]+column[offset]+independentVariance;
   const gain=column.map(x=>x/variance);
   steps.push({k,offset,gain,variance});
   const prediction=mean[k]+mean[offset];
   const error=value-prediction;
   for(const path of paths){
     const delta=value-(path[k]+path[offset])-Math.sqrt(independentVariance)*normal();
     for(let i=0;i<dimension;i++)path[i]+=gain[i]*delta;
   }
   for(let i=0;i<dimension;i++){
     mean[i]+=gain[i]*error;
     for(let l=0;l<dimension;l++)cov[i][l]-=gain[i]*column[l];
   }
   const final=rows().at(-1);
   updates.push({week,metric,value,deviation,prediction,weight:gain[k],final:final.sizes,finalRates:final.rates});
 }
 const result={...(hypothesis?{hypothesis:{...hypothesis}}:{}),metrics,seed,step,noise,readingNoise:[...readingNoise],spread,persistence:p,headAbdomen:a,headFemur:b,residual:c,
   biasShare,offsets:metrics.map((_,m)=>summary(mean[size+m],cov[size+m][size+m])),
   prior,updated:rows(),updates,paths:paths.map(row=>[anchor.week,...weeks].map(w=>{
     const i=times.indexOf(w)*3;
     return row.slice(i,i+3);
   }))};
 // Gains and interval widths depend on the observation pattern, never on values.
 // Replay the mean update alone for each history with this same pattern.
 // Obtain widths from variance directly. Subtracting rounded endpoints
 // otherwise introduces a small dependence on the particular history.
 const width=variance=>summary(0,variance).high*2;
 const axes=[0,1,2];
 const widths={
   sizes:axes.map(m=>width(cov[size-3+m][size-3+m])),
   offsets:axes.map(m=>width(cov[size+m][size+m])),
   rates:axes.map(m=>{
     const k=size-3+m;
     return width((cov[k][k]+cov[k-3][k-3]-2*cov[k][k-3])/(step*step));
   })
 };
 if(!observations.length&&!drawPaths)growthPriors.set(result,cov);
 growthReplay.set(result,{widths,predict:(values,evidence=null)=>{
   if(values.length!==steps.length)throw RangeError("Reading count changed");
   const x=[...initial,0,0,0];
   for(const [j,{k,offset,gain,variance}] of steps.entries()){
     if(!Number.isFinite(values[j]))throw RangeError("Invalid replay reading");
     const error=values[j]-(x[k]+x[offset]);
     if(evidence)evidence.push(-.5*(Math.log(2*Math.PI*variance)+error*error/variance));
     for(let i=0;i<dimension;i++)x[i]+=gain[i]*error;
   }
   const sizes=x.slice(size-3,size);
   return {sizes,rates:sizes.map((v,m)=>(v-x[size-6+m])/step),offsets:x.slice(size)};
 }});
 return result;
}

// Integrate the standard normal density once, then interpolate using the
// density at both endpoints. The tails beyond nine deviations are rounded.
const growthProbability=(()=>{
 const n=512,limit=9*n;
 const area=new Float64Array(limit+1),slope=new Float64Array(limit+1);
 const density=z=>Math.exp(-z*z/2)/(n*Math.sqrt(2*Math.PI));
 area[0]=.5;
 slope[0]=density(0);
 for(let j=1;j<=limit;j++){
   slope[j]=density(j/n);
   area[j]=area[j-1]+(slope[j-1]+4*density((j-.5)/n)+slope[j])/6;
 }
 return z=>{
   const x=Math.abs(z)*n;
   if(x>=limit)return z<0?0:1;
   const i=Math.floor(x),t=x-i;
   const p=Math.min(1,area[i]+t*t*(3-2*t)*(area[i+1]-area[i])+
     t*(1-t)*((1-t)*slope[i]-t*slope[i+1]));
   return z<0?1-p:p;
 };
})();

function growthInterval(means,deviations,weights){
 const count=means.length;
 // Each mixture quantile lies between the corresponding component quantiles.
 function quantile(probability,z){
   let low=Infinity,high=-Infinity;
   for(let i=0;i<count;i++){
     const x=means[i]+z*deviations[i];
     low=Math.min(low,x);
     high=Math.max(high,x);
   }
   for(let j=0;j<36&&high-low>1e-9;j++){
     const mid=(low+high)/2;
     let cumulative=0;
     for(let i=0;i<count;i++)cumulative+=weights[i]*growthProbability((mid-means[i])/deviations[i]);
     if(cumulative<probability)low=mid;else high=mid;
   }
   return (low+high)/2;
 }
 return {low:quantile(.1,-1.2815515655446004),high:quantile(.9,1.2815515655446004)};
}

// Equal prior weights. Every scalar likelihood conditions on all earlier
// included readings, including estimated shared offsets at previous visits.
function adaptiveGrowth(inputs,weeks,pattern){
 const candidates=[-.8,0,.8];
 const {retention=.5}=inputs;
 if(!Number.isFinite(retention)||retention<0||retention>1)throw RangeError("Invalid growth evidence retention");
 const mask=pattern.map(({week,metric})=>({week,metric,value:inputs.anchor.sizes[metric]}));
 const predictors=candidates.map(persistence=>{
   const model=individualGrowth({...inputs,persistence},weeks,mask,false);
   return growthReplay.get(model);
 });
 const deviations={};
 for(const key of ["sizes","rates"])deviations[key]=[0,1,2].map(m=>
   predictors.map(p=>p.widths[key][m]/(2*1.2815515655446004)));
 return (values,trace=false)=>{
   const logs=candidates.map(()=>[]);
   const forecasts=predictors.map(({predict},i)=>predict(values,logs[i]));
   const scores=candidates.map(()=>0),recent=candidates.map(()=>0),history=[];
   function normalize(logs){
     const peak=Math.max(...logs);
     const scaled=logs.map(x=>Math.exp(x-peak));
     const sum=scaled[0]+scaled[1]+scaled[2];
     if(!Number.isFinite(sum))throw RangeError("Invalid growth likelihood");
     return scaled.map(x=>x/sum);
   }
   let weights=candidates.map(()=>1/3),recentWeights=weights;
   for(let j=0;j<values.length;j++){
     // Only the model comparison forgets evidence. A visit contributes
     // one joint likelihood, even when several measurements were included.
     const factor=j&&mask[j-1].week!==mask[j].week?retention:1;
     for(let i=0;i<3;i++){
       scores[i]+=logs[i][j];
       recent[i]=recent[i]*factor+logs[i][j];
     }
     if(trace||j===values.length-1){
       weights=normalize(scores);
       recentWeights=normalize(recent);
       if(trace)history.push({week:mask[j].week,metric:mask[j].metric,weights,recentWeights});
     }
   }
   const combine=w=>{
     const result={};
     result.intervals={};
     for(const key of ["sizes","rates"]){
       result[key]=[];
       result.intervals[key]=[];
       for(let m=0;m<3;m++){
         const means=forecasts.map(row=>row[key][m]);
         result[key].push(w.reduce((total,v,i)=>total+v*means[i],0));
         result.intervals[key].push(growthInterval(means,deviations[key][m],w));
       }
     }
     return result;
   };
   const adaptive=combine(weights);
   return {candidates,weights,recentWeights,retention,history,equal:combine([1/3,1/3,1/3]),adaptive,
     discounted:recentWeights.every((v,i)=>v===weights[i])?adaptive:combine(recentWeights)};
 };
}

function changeForecast(inputs,weeks,pattern){
 const {anchor,step,seed,noise,spread,headAbdomen,headFemur,residual,readingNoise,biasShare,changePrior=.5}=inputs;
 if(!Number.isFinite(changePrior)||changePrior<0||changePrior>1)throw RangeError("Invalid change prior");
 const settings={anchor,step,seed,noise,spread,headAbdomen,headFemur,residual,readingNoise,biasShare};
 const mask=pattern.map(({week,metric})=>({week,metric,value:anchor.sizes[metric]}));
 const candidates=[-.8,0,.8];
 const models=[];
 // A change requires at least one rate-to-rate link on each side.
 const boundaries=[];
 if(![4,5,6].includes(step)||!Number.isInteger(anchor.week)||!Number.isInteger(weeks.at(-1))||weeks.at(-1)>40||anchor.week<14)
   throw RangeError("Invalid change calendar");
 for(let after=anchor.week+2*step;after<weeks.at(-1);after+=step)boundaries.push(after);
 if(!boundaries.length)throw RangeError("Expected three or more growth intervals");
 function add(before,after,later,prior){
   const hypothesis=after===null?null:{after,persistence:later};
   const result=individualGrowth({...settings,persistence:before},weeks,mask,false,hypothesis);
   models.push({before,after,later,prior,...growthReplay.get(result)});
 }
 for(const before of candidates){
   add(before,null,before,(1-changePrior)/3);
   for(const after of boundaries)for(const later of candidates)
     if(before!==later)add(before,after,later,changePrior/(6*boundaries.length));
 }
 const deviations={};
 for(const key of ["sizes","rates"])deviations[key]=[0,1,2].map(m=>
   models.map(model=>model.widths[key][m]/(2*1.2815515655446004)));
 const predict=(values,details=false)=>{
   const scores=[];
   const forecasts=models.map(model=>{
     const evidence=[];
     const forecast=model.predict(values,evidence);
     scores.push(evidence.reduce((sum,x)=>sum+x,Math.log(model.prior)));
     return forecast;
   });
   const peak=Math.max(...scores);
   const mass=scores.map(x=>Math.exp(x-peak));
   const total=mass.reduce((a,b)=>a+b,0);
   if(!Number.isFinite(total)||!total)throw RangeError("Invalid change evidence");
   const weights=mass.map(x=>x/total);
   const result={intervals:{},changePrior,changeWeight:0};
   for(let i=0;i<models.length;i++)if(models[i].after!==null)result.changeWeight+=weights[i];
   for(const key of ["sizes","rates"]){
     result.intervals[key]=[];
     result[key]=[0,1,2].map(m=>{
       const means=forecasts.map(row=>row[key][m]);
       result.intervals[key].push(growthInterval(means,deviations[key][m],weights));
       return weights.reduce((sum,w,i)=>sum+w*means[i],0);
     });
   }
   if(details){
     result.visits=predict.byVisit(values);
     result.models=models.map(({before,after,later,prior},i)=>({before,after,later,prior,weight:weights[i]}));
     result.timing=[null,...boundaries].map(after=>({after,
       weight:result.models.filter(m=>m.after===after).reduce((s,x)=>s+x.weight,0)}));
   }
   return result;
 };
 // Separate evidence from outcomes. Accumulate conditional log densities
 // only through each complete visit and exclude all unobservable boundaries.
 predict.byVisit=values=>{
   const logs=models.map(model=>{
     const evidence=[];
     model.predict(values,evidence);
     return evidence;
   });
   const scores=models.map(model=>Math.log(model.prior)),rows=[];
   // Keep likelihoods separate so the comparison remains defined even if
   // a group's starting weight is zero. Average within each hypothesis class.
   const likelihoods=models.map(()=>0);
   function logAverage(indices){
     const peak=Math.max(...indices.map(i=>likelihoods[i]));
     const mass=indices.reduce((s,i)=>s+Math.exp(likelihoods[i]-peak),0);
     return peak+Math.log(mass/indices.length);
   }
   for(let j=0;j<mask.length;j++){
     for(let i=0;i<scores.length;i++){
       scores[i]+=logs[i][j];
       likelihoods[i]+=logs[i][j];
     }
     const week=mask[j].week;
     if(mask[j+1]?.week===week)continue;
     const peak=Math.max(...scores);
     let past=0,total=0;
     for(let i=0;i<scores.length;i++){
       const w=Math.exp(scores[i]-peak);
       total+=w;
       if(models[i].after!==null&&models[i].after<week)past+=w;
     }
     if(!Number.isFinite(total)||!total)throw RangeError("Invalid visit evidence");
     const constant=[],changed=[];
     for(const [i,model] of models.entries()){
       if(model.after===null)constant.push(i);
       else if(model.after<week)changed.push(i);
     }
     const logBayesFactor=changed.length?logAverage(changed)-logAverage(constant):null;
     if(logBayesFactor!==null&&!Number.isFinite(logBayesFactor))throw RangeError("Invalid change likelihood ratio");
     rows.push({week,eligible:changed.length>0,weight:past/total,logBayesFactor});
   }
   return rows;
 };
 return predict;
}

function scoreChange(predict,generated,samples,step){
 const result={sizes:[],rates:[],meanChangeWeight:0};
 const count=samples.length;
 for(const key of ["sizes","rates"])result[key]=[0,1,2].map(()=>({absoluteError:0,width:0,inside:0,intervalScore:0}));
 for(const [i,{values}] of generated.entries()){
   const prediction=predict(values);
   result.meanChangeWeight+=prediction.changeWeight/count;
   const path=samples[i].truth;
   for(const key of ["sizes","rates"])for(let m=0;m<3;m++){
     const end=path.at(-1)[m];
     const target=key==="sizes"?end:(end-path.at(-2)[m])/step;
     const {low,high}=prediction.intervals[key][m];
     const stat=result[key][m],miss=Math.max(0,low-target,target-high);
     stat.absoluteError+=Math.abs(target-prediction[key][m])/count;
     stat.width+=(high-low)/count;
     stat.inside+=Number(miss===0);
     stat.intervalScore+=(high-low+10*miss)/count;
   }
 }
 return result;
}

function scoreAdaptive(predict,generated,samples,step){
 if(!samples.length||samples.length!==generated.length)throw RangeError("Missing adaptive histories");
 const result={sizes:[0,0,0],rates:[0,0,0]};
 const empty=()=>({width:0,inside:0,intervalScore:0});
 for(const key of Object.keys(result))result[key]=result[key].map(()=>({equal:0,adaptive:0,discounted:0,
   intervals:{equal:empty(),adaptive:empty(),discounted:empty()}}));
 for(const [i,{values}] of generated.entries()){
   const forecast=predict(values);
   const path=samples[i].truth;
   for(const key of ["sizes","rates"])for(let m=0;m<3;m++){
     const end=path.at(-1)[m];
     const target=key==="sizes"?end:(end-path.at(-2)[m])/step;
     if(!Number.isFinite(target))throw RangeError("Invalid adaptive target");
     for(const name of ["equal","adaptive","discounted"]){
       result[key][m][name]+=Math.abs(forecast[name][key][m]-target)/samples.length;
       const {low,high}=forecast[name].intervals[key][m];
       const stats=result[key][m].intervals[name];
       const miss=Math.max(0,low-target,target-high);
       stats.width+=(high-low)/samples.length;
       stats.inside+=Number(miss===0);
       stats.intervalScore+=(high-low+10*miss)/samples.length;
     }
   }
 }
 return result;
}

function syntheticReadings(samples,weeks,pattern,inputs,share){
 const {actualNoise,noiseSeed}=inputs;
 if(!Number.isFinite(share)||share<0||share>1||!Number.isInteger(noiseSeed)||
    noiseSeed<0||noiseSeed>4294967295||!Number.isFinite(actualNoise)||actualNoise<.5||actualNoise>10)
   throw RangeError("Invalid synthetic error settings");
 const slots=pattern.map(({week,metric})=>{
   const j=weeks.indexOf(week);
   if(j<0||j>=weeks.length-1||!Number.isInteger(metric)||metric<0||metric>2)
     throw RangeError("Expected a pre-final reading");
   return {j,metric};
 });
 let state=(noiseSeed^0xb762fc23)>>>0;
 function uniform(){
   state=(state+0x6d2b79f5)>>>0;
   let x=Math.imul(state^(state>>>15),state|1);
   x^=x+Math.imul(x^(x>>>7),x|61);
   return (((x^(x>>>14))>>>0)+.5)/4294967296;
 }
 const scale=actualNoise*Math.sqrt(share),random=Math.sqrt(1-share);
 return samples.map(({visits,truth})=>{
   const offsets=Array.from({length:3},()=>scale*Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform()));
   const values=slots.map(({j,metric:m})=>{
     const reading=visits[j].sizes[m];
     if(!share)return reading;
     const size=truth[j][m];
     return size+offsets[m]+random*(reading-size);
   });
   return {values,offsets};
 });
}

function scoreGrowth(model,generated,samples){
 const {predict,widths}=growthReplay.get(model)||{};
 if(!predict||!samples.length||samples.length!==generated.length)throw RangeError("Missing growth replay");
 const result={};
 for(const key of ["sizes","rates","offsets"]){
   result[key]=widths[key].map(width=>({width,inside:0,absoluteError:0}));
 }
 for(const [i,{values,offsets}] of generated.entries()){
   const prediction=predict(values);
   const path=samples[i].truth,sizes=path.at(-1);
   const target={sizes,rates:sizes.map((v,m)=>(v-path.at(-2)[m])/model.step),offsets};
   for(const key of Object.keys(result))for(const [m,stat] of result[key].entries()){
     const error=Math.abs(prediction[key][m]-target[key][m]);
     if(!Number.isFinite(error))throw RangeError("Invalid synthetic target");
     stat.absoluteError+=error;
     if(error<=stat.width/2)stat.inside++;
   }
 }
 for(const group of Object.values(result))for(const stat of group)stat.absoluteError/=samples.length;
 return result;
}
// Fixed replications keep comparisons paired across edits. They are reusable
// synthetic checks, so repeated tuning against them is exploratory.
function evaluationSeeds(inputs,batches=5){
 const batchFor=typeof module==="undefined"?jointBatch:require("./joint_cohort").jointBatch;
 const base=(inputs.seed-batchFor(0,inputs.batch).seed)>>>0;
 const reserved=new Set();
 function reserve({seed,noiseSeed}){
   const growth=[seed,(seed^0x74ac392f)>>>0,(seed^0xd1593cab)>>>0];
   const streams=[...growth,...growth.map(x=>(x^0x9e3779b9)>>>0),noiseSeed,(noiseSeed^0xb762fc23)>>>0];
   const collision=streams.some(x=>reserved.has(x));
   for(const x of streams)reserved.add(x);
   return collision;
 }
 for(let b=1;b<=5;b++)reserve(batchFor(base,b));
 reserve(inputs);
 const pairs=[];
 for(let index=1;index<=batches;index++){
   const seeds={seed:Math.imul(index,0x5bd1e995)>>>0,noiseSeed:Math.imul(index,0x27d4eb2d)>>>0};
   if(reserve(seeds))throw RangeError("Evaluation streams overlap an existing seed");
   pairs.push({index,...seeds});
 }
 return pairs;
}

function growthSample(fresh,weeks,mask,generatedShare){
 const data=typeof module==="undefined"?jointCohortData:require("./joint_cohort").jointCohortData;
   const {model,reading}=data(fresh);
   if(model.linked.length!==weeks.length||model.linked.some((v,j)=>v.week!==weeks[j]))
     throw RangeError("Growth evaluation calendar mismatch");
   const samples=model.paths.map(truth=>({truth,visits:[]}));
   for(const [j,week] of weeks.slice(0,-1).entries())
     for(const sample of samples)sample.visits.push({week,sizes:sample.truth[j].map(reading)});
   const generated=syntheticReadings(samples,weeks,mask,fresh,generatedShare);
   return {generated,samples};
}

// Compare maxima over eligible visits. A history contributes once regardless
// of how many times it crosses a threshold. Ties receive fractional credit
// equal to the expected fraction flagged by random selection at the boundary.
function matchedDetection(batches){
 if(!Array.isArray(batches)||batches.length<2||new Set(batches.map(b=>b.index)).size!==batches.length)
   throw RangeError("Expected distinct detection batches");
 for(const b of batches){
   if(!Number.isInteger(b.index)||!b.constant.length||b.constant.length!==b.switched.length)
     throw RangeError("Unpaired detection scores");
   for(const scores of [b.constant,b.switched])for(const row of scores)
     if(!Number.isFinite(row.weight)||row.weight<0||row.weight>1||!Number.isFinite(row.logBayesFactor))
       throw RangeError("Invalid detection score");
 }
 function calibrate(controls,target){
   const expected=target*controls.length;
   const cutoff=controls[Math.ceil(expected)-1];
   let above=0,tied=0;
   for(const value of controls){
     if(value>cutoff)above++;
     else if(value===cutoff)tied++;
   }
   return {cutoff,tieFraction:(expected-above)/tied,above,tied,calibrationCount:controls.length};
 }
 function evaluate(rule,rows,field){
   let above=0,tied=0;
   for(const row of rows){
     if(row[field]>rule.cutoff)above++;
     else if(row[field]===rule.cutoff)tied++;
   }
   return above+rule.tieFraction*tied;
 }
 const targets=[.01,.025,.05,.1];
 const rows=targets.map(target=>({target}));
 const count=batches.reduce((n,b)=>n+b.constant.length,0);
 for(const field of ["weight","logBayesFactor"]){
   const controls=group=>group.flatMap(b=>b.constant.map(row=>row[field])).sort((a,b)=>b-a);
   const pooled=controls(batches);
   const folds=batches.map(test=>({test,training:controls(batches.filter(b=>b!==test))}));
   for(const row of rows){
     const rule=calibrate(pooled,row.target);
     const detections=batches.reduce((n,b)=>n+evaluate(rule,b.switched,field),0);
     const heldOut=folds.map(({test,training})=>{
       const fit=calibrate(training,row.target);
       return {testIndex:test.index,count:test.constant.length,rule:fit,
         falseAlarms:evaluate(fit,test.constant,field),detections:evaluate(fit,test.switched,field)};
     });
     row[field]={rule,detectionRate:detections/count,heldOut,
       heldOutDetectionRate:heldOut.reduce((n,x)=>n+x.detections,0)/count,
       heldOutFalseAlarmRate:heldOut.reduce((n,x)=>n+x.falseAlarms,0)/count};
   }
 }
 return rows;
}

// All alternatives are subsets of the selected readings. The timing
// contrast uses the same measurements at both potential follow-ups.
function readingSchedules(pattern,after){
 const schedules=[];
 function add(label,keep){
   const indices=pattern.flatMap((slot,i)=>keep(slot)?[i]:[]);
   const slots=indices.map(i=>pattern[i]);
   const visits=[...new Set(slots.map(x=>x.week))];
   if(!visits.some(w=>w>after))return;
   if(schedules.some(s=>s.indices.join()===indices.join()))return;
   schedules.push({label,indices,visits,readings:slots.length,
     byMetric:[0,1,2].map(m=>slots.filter(x=>x.metric===m).length)});
 }
 add("Selected",()=>true);
 const times=[...new Set(pattern.map(x=>x.week))].filter(w=>w>after);
 let timing="Two distinct visits after the change are needed for the timing comparison.";
 if(times.length>=2){
   const first=times[0],last=times.at(-1);
   const shared=[0,1,2].filter(m=>[first,last].every(w=>pattern.some(x=>x.week===w&&x.metric===m)));
   if(shared.length){
     for(const week of [first,last])add("Follow-up "+week,x=>x.week<=after||(x.week===week&&shared.includes(x.metric)));
     timing="The timing pair keeps all selected readings through week "+after+" and the same "+shared.length+" measurement(s) at either week "+first+" or week "+last+".";
   }else timing="The first and last eligible visits have no measurement in common.";
 }
 for(const [metric,name] of ["head","abdomen","femur"].entries()){
   add("Omit "+name,x=>x.metric!==metric);
   add(name[0].toUpperCase()+name.slice(1)+" only",x=>x.metric===metric);
 }
 return {schedules,timing};
}

// One tie draw per history is equivalent to taking the maximum credit
// over visits. Only new credit after the boundary counts as detection.
function scoreFirstFlag(rows,field,rule,after){
 let early=0,any=0;
 for(const row of rows){
   if(!row.eligible)continue;
   const value=row[field];
   if(!Number.isFinite(value))throw RangeError("Invalid detection score");
   const credit=value>rule.cutoff?1:value===rule.cutoff?rule.tieFraction:0;
   if(row.week<=after)early=Math.max(early,credit);
   any=Math.max(any,credit);
 }
 return {early,detected:any-early};
}

function scheduleBoundaries(inputs,weeks){
 const dates=[];
 if(![4,5,6].includes(inputs.step)||!Number.isInteger(inputs.anchor.week)||inputs.anchor.week<14||
    !Number.isInteger(weeks.at(-1))||weeks.at(-1)>40)throw RangeError("Invalid schedule calendar");
 for(let week=inputs.anchor.week+2*inputs.step;week<weeks.at(-1);week+=inputs.step)dates.push(week);
 return dates;
}

function weightedSchedules(report,weights){
 if(!Array.isArray(weights)||weights.length!==report.boundaries.length||
    Array.from(weights).some(w=>!Number.isFinite(w)||w<0))throw new RangeError("Expected one nonnegative weight per change date");
 const total=weights.reduce((a,b)=>a+b,0);
 if(!Number.isFinite(total)||total<=0)throw new RangeError("Expected a finite positive total weight");
 const fractions=weights.map(w=>w/total);
 function aggregate(result,row,j,field){
   let observable=0,noFollowUp=0,early=0,detected=0,unflagged=0;
   result.byBoundary.forEach(({scores},i)=>{
     const share=fractions[i];
     if(!scores){noFollowUp+=share;return;}
     observable+=share;
     const flag=scores[j][field];
     early+=share*flag.early;
     detected+=share*flag.detected;
     unflagged+=share*Math.max(0,1-flag.early-flag.detected);
   });
   return {detected,early,unflagged,noFollowUp,conditionalDetection:observable?detected/observable:null,
     falseAlarm:row[field].heldOutFalseAlarmRate};
 }
 return {weights:weights.slice(),fractions,
   meaning:"Relative weights follow boundaries in order, conditional on one switch. No follow-up takes precedence over early flags. Detected, early, unflagged and noFollowUp partition all switches. conditionalDetection excludes dates without follow-up and is null when none remain. falseAlarm uses constant controls.",
   schedules:report.schedules.map(s=>({label:s.label,results:s.results.map(r=>({
     before:r.before,scores:r.matched.map((row,j)=>({target:row.target,
       weight:aggregate(r,row,j,"weight"),logBayesFactor:aggregate(r,row,j,"logBayesFactor")}))
   }))}))};
}

function scheduleCosts(schedules,visits,readings,pricing){
 const {visit,head,abdomen,femur,budget}=pricing??{};
 if(![visit,head,abdomen,femur,budget].every(x=>Number.isSafeInteger(x)&&x>=0))
   throw RangeError("Expected nonnegative whole cost units");
 let minimum=null;
 const ledger=schedules.map(s=>{
   const charges={visit:visit*s.visits.length,head:head*s.byMetric[0],
     abdomen:abdomen*s.byMetric[1],femur:femur*s.byMetric[2]};
   const cost=Object.values(charges).reduce((a,b)=>a+b,0);
   if(!Number.isSafeInteger(cost))throw RangeError("Schedule cost exceeds safe integer range");
   const overVisits=Math.max(0,s.visits.length-visits),overReadings=Math.max(0,s.readings-readings);
   const shortfall=Math.max(0,cost-budget);
   if(!overVisits&&!overReadings&&(minimum===null||cost<minimum))minimum=cost;
   return {label:s.label,charges,cost,overVisits,overReadings,shortfall,fits:!(overVisits||overReadings||shortfall)};
 });
 return {visit,head,abdomen,femur,budget,minimum,ledger,
   meaning:"Fictional cost units per history. Minimum is the least cost among tested schedules within the visit and reading caps, or null if none qualify. Shortfall measures the cost deficit alone."};
}

// Project the original joint size covariance onto the actual observation
// dates. Between model steps, size is assumed linear along each latent path.
function calendarUncertainty(report,site){
 const {inputs,weeks,pattern}=report.settings;
 const model=individualGrowth(inputs,weeks,[],false);
 const prior=growthPriors.get(model);
 const size=prior.length-3,target=weeks.at(-1);
 const {actualNoise,actualPersistence,transition=null}=inputs;
 const share=report.settings.generatedShare;
 let truth=null;
 if(actualNoise!==undefined||actualPersistence!==undefined||share!==undefined){
   if(!Number.isFinite(actualNoise)||actualNoise<.5||actualNoise>10||
     !Number.isFinite(actualPersistence)||Math.abs(actualPersistence)>1||
     !Number.isFinite(share)||share<0||share>1)throw RangeError("Incomplete calendar generator settings");
   // A switch after the first increment affects every subsequent link.
   const first=transition?.after===inputs.anchor.week+inputs.step;
   const generator=individualGrowth({...inputs,biasShare:0,persistence:first?transition.persistence:actualPersistence},
     weeks,[],false,first?null:transition);
   truth=growthPriors.get(generator);
   for(let m=0;m<3;m++)truth[size+m][size+m]=actualNoise**2*share;
 }
 function score(observations){
   const cov=prior.map(row=>row.slice());
   const error=truth?.map(row=>row.slice());
   for(const {week,metric:m} of observations){
     if(week===null||week>=target)continue;
     const position=(week-inputs.anchor.week)/inputs.step;
     const k=Math.floor(position)*3+m,t=position-Math.floor(position);
     const projection=row=>(1-t)*row[k]+t*row[k+3]+row[size+m];
     const column=cov.map(projection);
     const variance=projection(column)+model.readingNoise[m]**2*(1-model.biasShare);
     const gains=column.map(x=>x/variance);
     // Propagate generator residuals with the forecaster's gains. Using
     // generator-optimal gains here would hide the cost of misspecification.
     const cross=error?.map(projection);
     const innovation=error?projection(cross)+actualNoise**2*(1-share):0;
     for(let i=0;i<cov.length;i++)for(let j=0;j<cov.length;j++){
       cov[i][j]-=gains[i]*column[j];
       if(error)error[i][j]+=gains[i]*gains[j]*innovation-gains[i]*cross[j]-cross[i]*gains[j];
     }
   }
   return model.metrics.map((_,m)=>{
     const k=size-3+m;
     const width=2*1.2815515655446004*Math.sqrt(Math.max(0,cov[k][k]));
     if(!error)return {width};
     const deviation=Math.sqrt(Math.max(0,error[k][k]));
     return {width,absoluteError:deviation*Math.sqrt(2/Math.PI),
       coverage:deviation?2*growthProbability(width/(2*deviation))-1:1};
   });
 }
 const noReadings=score([]).map(r=>r.width);
 const plans=site.plans.map(plan=>{
   const schedule=report.schedules.find(s=>s.label===plan.label);
   const slots=schedule.indices.map(i=>pattern[i]);
   const visits=slots.map(s=>plan.access.scheduled.indexOf(s.week));
   const cache=new Map();
   function evaluate(actual){
     const key=JSON.stringify(actual);
     if(!cache.has(key))cache.set(key,score(slots.map((s,i)=>({metric:s.metric,week:actual[visits[i]]}))));
     return cache.get(key);
   }
   const planned=evaluate(plan.access.scheduled);
   const metrics=model.metrics.map((name,m)=>({name,planned:planned[m].width,fixed:0,rotating:0,narrower:0,wider:0,unchanged:0}));
   const performance=truth?planned.map(r=>({
     planned:{absoluteError:r.absoluteError,coverage:r.coverage},
     fixed:{absoluteError:0,coverage:0},rotating:{absoluteError:0,coverage:0}
   })):null;
   for(const [i,path] of plan.access.paths.entries()){
     const other=plan.rotating.paths[i];
     if(path.count!==other.count||path.start!==other.start||path.firstRank!==other.firstRank)
       throw RangeError("Mismatched history groups");
     const fixed=evaluate(path.actual),rotating=evaluate(other.actual);
     metrics.forEach((r,m)=>{
       r.fixed+=path.count*fixed[m].width;
       r.rotating+=path.count*rotating[m].width;
       if(performance)for(const field of ["absoluteError","coverage"]){
         performance[m].fixed[field]+=path.count*fixed[m][field]/site.histories;
         performance[m].rotating[field]+=path.count*rotating[m][field]/site.histories;
       }
       const delta=rotating[m].width-fixed[m].width;
       r[Math.abs(delta)<=1e-8?"unchanged":delta<0?"narrower":"wider"]+=path.count;
     });
   }
   for(const r of metrics){
     r.fixed/=site.histories;
     r.rotating/=site.histories;
   }
   return {label:plan.label,metrics,performance};
 });
 return {target,noReadings,plans,generator:truth?{actualNoise,actualPersistence,transition,generatedShare:share}:null,
   performanceMeaning:"Analytic expectation under Gaussian generator settings, averaged across histories in metric order. Absolute error in millimetres, coverage as a fraction for latent target sizes. Null if generator settings are unavailable.",
   meaning:"Mean individual 80% forecast interval widths in millimetres under the assumed Gaussian model with constant persistence. Linear interpolation of latent sizes between steps. Readings at or after target omitted. Counts compare rotation to fixed with tolerance 0.00000001 millimetres. No empirical accuracy or coverage inferred."};
}

// Replay simulated readings with a joint Gaussian solve, independently of
// the sequential error propagation used for the analytic comparison.
function intervalScale(scores){
 if(!scores.length||Array.from(scores).some(x=>!Number.isFinite(x)||x<0))
   throw RangeError("Expected finite nonnegative calibration errors");
 const rank=Math.ceil(.8*(scores.length+1));
 if(rank>scores.length)throw RangeError("Insufficient calibration histories");
 return scores.slice().sort((a,b)=>a-b)[rank-1];
}

function intervalResults(){
 return {count:0,inside:0,width:0,intervalScore:0};
}
function addInterval(row,error,half){
 row.count++;
 if(error<=half)row.inside++;
 row.width+=2*half;
 row.intervalScore+=2*half+10*Math.max(0,error-half);
}
function summarizeInterval(row){
 if(!row.count)return null;
 return {count:row.count,inside:row.inside,coverage:row.inside/row.count,
   width:row.width/row.count,intervalScore:row.intervalScore/row.count};
}

function calendarReplay(report,site,label,baselineNoise=3){
 if(!Number.isFinite(baselineNoise)||baselineNoise<.5||baselineNoise>10)
   throw RangeError("Baseline noise must be between 0.5 and 10 millimetres");
 const {inputs,weeks,pattern,generatedShare}=report.settings;
 const plan=site.plans.find(p=>p.label===label);
 const schedule=report.schedules.find(s=>s.label===label);
 if(!plan||!schedule)throw RangeError("Unknown calendar schedule");
 const model=individualGrowth(inputs,weeks,[],false);
 const prior=growthPriors.get(model),size=prior.length-3;
 const means=model.prior.slice(1).map(row=>row.sizes.map(x=>x.mean));
 const cache=new Map();
 function predictor(actual){
   const key=JSON.stringify(actual);
   if(cache.has(key))return cache.get(key);
   const obs=[];
   for(const index of schedule.indices){
     const {week,metric:m}=pattern[index];
     const time=actual[plan.access.scheduled.indexOf(week)];
     if(time===null||time>=weeks.at(-1))continue;
     const j=weeks.indexOf(week),t=(time-week)/inputs.step;
     if(j<0||j>=weeks.length-1||!(t>=0&&t<1))throw RangeError("Invalid replay date");
     const k=3*((week-inputs.anchor.week)/inputs.step)+m;
     obs.push({index,j,m,t,project:row=>(1-t)*row[k]+t*row[k+3]+row[size+m]});
   }
   const columns=obs.map(o=>prior.map(o.project));
   const lower=obs.map(()=>Array(obs.length).fill(0));
   for(let i=0;i<obs.length;i++)for(let j=0;j<=i;j++){
     let x=obs[i].project(columns[j]);
     if(i===j)x+=model.readingNoise[obs[i].m]**2*(1-model.biasShare);
     for(let l=0;l<j;l++)x-=lower[i][l]*lower[j][l];
     if(i===j&&!(x>0))throw RangeError("Invalid reading covariance");
     lower[i][j]=i===j?Math.sqrt(x):x/lower[j][j];
   }
   function whiten(values){
     for(let i=0;i<values.length;i++){
       for(let j=0;j<i;j++)values[i]-=lower[i][j]*values[j];
       values[i]/=lower[i][i];
     }
     return values;
   }
   const targets=model.metrics.map((_,m)=>{
     const k=size-3+m,weights=whiten(columns.map(c=>c[k]));
     const variance=prior[k][k]-weights.reduce((a,b)=>a+b*b,0);
     return {weights,half:1.2815515655446004*Math.sqrt(Math.max(0,variance))};
   });
   const attendance=actual.some((w,i)=>w!==plan.access.scheduled[i])?"disrupted":"onTime";
   const predict=(truth,values,totals,training)=>{
     // Each scheduled slot keeps its noise draw when it moves. Only the
     // simulated size at service changes. No future size enters the fit.
     const z=whiten(obs.map(({index,j,m,t})=>values[index]-means[j][m]+
       t*((truth[j+1][m]-truth[j][m])-(means[j+1][m]-means[j][m]))));
     targets.forEach(({weights,half},m)=>{
       const forecast=weights.reduce((value,w,i)=>value+w*z[i],means.at(-1)[m]);
       const error=Math.abs(forecast-truth.at(-1)[m]);
       const r=totals[m];
       if(training){
         if(!(half>0))throw RangeError("A positive interval width is required for calibration");
         r[training].push(error/half);
         r.byAttendance[attendance][training].push(error/half);
         return;
       }
       r.absoluteError+=error;
       if(error<=half)r.inside++;
       for(const key of ["all",attendance]){
         addInterval(r[key].original,error,half);
         for(const variant of variants)addInterval(r[key][variant],error,half*r.scales[variant]);
         for(const variant of grouped){
           const scale=r.byAttendance[attendance][variant];
           if(scale!==null)addInterval(r[key][variant],error,half*scale);
         }
       }
     });
   };
   cache.set(key,predict);
   return predict;
 }
 const planned=predictor(plan.access.scheduled);
 const keys=["planned","fixed","rotating"];
 const variants=["adjusted","plannedBaseline","plannedCurrent","orderBaseline"];
 const grouped=["groupCurrent","groupBaseline"];
 const trainingGroup=()=>({errors:[],baselineErrors:[]});
 const pair=()=>Object.fromEntries(["original",...variants,...grouped].map(key=>[key,intervalResults()]));
 const totals=Object.fromEntries(keys.map(key=>[key,model.metrics.map(()=>({
   absoluteError:0,inside:0,errors:[],baselineErrors:[],byAttendance:{onTime:trainingGroup(),disrupted:trainingGroup()},all:pair(),onTime:pair(),disrupted:pair()
 }))]));
 const streams=evaluationSeeds(inputs,7);
 const seeds=streams.slice(0,5),trainingSeeds=streams.slice(5);
 function replay(batches,training,actualNoise){
   const count=batches.length*2000;
   let group=0,end=plan.access.paths[0].count,n=0;
   for(const {seed,noiseSeed} of batches){
     const {samples,generated}=growthSample({...inputs,actualNoise,seed,noiseSeed},weeks,pattern,generatedShare);
     if(samples.length!==2000)throw RangeError("Unexpected calendar batch size");
     for(let i=0;i<samples.length;i++,n++){
       const rank=Math.floor((n+.5)*site.histories/count);
       while(rank>=end)end+=plan.access.paths[++group].count;
       const {truth}=samples[i],{values}=generated[i];
       planned(truth,values,totals.planned,training);
       predictor(plan.access.paths[group].actual)(truth,values,totals.fixed,training);
       predictor(plan.rotating.paths[group].actual)(truth,values,totals.rotating,training);
     }
   }
   return n;
 }
 // Reuse the same training draws across the two error levels. The
 // planned arm supplies the all-on-time counterfactual for every order.
 const trainingCount=replay(trainingSeeds,"errors",inputs.actualNoise);
 replay(trainingSeeds,"baselineErrors",baselineNoise);
 for(const key of keys)for(const row of totals[key]){
   for(const [name,group] of Object.entries(row.byAttendance)){
     const n=group.errors.length,rank=Math.ceil(.8*(n+1));
     if(n!==group.baselineErrors.length)throw RangeError("Attendance groups changed between calibration runs");
     row.byAttendance[name]={count:n,rank:rank<=n?rank:null,
       groupCurrent:rank<=n?intervalScale(group.errors):null,
       groupBaseline:rank<=n?intervalScale(group.baselineErrors):null};
   }
   row.scale=intervalScale(row.errors);
   row.scales={adjusted:row.scale,orderBaseline:intervalScale(row.baselineErrors)};
   delete row.errors;
   delete row.baselineErrors;
 }
 for(const key of keys)totals[key].forEach((r,m)=>{
   r.scales.plannedBaseline=totals.planned[m].scales.orderBaseline;
   r.scales.plannedCurrent=totals.planned[m].scale;
 });
 const count=replay(seeds,false,inputs.actualNoise);
 for(const key of keys)for(const row of totals[key]){
   row.absoluteError/=count;
   row.coverage=row.inside/count;
   for(const subset of ["all","onTime","disrupted"]){
     const scores=row[subset];
     row[subset]=scores.original.count?
       Object.fromEntries(Object.entries(scores).map(([name,value])=>[name,value.count===scores.original.count?summarizeInterval(value):null])):null;
   }
 }
 return {label,count,seeds,metrics:model.metrics,totals,
   calibration:{trainingCount,trainingSeeds,baselineNoise,currentNoise:inputs.actualNoise,
     variants:{adjusted:"Selected order, current noise",plannedBaseline:"On time, baseline noise",
       plannedCurrent:"On time, current noise",orderBaseline:"Selected order, baseline noise",
       groupCurrent:"By attendance, current noise",groupBaseline:"By attendance, baseline noise"},
     attendanceMeaning:"Group by any late or missed visit within each order. Fewer than four training histories cannot supply the requested rank. A grouped result is null if any included history lacks a fitted scale.",
     comparison:"Noise is simulated measurement standard deviation in millimetres. The same training draws are paired across settings. All scales are fixed before scoring the same current-condition evaluation histories.",
     rank:Math.ceil(.8*(trainingCount+1)),target:.8,
     meaning:"Scale learned per order and measurement from separate synthetic batches. Only interval width changes. Evaluation reports fractions covered, mean width and mean interval score in millimetres. Score adds ten times distance outside the interval to width. Disrupted means at least one late or expired appointment. Empty subsets are null."},
   meaning:"Paired synthetic trajectories using midpoint sampling of calendar ranks. Each scheduled reading keeps its error draw. Absolute error in millimetres. Inside counts latent target sizes within nominal 80% intervals. Coverage is a fraction."};
}

// Split rank intervals at both policies' service boundaries. Matching paths
// then represent identical histories without expanding individual records.
function observationAccess(groups,anchor,intake,boundaries,target,rotate=false){
 if(boundaries.length&&(!Number.isSafeInteger(target)||boundaries.some(w=>!Number.isSafeInteger(w)||w>=target)))
   throw RangeError("Change dates require a later forecast target");
 const paths=[];
 let complete=0,none=0,repeatedMisses=0;
 for(const [start,visits] of groups.entries()){
   const cuts=new Set([0,intake]);
   let cursor=0;
   const starts=visits.map(v=>{
     const first=cursor;
     cuts.add(first);
     for(const b of v.served){
       cuts.add(b.end);
       cuts.add((first+b.end)%intake);
     }
     cursor=(first+(v.served.at(-1)?.end??0))%intake;
     return first;
   });
   const ranks=[...cuts].sort((a,b)=>a-b);
   for(let i=1;i<ranks.length;i++){
     const count=ranks[i]-ranks[i-1];
     const actual=visits.map((v,j)=>{
       const position=(ranks[i-1]+intake-(rotate?starts[j]:0))%intake;
       const b=v.served.find(x=>x.end>position);
       return b?anchor+b.week-start:null;
     });
     if(actual.every(x=>x!==null))complete+=count;
     if(actual.every(x=>x===null))none+=count;
     if(actual.filter(x=>x===null).length>=2)repeatedMisses+=count;
     paths.push({start,firstRank:ranks[i-1]+1,count,actual});
   }
 }
 const scheduled=groups[0].map(v=>v.week);
 const histories=groups.length*intake;
 const changes=boundaries.map(after=>{
   const qualifies=w=>w!==null&&w>after&&w<target;
   const planned=scheduled.some(qualifies)?histories:0;
   let observed=0,wait=0;
   for(const path of paths){
     const first=path.actual.find(qualifies);
     if(first===undefined)continue;
     observed+=path.count;
     wait+=(first-after)*path.count;
   }
   return {after,planned,observed,lost:Math.max(0,planned-observed),gained:Math.max(0,observed-planned),
     without:histories-observed,meanWait:observed?wait/observed:null};
 });
 return {histories,complete,partial:histories-complete-none,none,repeatedMisses,scheduled,paths,changes,target,
   meaning:(rotate?"Resume after the last served rank in each intake. ":"Fixed ascending rank within each intake. ")+"Ranks start at one. Start is the intake calendar week. Actual pregnancy weeks align with scheduled visits and null means expired. Mean wait in weeks counts only histories with a reading strictly after the change and before the target. Access alone does not establish detection."};
}

function compareAccess(fixed,rotating){
 return fixed.changes.map(({after})=>{
   const first=path=>path.actual.find(w=>w!==null&&w>after&&w<fixed.target);
   const delta={after,gained:0,lost:0,earlier:0,later:0,sameWeek:0,neither:0};
   fixed.paths.forEach((path,i)=>{
     const a=first(path),b=first(rotating.paths[i]);
     const key=a===undefined?(b===undefined?"neither":"gained"):
       b===undefined?"lost":b<a?"earlier":b>a?"later":"sameWeek";
     delta[key]+=path.count;
   });
   return delta;
 });
}

// Process whole visits in batches. Arrival lists use ascending intake week.
// An older batch that cannot fit the remaining reading capacity stays queued.
function appointmentQueue(arrivals,slots,readings,delay,closure){
 const timeline=[],servedByDelay=Array(delay+1).fill(0);
 let pending=[],unserved=0,peakWaiting=0;
 for(let week=0;week<arrivals.length+delay;week++){
   const closed=week===closure;
   let freeSlots=closed?0:slots,freeReadings=closed?0:readings;
   const row={week,closed,due:0,onTime:0,late:0,usedReadings:0,expired:0,waiting:0};
   for(const batch of arrivals[week]??[]){
     pending.push({...batch,due:week});
     row.due+=batch.count;
   }
   for(const job of pending){
     const age=week-job.due;
     const number=Math.min(job.count,freeSlots,Math.floor(freeReadings/job.size));
     freeSlots-=number;
     freeReadings-=number*job.size;
     row.usedReadings+=number*job.size;
     servedByDelay[age]+=number;
     row[age?"late":"onTime"]+=number;
     if(number)job.served.push({week,end:job.total-job.count+number});
     job.count-=number;
     if(age===delay){
       row.expired+=job.count;
       job.count=0;
     }
     row.waiting+=job.count;
   }
   pending=pending.filter(job=>job.count);
   peakWaiting=Math.max(peakWaiting,row.waiting);
   unserved+=row.expired;
   timeline.push(row);
 }
 return {timeline,servedByDelay,onTime:servedByDelay[0],late:servedByDelay.slice(1).reduce((a,b)=>a+b,0),unserved,peakWaiting};
}

// Calendar week zero is the first intake's anchor. Count requested work
// without moving missed readings into later weeks or scoring unserved cases.
function sharedCalendar(report,study,{intake,weeks,slots,readings,funds,delay=0,closure=-1}){
 if(!Number.isInteger(delay)||delay<0||delay>3||!Number.isInteger(closure)||closure< -1||closure>80)
   throw RangeError("Invalid queue setting");
 const limits={intake:10000,weeks:52,slots:1000000,readings:1000000,funds:1000000000000};
 for(const [key,value] of Object.entries({intake,weeks,slots,readings,funds})){
   if(!Number.isSafeInteger(value)||value<(["intake","weeks"].includes(key)?1:0)||value>limits[key])
     throw RangeError("Invalid calendar setting "+key);
 }
 const {pattern,inputs}=report.settings;
 const anchor=inputs.anchor.week;
 const histories=intake*weeks;
 const plans=[];
 for(const [k,schedule] of report.schedules.entries()){
   const charge=study.costs.ledger[k];
   if(!charge.fits)continue;
   const offsets=new Map();
   for(const index of schedule.indices){
     const offset=pattern[index].week-anchor;
     offsets.set(offset,(offsets.get(offset)||0)+1);
   }
   const last=weeks-1+Math.max(...offsets.keys());
   const calendar=Array.from({length:last+1},(_,week)=>({week,visits:0,readings:0}));
   const arrivals=calendar.map(()=>[]);
   const groups=Array.from({length:weeks},()=>[]);
   const ordered=[...offsets].sort(([a],[b])=>a-b);
   for(let start=0;start<weeks;start++)for(const [offset,count] of ordered){
     const served=[];
     groups[start].push({week:anchor+offset,served});
     arrivals[start+offset].push({size:count,count:intake,total:intake,served});
     const row=calendar[start+offset];
     row.visits+=intake;
     row.readings+=intake*count;
   }
   let missedSlots=0,excessReadings=0,peakVisits=0,peakReadings=0;
   for(const row of calendar){
     peakVisits=Math.max(peakVisits,row.visits);
     peakReadings=Math.max(peakReadings,row.readings);
     row.extraSlots=Math.max(0,row.visits-slots);
     row.extraReadings=Math.max(0,row.readings-readings);
     missedSlots+=row.extraSlots;
     excessReadings+=row.extraReadings;
   }
   const cost=histories*charge.cost;
   if(!Number.isSafeInteger(cost))throw RangeError("Calendar cost exceeds safe integer range");
   const shortfall=Math.max(0,cost-funds);
   const maxIntake=Math.min(Math.floor(slots/(peakVisits/intake)),Math.floor(readings/(peakReadings/intake)),
     charge.cost?Math.floor(funds/(weeks*charge.cost)):Infinity);
   const queue=appointmentQueue(arrivals,slots,readings,delay,closure);
   const access=observationAccess(groups,anchor,intake,report.boundaries??[],report.settings.weeks?.at(-1)??null);
   const rotating=observationAccess(groups,anchor,intake,report.boundaries??[],report.settings.weeks?.at(-1)??null,true);
   const rotationEffect=compareAccess(access,rotating);
   plans.push({label:schedule.label,cost,shortfall,calendar,queue,access,rotating,rotationEffect,peakVisits,peakReadings,missedSlots,excessReadings,
     maxIntake,fits:!(missedSlots||excessReadings||shortfall)});
 }
 return {intake,weeks,slots,readings,funds,histories,anchor,plans,delay,closure,
   queueMeaning:"Separate capacity stress test. Closure -1 means none. Delay is the maximum wait in weeks. Serve oldest fitting whole visit first, then earlier intake. Funding and capture are unchanged baseline measures. servedByDelay counts visits by weeks waited from zero. Unserved counts visits that expired.",
   meaning:"One site, identical schedule for every history. Week zero is the first anchor. Weekly capacity resets. Funds cover the entire horizon in fictional units. Each deficit is separate. No rescheduling. maxIntake is the largest constant weekly intake for this duration under these limits."};
}

// The gap to a fixed competitor is linear in the replacement distribution.
// Maximizing over its vertices and over feasible competitors gives the exact bound.
function scheduleSensitivity(report,{visits,readings,shift,detector,target,pricing}){
 if(![visits,readings].every(x=>Number.isSafeInteger(x)&&x>=0)||
    !Number.isFinite(shift)||shift<0||shift>1||
    !["weight","logBayesFactor"].includes(detector))throw RangeError("Invalid schedule constraints");
 const {schedules,boundaries,unknownTiming}=report;
 if(!unknownTiming||!schedules.length)throw RangeError("No weighted comparison");
 const costs=pricing===undefined?null:scheduleCosts(schedules,visits,readings,pricing);
 const eligible=schedules.filter((s,k)=>costs?costs.ledger[k].fits:s.visits.length<=visits&&s.readings<=readings);
 const directions=schedules[0].results.map(({before,matched},i)=>{
   const j=matched.findIndex(row=>row.target===target);
   if(j<0)throw RangeError("Unknown false-alarm target");
   const rows=eligible.map(s=>{
     const result=s.results[i];
     const byDate=result.byBoundary.map(x=>x.scores===null?0:x.scores[j][detector].detected);
     const captured=byDate.reduce((sum,x,k)=>sum+x*unknownTiming.fractions[k],0);
     return {label:s.label,visits:s.visits.length,readings:s.readings,captured,byDate,
       falseAlarm:result.matched[j][detector].heldOutFalseAlarmRate};
   });
   for(const row of rows){
     row.worstGap=0;
     row.witness=null;
     for(const other of rows)for(const [k,date] of boundaries.entries()){
       const gap=(1-shift)*(other.captured-row.captured)+shift*(other.byDate[k]-row.byDate[k]);
       if(gap>row.worstGap){
         row.worstGap=gap;
         row.witness={competitor:other.label,after:shift?date:null};
       }
     }
   }
   return {before,rows};
 });
 return {visits,readings,shift,detector,target,costs,directions,
   meaning:"Per history, excluding anchor. Replace the given fraction of unknownTiming with any distribution over boundaries. Worst gap is the largest capture advantage of any other feasible schedule under the same mix. Missing follow-up contributes zero capture. Witness gives one maximizing competitor and replacement date. False alarms are reported separately."};
}

function* scheduleStudy(configuration){
 const settings=structuredClone(configuration);
 const {inputs,weeks,pattern,generatedShare}=settings;
 const after=inputs.anchor.week+2*inputs.step;
 const {schedules,timing}=readingSchedules(pattern,after);
 const seeds=evaluationSeeds(inputs);
 const boundaries=scheduleBoundaries(inputs,weeks);
 const report={settings,after,seeds,schedules,timing,boundaries,
   meaning:"Fixed paired stress test with persistence +0.8 or -0.8 held constant or reversed after each listed boundary. matched uses the earliest boundary. byBoundary reuses its held-out rules. Early flags occur at or before the change. Detected means the first flag occurred later. Null scores mean no subsequent observation. Each schedule uses a subset of the same readings. Visits and readings exclude the anchor. Indices refer to settings.pattern starting at zero. Rates are fractions. Each held-out cutoff uses only controls from the other four batches. Weight is a probability and logBayesFactor is the natural logarithm of the likelihood ratio. Cutoff ties receive fractional credit."};
 if(!schedules.length)return report;
 const predictors=schedules.map(s=>changeForecast(inputs,weeks,s.indices.map(i=>pattern[i])));
 for(const before of [.8,-.8]){
   const batches=schedules.map(()=>[]);
   for(const {index,seed,noiseSeed} of seeds){
     const paired=schedules.map(()=>({index,constant:[],switched:[]}));
     for(const switched of [false,true]){
       const fresh={...inputs,seed,noiseSeed,actualPersistence:before,transition:switched?{after,persistence:-before}:null};
       const {generated}=growthSample(fresh,weeks,pattern,generatedShare);
       for(const [k,schedule] of schedules.entries()){
         const dest=paired[k][switched?"switched":"constant"];
         for(const {values} of generated){
           const rows=predictors[k].byVisit(schedule.indices.map(i=>values[i])).filter(x=>x.eligible);
           dest.push({weight:Math.max(...rows.map(x=>x.weight)),logBayesFactor:Math.max(...rows.map(x=>x.logBayesFactor))});
         }
       }
       yield 1;
     }
     paired.forEach((row,k)=>batches[k].push(row));
   }
   const results=schedules.map((schedule,k)=>{
     schedule.results??=[];
     const count=batches[k].reduce((n,b)=>n+b.constant.length,0);
     const result={before,count,matched:matchedDetection(batches[k]),byBoundary:[]};
     schedule.results.push(result);
     return result;
   });
   for(const boundary of boundaries){
     const active=[];
     for(const [k,result] of results.entries()){
       const later=schedules[k].visits.filter(w=>w>boundary);
       const scores=later.length?result.matched.map(row=>{
         const stats={target:row.target};
         for(const field of ["weight","logBayesFactor"]){
           stats[field]={early:0,detected:boundary===after?row[field].heldOutDetectionRate:0,
             falseAlarm:row[field].heldOutFalseAlarmRate};
         }
         return stats;
       }):null;
       result.byBoundary.push({after:boundary,later,scores});
       if(scores&&boundary!==after)active.push(k);
     }
     if(!active.length)continue;
     for(const {index,seed,noiseSeed} of seeds){
       const fresh={...inputs,seed,noiseSeed,actualPersistence:before,transition:{after:boundary,persistence:-before}};
       const {generated}=growthSample(fresh,weeks,pattern,generatedShare);
       for(const k of active){
         const result=results[k],scenario=result.byBoundary.at(-1);
         const tests=result.matched.flatMap((row,i)=>["weight","logBayesFactor"].map(field=>({
           field,rule:row[field].heldOut.find(f=>f.testIndex===index).rule,stats:scenario.scores[i][field]
         })));
         for(const {values} of generated){
           const rows=predictors[k].byVisit(schedules[k].indices.map(i=>values[i]));
           for(const {field,rule,stats} of tests){
             const flag=scoreFirstFlag(rows,field,rule,boundary);
             stats.early+=flag.early;
             stats.detected+=flag.detected;
           }
         }
       }
       yield 1;
     }
     for(const k of active)for(const score of results[k].byBoundary.at(-1).scores){
       for(const field of ["weight","logBayesFactor"]){
         score[field].early/=results[k].count;
         score[field].detected/=results[k].count;
       }
     }
   }
 }
 report.unknownTiming=weightedSchedules(report,boundaries.map(()=>1));
 return report;
}

function* detectionStudy(configuration){
 const settings=structuredClone(configuration);
 const {inputs,weeks,pattern,generatedShare}=settings;
 const forecast=changeForecast(inputs,weeks,pattern);
 const after=inputs.anchor.week+2*inputs.step;
 const visits=[...new Set(pattern.map(x=>x.week))].filter(week=>week>after);
 const thresholds=[.25,.5,.75,.9],evidenceThresholds=[1.5,2,3,10];
 const changePrior=inputs.changePrior??.5;
 const priorByVisit=visits.map(week=>changePrior*(week-after)/(weeks.at(-1)-after));
 const report={settings,after,visits,priorByVisit,thresholds,evidenceThresholds,batches:[],summary:[],
   meaning:"Fixed paired stress test. Simulated persistence starts at either +0.8 or -0.8 and stays constant or reverses after the first eligible boundary. Weight sums only changes before each included visit. At or above the threshold counts once per history. No eligible visit means no comparison. evidenceCounts compares equally averaged likelihoods of past changes versus constant patterns. Evidence thresholds are dimensionless Bayes factors. matched ranks each history by its peak eligible score. The pooled cutoff uses all constant histories in that direction. Each heldOut cutoff excludes the entire test batch. Scores above the cutoff count fully and equal scores contribute tieFraction in expectation. logBayesFactor cutoffs use natural logarithms. All rates are fractions."};
 if(!visits.length)return report;
 const seeds=evaluationSeeds(inputs),scores=[];
 for(const {index,seed,noiseSeed} of seeds)for(const before of [.8,-.8]){
   const empty=threshold=>({threshold,falseAlarms:0,detections:0,
     firstFalse:visits.map(()=>0),firstDetection:visits.map(()=>0)});
   const counts=thresholds.map(empty),evidenceCounts=evidenceThresholds.map(empty);
   const paired={index,before,constant:[],switched:[]};
   scores.push(paired);
   let count=0;
   for(const switched of [false,true]){
     const fresh={...inputs,seed,noiseSeed,actualPersistence:before,
       transition:switched?{after,persistence:-before}:null};
     const {generated}=growthSample(fresh,weeks,pattern,generatedShare);
     if(count&&count!==generated.length)throw RangeError("Unpaired histories");
     count=generated.length;
     for(const {values} of generated){
       const rows=forecast.byVisit(values).filter(row=>row.eligible);
       paired[switched?"switched":"constant"].push({
         weight:Math.max(...rows.map(x=>x.weight)),
         logBayesFactor:Math.max(...rows.map(x=>x.logBayesFactor))
       });
       for(const group of [counts,evidenceCounts])for(const row of group){
         const first=group===counts?rows.findIndex(x=>x.weight>=row.threshold):
           rows.findIndex(x=>x.logBayesFactor>=Math.log(row.threshold));
         if(first<0)continue;
         if(switched){row.detections++;row.firstDetection[first]++;}
         else{row.falseAlarms++;row.firstFalse[first]++;}
       }
     }
     yield 1;
   }
   report.batches.push({index,seed,noiseSeed,before,count,counts,evidenceCounts});
 }
 for(const before of [.8,-.8]){
   const batches=report.batches.filter(b=>b.before===before);
   const count=batches.reduce((s,b)=>s+b.count,0);
   const aggregate=(cutoffs,group)=>cutoffs.map((threshold,i)=>{
     const sum=key=>visits.map((_,j)=>batches.reduce((s,b)=>s+b[group][i][key][j],0));
     const firstDetection=sum("firstDetection"),firstFalse=sum("firstFalse");
     const detections=firstDetection.reduce((a,b)=>a+b,0),falseAlarms=firstFalse.reduce((a,b)=>a+b,0);
     return {threshold,firstDetection,firstFalse,detections,falseAlarms,misses:count-detections,
       detectionRate:detections/count,falseAlarmRate:falseAlarms/count};
   });
   report.summary.push({before,count,matched:matchedDetection(scores.filter(b=>b.before===before)),counts:aggregate(thresholds,"counts"),evidenceCounts:aggregate(evidenceThresholds,"evidenceCounts")});
 }
 return report;
}

function* evaluateGrowth(configuration,withChange=true){
 const settings=structuredClone(configuration);
 if(settings.inputs.retention===undefined)settings.inputs.retention=.5;
 const {inputs,weeks,pattern,generatedShare}=settings;
 // The replay needs the mask and covariance only. No exploratory values enter.
 const mask=pattern.map(({week,metric})=>({week,metric,value:inputs.anchor.sizes[metric]}));
 const selected=individualGrowth(inputs,weeks,mask,false);
 const adapt=adaptiveGrowth(inputs,weeks,mask);
 const change=withChange?changeForecast(inputs,weeks,mask):null;
 const checks=[];
 const independent=inputs.biasShare?individualGrowth({...inputs,biasShare:0},weeks,mask,false):selected;
 const batches=[];
 for(const {index,...seeds} of evaluationSeeds(inputs)){
   const {generated,samples}=growthSample({...inputs,...seeds},weeks,mask,generatedShare);
   const reference=scoreGrowth(independent,generated,samples);
   if(change)checks.push({index,...scoreChange(change,generated,samples,inputs.step)});
   batches.push({index,...seeds,count:samples.length,persistenceErrors:scoreAdaptive(adapt,generated,samples,inputs.step),independent:reference,
     selected:independent===selected?reference:scoreGrowth(selected,generated,samples)});
   yield index;
 }
 const summary={};
 for(const key of ["sizes","rates","offsets"])summary[key]=selected.metrics.map((_,m)=>{
   const average=values=>values.reduce((a,b)=>a+b,0)/values.length;
   const stats=group=>({
     absoluteError:average(batches.map(b=>b[group][key][m].absoluteError)),
     width:batches[0][group][key][m].width,
     coverage:average(batches.map(b=>b[group][key][m].inside/b.count))
   });
   const changes=batches.map(b=>b.selected[key][m].absoluteError-b.independent[key][m].absoluteError);
   const intervalStats=name=>{
     const rows=batches.map(b=>b.persistenceErrors[key][m].intervals[name]);
     return {width:average(rows.map(x=>x.width)),coverage:average(rows.map((x,i)=>x.inside/batches[i].count)),
       intervalScore:average(rows.map(x=>x.intervalScore))};
   };
   const errors=key==="offsets"?{}:{persistenceErrors:{
     intervals:{equal:intervalStats("equal"),adaptive:intervalStats("adaptive"),discounted:intervalStats("discounted")},
     discounted:average(batches.map(b=>b.persistenceErrors[key][m].discounted)),
     equal:average(batches.map(b=>b.persistenceErrors[key][m].equal)),
     adaptive:average(batches.map(b=>b.persistenceErrors[key][m].adaptive))}};
   return {...errors,independent:stats("independent"),selected:stats("selected"),
     meanChange:average(changes),minimumChange:Math.min(...changes),maximumChange:Math.max(...changes)};
 });
 let changeStudy=null;
 if(change){
   changeStudy={batches:checks,changePrior:inputs.changePrior??.5,meaning:"At most one persistence change. Model weight includes possible future changes. Errors, widths and scores are means. Coverage is a fraction."};
   for(const key of ["sizes","rates"])changeStudy[key]=[0,1,2].map(m=>{
     const avg=name=>checks.reduce((s,b)=>s+b[key][m][name],0)/checks.length;
     return {absoluteError:avg("absoluteError"),intervalScore:avg("intervalScore"),width:avg("width"),coverage:avg("inside")/batches[0].count};
   });
 }
 return {settings,changeStudy,metrics:selected.metrics,batches,summary,count:batches.reduce((n,b)=>n+b.count,0),
   meaning:"Five fixed synthetic batches. persistenceErrors gives mean absolute errors of equal, adaptive and discounted persistence forecasts using the selected measurement model and candidates -0.8, 0 and 0.8. Discounted weights retain a fraction of previous log evidence once per included visit. Mixture intervals use the 10th and 90th percentiles. Mean interval score is width plus ten times distance outside. Change equals selected minus independent mean absolute error. Sizes and offsets in millimetres, rates in millimetres per week. Coverage is a fraction. Inside counts targets in the central 80% interval. Reusing batches for tuning makes results exploratory."};
}
// Switch one factor at a time in all 24 orders. A mask records which
// settings have moved from the reference to the selected scenario.
function* growthFactors(configuration){
 const source=structuredClone(configuration);
 const factors=["Readings","Simulated error","Assumed error","Growth persistence"];
 const full=source.weeks.slice(0,-1).flatMap(week=>[0,1,2].map(metric=>({week,metric})));
 const scenarios=[];
 for(let mask=0;mask<16;mask++){
   const inputs={...source.inputs};
   if(!(mask&2))inputs.actualNoise=6;
   if(!(mask&4))inputs.readingNoise=[6,6,6];
   if(!(mask&8)){
     inputs.actualPersistence=inputs.persistence;
     inputs.transition=null;
   }
   const run=evaluateGrowth({...source,pattern:mask&1?source.pattern:full,inputs},mask===15);
   const report=yield* run;
   scenarios.push({mask,changed:factors.filter((_,i)=>mask&(1<<i)),...report});
 }
 const effects={};
 for(const key of ["sizes","rates","offsets"])effects[key]=scenarios[0].metrics.map((_,m)=>{
   const gap=i=>scenarios[i].summary[key][m].meanChange;
   return factors.map((factor,i)=>{
     const bit=1<<i;
     const comparisons=[];
     for(let from=0;from<16;from++){
       if(from&bit)continue;
       const to=from|bit;
       const change=gap(to)-gap(from);
       // Number of orders having precisely this set of preceding factors.
       const orders=[6,2,2,6][scenarios[from].changed.length];
       comparisons.push({from,to,change,orders});
     }
     const shifts=comparisons.map(x=>x.change);
     return {factor,comparisons,alone:shifts[0],last:shifts.at(-1),
       minimum:Math.min(...shifts),maximum:Math.max(...shifts),
       contribution:comparisons.reduce((sum,x)=>sum+x.change*x.orders,0)/24};
   });
 });
 return {...scenarios[15],factorStudy:{factors,scenarios,effects,
   meaning:"Each mask bit switches one factor from reference to current, starting at the least significant bit in factors order. Effects measure changes in the selected minus independent mean absolute error gap. Contributions average marginal changes over 24 orders. Minimum and maximum span eight backgrounds, not confidence bounds. All scenarios reuse the same five seed pairs."}};
}
if(typeof module!=="undefined")module.exports={intervalScale,calendarReplay,calendarUncertainty,sharedCalendar,scheduleSensitivity,weightedSchedules,scoreFirstFlag,readingSchedules,scheduleStudy,matchedDetection,detectionStudy,changeForecast,growthInterval,growthProbability,individualGrowth,adaptiveGrowth,scoreAdaptive,syntheticReadings,scoreGrowth,evaluateGrowth,growthFactors};

function individualChart(result,m,rates,index){
 const skip=rates?1:0,key=rates?"rates":"sizes";
 const rows=result.updated.slice(skip),prior=result.prior.slice(skip);
 const values=rows.map(r=>r[key][m]);
 const samples=result.paths.map(path=>rows.map((_,j)=>rates?(path[j+1][m]-path[j][m])/result.step:path[j][m]));
 const dots=rates?[]:result.updates.filter(u=>u.metric===m);
 const range=[...values.flatMap(f=>[f.low,f.high]),...prior.map(r=>r[key][m].mean),...samples[index],...dots.map(d=>d.value)];
 const low=Math.floor(Math.min(...range))-1,high=Math.ceil(Math.max(...range))+1;
 const x=w=>58+342*(w-rows[0].week)/(rows.at(-1).week-rows[0].week);
 const y=v=>206-180*(v-low)/(high-low);
 const points=arr=>arr.map((v,j)=>x(rows[j].week)+","+y(v)).join(" ");
 const line=(v,color,width,extra="")=>'<polyline points="'+points(v)+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" '+extra+'/>';
 return '<svg viewBox="0 0 430 250" role="img" aria-label="Conditional growth trajectories by week" fill="#dcebe8" font-size="15">'+
   [low,(low+high)/2,high].map(v=>'<text x="49" y="'+(y(v)+5)+'" text-anchor="end">'+v+'</text><path stroke="#426064" d="M54 '+y(v)+'H405"/>').join("")+
   rows.map(r=>'<text text-anchor="middle" x="'+x(r.week)+'" y="234">'+r.week+'</text>').join("")+
   '<polygon fill="#81e5c3" opacity=".18" points="'+points(values.map(f=>f.high))+' '+points(values.map(f=>f.low)).split(" ").reverse().join(" ")+'"/>'+
   '<clipPath id="individualClip"><rect x="53" y="20" width="353" height="191"/></clipPath><g clip-path="url(#individualClip)">'+
   samples.slice(0,32).map(v=>line(v,"#a9ede4",1,'opacity=".13"')).join("")+'</g>'+
   line(prior.map(r=>r[key][m].mean),"#c7bfff",2,'stroke-dasharray="6 5"')+
   line(samples[index],"#ffc289",2)+line(values.map(f=>f.mean),"#89edca",3)+
   dots.map(d=>'<circle cx="'+x(d.week)+'" cy="'+y(d.value)+'" r="5" fill="#fff" stroke="#163136" stroke-width="2"/>').join("")+'</svg>';
}

function bindIndividual(result,samples){
 const panel=el("individualGrowth");
 const weeks=result.weeks.map(r=>r.week),inputs=result.inputs;
 panel.innerHTML='<h3>One pregnancy · 2,000 possible trajectories</h3>'+
   '<p>Select a fictional history, then choose which readings to reveal. Each update re-estimates earlier sizes and projects later growth using the fixed persistence setting. The final visit stays hidden.</p>'+
   '<label class="control">History <output id="individualNumber"></output><input id="individualId" type="range" min="1" max="2000" value="1"></label>'+
   '<label>Readings through <select id="individualThrough">'+[inputs.anchor.week,...weeks.slice(0,-1)].map(w=>'<option value="'+w+'">Week '+w+'</option>').join("")+'</select></label>'+
   '<table><thead><tr><th>Week</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody>'+
   weeks.slice(0,-1).map(w=>'<tr><td>'+w+'</td>'+["Head","Abdomen","Femur"].map(name=>'<td><input type="checkbox" checked style="width:auto" aria-label="'+name+' week '+w+'"></td>').join("")+'</tr>').join("")+'</tbody></table>'+
   '<h4>Generate a measurement scenario</h4>'+
   '<label class="control">Simulated persistent share <output id="generatedShareValue"></output><input id="generatedShare" type="range" min="0" max="100" step="5" value="0"></label>'+
   '<p>This changes the fictional readings for this experiment alone. Each history has its own constant offset per measurement. The total simulated standard deviation stays at '+inputs.actualNoise+' millimetres. Zero restores the original readings.</p>'+
   '<h4>How much do you trust each reading?</h4>'+
   '<p>Set the assumed error standard deviation in millimetres. Smaller values give a reading more weight. The fictional measurements and starting uncertainty stay fixed.</p>'+
   ["Head circumference","Abdominal circumference","Femur length"].map((label,i)=>
     '<label class="control">'+label+' <output id="precisionValue'+i+'"></output><input id="precision'+i+'" type="range" min="0.5" max="10" step="0.1" value="'+inputs.noise+'"></label>').join("")+
   '<label class="control">Assumed persistent share of error variance <output id="biasValue"></output><input id="biasShare" type="range" min="0" max="95" step="5" value="0"></label>'+
   '<p>Each measurement can have its own constant offset across follow-up visits. Increasing this share reduces random error at each visit while keeping total error variance fixed. The anchor stays independent.</p>'+
   '<button id="resetPrecision">Restore independent errors at '+inputs.noise+' millimetres</button><br>'+
   '<label class="control">Older evidence retained per included visit <output id="growthRetentionValue"></output><input type="range" min="0" max="1" step="0.1" value="'+inputs.retention+'" id="growthRetention"></label>'+
   '<p>Discounted weights give older visits less influence when comparing growth patterns. Zero uses only the most recent visit’s evidence. At 100% the weights match Adaptive. Each growth model still uses all included readings.</p>'+
   '<label class="control">Starting weight for one change <output id="changePriorValue"></output><input type="range" min="0" max="100" step="5" value="50" id="changePrior"></label>'+
   '<p>Zero keeps growth persistence constant. At 100% every candidate switches once. This experiment uses all included evidence and ignores the simulated switch schedule.</p>'+
   '<label>Measure <select id="individualMetric"><option>Head circumference</option><option>Abdominal circumference</option><option>Femur length</option></select></label> '+
   '<label>Show <select id="individualKind"><option>Size</option><option>Growth rate</option></select></label>'+
   '<label class="control">Trajectory <output id="individualPathNumber"></output><input id="individualPath" type="range" min="1" max="2000" value="1"></label>'+
   '<div id="individualPlot"></div><button id="individualSave">Export conditional trajectories</button>'+
   '<h4>Check five additional batches</h4>'+
   '<p>Freeze this reading pattern and these assumptions for 10,000 other fictional histories. Each run uses the same five sets of seeds. Tuning against them makes the comparison exploratory.</p>'+
   '<button id="growthCheck">Check 10,000 histories</button> <button id="growthCancel" disabled>Cancel</button> <button id="growthReport" disabled>Export batch results</button>'+
   '<p>Compare all 16 combinations against a reference with every follow-up reading before the final visit, simulated and assumed reading errors of 6 millimetres each, and simulated growth persistence fixed at the forecast setting. Both persistent error shares stay at your settings.</p>'+
   '<button id="growthFactors">Compare four factors</button>'+
   '<h4>How often does the model flag a change?</h4>'+
   '<p>Pair constant histories with histories that reverse persistence after week '+(inputs.anchor.week+2*inputs.step)+'. This separate test uses both directions between +0.8 and −0.8, regardless of the simulated schedule above. It keeps your reading pattern, starting weight and measurement settings.</p>'+
   '<button id="testChanges">Check detections and false alarms</button>'+
   '<h4>How much does measurement access matter?</h4>'+
   '<p>Compare your selected schedule with fewer visits or fewer measurements in the paired test above. Compare change dates with the same schedules and starting random draws. Resource counts exclude the starting scan.</p>'+
   '<button id="compareSchedules">Compare reading schedules</button>'+
   '<p id="growthProgress" role="status"></p><div id="growthComparison"></div>';
 const id=el("individualId"),through=el("individualThrough"),metric=el("individualMetric"),kind=el("individualKind"),path=el("individualPath");
 const boxes=Array.from(panel.querySelectorAll('input[type="checkbox"]'));
 through.selectedIndex=1;
 const controls=[0,1,2].map(i=>el("precision"+i));
 const bias=el("biasShare");
 const generator=el("generatedShare"),retain=el("growthRetention");
 const priorControl=el("changePrior");
 let current,shared,independent,observations,generated,study,adaptive,change;
 const check=el("growthCheck"),cancel=el("growthCancel"),save=el("growthReport"),progress=el("growthProgress"),comparisonPanel=el("growthComparison");
 const compare=el("growthFactors"),detect=el("testChanges"),access=el("compareSchedules");
 let revision=0,report=null;
 function clearReport(){
   revision++;
   report=null;
   cancel.disabled=save.disabled=true;
   check.disabled=compare.disabled=detect.disabled=access.disabled=false;
   progress.textContent="";
   comparisonPanel.replaceChildren();
 }
 function showSchedules(){
   const {schedules,timing,after}=report;
   if(!schedules.length){
     comparisonPanel.innerHTML='<p id="scheduleEmpty">No eligible schedule. Select a reading after week '+after+' and before the final forecast visit.</p>';
     return;
   }
   if(el("scheduleResults"))return;
   function capOptions(max){
     return Array.from({length:max+1},(_,n)=>'<option '+(n===max?'selected':'')+'>'+n+'</option>').join("");
   }
   comparisonPanel.innerHTML='<div id="scheduleResults"><h4>Access and detection</h4>'+
     '<p>'+timing+' Schedules that repeat another selection or have no eligible follow-up are omitted.</p>'+
     '<label>Change after <select id="scheduleBoundary">'+report.boundaries.map(w=>'<option value="'+w+'">Week '+w+'</option>').join("")+'<option value="unknown">Unknown · weighted</option></select></label> '+
     '<label>Detector <select id="scheduleDetector"><option value="logBayesFactor">Bayes factor</option><option value="weight">Past change weight</option></select></label> '+
     '<label>False-alarm target <select id="scheduleTarget">'+schedules[0].results[0].matched.map(row=>'<option value="'+row.target+'" '+(row.target===.05?"selected":"")+'>'+row.target*100+'%</option>').join("")+'</select></label>'+
     '<p>Each direction uses 10,000 paired histories. Each cutoff is set on four batches and tested on the fifth. False alarms are measured on constant histories and detections on switching histories. Compare both rates because the observed false alarms may differ.</p>'+
     '<p>For switching histories, Early means the first flag occurred at or before the change. Detected means the first flag came later. Each rate uses all switching histories. No follow-up means the schedule cannot observe that change. The same cutoffs apply across dates.</p>'+
     '<div id="dateMix" hidden><p>Assume one change. Set relative weights for the possible dates. Equal weights are an illustration. Shares update immediately.</p>'+
     report.boundaries.map(w=>'<label>After week '+w+' <input type="range" min="0" max="100" value="50"> <output></output></label>').join(" ")+
     '<button type="button" id="equalDates">Equal weights</button>'+
     '<p>Captured counts detections across all changes. With follow-up uses only changes with a later reading. A dash means none qualify. No follow-up takes precedence over early flags. Export includes the current mix.</p>'+
     '<h5>Resource limits per history</h5>'+
     '<label>Maximum visits <select id="visitCap">'+capOptions(schedules[0].visits.length)+'</select></label> '+
     '<label>Maximum readings <select id="readingCap">'+capOptions(schedules[0].readings)+'</select></label> '+
     '<p>Fictional cost units per history. Each visit adds one shared charge. Each reading adds its own charge.</p>'+
     [["visit","Per visit",4],["head","Head",1],["abdomen","Abdomen",1],["femur","Femur",1],
       ["budget","Budget",4*schedules[0].visits.length+schedules[0].readings]].map(([key,label,value])=>
       '<label>'+label+' <input type="number" min="0" max="1000000" step="1" required data-charge="'+key+'" value="'+value+'"></label> ').join("")+
     '<label>Share of timing mix to replace <input type="range" id="dateShift" min="0" max="100" value="25"> <output id="shiftValue"></output></label>'+
     '<p>Keep the remaining share fixed. Move the replacement share anywhere on the calendar, including dates with zero starting weight. The largest gap shows how far a schedule could fall behind another within budget, in percentage points of changes captured. False alarms are shown separately.</p><div id="budgetComparison"></div>'+
     '<h5>Shared hospital calendar</h5><p>Apply one schedule to every new history at a single site. Week zero is the first intake at pregnancy week '+report.settings.inputs.anchor.week+'. Capacity resets each week. Funding covers all weeks, including visits after intake ends.</p>'+
     [["intake","New histories per week",10,1,10000],["weeks","Intake weeks",8,1,52],
      ["slots","Weekly visit slots",20,0,1000000],["readings","Weekly readings",60,0,1000000],
      ["funds","Total cost units available",2500,0,1000000000000]].map(([key,label,value,min,max])=>
       '<label>'+label+' <input type="number" required step="1" data-calendar="'+key+'" min="'+min+'" max="'+max+'" value="'+value+'"></label> ').join("")+
     '<h5>Appointment queue stress test</h5><p>Allow a short delay or close the site for one calendar week. These settings apply only to the queue. The original funding, demand and detection calculations stay fixed.</p>'+
     '<label>Maximum wait in weeks <input type="number" data-calendar="delay" min="0" max="3" required value="1"></label> '+
     '<label>Closure week (−1 for none) <input type="number" data-calendar="closure" min="-1" max="80" required value="-1"></label>'+
     '<div id="calendarComparison"></div></div>'+
     '<div id="scheduleRates"></div>'+
     '<details><summary>Inspect visits and reading counts</summary><table><thead><tr><th>Schedule</th><th>Weeks</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody>'+
     schedules.map(s=>'<tr><td>'+s.label+'</td><td>'+s.visits.join(", ")+'</td>'+s.byMetric.map(n=>'<td>'+n+'</td>').join("")+'</tr>').join("")+
     '</tbody></table></details><p>Counts are per history. They measure use of these simulated resources. No monetary costs or clinical recommendations are inferred.</p></div>';
   const detector=el("scheduleDetector"),target=el("scheduleTarget"),boundary=el("scheduleBoundary");
   const pct=x=>(100*x).toFixed(2)+"%";
   const mix=el("dateMix"),sliders=[...mix.querySelectorAll("input[type=range]:not(#dateShift)")];
   function updateMix(){
     const weights=sliders.map(x=>x.valueAsNumber);
     report.unknownTiming=weights.some(Boolean)?weightedSchedules(report,weights):null;
     mix.querySelectorAll("output:not(#shiftValue)").forEach((o,i)=>o.value=report.unknownTiming?pct(report.unknownTiming.fractions[i]):"—");
     render();
   }
   mix.oninput=updateMix;
   function budgetView(){
     const inputs=[...mix.querySelectorAll("[data-charge]")];
     if(inputs.some(x=>!x.validity.valid)){
       save.disabled=true;
       return '<p role="alert">Enter whole costs and budget from 0 to 1,000,000 to compare and export.</p>';
     }
     const pricing=Object.fromEntries(inputs.map(x=>[x.dataset.charge,x.valueAsNumber]));
     const study=scheduleSensitivity(report,{pricing,visits:Number(el("visitCap").value),readings:Number(el("readingCap").value),
       shift:el("dateShift").valueAsNumber/100,detector:detector.value,target:Number(target.value)});
     report.sensitivity=study;
     const {minimum,budget,ledger}=study.costs;
     if(minimum===null)return '<p id="noBudgetFit">No tested schedule fits the visit and reading limits. More funding alone cannot resolve this.</p>';
     if(minimum>budget)return '<p id="noBudgetFit">The least expensive tested schedule within the count limits costs '+minimum+' units. Short by '+(minimum-budget)+(minimum-budget===1?' unit.':' units.')+'</p>';
     const costByLabel=new Map(ledger.map(row=>[row.label,row.cost]));
     return '<p id="costSummary">'+study.directions[0].rows.length+' of '+ledger.length+' schedules fit. Minimum cost within the count limits is '+minimum+' units.</p>'+study.directions.map(({before,rows})=>
       '<h5>Within budget · persistence '+before+' to '+(-before)+'</h5>'+
       '<table class="budgetRates"><thead><tr><th>Schedule</th><th>Visits / readings<br>Cost units</th><th>Captured</th><th>False alarms</th><th>Largest gap (points)</th></tr></thead><tbody>'+
       rows.map(r=>'<tr><td>'+r.label+'</td><td>'+r.visits+' / '+r.readings+'<br>'+costByLabel.get(r.label)+'</td><td>'+pct(r.captured)+'</td><td>'+pct(r.falseAlarm)+
         '</td><td>'+(100*r.worstGap).toFixed(2)+'</td></tr>').join("")+'</tbody></table>').join("");
   }
   let inspected="",baselineValue="3";
   function calendarView(){
     const panel=el("calendarComparison");
     panel.replaceChildren();
     if(!report.sensitivity)return;
     const fields=[...mix.querySelectorAll("[data-calendar]")];
     const invalid=fields.find(x=>!x.validity.valid);
     if(invalid){
       save.disabled=true;
       panel.innerHTML='<p role="alert">'+invalid.parentElement.textContent.trim()+' requires a whole number from '+invalid.min+' to '+invalid.max+' to compare or export.</p>';
       return;
     }
     const result=sharedCalendar(report,report.sensitivity,Object.fromEntries(fields.map(x=>[x.dataset.calendar,x.valueAsNumber])));
     result.uncertainty=calendarUncertainty(report,result);
     report.sharedCalendar=result;
     const {plans,histories}=result;
     const supplyLink='<p><a id="openWeeklySupply" target="_blank" rel="noopener" href="index.html?intake='+result.intake+'&weeks='+result.weeks+'&offset='+(result.uncertainty.target-result.anchor)+'#readiness">Compare weekly newborn supply</a> · Opens a separate exercise with this intake and forecast horizon. No measurements are transferred.</p>';
     if(!plans.length){panel.innerHTML=supplyLink+"No schedule meets the per-history limits.";return;}
     if(!plans.some(p=>p.label===inspected))inspected=plans[0].label;
     panel.innerHTML=supplyLink+'<h5>Original schedule</h5><p>'+plans.filter(p=>p.fits).length+' of '+plans.length+' schedules fit all '+histories+' histories. Maximum intake is the number that could start each week for this duration. Each shortage is counted separately. No visits are moved.</p>'+
       '<table id="sitePlans"><thead><tr><th>Schedule</th><th>Extra slots needed</th><th>Extra readings needed</th><th>Funding gap</th><th>Maximum intake</th></tr></thead><tbody>'+
       plans.map(p=>'<tr><td>'+p.label+'</td><td>'+p.missedSlots+'</td><td>'+p.excessReadings+'</td><td>'+p.shortfall+'</td><td>'+p.maxIntake+'</td></tr>').join("")+'</tbody></table>'+
       '<h5>Capacity after rescheduling</h5><p>Each visit needs one slot and all its readings. Serve the oldest visit that fits, breaking ties by earlier intake. Unserved visits have exhausted the wait limit. Peak waiting counts visits left in the queue at week end. Funding is assessed separately.</p>'+
       '<table id="queuePlans"><thead><tr><th>Schedule</th><th>On time</th><th>Late</th><th>Unserved</th><th>Peak waiting</th></tr></thead><tbody>'+
       plans.map(({label,queue:q})=>'<tr><td>'+label+'</td><td>'+q.onTime+'</td><td>'+q.late+'</td><td>'+q.unserved+'</td><td>'+q.peakWaiting+'</td></tr>').join("")+'</tbody></table>'+
       '<label>Weekly demand <select id="sitePlan">'+plans.map(p=>'<option '+(p.label===inspected?'selected':'')+'>'+p.label+'</option>').join("")+'</select></label><div id="siteAccess"></div><div id="orderComparison"></div><div id="calendarUncertainty"></div><div id="siteDemand"></div><div id="siteQueue"></div>';
     function detail(){
       inspected=el("sitePlan").value;
       const plan=plans.find(p=>p.label===inspected);
       const access=plan.access;
       el("siteAccess").innerHTML='<h5>Follow-up by pregnancy</h5><p>Of '+histories+' histories, '+access.complete+' received all scheduled visits, '+access.partial+' received some and '+access.none+' received none. Within each intake the same histories go first each visit. This assumption can concentrate missed visits.</p>'+
         '<p>Count the first reading strictly after each change and before pregnancy week '+access.target+'. Mean wait in weeks excludes histories without follow-up. A delayed visit can cross the change date. These counts measure access only.</p>'+
         '<table><thead><tr><th>After week</th><th>Planned</th><th>Observed</th><th>Without</th><th>Mean wait</th></tr></thead><tbody>'+
         access.changes.map(x=>'<tr><td>'+x.after+'</td><td>'+x.planned+'</td><td>'+x.observed+'</td><td>'+x.without+'</td><td>'+(x.meanWait===null?"—":x.meanWait.toFixed(2))+'</td></tr>').join("")+'</tbody></table>';
       el("orderComparison").innerHTML='<h5>Fixed or rotating order</h5><p>Rotation starts each intake’s next visit after its last served rank, wrapping around to the first. All weekly appointment and reading counts stay fixed. Repeated misses means two or more missed visits per history.</p>'+
         '<table id="orderTotals"><thead><tr><th>Order</th><th>All visits</th><th>Some visits</th><th>None</th><th>Repeated misses</th></tr></thead><tbody>'+
         [access,plan.rotating].map((a,i)=>'<tr><td>'+(i?'Rotating':'Fixed')+'</td><td>'+a.complete+'</td><td>'+a.partial+'</td><td>'+a.none+'</td><td>'+a.repeatedMisses+'</td></tr>').join("")+'</tbody></table>'+
         '<p>Compared with fixed order, how many histories gain or lose follow-up under rotation? Earlier and later count changes in first reading week among histories with follow-up under both orders.</p>'+
         '<table id="orderEffects"><thead><tr><th>After week</th><th>Gain</th><th>Lose</th><th>Earlier</th><th>Later</th></tr></thead><tbody>'+
         plan.rotationEffect.map(d=>'<tr><td>'+d.after+'</td><td>'+d.gained+'</td><td>'+d.lost+'</td><td>'+d.earlier+'</td><td>'+d.later+'</td></tr>').join("")+'</tbody></table>';
       const forecast=result.uncertainty.plans.find(p=>p.label===inspected);
       el("calendarUncertainty").innerHTML='<h5>Forecast uncertainty at week '+result.uncertainty.target+'</h5>'+
         '<p>Mean width of individual 80% forecast intervals in millimetres. Planned assumes all visits on time. Fixed and rotating use the actual simulated dates. The model assumes constant growth persistence and linear growth between steps. Narrower intervals do not establish better accuracy.</p>'+
         '<table id="calendarWidths"><thead><tr><th>Measure</th><th>Planned</th><th>Fixed</th><th>Rotating</th></tr></thead><tbody>'+
         forecast.metrics.map(r=>'<tr><td>'+r.name+'</td><td>'+r.planned.toFixed(2)+'</td><td>'+r.fixed.toFixed(2)+'</td><td>'+r.rotating.toFixed(2)+'</td></tr>').join("")+'</tbody></table>'+
         '<p>Histories whose intervals change when switching from fixed to rotating order</p>'+
         '<table id="widthChanges"><thead><tr><th>Measure</th><th>Narrower</th><th>Same</th><th>Wider</th></tr></thead><tbody>'+
         forecast.metrics.map(r=>'<tr><td>'+r.name+'</td><td>'+r.narrower+'</td><td>'+r.unchanged+'</td><td>'+r.wider+'</td></tr>').join("")+'</tbody></table>';
       if(forecast.performance){
         const tables=[["absoluteError","Expected absolute error in millimetres"],["coverage","Expected coverage of the 80% interval"]];
         el("calendarUncertainty").insertAdjacentHTML("beforeend",
           '<h5>Forecast check against the synthetic generator</h5><p>These are calculated expectations for the simulated target sizes. The forecast keeps its assumed settings even when the generator uses different growth persistence or reading errors. Change-date weights apply only to the detector.</p>'+
           tables.map(([field,title])=>'<table id="expected-'+field+'"><caption>'+title+'</caption><thead><tr><th>Measure</th><th>Planned</th><th>Fixed</th><th>Rotating</th></tr></thead><tbody>'+
             forecast.performance.map((r,m)=>'<tr><td>'+forecast.metrics[m].name+'</td>'+["planned","fixed","rotating"].map(key=>'<td>'+(field==="coverage"?pct(r[key][field]):r[key][field].toFixed(2))+'</td>').join("")+'</tr>').join("")+'</tbody></table>').join(""));
       }
       delete result.replay;
       el("calendarUncertainty").insertAdjacentHTML("beforeend",'<label>Baseline reading error standard deviation in millimetres <input type="number" id="baselineNoise" min="0.5" max="10" step="any" required value="3"></label> <button type="button" id="replayCalendar">Replay 10,000 synthetic histories</button><div id="calendarReplayResult" aria-live="polite"></div>');
       const noiseControl=el("baselineNoise");
       noiseControl.value=baselineValue;
       el("replayCalendar").disabled=!noiseControl.validity.valid;
       if(!noiseControl.validity.valid)el("calendarReplayResult").textContent="Enter 0.5 to 10 millimetres.";
       noiseControl.oninput=event=>{
         event.stopPropagation();
         baselineValue=noiseControl.value;
         delete result.replay;
         el("replayCalendar").disabled=!noiseControl.validity.valid;
         el("calendarReplayResult").textContent=noiseControl.validity.valid?"Run replay for the new baseline.":"Enter 0.5 to 10 millimetres.";
       };
       el("replayCalendar").onclick=()=>{
         const panel=el("calendarReplayResult");
         try{
           const replay=calendarReplay(report,result,plan.label,noiseControl.valueAsNumber);
           result.replay=replay;
           panel.innerHTML='<p>Five fixed batches share the same growth and error draws across orders. Calendar ranks are sampled at evenly spaced midpoints. Export includes this replay until settings or schedule change.</p>'+
             ["absoluteError","coverage"].map(field=>'<table id="replay-'+field+'"><caption>'+(field==="coverage"?"Sampled coverage of the 80% interval":"Sampled mean absolute error in millimetres")+'</caption><thead><tr><th>Measure</th><th>Planned</th><th>Fixed</th><th>Rotating</th></tr></thead><tbody>'+
             replay.metrics.map((name,m)=>'<tr><td>'+name+'</td>'+["planned","fixed","rotating"].map(key=>{
               const value=replay.totals[key][m][field];
               return '<td>'+(field==="coverage"?pct(value):value.toFixed(2))+'</td>';
             }).join("")+'</tr>').join("")+'</tbody></table>').join("");
           panel.insertAdjacentHTML("beforeend",'<h5>Interval calibration</h5><p>Two separate batches of 4,000 histories in total set the width multiplier for each order and measurement. The 10,000 replay histories test it. The forecast centre stays fixed. A lower interval score is better. It adds ten times the distance outside the interval to its width.</p>'+
             '<p>Compare where the adjustment was learned. Baseline reading error is '+replay.calibration.baselineNoise+' millimetres and current error is '+replay.calibration.currentNoise+' millimetres, both standard deviations. On time assumes every scheduled visit occurred as planned. Each choice scores the same current histories.</p>'+
             '<p>By attendance fits separate multipliers for on-time histories and histories with late or missed visits. The comparison then shows pooled → separate for the same noise level. A group needs at least four training histories for the requested rank. Small groups can give unstable results.</p>'+
             '<label>Calibration conditions <select id="calibrationVariant">'+Object.entries(replay.calibration.variants).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join("")+'</select></label> '+
             '<label>Appointment history <select id="calibrationSubset"><option value="all">All</option><option value="disrupted">Late or missed</option><option value="onTime">All on time</option></select></label><div id="calibrationResults"></div>');
           const subset=el("calibrationSubset"),variant=el("calibrationVariant");
           function showCalibration(){
             const split=variant.value==="groupCurrent"||variant.value==="groupBaseline";
             const reference=split?(variant.value==="groupCurrent"?"adjusted":"orderBaseline"):"original";
             const caption=split?"Pooled → separate":"Original → adjusted";
             el("calibrationResults").innerHTML=replay.metrics.map((name,m)=>
               '<h5>'+name+'</h5><table><caption>'+caption+' · width and score in millimetres</caption><thead><tr><th>Order</th><th>Count</th><th>Coverage</th><th>Width</th><th>Score</th></tr></thead><tbody>'+
               ["planned","fixed","rotating"].map(key=>{
                 const pair=replay.totals[key][m][subset.value];
                 if(!pair)return '<tr><td>'+key+'</td><td>0</td><td colspan="3">No histories</td></tr>';
                 if(!pair[variant.value])return '<tr><td>'+key+'</td><td>'+pair.original.count+'</td><td colspan="3">Insufficient training histories</td></tr>';
                 return '<tr><td>'+key+'</td><td>'+pair.original.count+'</td>'+["coverage","width","intervalScore"].map(field=>{
                   const format=x=>field==="coverage"?pct(x):x.toFixed(2);
                   return '<td>'+format(pair[reference][field])+' → '+format(pair[variant.value][field])+'</td>';
                 }).join("")+'</tr>';
               }).join("")+'</tbody></table>').join("");
             if(split){
               el("calibrationResults").insertAdjacentHTML("beforeend",'<h5>Training histories by order</h5><table id="attendanceTraining"><thead><tr><th>Order</th><th>On time</th><th>Late or missed</th></tr></thead><tbody>'+
                 ["planned","fixed","rotating"].map(key=>{
                   const groups=replay.totals[key][0].byAttendance;
                   return '<tr><td>'+key+'</td><td>'+groups.onTime.count+'</td><td>'+groups.disrupted.count+'</td></tr>';
                 }).join("")+'</tbody></table>');
             }
           }
           subset.oninput=variant.oninput=event=>{event.stopPropagation();showCalibration();};
           showCalibration();
         }catch(error){delete result.replay;panel.textContent="Replay stopped. "+error.message;}
       };
       const rows=plan.queue.timeline.filter(w=>w.due||w.late||w.expired||w.waiting||w.closed);
       const status=result.closure<0?"No closure.":result.closure>=plan.queue.timeline.length?"Closure falls outside this schedule.":"Closed in week "+result.closure+".";
       el("siteQueue").innerHTML='<h5>Weekly queue</h5><p>'+status+' Up to '+result.delay+' weeks of waiting. Later scheduled visits keep their original dates.</p>'+
         '<table><thead><tr><th>Week</th><th>On time</th><th>Late</th><th>Expired</th><th>Waiting</th></tr></thead><tbody>'+
         rows.map(w=>'<tr><td>'+w.week+(w.closed?" closed":"")+'</td><td>'+w.onTime+'</td><td>'+w.late+'</td><td>'+w.expired+'</td><td>'+w.waiting+'</td></tr>').join("")+'</tbody></table>';
       el("siteDemand").innerHTML='<p>Total cost '+plan.cost+' units. Peak demand is '+plan.peakVisits+' visits and '+plan.peakReadings+' readings per week. Only weeks with demand are shown.</p>'+
         '<table><thead><tr><th>Week</th><th>Visits</th><th>Readings</th><th>Extra slots</th><th>Extra readings</th></tr></thead><tbody>'+
         plan.calendar.filter(w=>w.visits).map(w=>'<tr><td>'+w.week+'</td><td>'+w.visits+'</td><td>'+w.readings+'</td><td>'+w.extraSlots+'</td><td>'+w.extraReadings+'</td></tr>').join("")+'</tbody></table>';
     }
     el("sitePlan").oninput=event=>{event.stopPropagation();detail();};
     detail();
   }
   el("equalDates").onclick=()=>{sliders.forEach(x=>x.value=50);updateMix();};
   function render(){
     mix.hidden=boundary.value!=="unknown";
     if(mix.hidden&&!report.unknownTiming){el("equalDates").click();return;}
     delete report.sensitivity;
     delete report.sharedCalendar;
     el("shiftValue").value=el("dateShift").value+"%";
     save.disabled=!report.unknownTiming;
     if(!mix.hidden){
       const study=report.unknownTiming;
       el("scheduleRates").innerHTML=!study?'<p role="alert">Give at least one date a positive weight to compare or export.</p>':
         schedules[0].results.map(({before},i)=>
         '<h5>Persistence '+before+' to '+(-before)+'</h5>'+
         '<table><thead><tr><th>Schedule</th><th>No follow-up</th><th>Captured</th><th>With follow-up</th><th>False alarms</th></tr></thead><tbody>'+
         study.schedules.map(s=>{
           const a=s.results[i].scores.find(x=>x.target===Number(target.value))[detector.value];
           return '<tr><td>'+s.label+'</td><td>'+pct(a.noFollowUp)+'</td><td>'+pct(a.detected)+'</td><td>'+
             (a.conditionalDetection===null?"—":pct(a.conditionalDetection))+'</td><td>'+pct(a.falseAlarm)+'</td></tr>';
         }).join("")+'</tbody></table>').join("");
       el("budgetComparison").innerHTML=study?budgetView():"";
       calendarView();
       if(study)el("scheduleRates").insertAdjacentHTML("afterbegin","<h5>All tested schedules</h5>");
       return;
     }
     const date=Number(boundary.value);
     el("scheduleRates").innerHTML=schedules[0].results.map(({before},i)=>
       '<h5>Persistence '+before+' to '+(-before)+' after week '+date+'</h5>'+
       '<table><thead><tr><th>Schedule</th><th>Visits / readings</th><th>Early</th><th>Detected</th><th>False alarms</th></tr></thead><tbody>'+
       schedules.map(s=>{
         const scenario=s.results[i].byBoundary.find(x=>x.after===date);
         const label='<tr><td>'+s.label+'</td><td>'+s.visits.length+' / '+s.readings+'</td>';
         if(!scenario.scores)return label+'<td colspan="3">No follow-up</td></tr>';
         const score=scenario.scores.find(x=>x.target===Number(target.value))[detector.value];
         return label+'<td>'+pct(score.early)+'</td><td>'+pct(score.detected)+'</td><td>'+pct(score.falseAlarm)+'</td></tr>';
       }).join("")+'</tbody></table>').join("");
   }
   boundary.onchange=target.onchange=detector.onchange=render;
   updateMix();
 }
 function showDetection(){
   const {visits,after,summary}=report;
   if(!visits.length){
     comparisonPanel.innerHTML='<p id="detectionEmpty">No eligible readings. Include a measurement after week '+after+' and before the final visit to test detection. This calendar may have no such visit.</p>';
     return;
   }
   const pct=x=>(100*x).toFixed(2)+"%";
   function table(group,field,label,format){
     const entries=group[field];
     return '<h5>'+label+'</h5><table class="'+(field==="counts"?"detectionCounts":"evidenceCounts")+'"><thead><tr><th>Threshold</th><th>Detected</th><th>Missed</th><th>False alarms</th></tr></thead><tbody>'+
       entries.map(x=>'<tr><td>'+format(x.threshold)+'</td><td>'+pct(x.detectionRate)+'</td><td>'+pct(x.misses/group.count)+'</td><td>'+pct(x.falseAlarmRate)+'</td></tr>').join("")+
       '</tbody></table><details><summary>First flags by week · '+label+'</summary><table><thead><tr><th>Threshold</th><th>Week</th><th>Detected</th><th>False alarms</th></tr></thead><tbody>'+
       entries.map(x=>visits.map((week,j)=>'<tr><td>'+format(x.threshold)+'</td><td>'+week+'</td><td>'+x.firstDetection[j]+'</td><td>'+x.firstFalse[j]+'</td></tr>').join("")).join("")+
       '</tbody></table></details>';
   }
   function comparison(group){
     const same=group.matched.map(({target,weight,logBayesFactor})=>{
       const delta=100*(logBayesFactor.detectionRate-weight.detectionRate);
       return '<tr><td>'+pct(target)+'</td><td>'+pct(weight.detectionRate)+'</td><td>'+pct(logBayesFactor.detectionRate)+'</td><td>'+(delta>=.005?"+":"")+delta.toFixed(2)+'</td></tr>';
     }).join("");
     const held=group.matched.map(({target,weight,logBayesFactor})=>
       [weight,logBayesFactor].map((x,i)=>'<tr><td>'+pct(target)+'</td><td>'+(i?"Factor":"Weight")+'</td><td>'+pct(x.heldOutFalseAlarmRate)+'</td><td>'+pct(x.heldOutDetectionRate)+'</td></tr>').join("")).join("");
     return '<h5>Detections at equal false-alarm rates</h5>'+
       '<table class="matchedRates"><thead><tr><th>False alarms</th><th>Weight</th><th>Factor</th><th>Difference</th></tr></thead><tbody>'+same+'</tbody></table>'+
       '<p>Difference is the Bayes factor detection rate minus the weight detection rate in percentage points.</p>'+
       '<h5>Thresholds tested on held-out batches</h5>'+
       '<table class="heldOutRates"><thead><tr><th>Target</th><th>Method</th><th>False alarms</th><th>Detected</th></tr></thead><tbody>'+held+'</tbody></table>';
   }
   const rows=summary.map(group=>'<h4>Persistence '+group.before+' to '+(-group.before)+'</h4>'+
     comparison(group)+table(group,"counts","Weight after readings",pct)+table(group,"evidenceCounts","Bayes factor",x=>x+"×")).join("");
   comparisonPanel.innerHTML='<div id="detectionResults"><p>At weeks '+visits.join(", ")+', the model sums weights for changes strictly before that visit. A history counts once at the first visit reaching each threshold. Starting weight for one change · '+pct(report.settings.inputs.changePrior)+'.</p>'+
     '<p id="changeBaseline">With no preference from the readings, the starting weight alone would give '+visits.map((w,j)=>pct(report.priorByVisit[j])+' at week '+w).join(' and ')+'. A threshold below that weight can be crossed even with little evidence.</p>'+
     '<p>The Bayes factor divides the average likelihood under past changes by the average likelihood under constant persistence. A 2× threshold requires at least twice the likelihood. Both methods use the same histories. The factor is independent of the starting change weight.</p>'+
     '<p>For each direction, rank histories by their highest eligible score. The equal-rate comparison sets cutoffs using all constant histories. The held-out check sets them on four batches and tests on the fifth, rotating across all five. Ties at a cutoff count fractionally in expectation. The actual held-out false-alarm rates can differ from the targets.</p>'+
     rows+'<p>Each direction uses 10,000 paired simulations. Detections and misses use switched histories. False alarms use their constant counterparts. The same seeds are reused in both directions. These thresholds are exploratory and carry no clinical meaning.</p></div>';
 }
 function showReport(){
   if(!report)return;
   if(report.schedules)return showSchedules();
   if(report.thresholds)return showDetection();
   const m=metric.selectedIndex,key=kind.selectedIndex?"rates":"sizes";
   const unit=kind.selectedIndex?"millimetres per week":"millimetres";
   const fmt=x=>x.toFixed(3),percent=x=>(100*x).toFixed(2)+"%";
   const summary=report.summary[key][m];
   const coverage=group=>percent(summary[group].coverage);
   const row=(label,a,b)=>'<tr><td>'+label+'</td><td>'+fmt(a.absoluteError)+'</td><td>'+fmt(b.absoluteError)+'</td><td>'+fmt(b.absoluteError-a.absoluteError)+'</td></tr>';
   comparisonPanel.innerHTML='<p>Week '+weeks.at(-1)+' · '+metric.value+' · mean absolute error in '+unit+'. Negative change means lower error with the selected assumption.</p>'+
     '<table><thead><tr><th>Batch</th><th>Independent</th><th>Selected</th><th>Change</th></tr></thead><tbody>'+
     report.batches.map(b=>row(b.index,b.independent[key][m],b.selected[key][m])).join("")+
     row("All",summary.independent,summary.selected)+'</tbody></table>'+
     '<p>Coverage of the 80% interval · independent '+coverage("independent")+' · selected '+coverage("selected")+'. Interval widths · '+fmt(summary.independent.width)+' and '+fmt(summary.selected.width)+' '+unit+', respectively.</p>';
   const errors=summary.persistenceErrors;
   const assessment=document.createElement("p");
   assessment.id="adaptiveCheck";
   assessment.textContent="Growth persistence comparison · mean absolute error in "+unit+" across 10,000 histories. Fixed "+fmt(summary.selected.absoluteError)+" · equal "+fmt(errors.equal)+" · adaptive "+fmt(errors.adaptive)+" · discounted "+fmt(errors.discounted)+" at "+Math.round(100*report.settings.inputs.retention)+"% retention. All use your selected measurement assumptions.";
   comparisonPanel.append(assessment);
   const calibration=document.createElement("div");
   calibration.id="adaptiveCoverage";
   const intervalRow=(name,s)=>'<tr><td>'+name+'</td><td>'+fmt(s.width)+'</td><td>'+percent(s.coverage)+'</td><td>'+fmt(s.intervalScore)+'</td></tr>';
   calibration.innerHTML='<h4>How well did the combined intervals perform?</h4>'+
     '<table><thead><tr><th>Weights</th><th>Width</th><th>Coverage</th><th>Score</th></tr></thead><tbody>'+
     intervalRow("Equal",errors.intervals.equal)+intervalRow("Adaptive",errors.intervals.adaptive)+intervalRow("Discounted",errors.intervals.discounted)+'</tbody></table>'+
     '<p>Coverage counts the fraction of simulated targets inside the central 80% interval. Width and score are averages in '+unit+'. The score adds ten times the distance outside the interval to its width. Lower scores are better.</p>';
   comparisonPanel.append(calibration);
   const alt=report.changeStudy[key][m];
   const changeResult=document.createElement("div");
   changeResult.id="changeCheck";
   changeResult.innerHTML='<h4>What if persistence can change once?</h4>'+
     '<p>Starting weight for a change · '+percent(report.changeStudy.changePrior)+'. Mean absolute error in '+unit+' · adaptive '+fmt(errors.adaptive)+' · allowing change '+fmt(alt.absoluteError)+'.</p>'+
     '<table><thead><tr><th>Model</th><th>Width</th><th>Coverage</th><th>Score</th></tr></thead><tbody>'+
     intervalRow("Adaptive",errors.intervals.adaptive)+intervalRow("Allow change",alt)+'</tbody></table>';
   comparisonPanel.append(changeResult);
   if(!report.factorStudy)return;
   const {effects,scenarios}=report.factorStudy;
   const gap=s=>s.summary[key][m].meanChange;
   const signed=x=>(x>=.0005?"+":"")+fmt(x);
   const table=document.createElement("div");
   table.id="factorResults";
   table.innerHTML='<h4>What changes the forecast comparison?</h4>'+
     '<p>Gap = selected error minus independent error in '+unit+'. Reference '+signed(gap(scenarios[0]))+' · current '+signed(gap(scenarios[15]))+'. Negative gaps favor the selected forecast.</p>'+
     '<p>Each row switches one factor to your setting. Alone starts from the reference. Last starts with the other three already switched. Average uses all 24 switch orders. Positive changes make the selected forecast less favorable.</p>'+
     '<table><thead><tr><th>Factor</th><th>Alone</th><th>Last</th><th>Average</th></tr></thead><tbody>'+
     effects[key][m].map(x=>'<tr><td>'+x.factor+'</td><td>'+signed(x.alone)+'</td><td>'+signed(x.last)+'</td><td>'+signed(x.contribution)+'</td></tr>').join("")+
     '</tbody></table><details><summary>Inspect all 16 combinations</summary>'+
     '<table><thead><tr><th>Factors at current settings</th><th>Gap</th></tr></thead><tbody>'+
     scenarios.map(s=>'<tr><td>'+(s.changed.join(", ")||"Reference")+'</td><td>'+signed(gap(s))+'</td></tr>').join("")+
     '</tbody></table></details><p>These comparisons describe the specified synthetic scenarios. The averages depend on the reference settings. Identical settings can produce duplicate scenarios.</p>';
   comparisonPanel.append(table);
 }
 cancel.onclick=()=>{clearReport();progress.textContent="Cancelled. Partial results discarded.";};
 check.onclick=()=>runReport(false);
 compare.onclick=()=>runReport(true);
 detect.onclick=()=>runReport(false,true);
 access.onclick=()=>runReport(false,false,true);
 async function runReport(factorial,detection=false,schedules=false){
   clearReport();
   const token=revision;
   check.disabled=compare.disabled=detect.disabled=access.disabled=true;
   cancel.disabled=false;
   const {anchor,now,seed,noiseSeed,batch,step,persistence,actualPersistence,noise,actualNoise,spread,headAbdomen,headFemur,residual,transition}=inputs;
   const settings={version:result.version,weeks,generatedShare:generator.valueAsNumber/100,
     pattern:observations.map(({week,metric})=>({week,metric})),
     inputs:{anchor,now,seed,noiseSeed,batch,step,persistence,actualPersistence,noise,actualNoise,spread,headAbdomen,headFemur,residual,transition,
       changePrior:priorControl.valueAsNumber/100,retention:retain.valueAsNumber,biasShare:current.biasShare,readingNoise:current.readingNoise}};
   try{
     const extra=schedules?scheduleBoundaries(settings.inputs,weeks).slice(1).filter(w=>settings.pattern.some(x=>x.week>w)).length:0;
     const run=schedules?scheduleStudy(settings):detection?detectionStudy(settings):factorial?growthFactors(settings):evaluateGrowth(settings);
     for(let i=0;;i++){
       progress.textContent=(detection||schedules)?"Checked "+i+" of "+(20+10*extra)+" simulation batches":factorial?"Checked "+i+" of 80 scenario batches":"Checked "+i+" of 5 batches";
       await new Promise(resolve=>setTimeout(resolve,10));
       if(token!==revision||!check.isConnected||panel.closest("[hidden]"))return;
       const next=run.next();
       if(!next.done)continue;
       report=next.value;
       showReport();
       progress.textContent=schedules?(report.schedules.length?report.schedules.length+" distinct schedules":"Insufficient follow-up"):detection?(report.visits.length?"Paired comparison across five sets of seeds":"Insufficient follow-up"):factorial?"16 combinations using the same five sets of seeds":"10,000 histories across five fixed batches";
       check.disabled=compare.disabled=detect.disabled=access.disabled=false;
       save.disabled=(detection&&!report.visits.length)||(schedules&&!report.schedules.length);
       cancel.disabled=true;
       break;
     }
   }catch(error){
     clearReport();
     progress.textContent="Evaluation stopped. "+error.message;
   }
 };
 save.onclick=()=>{
   if(!report)return;
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:"application/json"}));
   a.download=report.schedules?"growth-schedules.json":report.thresholds?"growth-detection.json":report.factorStudy?"growth-factors.json":"growth-batches.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 function draw(){
   showReport();
   const m=metric.selectedIndex,rates=kind.selectedIndex===1,key=rates?"rates":"sizes";
   const fmt=x=>x.toFixed(2),end=current.updated.at(-1)[key][m];
   el("individualPathNumber").value=path.value;
   const unit=rates?"millimetres per week":"millimetres";
   const offset=current.offsets[m];
   const baseline=shared.updated.at(-1)[key][m];
   const comparison=(name,row)=>'<tr><td>'+name+'</td><td>'+fmt(row.mean)+'</td><td>'+fmt(row.high-row.low)+'</td></tr>';
   const scoreRow=(name,stats)=>'<tr><td>'+name+'</td><td>'+fmt(stats.absoluteError)+'</td><td>'+fmt(stats.width)+'</td><td>'+(100*stats.inside/study.count).toFixed(1)+'%</td></tr>';
   const scoring='<h4>Withheld outcomes · '+study.count.toLocaleString("en-US")+' fictional histories</h4>'+
     '<p>Both forecasts use the same readings and measurement uncertainties. Only the assumed persistent share changes. Error is mean absolute error. Width describes the central 80% interval. Coverage counts the percentage of simulated targets inside it.</p>'+
     '<table id="biasScores"><thead><tr><th>Forecast</th><th>Error</th><th>Width</th><th>Coverage</th></tr></thead><tbody>'+
     '<tr><th colspan="4">Week '+weeks.at(-1)+' · '+metric.value+' · '+unit+'</th></tr>'+
     scoreRow("Independent",study.independent[key][m])+scoreRow("Selected",study.selected[key][m])+
     '<tr><th colspan="4">Constant offset · millimetres</th></tr>'+
     scoreRow("Independent",study.independent.offsets[m])+scoreRow("Selected",study.selected.offsets[m])+
     '</tbody></table><p>Independent fixes the offset at zero. Its zero-width interval is a point assumption. These results describe this synthetic batch only.</p>';
   const band=(label,row)=>'<tr><td>'+label+'</td><td>'+fmt(row.low)+'</td><td>'+fmt(row.high)+'</td></tr>';
   const ratioText=log=>{
     if(log===null)return "Unavailable";
     if(log>13.8)return ">1,000,000×";
     if(log<Math.log(.001))return "&lt;0.001×";
     return Math.exp(log).toFixed(3)+"×";
   };
   const evidence=change.visits.length?'<h4>What do the readings support?</h4>'+
     '<p>The Bayes factor compares the average likelihood of all readings so far under past changes with that under constant persistence. Above 1× favors a past change. Below 1× favors constant persistence. This ratio has no units and excludes the starting weight for change.</p>'+
     '<table id="visitEvidence"><thead><tr><th>Week</th><th>Past change weight</th><th>Bayes factor</th></tr></thead><tbody>'+
     change.visits.map(x=>'<tr><td>'+x.week+'</td><td>'+(x.eligible?fmt(100*x.weight)+"%":"Unavailable")+'</td><td>'+ratioText(x.logBayesFactor)+'</td></tr>').join("")+'</tbody></table>':"";
   const lastReading=observations.at(-1)?.week;
   const past=change.timing.filter(t=>t.after!==null&&t.after<lastReading).reduce((sum,t)=>sum+t.weight,0);
   const adaptation='<h4>Does the growth pattern fit?</h4>'+
     '<p>Growth persistence describes how strongly growth rate deviations carry into the next step. The three candidates start equally weighted. Each included reading updates their weights using its predicted likelihood, including any assumed measurement offset.</p>'+
     '<table id="adaptiveWeights"><thead><tr><th>Persistence</th><th>Adaptive</th><th>Discounted</th></tr></thead><tbody>'+
     adaptive.candidates.map((p,i)=>'<tr><td>'+p+'</td><td>'+fmt(100*adaptive.weights[i])+'%</td><td>'+fmt(100*adaptive.recentWeights[i])+'%</td></tr>').join("")+'</tbody></table>'+
     '<p id="adaptiveEstimate">Week '+weeks.at(-1)+' · '+metric.value+' in '+unit+' · fixed '+fmt(end.mean)+' · equal '+fmt(adaptive.equal[key][m])+' · adaptive '+fmt(adaptive.adaptive[key][m])+' · discounted '+fmt(adaptive.discounted[key][m])+'.</p>'+
     '<table id="adaptiveBands"><thead><tr><th>Forecast</th><th>10th percentile</th><th>90th percentile</th></tr></thead><tbody>'+
     band("Fixed",end)+band("Equal",adaptive.equal.intervals[key][m])+band("Adaptive",adaptive.adaptive.intervals[key][m])+band("Discounted",adaptive.discounted.intervals[key][m])+band("Allow change",change.intervals[key][m])+'</tbody></table>'+
     '<p>Central 80% intervals in '+unit+' describe modeled values without new reading noise. Fixed uses persistence '+inputs.persistence+'. Equal weights each forecast equally. Adaptive and Discounted use the weights above. All combined intervals include disagreement among candidates. The chart and sampled paths use the fixed model.</p>'+
     '<h4>When could growth persistence change?</h4>'+
     '<p id="changeEstimate">Allow change · week '+weeks.at(-1)+' · '+metric.value+' · '+fmt(change[key][m])+' '+unit+'. Combined weight for one change · '+fmt(100*change.changeWeight)+'%.</p>'+
     '<table id="changeTiming"><thead><tr><th>Pattern</th><th>Weight after readings</th></tr></thead><tbody>'+
     change.timing.map(t=>'<tr><td>'+(t.after===null?'Constant':'Change after week '+t.after)+'</td><td>'+fmt(100*t.weight)+'%</td></tr>').join("")+
     '</tbody></table><p>Weights include possible future changes. '+(lastReading>inputs.anchor.week+2*inputs.step?'Weight for changes before the last included visit at week '+lastReading+' · '+fmt(100*past)+'%.':'No included reading follows an eligible change yet.')+' A reading at the boundary cannot reveal the following step. The weights describe these fictional models only.</p>'+evidence;
   let last=current.prior.at(-1)[key][m].mean;
   const ledger=current.updates.map(u=>{
     const next=(rates?u.finalRates:u.final)[m].mean,delta=next-last;
     last=next;
     return '<tr><td>'+u.week+'</td><td>'+["Head","Abdomen","Femur"][u.metric]+'<br>'+fmt(u.value)+'<br>'+fmt(100*u.weight)+'%</td><td>'+fmt(next)+'</td><td>'+(delta>=.005?"+":"")+fmt(delta)+'</td></tr>';
   }).join("");
   el("individualPlot").innerHTML='<p>'+metric.value+' at week '+weeks.at(-1)+' · '+fmt(end.mean)+' '+unit+' · 80% interval '+fmt(end.low)+'–'+fmt(end.high)+'</p>'+
     individualChart(current,m,rates,path.valueAsNumber-1)+
     '<p>Horizontal axis · week. Vertical axis · '+unit+'. Green marks the updated mean and pointwise 80% interval. Dashed purple shows the original mean. Orange traces one draw alongside 32 faint examples. '+
     (rates?'Each rate averages the preceding '+inputs.step+' weeks.':'White dots mark included readings.')+'</p>'+
     '<h4>Same readings · forecast for week '+weeks.at(-1)+'</h4><p>Final '+metric.value.toLowerCase()+' '+(rates?'growth rate ':'')+'in '+unit+'. Shared assumes '+inputs.noise+' millimetres of reading error for every measure.</p>'+
     '<table id="precisionComparison"><thead><tr><th>Assumption</th><th>Mean</th><th>80% interval width</th></tr></thead><tbody>'+
     comparison("Shared",baseline)+comparison("Selected",end)+
     (current.biasShare?comparison("Same settings, no offset",independent.updated.at(-1)[key][m]):"")+'</tbody></table>'+
     (current.biasShare?'<p id="offsetEstimate">Estimated '+metric.value.toLowerCase()+' offset in millimetres · '+fmt(offset.mean)+' (80% interval '+fmt(offset.low)+' to '+fmt(offset.high)+'). A positive offset raises the reading. This is a model estimate, not an instrument calibration.</p>':"")+
     adaptation+scoring+
     (ledger?'<h4>What moved the final estimate?</h4><p>Readings are in millimetres. The percentage is the signed multiplier applied to the reading minus its prediction, including any estimated offset, to update that size at that visit. Estimate and change are in '+unit+'. Changes depend on the order shown. Readings from the same visit are processed together in this fixed order.</p>'+
       '<table id="individualLedger"><thead><tr><th>Week</th><th>Reading</th><th>Estimate</th><th>Change</th></tr></thead><tbody>'+ledger+'</tbody></table>':'')+
     '<h4>Trajectory by week</h4><table><thead><tr><th>Week</th><th>Original</th><th>Updated</th><th>80% interval</th></tr></thead><tbody>'+
     current.updated.map((r,j)=>{
       if(!r[key])return "";
       const a=r[key][m];
       return '<tr><td>'+r.week+'</td><td>'+fmt(current.prior[j][key][m].mean)+'</td><td>'+fmt(a.mean)+'</td><td>'+fmt(a.low)+'<br>'+fmt(a.high)+'</td></tr>';
     }).join("")+'</tbody></table><p>'+current.updates.length+' readings included. Each interval describes a single modeled value, excluding measurement noise. This independent experiment uses the selected history without applying hospital access rules.</p>';
 }
 function update(){
   const pattern=[];
   const share=generator.valueAsNumber/100;
   el("generatedShareValue").value=generator.value+"%";
   el("individualNumber").value=id.value;
   boxes.forEach((box,i)=>{
     const j=Math.floor(i/3),m=i%3,week=weeks[j];
     box.disabled=week>Number(through.value);
     if(!box.disabled&&box.checked)pattern.push({week,metric:m});
   });
   generated=syntheticReadings(samples,weeks,pattern,inputs,share);
   const {values}=generated[id.valueAsNumber-1];
   observations=pattern.map((slot,j)=>({...slot,value:values[j]}));
   shared=individualGrowth(inputs,weeks,observations);
   reweight();
 }
 function reweight(){
   const readingNoise=controls.map((control,i)=>{
     el("precisionValue"+i).value=control.value;
     return control.valueAsNumber;
   });
   independent=readingNoise.every(x=>x===inputs.noise)?shared:individualGrowth({...inputs,readingNoise},weeks,observations);
   const biasShare=bias.valueAsNumber/100;
   el("biasValue").value=bias.value+"%";
   current=biasShare?individualGrowth({...inputs,readingNoise,biasShare},weeks,observations):independent;

   const reference=scoreGrowth(independent,generated,samples);
   study={count:samples.length,independent:reference,selected:current===independent?reference:scoreGrowth(current,generated,samples),
     meaning:"Same mask and readings. Independent assumes zero persistent variance. absoluteError is the mean absolute error, width is the central 80% interval width, inside is the count covered. Final sizes and constant offsets in millimetres, final rates in millimetres per week."};
   refreshPersistence();
 }
 function refreshPersistence(){
   clearReport();
   const retention=retain.valueAsNumber;
   el("growthRetentionValue").value=Math.round(100*retention)+"%";
   const changePrior=priorControl.valueAsNumber/100;
   el("changePriorValue").value=priorControl.value+"%";
   const settings={...inputs,readingNoise:current.readingNoise,biasShare:current.biasShare,retention,changePrior};
   const values=observations.map(o=>o.value);
   adaptive=adaptiveGrowth(settings,weeks,observations)(values,true);
   change=changeForecast(settings,weeks,observations)(values,true);
   draw();
 }
 priorControl.oninput=retain.oninput=refreshPersistence;
 generator.oninput=update;
 bias.oninput=reweight;
 controls.forEach(control=>control.oninput=reweight);
 el("resetPrecision").onclick=()=>{
   bias.value=0;
   controls.forEach(control=>control.value=inputs.noise);
   reweight();
 };
 boxes.forEach(box=>box.onchange=update);
 id.oninput=through.onchange=update;
 metric.onchange=kind.onchange=path.oninput=draw;
 el("individualSave").onclick=()=>{
   const payload={version:result.version,history:id.valueAsNumber,batch:inputs.batch,through:Number(through.value),
     generatedShare:generator.valueAsNumber/100,noiseSeed:inputs.noiseSeed,study,adaptive,change,
     actualPersistence:inputs.actualPersistence,transition:inputs.transition??null,
     trajectory:path.valueAsNumber,anchor:inputs.anchor,sharedUpdated:shared.updated,independentUpdated:independent.updated,actualNoise:inputs.actualNoise,
     assumptions:"Change averages constant and single-switch models using all readings. A null boundary denotes no change. Weights include possible future switches. change.visits compares changes strictly before each visit to constant persistence. logBayesFactor is the natural logarithm of their dimensionless mean likelihood ratio, null before a change is observable. Discounted weights retain a fraction of older log evidence per included visit. The equal, adaptive and discounted intervals use the 10th and 90th percentiles of the combined final distributions, excluding new measurement error. generatedShare is the simulated persistent variance fraction for this individual experiment. actualNoise is the generator standard deviation in millimetres. noise is the shared assumed standard deviation in millimetres. readingNoise gives assumed standard deviations by metric in millimetres. biasShare is the dimensionless fraction of each error variance shared across follow-ups within a metric. offsets are estimated constant reading biases in millimetres with pointwise 80% intervals. independentUpdated uses readingNoise without offsets. Predictions include the estimated offset before each reading. Each weight is dimensionless and applies at the observed size and visit. sharedUpdated uses noise for all readings.",
     units:"Weeks, sizes in millimetres and rates in millimetres per week. Measurement indices start at zero. Paths contain modeled sizes in week order.",...current};
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
   a.download="conditional-growth.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 update();
}
