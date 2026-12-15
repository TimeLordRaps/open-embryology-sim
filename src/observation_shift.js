"use strict";
const {study,modes}=require("./observation_replay");
const {population,predictions,score}=require("./observation_coverage");
const {jointGrowth}=require("./joint_growth");
const {interval}=require("./velocity");
function outcomes(samples,seed,persistence){
 return jointGrowth({...samples[0].settings,now:18,seed,transition:{after:30,persistence}}).paths;
}
function trajectories(samples,seed){
 const carry=outcomes(samples,seed,1),fresh=outcomes(samples,seed,0);
 const growth=6*interval("Head Circumference",30,36).mean;
 return samples.map((s,i)=>{
   const base=carry[i][1][0]+growth;
   return {base:base+s.settings.anchor.sizes[0]-samples[0].settings.anchor.sizes[0],
     carry:carry[i][2][0]-base,fresh:fresh[i][2][0]-base};
 });
}
function target(row,p,scale,shift){
 if(![p,scale,shift].every(Number.isFinite)||Math.abs(p)>1||scale<0)throw RangeError("Invalid scenario");
 return row.base+shift+scale*(p*row.carry+Math.sqrt(1-p*p)*row.fresh);
}
function summarize(rows,mode,group,p,scale,shift){
 let n=0,below=0,above=0,error=0,bias=0,missing=0;
 const points=[];
 for(const row of rows){
   const {first,forecast:v}=row[mode];
   if(group!=="all"&&first!==(group==="both"))continue;
   if(!v){missing++;continue;}
   const y=target(row,p,scale,shift),delta=y-v.mean;
   n++;below+=Number(y<v.low);above+=Number(y>v.high);
   error+=Math.abs(delta);bias+=delta;
   points.push([delta,v.low-v.mean,v.high-v.mean]);
 }
 if(!n)throw RangeError("No forecasts");
 return {n,missing,below,above,coverage:(n-below-above)/n,error:error/n,bias:bias/n,points};
}
function learnResiduals(errors){
 if(errors.length<5||!Array.from(errors).every(Number.isFinite))throw RangeError("Incomplete history");
 const correction=errors.reduce((a,b)=>a+b,0)/errors.length;
 const distances=errors.map(x=>Math.abs(x-correction)).sort((a,b)=>a-b);
 const radius=distances[Math.ceil(.8*(errors.length+1))-1];
 return {correction,radius};
}
function alternatives(v,model){
 const mean=v.mean+model.correction;
 return {original:v,translated:{mean,low:v.low+model.correction,high:v.high+model.correction},
   refitted:{mean,low:mean-model.radius,high:mean+model.radius}};
}
function selectForecast(checks,weight=1){
 if(![1,2,3].includes(weight))throw RangeError("Invalid uncertainty weight");
 const n=checks.length;
 let choice="original",best=0;
 const evidence={};
 if(n>=5)for(const key of ["translated","refitted"]){
   const gains=checks.map(([y,options])=>
     score([[y,options.original]]).intervalScore-score([[y,options[key]]]).intervalScore);
   const gain=gains.reduce((a,b)=>a+b,0)/n;
   const uncertainty=Math.sqrt(gains.reduce((s,x)=>s+(x-gain)**2,0)/(n*(n-1)));
   evidence[key]={gain,uncertainty};
   if(gain-weight*uncertainty>best+1e-10){choice=key;best=gain-weight*uncertainty;}
 }
 return {choice,n,evidence};
}
// One millimetre is an experimental regularizer in interval-score units.
function blendWeights({n,evidence},weight){
 const shares={original:1,translated:0,refitted:0};
 if(n<5)return shares;
 let total=0,amount=0;
 for(const key of ["translated","refitted"]){
   const {gain,uncertainty}=evidence[key];
   const signal=Math.max(0,gain)**2;
   shares[key]=signal/(signal+weight**2*(uncertainty**2+1/n));
   total+=shares[key];
   amount=Math.max(amount,shares[key]);
 }
 if(total>0){
   shares.original=1-amount;
   shares.translated*=amount/total;
   shares.refitted*=amount/total;
 }
 return shares;
}
function blendForecast(options,shares){
 const result={mean:0,low:0,high:0};
 for(const key of ["original","translated","refitted"])
   for(const field of ["mean","low","high"])result[field]+=options[key][field]*shares[key];
 return result;
}
function transfer(rows,size,mode,group,scenario,count,regime,review=0,weight=1,holdoutStart=review){
 if(!Number.isInteger(holdoutStart)||holdoutStart<review||holdoutStart>=size)throw RangeError("Invalid holdout");
 if(!Number.isInteger(review)||review<0||review>=size)throw RangeError("Invalid review size");
 if(!Number.isInteger(size)||size<5||rows.length<2*size||rows.length%size||
    !Number.isInteger(count)||count<5||count>size||!["continued","ended","started"].includes(regime)||
    !["both","later","all"].includes(group))throw RangeError("Invalid replay");
 const baseline=[.5,1,0],past=regime==="started"?baseline:scenario;
 const future=regime==="ended"?baseline:scenario;
 const history=[],models=[];
 const pairs={original:[],translated:[],refitted:[],selected:[],blended:[]};
 let missing=0;
 for(let start=0;start+size<rows.length;start+=size){
   // Freeze the correction before accessing the next cohort.
   history.length=0;
   for(const row of rows.slice(start,start+size)){
     const v=row[mode].forecast;
     if(v)history.push(target(row,...past)-v.mean);
     if(history.length===count)break;
   }
   if(history.length!==count)throw RangeError("Insufficient previous outcomes");
   const model=learnResiduals(history);
   const checks=[];
   const split=start+size+review;
   for(const row of rows.slice(start+size,split)){
     const v=row[mode].forecast;
     if(v)checks.push([target(row,...future),alternatives(v,model)]);
   }
   const selection=selectForecast(checks,weight);
   const shares=blendWeights(selection,weight);
   models.push({...model,selection,shares});
   for(const row of rows.slice(start+size+holdoutStart,start+2*size)){
     const {first,forecast:v}=row[mode];
     if(group!=="all"&&first!==(group==="both"))continue;
     if(!v){missing++;continue;}
     const y=target(row,...future),options=alternatives(v,model);
     for(const [key,value] of Object.entries(options))pairs[key].push([y,value]);
     pairs.selected.push([y,options[selection.choice]]);
     pairs.blended.push([y,blendForecast(options,shares)]);
   }
 }
 return {models,missing,...Object.fromEntries(Object.entries(pairs).map(([key,values])=>[key,score(values)]))};
}
function build(seeds=[410011,410113,410219,410329,410431]){
 const cases=study(),draws=50;
 const rows=seeds.flatMap(seed=>{
   const samples=population(cases,seed),data=trajectories(samples,seed);
   data.forEach((r,i)=>r.site=cases[i].site);
   for(const mode of modes){
     const {first,results}=predictions(cases,samples,mode,draws,true);
     data.forEach((r,i)=>r[mode]={first:first[i],forecast:results[i].after.mixture});
   }
   return data;
 });
 return {seeds,draws,rows};
}
module.exports={outcomes,trajectories,target,summarize,learnResiduals,alternatives,selectForecast,blendWeights,blendForecast,transfer,build};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path");
 const file=name=>path.join(__dirname,"..","pages","observation_shift."+name);
 const template=fs.readFileSync(file("template.html"),"utf8");
 fs.writeFileSync(file("html"),template.replace("__FUNCTIONS__",[target,require("./observation_deadline").intakeBound,require("./observation_demand").clusterRequests,require("./observation_routing").routeReports,...Object.values(require("./observation_outage")),...Object.values(require("./observation_alarm")),summarize,score,learnResiduals,alternatives,selectForecast,blendWeights,blendForecast,transfer].join("\n")).replace("__DATA__",JSON.stringify(build())));
}
