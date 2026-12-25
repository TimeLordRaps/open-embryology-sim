"use strict";
const cohortModel=typeof module==="undefined"?{measurements,interval,preVisitEstimate,scoreVisit,persistentEstimate}:
 {...require("./growth"),...require("./velocity")};

// Fit only from four completed readings per training case. The interval
// means and marginal growth spreads are fixed model inputs.
function fitScanDifferences(metric,readings){
 if(!Array.isArray(readings)||readings.length<2)throw RangeError("Missing training histories.");
 const weeks=[18,24,28,32];
 const scales=[],means=[];
 for(let j=0;j<3;j++){
   const r=cohortModel.interval(metric,weeks[j],weeks[j+1]),length=weeks[j+1]-weeks[j];
   scales.push(length*r.spread);
   means.push(length*r.mean);
 }
 // For a residual increment, the two scan errors add twice their
 // variance. Adjacent increments share one scan with opposite signs.
 const perCase=readings.map(row=>{
   if(!Array.isArray(row)||row.length!==4||![0,1,2,3].every(i=>Number.isFinite(row[i])))
     throw RangeError("Expected four finite readings per training history.");
   const d=means.map((mean,i)=>row[i+1]-row[i]-mean);
   const variance=d.reduce((sum,x,i)=>sum+x*x-scales[i]**2,0)/6;
   const correlation=(d[0]*d[1]+d[1]*d[2]+2*variance)/(scales[1]*(scales[0]+scales[2]));
   if(!Number.isFinite(variance)||!Number.isFinite(correlation))throw RangeError("Training moments overflow.");
   return {variance,correlation};
 });
 const n=perCase.length;
 function summarize(key){
   const raw=perCase.reduce((sum,x)=>sum+x[key],0)/n;
   const standardError=Math.sqrt(perCase.reduce((s,x)=>s+(x[key]-raw)**2,0)/(n*(n-1)));
   return {raw,standardError};
 }
 const variance=summarize("variance"),correlation=summarize("correlation");
 const bounded=Math.max(0,Math.min(100,variance.raw));
 const rho=Math.max(-0.999,Math.min(0.999,correlation.raw));
 return {count:n,variance,correlation,spread:Math.sqrt(bounded),rho,
   limited:bounded!==variance.raw||rho!==correlation.raw};
}

// Compare early scan differences without using a score or week 32 value.
// Subtract known growth variability and correct adjacent differences for
// their shared measurement error. Missing pairs remain unassessed.
function earlyMoments(metric,rows){
 const a=cohortModel.interval(metric,18,24),b=cohortModel.interval(metric,24,28);
 const u=6*a.spread,v=4*b.spread;
   const noise=[],growth=[];
   for(const scans of rows){
     function read(week){
       const s=scans.find(r=>r.week===week);
       if(s?.status!=="Available"||!Number.isInteger(s.release)||s.release>=32*168)return null;
       return Number.isFinite(s.observed)?s.observed:null;
     }
     const first=read(18),second=read(24),third=read(28);
     if(first===null||second===null)continue;
     const x=second-first-6*a.mean;
     noise.push((x*x-u*u)/2);
     if(third===null)continue;
     const y=third-second-4*b.mean;
     const errorVariance=(x*x+y*y-u*u-v*v)/4;
     growth.push((x*y+errorVariance)/(u*v));
   }
   return {noise,growth};
}
function earlyScanMonitor(metric,training,current){
 const old=earlyMoments(metric,training),recent=earlyMoments(metric,current);
 function compare(key){
   const left=old[key],right=recent[key];
   const counts={trainingCount:left.length,currentCount:right.length};
   if(Math.min(left.length,right.length)<2)return {...counts,status:"Unknown"};
   function stats(values){
     const mean=values.reduce((s,x)=>s+x,0)/values.length;
     const variance=values.reduce((s,x)=>s+(x-mean)**2,0)/(values.length*(values.length-1));
     return {mean,variance};
   }
   const x=stats(left),y=stats(right),standardError=Math.sqrt(x.variance+y.variance);
   const distance=standardError>0?(y.mean-x.mean)/standardError:null;
   return {...counts,training:x.mean,current:y.mean,standardError,distance,
     status:distance===null?"Unknown":Math.abs(distance)>=3?"Flagged":"No flag"};
 }
 return {threshold:3,noise:compare("noise"),growth:compare("growth")};
}

