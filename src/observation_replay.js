"use strict";
const assert=require("node:assert/strict");
const {ledger}=require("./allocation_repeat_ledger");
const {visits}=require("./allocation_attendance");
const {standby,availability}=require("./allocation_standby");
const {profile}=require("./allocation_contact_access");
const {thirdQueue}=require("./allocation_third_queue");
const {individualGrowth}=require("./individual_growth");
const {measurements,scanReading}=require("./growth");
const modes=["same","rotate","once"];
const id=x=>121*x.cohort+x.planned;
function study(){
 const cases=[];
 const reference=require("../fixtures/allocation_outreach_order.json");
 const bounded=require("../fixtures/allocation_one_place.json");
 for(const site of require("../fixtures/allocation_irregular.json")){
   const plan=site.rows.find(r=>r.mode==="end"&&r.policy==="match"&&r.direction==="fall"&&r.kind==="independent"&&r.cap===2&&r.reserve&&r.every===10);
   const access=profile(site.id,"both"),counts=Object.fromEntries(modes.map(m=>[m,[0,0]]));
   for(let trial=0;trial<12;trial++){
     const result=ledger(plan,visits(site.counts.independent,site.id,20,trial,"individual"),"hold");
     const draw=(r,d)=>availability(site.id,trial,r,d+1);
     const {log,load}=standby(result,plan,trial,1,2,.5,(_,t,r,a,d)=>draw(r,d),"oldest",access);
     const daily=Array.from({length:121},()=>[]),requests=new Map();
     for(const x of log){
       daily[x.day].push(x);
       const k=id(x);
       if(!requests.has(k))requests.set(k,{site:site.id,trial,cohort:x.cohort,planned:x.planned,misses:[],offers:{}});
       if(!x.accepted)requests.get(k).misses.push(x.day);
     }
     for(const mode of modes){
       const step=thirdQueue(access,draw,20,null,mode==="once"?"once":mode==="rotate");
       for(let d=1;d<=120;d++)for(const x of step(d,daily[d],2-load[d-1],d%7===0)){
         const c=requests.get(id(x));
         assert(c.misses.length===2&&d>c.misses[1]&&!c.offers[mode]);
         c.offers[mode]={day:d,accepted:x.accepted};
         if(x.accepted)counts[mode][+!access.limited(x.cohort)]++;
       }
     }
     for(const c of requests.values())if(c.misses.length===2&&c.misses[1]>=42)cases.push(c);
   }
   const match=r=>JSON.stringify(r.key)===JSON.stringify(["independent",20,"individual",2,true,10,site.id]);
   for(const m of modes)assert.deepEqual(counts[m],(m==="once"?bounded:reference).find(match).stats[7][20][m].gains);
 }
 return cases;
}
function project(c,mode,day,lag=0,reading=null){
 const {ready,values}=sequential(c,mode,day,lag,null,reading);
 return {ready,values};
}
function sequential(c,mode,day,lag=0,secondLag=null,reading=null,followup=null,quality=undefined){
 if(secondLag!==null&&(!Number.isInteger(secondLag)||secondLag<0))throw RangeError("Invalid second delay");
 if(!modes.includes(mode)||!Number.isInteger(day)||day<42||day>120||!Number.isInteger(lag)||lag<0)throw RangeError("Invalid replay");
 const offer=c.offers[mode];
 const ready=!!offer?.accepted&&offer.day+lag<=day;
 const later=secondLag!==null&&day>=84+secondLag;
 return {ready,later,values:forecast(c,ready,reading,later,followup,quality)};
}
function caseOffset(c){return (c.cohort*13+c.planned*3+c.site+7*c.trial)%9-4;}
function forecastInputs(c,ready,reading,later,followup,quality){
 const offset=caseOffset(c);
 const {noise,biasShare}=quality;
 const sizes=w=>measurements.map((m,i)=>scanReading("Clover",w,m)+offset*(i===2?.25:1));
 const settings={anchor:{week:18,sizes:sizes(18)},step:6,noise,biasShare,spread:3,persistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed:73};
 const obs=ready?(reading??sizes(24)).map((value,metric)=>({week:24,metric,value})):[];
 // Independent fictional week 30 fixture. No week 24 result is used to construct it.
 if(later){
   const sample=followup??[276+offset,259+offset,56+offset/4];
   obs.push(...sample.map((value,metric)=>({week:30,metric,value})));
 }
 return {settings,obs};
}
function forecast(c,ready,reading=null,later=false,followup=null,quality={noise:3,biasShare:0},mix=false){
 const {noise,biasShare}=quality;
 if(![1,3,6].includes(noise)||![0,.5,.9].includes(biasShare))throw RangeError("Invalid scan reliability");
 const {settings,obs}=forecastInputs(c,ready,reading,later,followup,quality);
 if(mix==="adaptive")return require("./observation_adaptive").adaptiveCase(settings,obs);
 if(mix)return require("./observation_mixture").mixture(settings,obs,mix===true?undefined:mix);
 const model=individualGrowth(settings,[24,30,36],obs,false);
 return model.updated.at(-1).sizes;
}
// For this linear Gaussian model the covariance depends on observation times,
// not on measured values. Derive widths without using either withheld reading.
function widthTable(quality){
 const neutral={site:0,trial:0,planned:0,cohort:0};
 return [0,1,2,3].map(mask=>forecast(neutral,!!(mask&1),[0,0,0],!!(mask&2),[0,0,0],quality)
   .map(v=>v.high-v.low));
}
function scanImpact(widths,metric,day,first,second){
 if(!Number.isInteger(day)||day<42||day>120||![0,1,2].includes(metric)||
    typeof first!=="boolean"||typeof second!=="boolean"||(second&&day<84))throw RangeError("Invalid scan state");
 const mask=Number(first)+2*Number(second);
 const due=day<84?1:3;
 const width=widths[mask][metric];
 return {width,first:first?null:width-widths[mask|1][metric],
   second:day<84||second?null:width-widths[mask|2][metric],
   combined:width-widths[due][metric]};
}
module.exports={forecastInputs,study,project,sequential,modes,widthTable,scanImpact};
if(require.main===module){
 const cases=study();
 const data=cases.map(c=>{
   return {...c,prior:forecast(c,false),updated:forecast(c,true),laterOnly:forecast(c,false,null,true),both:forecast(c,true,null,true)};
 });
 const profiles={};
 for(const noise of [1,3,6])for(const biasShare of [0,.5,.9]){
   const quality={noise,biasShare};
   const states={},mixtures={},weighted={};
   for(const c of cases){
     const index=caseOffset(c);
     if(states[index])continue;
     mixtures[index]=Object.fromEntries(["prior","updated","laterOnly","both"].map((key,mask)=>
       [key,forecast(c,!!(mask&1),null,!!(mask&2),null,quality,true)]));
     weighted[index]={adaptive:Object.fromEntries(["prior","updated","laterOnly","both"].map((key,mask)=>
       [key,forecast(c,!!(mask&1),null,!!(mask&2),null,quality,"adaptive")]))};
     for(const name of ["Reversal","Persistence"]){
       const shares=require("./observation_weights").weights[name];
       weighted[index][name]=Object.fromEntries(["prior","updated","laterOnly","both"].map((key,mask)=>
         [key,forecast(c,!!(mask&1),null,!!(mask&2),null,quality,shares)]));
     }
     states[index]=Object.fromEntries(["prior","updated","laterOnly","both"].map((key,mask)=>
       [key,forecast(c,!!(mask&1),null,!!(mask&2),null,quality)]));
   }
   profiles[noise+"/"+biasShare]={states,mixtures,weighted,widths:widthTable(quality)};
 }
 const fs=require("node:fs"),path=require("node:path");
 const {bloodWave,bloodAt,caseReading,pairedChange}=require("./observation_blood");
 const deps=[...Object.values(require("./observation_repeats")),caseOffset,scanImpact,require('./observation_gaps').observationGaps,require("./maternal").readMaternal,require("./supply_replay").supplyReplay,
   require("./individual_blood").individualBlood,bloodWave,bloodAt,caseReading,pairedChange].map(fn=>fn.toString()).join("\n");
 fs.writeFileSync(path.join(__dirname,"observation_replay.html"),fs.readFileSync(path.join(__dirname,"observation_replay.template.html"),"utf8").replace("__CASES__",JSON.stringify(data)).replace("__PROFILES__",JSON.stringify(profiles)).replace("__STRESS__",JSON.stringify([0,.5,.9].flatMap(share=>[3,6].map(n=>require("./observation_adaptive").adaptiveStudy(true,n,share))))).replace("__CORRECTIONS__",JSON.stringify(require("./observation_adaptive").corrections())).replace("__ADAPTIVE__",JSON.stringify(require("./observation_adaptive").adaptiveStudy())).replace("__BENCHMARK__",JSON.stringify(require("./observation_weights").benchmark())).replace("__MIXTURE__",JSON.stringify(require("../fixtures/observation_mixture.json"))).replace("__CALIBRATION__",JSON.stringify(require("./observation_calibration").calibration())).replace("__BLOOD__",()=>deps));
}