// Only these aggregate statistics cross the simulated site boundary.
function siteSummary(site,metric,history,current){
 function summarize(rows){
   const values=earlyMoments(metric,rows);
   function stats(xs){
     const count=xs.length;
     const mean=count?xs.reduce((a,b)=>a+b,0)/count:0;
     return {count,mean,scatter:xs.reduce((a,x)=>a+(x-mean)**2,0)};
   }
   return {noise:stats(values.noise),growth:stats(values.growth)};
 }
 return {site,metric,history:summarize(history),current:summarize(current)};
}

function mergeSiteMoments(packets,period,key){
   let count=0,mean=0,scatter=0;
   for(const p of packets){
     const x=p[period]?.[key];
     if(!Number.isSafeInteger(x?.count)||x.count<0||!Number.isFinite(x.mean)||
        !Number.isFinite(x.scatter)||x.scatter<0||(x.count<2&&x.scatter!==0)||(!x.count&&x.mean!==0))
       throw RangeError("Invalid site statistics.");
     if(!x.count)continue;
     const total=count+x.count,delta=x.mean-mean;
     scatter+=x.scatter+delta*delta*count*x.count/total;
     mean+=delta*x.count/total;
     count=total;
     if(!Number.isSafeInteger(total)||!Number.isFinite(scatter)||!Number.isFinite(mean))
       throw RangeError("Site statistics overflow.");
   }
   return {count,mean,scatter};
 }

function poolSites(packets,threshold=3){
 if(!Number.isFinite(threshold)||threshold<=0)throw RangeError("Expected a positive finite threshold.");
 if(!Array.isArray(packets)||!packets.length)throw RangeError("Missing site summaries.");
 const sites=new Set(),metric=packets[0]?.metric;
 if(!cohortModel.measurements.includes(metric))throw RangeError("Invalid measurement.");
 for(const p of packets){
   if(!Number.isSafeInteger(p?.site)||p.site<1||sites.has(p.site)||p.metric!==metric)
     throw RangeError("Duplicate or incompatible site.");
   sites.add(p.site);
 }
 function compare(key){
   const a=mergeSiteMoments(packets,"history",key),b=mergeSiteMoments(packets,"current",key);
   const counts={trainingCount:a.count,currentCount:b.count};
   if(Math.min(a.count,b.count)<2)return {...counts,status:"Unknown"};
   const variance=x=>x.scatter/(x.count*(x.count-1));
   const standardError=Math.sqrt(variance(a)+variance(b));
   const distance=standardError>0?(b.mean-a.mean)/standardError:null;
   return {...counts,training:a.mean,current:b.mean,standardError,distance,
     status:distance===null?"Unknown":Math.abs(distance)>=threshold?"Flagged":"No flag"};
 }
 return {threshold,noise:compare("noise"),growth:compare("growth")};
}

// Keep site identities and directions even when opposite shifts cancel.
// The comparison excludes the named site from its own peer baseline.
function reviewSites(packets,threshold=3){
 if(!Array.isArray(packets)||packets.length<2||packets.length>32)
   throw RangeError("Expected summaries from 2 to 32 hospitals.");
 const pooled=poolSites(packets,threshold);
 const local=packets.map(p=>poolSites([p],threshold));
 const peers=packets.map((_,i)=>poolSites(packets.filter((p,j)=>j!==i),threshold));
 function review(key){
   const signal=pooled[key],flags=[],unknown=[];
   for(const [i,p] of packets.entries()){
     const here=local[i][key],other=peers[i][key];
     if(here.status==="Unknown")unknown.push(p.site);
     if(here.status!=="Flagged")continue;
     flags.push({site:p.site,distance:here.distance,peerStatus:other.status,
       peerDistance:other.distance??null,peerCount:other.currentCount});
   }
   const pooledFlag=signal.status==="Flagged";
   const status=pooledFlag?(flags.length?"Pooled and local":"Pooled flag"):
     flags.length?(signal.status==="Unknown"?"Local flag, pool unknown":"Local only"):
     signal.status==="Unknown"||unknown.length?"Incomplete":"No flag";
   const signs=new Set(flags.map(f=>Math.sign(f.distance)));
   if(pooledFlag)signs.add(Math.sign(signal.distance));
   return {status,flags,unknown,opposing:signs.size>1};
 }
 return {local,pooled,review:{noise:review("noise"),growth:review("growth")}};
}

function forecastCohort(options,inspect=1){
 return buildCohort(options,inspect,false);
}
function networkOnly(options){
 return buildCohort(options,1,true);
}
function periodPackets(options,period){
 if(!Number.isInteger(period)||period<1||period>6)throw RangeError("Choose period 1 through 6.");
 return buildCohort(options,1,true,period);
}
// Compare models on the same released observations. Keep held-out readings
// and latent trajectories outside the forecast and review decision.
function reviewForecast(metric,earlier,spread,rho,threshold){
 if(!Number.isFinite(threshold)||threshold<0||threshold>10)throw RangeError("Choose a disagreement threshold from 0 to 10.");
 const independent=cohortModel.persistentEstimate(metric,earlier,32,spread,0);
 const persistent=cohortModel.persistentEstimate(metric,earlier,32,spread,rho);
 if(!independent||!persistent||!(persistent.deviation>0))throw Error("Forecast uncertainty unavailable.");
 const ratio=Math.abs(independent.mean-persistent.mean)/persistent.deviation;
 return {inputs:persistent.inputs,independent:independent.mean,persistent:persistent.mean,
   deviation:persistent.deviation,ratio,review:ratio>threshold};
}
function reviewPeriod(options,period,threshold,onPair=null){
 if(!Number.isInteger(period)||period<1||period>6)throw RangeError("Choose period 1 through 6.");
 return buildCohort(options,1,true,period,{threshold,onPair});
}
function buildCohort(options,inspect,skipForecasts,period=0,reviews=null){
 const {metric,count,seed,assumed,actual,persistence,late,forecastCorrelation=0.7,trainingCount=2048,priorSpread=5,priorCorrelation=0,siteCount=16,changedSites=siteCount}=options;
 if(!Number.isInteger(siteCount)||siteCount<2||siteCount>32||!Number.isInteger(changedSites)||changedSites<0||changedSites>siteCount)
   throw RangeError("Choose 2 to 32 hospitals and a changed count from zero through that total.");
 if(!Number.isFinite(priorSpread)||priorSpread<0||priorSpread>10||
    !Number.isFinite(priorCorrelation)||Math.abs(priorCorrelation)>1)
   throw RangeError("Use a historical spread from 0 to 10 and correlation from −1 to 1.");
 if(!Number.isInteger(trainingCount)||trainingCount<128||trainingCount>8192)
   throw RangeError("Use 128 to 8,192 training histories.");
 if(!Number.isFinite(forecastCorrelation)||Math.abs(forecastCorrelation)>=1)
   throw RangeError("Forecast correlation must be strictly between −1 and 1.");
 const index=cohortModel.measurements.indexOf(metric);
 if(index<0||typeof late!=="boolean")throw RangeError("Choose a measurement and reporting mode.");
 if(!Number.isInteger(count)||count<128||count>8192||!Number.isInteger(seed)||seed<0||seed>4294967295)
   throw RangeError("Use 128 to 8,192 cases and a whole seed from 0 to 4,294,967,295.");
 if(![assumed,actual,persistence].every(Number.isFinite)||assumed<0||assumed>10||actual<0||actual>10||Math.abs(persistence)>1)
   throw RangeError("Use spreads from 0 to 10 millimetres and correlation from −1 to 1.");
 if(!Number.isInteger(inspect)||inspect<1||inspect>count)throw RangeError("Choose a case in this cohort.");
 // Block zero is the original evaluation cohort. Block one is always
 // reserved for history. Later periods start at blocks two through six.
 let state=period>1?(seed+Math.imul(0x6d2b79f5,period*8192*16))>>>0:seed;
 function uniform(){
   state=(state+0x6d2b79f5)>>>0;
   let x=Math.imul(state^(state>>>15),1|state);
   x^=x+Math.imul(x^(x>>>7),61|x);
   return (((x^(x>>>14))>>>0)+0.5)/4294967296;
 }
 function normal(){return Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());}
 const weeks=[18,24,28,32];
 const rates=weeks.slice(1).map((w,i)=>cohortModel.interval(metric,weeks[i],w));
 // The same random inputs drive both worlds. Only the generator changes.
 const inputs=Array.from({length:count},()=>Array.from({length:8},normal));
 // Reserve 8,192 evaluation cases regardless of count. Each case draws
 // eight normal values, each consuming two consecutive uniform values.
 state=(seed+Math.imul(0x6d2b79f5,8192*16))>>>0;
 const training=Array.from({length:trainingCount},()=>Array.from({length:8},normal));
 function generate(z,spread,rho){
     let size=[149,125,26][index]+[5,5,1][index]*z[0],deviation=0;
     return weeks.map((week,k)=>{
       if(k){
         deviation=k===1?z[k]:rho*deviation+Math.sqrt(1-rho*rho)*z[k];
         const rate=rates[k-1];
         size+=(week-weeks[k-1])*(rate.mean+rate.spread*deviation);
       }
       return {week,latent:size,observed:size+spread*z[4+k],status:"Available",
         release:week===28&&late?32*168:week*168+1};
     });
 }
 // Completed historical reports stay available even under a current delay.
 const historical=training.map(z=>generate(z,priorSpread,priorCorrelation).map(s=>({
   week:s.week,observed:s.observed,release:s.week*168+1,status:"Available"})));
 // Partition by case position before generating local evaluation readings.
 const packets=Array.from({length:siteCount},(_,i)=>{
   const part=rows=>rows.slice(Math.floor(i*rows.length/siteCount),Math.floor((i+1)*rows.length/siteCount));
   const current=part(inputs).map(z=>i<changedSites?generate(z,actual,persistence):generate(z,priorSpread,priorCorrelation));
   if(reviews){
     let count=0,example=null;
     const errors={review:0,other:0};
     for(const [j,scans] of current.entries()){
       const earlier=scans.slice(0,3).map(({week,observed,status,release})=>({week,observed,status,release}));
       const result=reviewForecast(metric,earlier,assumed,forecastCorrelation,reviews.threshold);
       if(reviews.onPair){
         const alternate=earlier.map(h=>h.week===28?{...h,release:late?28*168+1:32*168}:h);
         const other=reviewForecast(metric,alternate,assumed,forecastCorrelation,reviews.threshold);
         const score=f=>({...f,gap:Math.abs(f.persistent-f.independent),error:Math.abs(f.persistent-scans[3].observed)});
         reviews.onPair({period,site:i+1,caseAtSite:j+1,observed:scans[3].observed,
           available:score(late?other:result),late:score(late?result:other)});
       }
       if(result.review)count++;
       // The held-out reading enters only this retrospective score.
       errors[result.review?"review":"other"]+=Math.abs(result.persistent-scans[3].observed);
       if(!example||result.ratio>example.ratio)example={caseAtSite:j+1,...result};
     }
     return {site:i+1,cases:current.length,count,example,errors};
   }
   return siteSummary(i+1,metric,part(historical),current);
 });
 if(period)return packets;
 const network={packets,...reviewSites(packets)};
 if(skipForecasts)return network;
 const frozenFit=fitScanDifferences(metric,historical.map(row=>row.map(s=>s.observed)));
 function evaluate(spread,rho){
   const cases=inputs.map(z=>generate(z,spread,rho));
   const monitor=earlyScanMonitor(metric,historical,cases);
   let transferSum=0,transferSquares=0;
   const fit=fitScanDifferences(metric,training.map(z=>generate(z,spread,rho).map(s=>s.observed)));
   let fitSum=0,fitSquares=0;
   const stats=()=>({absolute:0,inside:0,width:0});
   const methods={combined:stats(),latest:stats(),persistent:stats(),fitted:stats(),frozen:stats()};
   let improvement=0,second=0;
   let example,better=0,worse=0,sum=0,squares=0;
   for(const [i,scans] of cases.entries()){
     const earlier=scans.slice(0,3).map(({week,observed,status,release})=>({week,observed,status,release}));
     const estimate=cohortModel.preVisitEstimate(metric,earlier,32,assumed);
     estimate.persistent=cohortModel.persistentEstimate(metric,earlier,32,assumed,forecastCorrelation);
     estimate.fitted=cohortModel.persistentEstimate(metric,earlier,32,fit.spread,fit.rho);
     estimate.frozen=cohortModel.persistentEstimate(metric,earlier,32,frozenFit.spread,frozenFit.rho);
     const score=cohortModel.scoreVisit(estimate,scans[3],32*168+1);
     if(score.status!=="Scored")throw Error("Incomplete cohort");
     for(const key of ["combined","latest","persistent","fitted","frozen"]){
       const m=methods[key],f=estimate[key];
       m.absolute+=score[key].absolute;
       m.inside+=Number(score[key].inside);
       m.width+=f.high-f.low;
     }
     const transfer=score.frozen.absolute-score.fitted.absolute;
     transferSum+=transfer;transferSquares+=transfer**2;
     const fitChange=score.fitted.absolute-score.persistent.absolute;
     fitSum+=fitChange;fitSquares+=fitChange**2;
     const change=score.persistent.absolute-score.combined.absolute;
     improvement+=change;second+=change*change;
     const delta=score.combined.absolute-score.latest.absolute;
     if(delta<0)better++;else if(delta>0)worse++;
     sum+=delta;squares+=delta*delta;
     if(i+1===inspect)example={scans,score};
   }
   for(const m of Object.values(methods)){
     m.absolute/=count;m.width/=count;m.coverage=m.inside/count;
   }
   return {...methods,fit,monitor,frozenDifference:transferSum/count,
     frozenStandardError:Math.sqrt(Math.max(0,transferSquares-transferSum*transferSum/count)/(count*(count-1))),
     fittedDifference:fitSum/count,
     fittedStandardError:Math.sqrt(Math.max(0,fitSquares-fitSum*fitSum/count)/(count*(count-1))),
     persistentDifference:improvement/count,
     persistentStandardError:Math.sqrt(Math.max(0,second-improvement*improvement/count)/(count*(count-1))),
     better,worse,tied:count-better-worse,difference:sum/count,
     standardError:Math.sqrt(Math.max(0,squares-sum*sum/count)/(count*(count-1))),example};
 }
 return {version:"0.88.0",scope:"Fictional week 32 readings only",unit:"millimetres",
   options:{metric,count,seed,assumed,actual,persistence,late,forecastCorrelation,trainingCount,priorSpread,priorCorrelation,siteCount,changedSites},inspect,frozenFit,network,
   matched:evaluate(assumed,0),noiseOnly:evaluate(actual,0),
   correlationOnly:evaluate(assumed,persistence),experiment:evaluate(actual,persistence)};
}
if(typeof module!=="undefined")module.exports={reviewForecast,reviewPeriod,forecastCohort,fitScanDifferences,earlyScanMonitor,siteSummary,poolSites,reviewSites,networkOnly,periodPackets,mergeSiteMoments};
