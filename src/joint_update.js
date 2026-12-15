"use strict";
const updateInterval=typeof module==="undefined"?interval:require("./velocity").interval;

// Integrate the shifted Gaussian error within a symmetric forecast interval.
// Clipping beyond nine standard deviations omits less than 3e-19 probability.
function intervalCoverage(half,variance,bias){
 if(variance===0)return Number(Math.abs(bias)<=half);
 const scale=Math.sqrt(variance),offset=Math.abs(bias);
 const lo=Math.max(-9,(-half-offset)/scale),hi=Math.min(9,(half-offset)/scale);
 if(hi<=lo)return 0;
 const step=(hi-lo)/1024;
 const density=z=>Math.exp(-z*z/2);
 let sum=density(lo)+density(hi);
 for(let i=1;i<1024;i++)sum+=(i%2?4:2)*density(lo+i*step);
 return Math.min(1,step*sum/(3*Math.sqrt(2*Math.PI)));
}

function reportPricing(queue){
 if(queue.pricing===undefined)return undefined;
 const {credits,perSlot,premium}=queue.pricing??{};
 if(queue.recoverySlots===undefined||![credits,perSlot,premium].every(Number.isInteger)||
    credits<0||credits>100||perSlot<1||perSlot>10||premium<0||premium>10)
   throw RangeError("Invalid recovery prices or missing slot limit");
 return {credits,perSlot,premium};
}

// One slot releases one reading. Order depends only on the calendar and workload.
function reportQueue(weeks,settings,pulse,outage,recovery){
 if(!Array.isArray(weeks)||weeks.length<2||[...weeks].some((w,j)=>
    !Number.isInteger(w)||w<14||w>40||(j&&w<=weeks[j-1]))||!settings)
   throw RangeError("Invalid reporting calendar");
 const {capacity,backlog,other,closed}=settings;
 if(![capacity,backlog,other,closed].every(Number.isInteger)||capacity<0||capacity>50||
   backlog<0||backlog>100||other<0||other>50||closed<0||closed>4)
   throw RangeError("Invalid reporting workload");
 if(pulse!==undefined&&(!pulse||![pulse.start,pulse.extra,pulse.duration].every(Number.isInteger)||
   pulse.start<weeks[1]||pulse.start>40||pulse.extra<1||pulse.extra>50||pulse.duration<1||pulse.duration>8))
   throw RangeError("Invalid extra reporting workload");
 const partner=settings.partner;
 if(partner!==undefined&&(!partner||typeof partner.shared!=="boolean"||
   ![partner.capacity,partner.other,partner.limit,partner.backlog].every((v,i)=>
     Number.isInteger(v)&&v>=0&&v<=(i===3?100:50))))
   throw RangeError("Invalid partner workload");
 if(outage!==undefined&&(!partner||!outage||!Number.isInteger(outage.start)||
   outage.start<weeks[1]||outage.start>40||!Number.isInteger(outage.duration)||
   outage.duration<1||outage.duration>8))throw RangeError("Invalid remote interruption");
 if(recovery!==undefined&&(!outage||!recovery||!Number.isInteger(recovery.budget)||
   recovery.budget<1||recovery.budget>50||!["first","restored","flex"].includes(recovery.rule)))
   throw RangeError("Invalid recovery policy");
 let remaining=recovery?.budget;
 let waiting=partner?.backlog;
 const arrivals=weeks.map((w,j)=>Array(3).fill(j?null:w));
 const ledger=[],jobs=[];
 let entered=backlog,done=0;
 for(let week=weeks[1];week<=40;week++){
   const opening=entered-done,j=weeks.indexOf(week);
   const demand=other+(pulse&&week>=pulse.start&&week<pulse.start+pulse.duration?pulse.extra:0);
   entered+=demand;
   if(j>0)for(let i=0;i<3;i++)jobs.push({rank:++entered,j,i});
   const local=week<weeks[1]+closed?0:capacity;
   let support=null;
   if(partner){
     const incoming=partner.other+(partner.shared?demand-other:0);
     const own=Math.min(partner.capacity,waiting+incoming);
     const offline=!!outage&&week>=outage.start&&week<outage.start+outage.duration;
     const helped=offline?0:Math.min(partner.limit,partner.capacity-own,Math.max(0,entered-done-local));
     support={...(outage?{offline}:{}),opening:waiting,incoming,own,helped,waiting:waiting+incoming-own};
     waiting=support.waiting;
   }
   const regular=local+(support?.helped??0);
   let extra=0;
   if(recovery&&week>=weeks[1]+closed&&week>=outage.start){
     const active=recovery.rule==="flex"||week===outage.start+(recovery.rule==="restored"?outage.duration:0);
     if(active)extra=Math.min(remaining,Math.max(0,entered-done-regular));
     remaining-=extra;
   }
   const slots=regular+extra;
   const completed=Math.min(entered-done,slots);
   done+=completed;
   let released=0;
   for(const {rank,j,i} of jobs)if(rank>done-completed&&rank<=done){
     arrivals[j][i]=week;
     released++;
   }
   ledger.push({week,...(recovery?{extra}:{}),opening,other:demand,added:j>0?3:0,slots,completed,released,waiting:entered-done,...(support?{local,support}:{})});
 }
 return {arrivals,ledger};
}


function jointUpdate({scans,now,step,persistence,spread,headAbdomen,headFemur,residual,noise,partial=false,arrivals,queue,scannerModel},onEvidence=null,scheduled=false){
 const metrics=typeof module==="undefined"?measurements:require("./growth").measurements;
 if(!Number.isInteger(now)||now<12||now>40||![4,5,6].includes(step)||
    ![headAbdomen,headFemur,residual,persistence].every(x=>Number.isFinite(x)&&Math.abs(x)<=1)||
    !Number.isFinite(spread)||spread<0||spread>10||!Number.isFinite(noise)||noise<.5||noise>10)
   throw RangeError("Invalid joint update settings");
 if(typeof partial!=='boolean'||(partial&&scheduled)||!Array.isArray(scans))throw RangeError("Expected visible scans");
 for(const [i,s] of scans.entries()){
   if(!Number.isInteger(s.week)||s.week<14||s.week>now||s.week<=scans[i-1]?.week||
      !(scheduled&&i>0&&s.sizes===null)&&(!Array.isArray(s.sizes)||s.sizes.length!==3||![...s.sizes].every(x=>Number.isFinite(x)||(partial&&i>0&&x===null))))
     throw RangeError("Expected ordered, visible scans with three finite sizes");
 }
 const a=headAbdomen,b=headFemur,c=a*b+Math.sqrt((1-a*a)*(1-b*b))*residual;
 const rates=[[1,a,b],[a,1,c],[b,c,1]];
 const matrix=fn=>Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>fn(i,j)));
 // State order is three sizes, then three standardized rate deviations.
 const initialCov=()=>matrix((i,j)=>i===j&&i<3?spread**2:i>=3&&j>=3?rates[i-3][j-3]:0);
 const reset=s=>({week:s.week,mean:[...s.sizes,0,0,0],cov:initialCov()});
 const observeCov=(cov,m,denominator)=>matrix((i,j)=>cov[i][j]-cov[i][m]*cov[m][j]/denominator);
 const rangeFactor=1.2815515655446004;
 if(scannerModel!==undefined){
   const {scanners,sharedError,commonShare}=scannerModel??{};
   if(scheduled||onEvidence!==null||scans.length<2||!Array.isArray(scanners)||scanners.length!==scans.length-1||
      ![...scanners].every(x=>Number.isInteger(x)&&x>=1&&x<=8)||
      ![sharedError,commonShare].every(x=>Number.isFinite(x)&&x>=0&&x<=1))
     throw RangeError("Invalid scanner forecast settings");
   // Let ordinary replay redact pending values before the alternate model sees any readings.
   const base=jointUpdate({scans,now,step,persistence,spread,headAbdomen,headFemur,residual,noise,partial,arrivals,queue});
   base.inputs.scannerModel={scanners:scanners.slice(),sharedError,commonShare};
   base.version="0.224.0";
   base.scope+=" Scanner forecast uses only readings available by review. It conditions on zero-mean persistent scanner errors. Other forecasts and error experiments retain independent reading assumptions.";
   const visible=base.inputs.scans,devices=[...new Set(scanners)];
   const n=6+3*devices.length;
   const square=f=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>f(i,j)));
   // Augment size and growth rate with a persistent offset for each scanner and size.
   const prior=reset(visible[0]);
   const dates=base.reporting?.arrivals??arrivals;
   function filterScanner(target){
     let mean=prior.mean.concat(Array(n-6).fill(0));
     let cov=square((i,j)=>i<6&&j<6?prior.cov[i][j]:
       i<6||j<6||i%3!==j%3?0:noise**2*sharedError*(i===j?1:commonShare));
     let week=prior.week;
     for(const [k,t] of base.trace.entries()){
       for(const length of t.steps){
         const next=advance({week,mean:mean.slice(0,6),cov},length);
         const scale=metrics.map(m=>length*updateInterval(m,week,week+length).spread);
         cov=square((i,j)=>{
           if(i<6&&j<6)return next.cov[i][j];
           if(i>=6&&j>=6)return cov[i][j];
           const u=Math.min(i,j),v=Math.max(i,j);
           return u>=3?persistence*cov[u][v]:cov[u][v]+scale[u]*persistence*cov[u+3][v];
         });
         mean=next.mean.concat(mean.slice(6));
         week=next.week;
       }
       if(k===target){
         // Predict the recorded value, including the persistent scanner offset,
         // before conditioning on any of this visit's readings.
         const readings=metrics.map((metric,m)=>{
           const index=6+3*devices.indexOf(scanners[k])+m;
           const center=mean[m]+mean[index];
           const variance=cov[m][m]+2*cov[m][index]+cov[index][index]+noise**2*(1-sharedError);
           if(!Number.isFinite(variance)||variance<=1e-10)return null;
           const half=rangeFactor*Math.sqrt(variance);
           return {mean:center,low:center-half,high:center+half};
         });
         return {readings};
       }
       for(const [m,value] of visible[k+1].sizes.entries()){
         if(value===null||(target!==null&&dates&&dates[k+1][m]>=base.trace[target].week))continue;
         const index=6+3*devices.indexOf(scanners[k])+m;
         const cross=cov.map(row=>row[m]+row[index]);
         const variance=cross[m]+cross[index]+noise**2*(1-sharedError);
         if(!Number.isFinite(variance)||variance<=1e-10){
           return {status:"UNAVAILABLE",week,metric:metrics[m],reason:"Degenerate reading covariance"};
         }
         const delta=value-mean[m]-mean[index];
         mean=mean.map((x,i)=>x+cross[i]*delta/variance);
         cov=square((i,j)=>cov[i][j]-cross[i]*cross[j]/variance);
       }
     }
     return {week,mean:mean.slice(0,6),cov:matrix((i,j)=>cov[i][j])};
   }
   function scoreReading(prediction,value){
     if(!prediction)return null;
     const {mean,low,high}=prediction;
     const outside=value===null?null:Math.max(low-value,value-high,0);
     return {mean,low,high,absolute:value===null?null:Math.abs(value-mean),
       interval:outside===null?null:high-low+10*outside};
   }
   const visits=base.trace.map((t,k)=>{
     const prior=filterScanner(k);
     const readings=metrics.map((metric,m)=>{
       const value=visible[k+1].sizes[m];
       return {metric,value,independent:scoreReading(t.forecast[m],value),
         scanner:scoreReading(prior.readings?.[m],value)};
     });
     return {week:t.week,scanner:scanners[k],readings};
   });
   const pairs=visits.flatMap(v=>v.readings).filter(x=>x.value!==null&&x.scanner!==null);
   const average=key=>pairs.length?Object.fromEntries(["absolute","interval"].map(field=>
     [field,pairs.reduce((total,x)=>total+x[key][field],0)/pairs.length])):null;
   base.scannerScores={visits,paired:pairs.length,total:3*visits.length,
     independent:average("independent"),scanner:average("scanner")};
   base.scope+=" Scanner scores use only reports received before the target week to predict that visit's readings. Scores include targets received by review. Absolute error and central 80% interval score are in millimetres. Null means unscored or unavailable.";
   // The initial anchor has a separate spread and no scanner assignment.
   // Contrast adjacent post-anchor visits using the marginal reading-error model.
   base.scannerDifferences=visits.slice(1).map((to,j)=>{
     const from=visits[j];
     const correlation=sharedError*(from.scanner===to.scanner?1:commonShare);
     return {fromWeek:from.week,toWeek:to.week,fromScanner:from.scanner,toScanner:to.scanner,
       correlation,independentDeviation:noise*Math.SQRT2,
       scannerDeviation:noise*Math.sqrt(2*(1-correlation)),
       changes:to.readings.map(({metric,value},m)=>{
         const earlier=from.readings[m].value;
         return {metric,millimetres:value===null||earlier===null?null:value-earlier};
       })};
   });
   base.scope+=" Scanner differences use adjacent post-anchor scans. Deviations are marginal measurement-error standard deviations in millimetres, excluding growth uncertainty.";
   const posterior=filterScanner(null);
   if(posterior.status==="UNAVAILABLE"){
     base.scannerForecast=posterior;
     return base;
   }
   let next=posterior;
   const future=[];
   while(next.week+step<=40){
     next=advance(next,step);
     if(next.week>now)future.push({week:next.week,updated:summarize(next)});
   }
   base.scannerForecast={status:"AVAILABLE",posterior,future};
   return base;
 }
 if(queue!==undefined){
   if(arrivals!==undefined||scheduled||onEvidence!==null)throw RangeError("Select one reporting mode");
   const {capacity,backlog,other,closed}=queue??{};
   const settings={capacity,backlog,other,closed};
   if(queue?.partner!==undefined){
     const {capacity,other,limit,backlog,shared}=queue.partner??{};
     settings.partner={capacity,other,limit,backlog,shared};
   }
   const weeks=scans.map(s=>s.week);
   const plan=reportQueue(weeks,settings);
   const inputs=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>
     plan.arrivals[j][i]===null?null:x)}));
   const replay=jointUpdate({scans:inputs,now,step,persistence,spread,headAbdomen,headFemur,
     residual,noise,partial:true,arrivals:plan.arrivals});
   delete replay.inputs.arrivals;
   replay.inputs.queue=settings;
   replay.version="0.167.0";
   replay.scope+=" Queue slots count readings per week. Null release means still waiting after week 40. Future queue rows are scenario projections.";
   const received=plan.arrivals.slice(1).flat().filter(w=>w!==null&&w<=now).length;
   function minimumSlots(pulse,outage){
     for(let slots=settings.partner?0:1;slots<=50;slots++){
       const test=reportQueue(weeks,{...settings,capacity:slots},pulse,outage);
       if(test.arrivals.slice(1).flat().every(w=>w!==null&&w<=now))return slots;
     }
     return null;
   }
   const minimum=minimumSlots();
   replay.reporting={...plan,received,pending:3*(weeks.length-1)-received,minimum};
   if(queue.surge!==undefined){
     const {extra,duration}=queue.surge??{};
     const rows=[];
     // Added work can only delay reports. Use the redacted baseline as the sole data source.
     for(let start=weeks[1];start<=now;start++){
       const pulse={start,extra,duration};
       const {arrivals,ledger}=reportQueue(weeks,settings,pulse);
       const masked=replay.inputs.scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>
         arrivals[j][i]===null||arrivals[j][i]>now?null:x)}));
       const result=jointUpdate({...replay.inputs,queue:undefined,scans:masked,arrivals,partial:true});
       const pending=masked.slice(1).flatMap(s=>s.sizes).filter(x=>x===null).length;
       rows.push({start,arrivals,pending,minimum:minimumSlots(pulse),...(settings.partner?{ledger}:{}),
         projections:result.future.map(f=>({week:f.week,sizes:f.updated}))});
     }
     const worstPending=Math.max(...rows.map(x=>x.pending));
     const allStartsMinimum=rows.some(x=>x.minimum===null)?null:Math.max(...rows.map(x=>x.minimum));
     replay.inputs.queue.surge={extra,duration};
     replay.reporting.surge={rows,worstPending,allStartsMinimum,
       worstStarts:rows.filter(x=>x.pending===worstPending).map(x=>x.start)};
     replay.version="0.168.0";
     replay.scope+=" Each alternative adds other readings per week for one surge, starting in the indicated week. No weights are assigned to starts. Calculations stop at week 40.";
   }
   if(settings.partner){
     // Replaying without help can only remove observations available at review.
     const {partner,...alone}=settings;
     const isolated=jointUpdate({...replay.inputs,queue:alone});
     replay.reporting.isolated={pending:isolated.reporting.pending,minimum:isolated.reporting.minimum,
       arrivals:isolated.reporting.arrivals,projections:isolated.future.map(f=>({week:f.week,sizes:f.updated})),
       ...(isolated.reporting.surge?{surge:isolated.reporting.surge}:{})};
     replay.version="0.169.0";
     replay.scope+=" Same-week remote reporting uses spare partner slots after its own work. Closures affect local processing only. Minimum capacity counts local slots. Isolated repeats the scenario without help.";
   }
   if(queue.recoverySlots!==undefined&&(!Number.isInteger(queue.recoverySlots)||queue.recoverySlots<1||queue.recoverySlots>50))
     throw RangeError("Invalid recovery slot limit");
   const pricing=reportPricing(queue);
   if(queue.recoverySlots!==undefined&&queue.outageWeeks===undefined)throw RangeError("Recovery requires a remote interruption");
   if(queue.scanners!==undefined&&(!Array.isArray(queue.scanners)||queue.scanners.length!==weeks.length-1||
      ![...queue.scanners].every(v=>Number.isInteger(v)&&v>=1&&v<=8)||queue.outageWeeks===undefined))
     throw RangeError("Select one scanner from 1 to 8 for every scan after the first");
   if(queue.commonShare!==undefined&&(!Number.isFinite(queue.commonShare)||queue.commonShare<0||
      queue.commonShare>1||queue.outageWeeks===undefined))throw RangeError("Invalid common fraction of persistent variance");
   if(queue.sharedError!==undefined&&(!Number.isFinite(queue.sharedError)||queue.sharedError<0||
      queue.sharedError>1||queue.outageWeeks===undefined))throw RangeError("Invalid shared fraction of reading variance");
   if(queue.testBias!==undefined&&(!Array.isArray(queue.testBias)||queue.testBias.length!==3||
      ![...queue.testBias].every(x=>Number.isFinite(x)&&Math.abs(x)<=10)||queue.outageWeeks===undefined))
     throw RangeError("Expected three reading offsets from −10 to 10 millimetres");
   if(queue.testNoise!==undefined&&(!Number.isFinite(queue.testNoise)||queue.testNoise<0.5||
      queue.testNoise>10||queue.outageWeeks===undefined))throw RangeError("Invalid reporting error experiment");
   if(queue.outageWeeks!==undefined){
     const sharedError=queue.sharedError??0;
     const scanners=queue.scanners?.slice()??weeks.slice(1).map(()=>1);
     const commonShare=queue.commonShare??0;
     const testBias=queue.testBias??[0,0,0];
     const testNoise=queue.testNoise===undefined?noise:queue.testNoise;
     const duration=queue.outageWeeks;
     if(!settings.partner)throw RangeError("Remote interruptions require a partner");
     const rows=[],projections=new Map();
     const uncertaintyByMask=new Map();
     function uncertaintyFor(dates){
       // Fixed linear Gaussian assumptions make covariance independent of observed values.
       const visible=dates.map(row=>row.map(w=>w!==null&&w<=now));
       const key=visible.flat().map(Number).join("");
       if(!uncertaintyByMask.has(key)){
         let state={week:weeks[0],cov:initialCov()};
         let error={week:weeks[0],cov:initialCov(),bias:Array(6).fill(0),influence:[]};
         for(const [j,t] of replay.trace.entries()){
           error=t.steps.reduce(advance,error);
           state=t.steps.reduce(advance,state);
           for(let m=0;m<3;m++)if(visible[j+1][m]){
             // Apply the forecast gain unchanged to errors generated at the test noise level.
             const denominator=state.cov[m][m]+noise**2;
             const gain=state.cov.map(row=>row[m]/denominator);
             // Bias is forecast minus latent size. A positive reading offset raises the innovation.
             const shift=testBias[m]-error.bias[m];
             error.bias=error.bias.map((x,i)=>x+gain[i]*shift);
             // Each column is the response to one past reading's unit error.
             if(sharedError){
               for(const col of error.influence){
                 const previous=col.vector[m];
                 col.vector=col.vector.map((x,i)=>x-gain[i]*previous);
               }
               error.influence.push({metric:m,scanner:scanners[j],vector:gain});
             }
             const c=error.cov;
             error.cov=matrix((i,j)=>c[i][j]-gain[i]*c[m][j]-c[i][m]*gain[j]+
               gain[i]*gain[j]*(c[m][m]+testNoise**2));
             state.cov=observeCov(state.cov,m,denominator);
           }
         }
         const widths=[],coverage=[],biases=[],independentCoverage=[],singleScannerCoverage=[];
         while(state.week+step<=40){
           state=advance(state,step);
           error=advance(error,step);
           if(state.week>now){
             const span=metrics.map((_,m)=>2*rangeFactor*Math.sqrt(Math.max(0,state.cov[m][m])));
             widths.push(span);
             biases.push(error.bias.slice(0,3));
             const independent=[],single=[];
             coverage.push(span.map((w,m)=>{
               const variance=error.cov[m][m];
               if(!Number.isFinite(variance)||variance<0)throw RangeError("Invalid forecast error variance");
               const reference=intervalCoverage(w/2,variance,error.bias[m]);
               independent.push(reference);
               if(!sharedError){single.push(reference);return reference;}
               // Persistent variance splits into a common part and a scanner-specific part.
               // Previous sensitivities keep the acquisition device even after a later return.
               const sums=[0,0,0],byDevice=Array.from({length:8},()=>[0,0,0]);
               let all=0,same=0;
               for(const {metric,scanner,vector} of error.influence){
                 const group=byDevice[scanner-1];
                 all+=2*sums[metric]*vector[m];
                 same+=2*group[metric]*vector[m];
                 group[metric]+=vector[m];
                 sums[metric]+=vector[m];
               }
               function evaluate(cross){
                 const adjusted=variance+sharedError*testNoise**2*cross;
                 if(!Number.isFinite(adjusted)||adjusted<0)throw RangeError("Invalid correlated forecast error variance");
                 return intervalCoverage(w/2,adjusted,error.bias[m]);
               }
               const fixed=evaluate(all);
               single.push(fixed);
               if(same===all||commonShare===1)return fixed;
               return evaluate(same+commonShare*(all-same));
             }));
             independentCoverage.push(independent);
             singleScannerCoverage.push(single);
           }
         }
         uncertaintyByMask.set(key,{widths,coverage,biases,independentCoverage,singleScannerCoverage});
       }
       return uncertaintyByMask.get(key);
     }
     function review(dates){
       let pending=0,unavailable=0;
       const masked=replay.inputs.scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>{
         if(dates[j][i]===null||dates[j][i]>now){pending++;return null;}
         if(x===null)unavailable++;
         return x;
       })}));
       // Faster service can imply a reading absent from the redacted baseline.
       // Keep the release schedule, but never project using unseen measurements.
       const {widths,coverage,biases,independentCoverage,singleScannerCoverage}=uncertaintyFor(dates);
       if(unavailable)return {pending,unavailable,projections:null,widths,coverage,biases,independentCoverage,singleScannerCoverage};
       const mask=masked.flatMap(s=>s.sizes.map(x=>x===null?0:1)).join("");
       if(!projections.has(mask)){
         const r=jointUpdate({...replay.inputs,queue:undefined,scans:masked,partial:true});
         projections.set(mask,r.future.map(f=>({week:f.week,sizes:f.updated})));
       }
       return {pending,projections:projections.get(mask),widths,coverage,biases,independentCoverage,singleScannerCoverage};
     }
     const scenarios=[replay.reporting,...(replay.reporting.surge?.rows??[])];
     for(let start=weeks[1];start<=now;start++){
       const outage={start,duration};
       for(const base of scenarios){
         const pulse=base.start===undefined?undefined:{...queue.surge,start:base.start};
         const {arrivals}=reportQueue(weeks,settings,pulse,outage);
         const standard=review(arrivals);
         const row={start,surge:base.start??null,arrivals,...standard,extraPending:standard.pending-base.pending,
           minimum:minimumSlots(pulse,outage)};
         if(queue.recoverySlots!==undefined){
           row.recovery={};
           for(const rule of ["first","restored","flex"]){
             function reserve(budget){
               if(!budget)return {arrivals,work:[],used:0,...standard};
               const plan=reportQueue(weeks,settings,pulse,outage,{rule,budget});
               const work=plan.ledger.filter(t=>t.week<=now&&t.extra).map(t=>({week:t.week,slots:t.extra}));
               return {arrivals:plan.arrivals,work,used:work.reduce((n,t)=>n+t.slots,0),...review(plan.arrivals)};
             }
             const full=reserve(queue.recoverySlots);
             row.recovery[rule]=full;
             if(pricing){
               const price=pricing.perSlot+(rule==="flex"?pricing.premium:0);
               const booked=Math.min(queue.recoverySlots,Math.floor(pricing.credits/price));
               const selected=booked===queue.recoverySlots?full:reserve(booked);
               // Within one rule, extra slots process a longer prefix of the same queue.
               let minimum=standard.pending===0?0:null;
               if(minimum===null&&full.pending===0){
                 let low=1,high=queue.recoverySlots;
                 while(low<high){
                   const mid=Math.floor((low+high)/2);
                   if(reserve(mid).pending)low=mid+1;
                   else high=mid;
                 }
                 minimum=low;
               }
               row.priced??={};
               row.priced[rule]={...selected,minimum};
             }
           }
         }
         rows.push(row);
       }
     }
     const worstExtra=Math.max(...rows.map(x=>x.extraPending));
     replay.inputs.queue.outageWeeks=duration;
     if(queue.scanners!==undefined)replay.inputs.queue.scanners=scanners;
     if(queue.commonShare!==undefined)replay.inputs.queue.commonShare=commonShare;
     if(queue.sharedError!==undefined)replay.inputs.queue.sharedError=sharedError;
     if(queue.testBias!==undefined)replay.inputs.queue.testBias=testBias.slice();
     if(queue.testNoise!==undefined)replay.inputs.queue.testNoise=testNoise;
     replay.reporting.interruptions={rows,worstExtra,witness:rows.findIndex(x=>x.extraPending===worstExtra),
       minimum:rows.some(x=>x.minimum===null)?null:Math.max(...rows.map(x=>x.minimum))};
     replay.scope+=" Interruptions suspend only remote assistance. Extra pending compares against the same surge with the link open. Each alternative uses one interruption. No start probabilities are assigned.";
     replay.version="0.170.0";
     if(queue.recoverySlots!==undefined){
       replay.inputs.queue.recoverySlots=queue.recoverySlots;
       const summary={};
       for(const rule of ["none","first","restored","flex"]){
         const cases=rows.map(row=>rule==="none"?row:row.recovery[rule]);
         summary[rule]={onTime:cases.filter(x=>x.pending===0).length,
           worstPending:Math.max(...cases.map(x=>x.pending)),maxUsed:Math.max(...cases.map(x=>x.used??0)),
           unknown:cases.filter(x=>x.projections===null).length};
       }
       replay.reporting.interruptions.recovery=summary;
       replay.scope+=" Recovery uses extra local slots after ordinary processing. First and restored are single-week offers. Flex carries unused slots forward from outage onset. Work counts through review. Null projections indicate missing baseline measurements.";
       replay.version="0.171.0";
       if(pricing){
         replay.inputs.queue.pricing=pricing;
         const plans={};
         for(const rule of ["first","restored","flex"]){
           const price=pricing.perSlot+(rule==="flex"?pricing.premium:0);
           const booked=Math.min(queue.recoverySlots,Math.floor(pricing.credits/price));
           const cases=rows.map(row=>row.priced[rule]);
           const curve=Array.from({length:queue.recoverySlots+1},(_,slots)=>({
             slots,cost:slots*price,onTime:cases.filter(x=>x.minimum!==null&&x.minimum<=slots).length
           }));
           const onTime=cases.filter(x=>!x.pending).length;
           plans[rule]={price,booked,cost:price*booked,onTime,curve,
             leastCost:curve.find(x=>x.onTime>=onTime).cost,
             maxUsed:Math.max(...cases.map(x=>x.used)),unknown:cases.filter(x=>x.projections===null).length};
         }
         replay.reporting.interruptions.priced=plans;
         replay.scope+=" Prices are fictional credits per reserved slot, including unused slots. Priced results book the maximum affordable quantity up to the physical limit. Least cost matches the same on-time count under the same rule. Null minimum means the deadline is unreachable within the slot limit.";
         replay.version="0.172.0";
       }
     }
   }
   if(replay.reporting.interruptions){
     const study=replay.reporting.interruptions;
     function compare(mode){
       const summary={};
       for(const rule of ["none","first","restored","flex"]){
         const plans=study.rows.map(row=>rule==="none"?row:row[mode][rule]);
         const horizons=replay.future.map(({week},h)=>({week,metrics:metrics.map((metric,m)=>{
           const widths=plans.map(plan=>plan.widths[h][m]);
           const changes=widths.map((w,i)=>w-study.rows[i].widths[h][m]);
           const coverage=plans.map(plan=>plan.coverage[h][m]);
           const low=Math.min(...coverage),high=Math.max(...coverage);
           const narrowerLessCoverage=changes.filter((d,i)=>d < -1e-9&&coverage[i]<study.rows[i].coverage[h][m]-1e-9).length;
           const shifts=plans.map(plan=>plan.biases[h][m]);
           const difference=plans.map((plan,i)=>coverage[i]-plan.independentCoverage[h][m]);
           const paired={low:Math.min(...difference),high:Math.max(...difference),
             lower:difference.filter(d=>d < -1e-9).length,higher:difference.filter(d=>d>1e-9).length};
           const delta=plans.map((plan,i)=>coverage[i]-plan.singleScannerCoverage[h][m]);
           const switchEffect={low:Math.min(...delta),high:Math.max(...delta),
             lower:delta.filter(d=>d < -1e-9).length,higher:delta.filter(d=>d>1e-9).length};
           return {metric,low,high,paired,switchEffect,biasLow:Math.min(...shifts),biasHigh:Math.max(...shifts),narrowerLessCoverage,worst:Math.max(...widths),narrower:changes.filter(x=>x < -1e-9).length,
             wider:changes.filter(x=>x>1e-9).length};
         })}));
         summary[rule]={missingMeans:plans.filter(plan=>plan.projections===null).length,horizons};
       }
       return summary;
     }
     study.uncertainty={scanners:queue.scanners?.slice()??scans.slice(1).map(()=>1),commonShare:queue.commonShare??0,
       sharedError:queue.sharedError??0,testBias:queue.testBias?.slice()??[0,0,0],testNoise:queue.testNoise??noise,weeks:replay.future.map(f=>f.week),metrics,
       ...(study.recovery?{recovery:compare("recovery")}:{}),...(study.priced?{priced:compare("priced")}:{})};
     replay.scope+=" Widths are full middle 80% model spans in millimetres, by future week then metric. They use availability and fixed covariance assumptions only. Comparisons match each outage without recovery. Width changes within one billionth of a millimetre count as ties.";
     replay.scope+=" Coverage is the model probability that the middle 80% forecast contains a simulated future size, conditional on report availability and averaged over synthetic paths and measurements. The test changes later reading error and constant offsets in millimetres. Shared error is the persistent fraction of variance for each size. Common share is the fraction of persistent variance shared across devices. Scanners follow acquisition order after the first scan. Switch effect subtracts coverage with one scanner throughout. Paired changes subtract independent coverage from shared coverage at fixed total variance. Biases are expected forecast minus latent size in millimetres. The first scan is unchanged. Low and high bound coverage across settings. No clinical validation.";
     replay.version="0.177.0";
   }
   return replay;
 }
 if(arrivals!==undefined){
   if(scheduled||onEvidence!==null||!Array.isArray(arrivals)||!scans.length||arrivals.length!==scans.length)
     throw RangeError("Expected one arrival schedule per scan");
   for(const [j,s] of scans.entries()){
     const row=arrivals[j];
     if(!Array.isArray(row)||row.length!==3||![...row].every((w,i)=>
       j===0?w===s.week:w===null?s.sizes[i]===null:
       Number.isInteger(w)&&w>=s.week&&w<=40&&(w>now||s.sizes[i]!==null)))
       throw RangeError("Invalid reading arrival week");
   }
   const options={now,step,persistence,spread,headAbdomen,headFemur,residual,noise,partial:true};
   // Rebuild in measurement order using only the reports available by each cutoff.
   const visible=(end,cutoff,score=false)=>scans.slice(0,end+1).map((s,j)=>({
     week:s.week,sizes:s.sizes.map((x,i)=>arrivals[j][i]!==null&&
       arrivals[j][i]<=(score&&j===end?now:cutoff)?x:null)
   }));
   const current=jointUpdate({...options,scans:visible(scans.length-1,now)});
   current.version="0.166.0";
   current.inputs.arrivals=arrivals.map(row=>row.slice());
   current.scope+=" Forecasts use earlier report weeks only. Errors use readings received by review. Posterior includes reports through visit week. State is revised at the latest scan using reports through review.";
   current.trace=current.trace.map((t,k)=>{
     const j=k+1;
     const before=jointUpdate({...options,now:t.week,scans:visible(j,t.week-1,true)}).trace.at(-1);
     const through=jointUpdate({...options,now:t.week,scans:visible(j,t.week)});
     return {...before,posterior:through.state};
   });
   const last=scans.at(-1).week;
   const reviewWeeks=[last,...new Set(arrivals.flat().filter(w=>w>last&&w<=now).sort((a,b)=>a-b))];
   current.revisions=reviewWeeks.map(week=>{
     const replay=jointUpdate({...options,now:week,scans:visible(scans.length-1,week)});
     return {week,projections:replay.future.map(f=>({week:f.week,sizes:f.updated}))};
   });
   return current;
 }
 if(!scans.length)return null;
 function advance({week,mean,cov,bias,influence},length){
   const p=persistence;
   const refs=metrics.map(m=>updateInterval(m,week,week+length));
   const d=refs.map(r=>length*r.spread);

   const next=matrix((i,j)=>{
     const u=i%3,v=j%3;
     const rr=p*p*cov[u+3][v+3]+(1-p*p)*rates[u][v];
     const sr=p*cov[u][v+3],rs=p*cov[u+3][v];
     if(i>=3&&j>=3)return rr;
     if(i>=3)return rs+d[v]*rr;
     if(j>=3)return sr+d[u]*rr;
     return cov[u][v]+sr*d[v]+rs*d[u]+d[u]*d[v]*rr;
   });
   if(bias){
     const transport=vector=>{
       const velocity=vector.slice(3).map(x=>x*p);
       return [...d.map((v,i)=>vector[i]+v*velocity[i]),...velocity];
     };
     return {week:week+length,cov:next,bias:transport(bias),
       influence:influence.map(({metric,scanner,vector})=>({metric,scanner,vector:transport(vector)}))};
   }
   if(mean===undefined)return {week:week+length,cov:next};
   const sizes=d.map((v,i)=>mean[i]+length*refs[i].mean+v*p*mean[i+3]);
   return {week:week+length,mean:[...sizes,...mean.slice(3).map(x=>x*p)],cov:next};
 }
 function condition(state,scan){
   let {mean,cov}=state;
   let logDensity=0;
   for(const [m,value] of scan.sizes.entries()){
     if(value===null)continue;
     const denominator=cov[m][m]+noise**2;
     const error=value-mean[m];
     // Conditional densities multiply to the full joint density including correlations.
     if(onEvidence)logDensity-=.5*(Math.log(2*Math.PI*denominator)+error*error/denominator);
     mean=mean.map((x,i)=>x+cov[i][m]*error/denominator);
     cov=observeCov(cov,m,denominator);
   }
   if(onEvidence)onEvidence(logDensity);
   return {week:scan.week,mean,cov};
 }
 function summarize(state,observed=null){
   return metrics.map((metric,i)=>{
     const mean=state.mean[i];
     const half=rangeFactor*Math.sqrt(Math.max(0,state.cov[i][i])+(observed?noise**2:0));
     return {metric,mean,low:mean-half,high:mean+half,...(observed?{error:observed[i]===null?null:Math.abs(observed[i]-mean)}:{})};
   });
 }
 let state=reset(scans[0]);
 const trace=[];
 for(let i=1;i<scans.length;i++){
   const scan=scans[i],gap=scan.week-state.week,n=Math.ceil(gap/6);
   if(gap<4*n)throw RangeError("Unsupported interval between complete scans");
   const steps=Array.from({length:n},(_,k)=>Math.floor(gap/n)+Number(k<gap%n));
   if(scheduled){
     if(gap%step)throw RangeError("Visit off schedule");
     const predicted=Array.from({length:gap/step},()=>step).reduce(advance,state);
     state=scan.sizes===null?predicted:condition(predicted,scan);
     trace.push({week:scan.week,observed:scan.sizes!==null,forecast:summarize(predicted)});
     continue;
   }
   const prior=steps.reduce(advance,state);
   const restart=scans[i-1].sizes.includes(null)?null:steps.reduce(advance,reset(scans[i-1]));
   // Score the three untouched predictions before any same-visit measurement enters.
   const forecast=summarize(prior,scan.sizes),baseline=restart&&summarize(restart,scan.sizes);
   state=condition(prior,scan);
   trace.push({week:scan.week,steps,forecast,baseline,posterior:state});
 }
 if(scheduled)return {trace,state};
 const future=[];
 let next=state,restart=scans.at(-1).sizes.includes(null)?null:reset(scans.at(-1));
 while(next.week+step<=40){
   next=advance(next,step);
   if(restart)restart=advance(restart,step);
   if(next.week>now)future.push({week:next.week,updated:summarize(next),baseline:restart&&summarize(restart),state:next});
 }
 return {version:partial?"0.165.0":"0.91.0",scope:"Synthetic scan replay. Sizes and absolute errors in millimetres, time in weeks, rate deviations unitless.",
   inputs:{...(partial?{partial}:{}),scans,now,step,persistence,spread,headAbdomen,headFemur,residual,noise},metrics,trace,state,future};
}
if(typeof module!=="undefined")module.exports={jointUpdate,reportQueue,reportPricing};
function mountJointUpdate(previous){
 const panel=document.createElement("section");
 panel.id="jointUpdate";
 panel.innerHTML='<small>FICTIONAL SCAN REPLAY</small><h2>What changed after the next scan?</h2>'+
   '<p>Compare carrying the joint growth history forward with restarting from the latest scan. Both use the spacing, starting spread and correlations above. This separate calculation tracks means and uncertainty analytically.</p>'+
   '<label class="control">Later scan error · standard deviation in millimetres<output id="noiseValue"></output>'+
   '<input id="updateNoise" type="range" min="0.5" max="10" step="0.5" value="3"></label>'+
   '<p>Each later measurement has independent, hypothetical error. Greater error gives earlier forecasts more influence. The restart comparison always uses the starting spread.</p>'+
   '<div id="scanAvailability"></div>'+
   '<div id="updateResults" aria-live="polite"></div><button id="saveUpdate">Export scan replay</button>';
 previous.after(panel);
 mountJointCohort(panel);
}
function drawJointUpdate(scans,controls){
 const noise=Number(el("updateNoise").value);
 el("noiseValue").value=noise.toFixed(1);
 configureJointCohort({...controls,noise});
 const availability=el("scanAvailability");
 const key=JSON.stringify(scans.map(s=>s.week));
 if(availability.dataset.source!==key){
   availability.dataset.source=key;
   const weeks=(start)=>Array.from({length:41-start},(_,i)=>'<option>'+(start+i)+'</option>').join("");
   availability.innerHTML=scans.length<2?"":'<h3>Which readings have arrived?</h3><p>Set each report week or uncheck a reading to withhold it. Only this replay changes. Changing the scan history resets these controls.</p>'+
     '<label class="reportRow">Shared error variance across visits <select id="sharedError">'+
       Array.from({length:11},(_,i)=>'<option value="'+(i/10)+'">'+(i*10)+'%</option>').join("")+'</select></label>'+
     '<div id="scannerFields" hidden><p>Select the scanner that acquired each scan. Reading a report elsewhere leaves the scanner unchanged.</p>'+
     scans.slice(1).map(scan=>'<label class="reportRow">Week '+scan.week+' scanner <select id="scanner-'+scan.week+'">'+Array.from({length:8},(_,i)=>'<option>'+(i+1)+'</option>').join("")+'</select></label>').join("")+
     '<label class="reportRow">Persistent variance common to all scanners <select id="commonShare">'+Array.from({length:11},(_,i)=>'<option value="'+(i/10)+'">'+(i*10)+'%</option>').join("")+'</select></label></div>'+
     '<p>Each size has its own persistent random offset after the first scan. The percentage sets how much reading variance comes from that offset. Total variance stays fixed.</p>'+
     '<label><input type="checkbox" id="useQueue"> Simulate a shared reporting queue</label>'+
     '<div id="queueFields" hidden><p>Each reading takes one slot. The queue starts at the second scan. Older work goes first, then other arrivals that week, then head, abdomen and femur. All three readings enter together. Manual choices resume when this is off.</p>'+
     [["capacity","Slots per week",50,4],["backlog","Readings already waiting",100,6],["other","Other readings per week",50,3],["closed","Initial weeks without service",4,0],
       ["extra","Surge · extra readings per week",50,0],["duration","Surge duration in weeks",8,2]].map(([k,label,max,value])=>
       '<label class="reportRow">'+label+' <select id="queue-'+k+'">'+Array.from({length:max+1},(_,n)=>k==='duration'&&n===0?'':'<option'+(n===value?' selected':'')+'>'+n+'</option>').join("")+'</select></label>').join("")+'</div>'+
     '<div id="partnerMode" hidden><label><input type="checkbox" id="usePartner"> Use spare slots at a second hospital</label>'+
     '<div id="partnerFields" hidden><p>The partner serves its own queue first. It can read remaining work remotely in the same week, even during a local closure. No travel or reporting delay is added.</p>'+
     [["capacity","Partner slots per week",50,8],["other","Partner readings per week",50,4],["backlog","Partner starting backlog",100,0],["limit","Remote limit per week",50,4]].map(([k,label,max,value])=>
       '<label class="reportRow">'+label+' <select id="partner-'+k+'">'+Array.from({length:max+1},(_,n)=>'<option'+(n===value?' selected':'')+'>'+n+'</option>').join("")+'</select></label>').join("")+
     '<label><input type="checkbox" id="partnerShared" checked> Apply the same surge to both hospitals</label>'+
     '<label class="reportRow">Test remote outage · weeks <select id="outageWeeks"><option value="0">Off</option>'+Array.from({length:8},(_,i)=>'<option>'+(i+1)+'</option>').join("")+'</select></label>'+
     '<label class="reportRow">Extra local slots per outage <select id="recoverySlots"><option value="0">Off</option>'+Array.from({length:50},(_,i)=>'<option>'+(i+1)+'</option>').join("")+'</select></label>'+
     '<div id="priceControls" hidden><label class="reportRow">Test reading error · standard deviation in millimetres <select id="testNoise"><option value="0">Match forecast</option>'+Array.from({length:20},(_,i)=>'<option>'+((i+1)/2)+'</option>').join("")+'</select></label>'+
     '<p>Constant offsets for later test readings in millimetres. Positive values simulate readings that run high. The forecast still assumes zero offset.</p>'+
     ["Head","Abdomen","Femur"].map((label,i)=>'<label class="reportRow">'+label+' offset <select id="testBias-'+i+'">'+Array.from({length:21},(_,n)=>'<option'+(n===10?' selected':'')+'>'+(n-10)+'</option>').join("")+'</select></label>').join("")+
     '<label><input type="checkbox" id="priceRecovery"> Compare equal spending limits</label>'+
     '<div id="priceInputs" hidden>'+[["credits","Credits per outage",100,4],["perSlot","Credits per reserved slot",10,1],["premium","Extra credits per flexible slot",10,1]].map(([k,label,max,value])=>
       '<label class="reportRow">'+label+' <select id="price-'+k+'">'+Array.from({length:max+1},(_,n)=>k==="perSlot"&&!n?"":'<option'+(n===value?' selected':'')+'>'+n+'</option>').join("")+'</select></label>').join("")+'</div></div></div></div>'+
     scans.slice(1).map((scan,j)=>'<fieldset><legend>Scan at week '+scan.week+'</legend>'+
       ["Head","Abdomen","Femur"].map((name,i)=>{
         const key=(j+1)+'-'+i;
         return '<div class="reportRow"><label><input type="checkbox" id="reading-'+key+'" checked> '+name+'</label>'+
           '<label>Report week <select aria-label="'+name+' report week for scan '+scan.week+'" id="arrival-'+key+'">'+weeks(scan.week)+'</select></label></div>';
       }).join("")+'</fieldset>').join("")+
       '<label>Review week <select id="reviewWeek">'+weeks(controls.now)+'</select></label><p>Review uses only the selected visits. Advancing time adds no new scans. Forecasts precede all reports from the same week. Reports received by the end of that week enter the next update.</p>';
 }
 availability.onchange=()=>drawJointUpdate(scans,controls);
 const now=Number(el("reviewWeek")?.value??controls.now);
 const queued=el("useQueue")?.checked;
 const queue=queued?Object.fromEntries(["capacity","backlog","other","closed"].map(k=>[k,Number(el("queue-"+k).value)])):undefined;
 if(queued){
   const extra=Number(el("queue-extra").value);
   el("queue-duration").disabled=!extra;
   if(extra)queue.surge={extra,duration:Number(el("queue-duration").value)};
 }
 if(el("queueFields")){
   el("queueFields").hidden=el("partnerMode").hidden=!queued;
   const enabled=queued&&el("usePartner").checked;
   el("partnerFields").hidden=!enabled;
   if(enabled){
     queue.partner=Object.fromEntries(["capacity","other","backlog","limit"].map(k=>[k,Number(el("partner-"+k).value)]));
     queue.partner.shared=el("partnerShared").checked;
     const duration=Number(el("outageWeeks").value);
     if(duration)queue.outageWeeks=duration;
     el("recoverySlots").disabled=!duration;
     if(duration&&Number(el("recoverySlots").value))queue.recoverySlots=Number(el("recoverySlots").value);
     el("priceControls").hidden=!queue.recoverySlots;
     if(queue.recoverySlots&&Number(el("testNoise").value))queue.testNoise=Number(el("testNoise").value);
     if(queue.recoverySlots&&Number(el("sharedError").value))queue.sharedError=Number(el("sharedError").value);

     if(queue.sharedError){
       queue.scanners=scans.slice(1).map(s=>Number(el("scanner-"+s.week).value));
       queue.commonShare=Number(el("commonShare").value);
     }
     const offsets=[0,1,2].map(i=>Number(el("testBias-"+i).value));
     if(queue.recoverySlots&&offsets.some(x=>x!==0))queue.testBias=offsets;
     el("priceInputs").hidden=!el("priceRecovery").checked;
     if(queue.recoverySlots&&el("priceRecovery").checked)
       queue.pricing=Object.fromEntries(["credits","perSlot","premium"].map(k=>[k,Number(el("price-"+k).value)]));
   }
 }
 for(const field of availability.querySelectorAll("fieldset"))field.hidden=!!queued;
 const arrivals=scans.map((s,j)=>s.sizes.map((x,i)=>{
   if(!j)return s.week;
   const field=el("arrival-"+j+"-"+i);
   field.disabled=!el("reading-"+j+"-"+i).checked;
   return field.disabled?null:Number(field.value);
 }));
 const shared=Number(el("sharedError")?.value??0);
 if(el("scannerFields"))el("scannerFields").hidden=!shared;
 const scannerModel=shared?{sharedError:shared,commonShare:Number(el("commonShare").value),
   scanners:scans.slice(1).map(s=>Number(el("scanner-"+s.week).value))}:undefined;
 const timed=queued||now!==controls.now||arrivals.some((row,j)=>row.some(w=>w!==null&&w!==scans[j].week));
 const visible=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>arrivals[j][i]===null||arrivals[j][i]>now?null:x)}));
 let partial=visible.some(s=>s.sizes.includes(null));
 const r=jointUpdate({...controls,scannerModel,now,scans:queued?scans:visible,noise,partial,queue,arrivals:timed&&!queued?arrivals:undefined}),out=el("updateResults"),save=el("saveUpdate");
 save.disabled=!r;
 save.onclick=null;
 if(!r){out.textContent="Waiting for a complete fictional scan.";return;}
 const fmt=x=>x.toFixed(2);
 const score=x=>x.error===null?'Missing':fmt(x.error);
 const names=["Head","Abdomen","Femur"];
 const table=(headers,body)=>'<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table>';
 const cell=s=>fmt(s.mean)+'<br><small>'+s.low.toFixed(1)+'–'+s.high.toFixed(1)+'</small>';
 const q=r.reporting;
 if(q)partial=q.pending>0;
 const stress=q?.surge;
 const target=r.future[0]?.week;
 const surgeText=stress?'<div id="surgeTiming"><h3>When does extra demand matter?</h3>'+
   '<p>Testing '+stress.rows.length+' possible start weeks through review. Most readings pending for this case · '+stress.worstPending+' of '+(q.pending+q.received)+'. Start weeks · '+stress.worstStarts.join(", ")+'.</p>'+
   '<p>Minimum weekly slots for every tested start · '+(stress.allStartsMinimum??"unreachable with 50 or fewer")+'. Each row adds work to the baseline independently. No start probabilities are assumed.</p>'+
   table(["Start","Pending","Slots"],[{start:"None",pending:q.pending,minimum:q.minimum},...stress.rows].map(row=>
     '<tr><td>'+row.start+'</td><td>'+row.pending+'</td><td>'+(row.minimum??"Over 50 or unavailable")+'</td></tr>').join(""))+
   '<p>Slots are the minimum weekly capacity to report all selected readings by review.</p>'+
   (target?'<h4>Week '+target+' mean sizes in millimetres</h4>'+
     table(["Start","Head","Abdomen","Femur"],[{start:"None",projections:[{sizes:r.future[0].updated}]},...stress.rows].map(row=>
       '<tr><td>'+row.start+'</td>'+row.projections[0].sizes.map(x=>'<td>'+fmt(x.mean)+'</td>').join("")+'</tr>').join("")):"")+
   '<p>Export scan replay saves all comparisons together. The remaining panels show the baseline.</p></div>':"";
 let partnerText="";
 if(q?.isolated){
   const alone=q.isolated;
   const rows=[q,...(stress?.rows??[])],isolated=[alone,...(alone.surge?.rows??[])];
   const threshold=plan=>(plan.surge?plan.surge.allStartsMinimum:plan.minimum)??"unreachable";
   partnerText='<div id="partnerResults"><h3>What changes with remote reporting?</h3>'+
     '<p>Pending readings for this case at review. Partner waiting includes all its own unfinished readings. Start is the surge week. Capacity thresholds below count local slots only.</p>'+
     table(["Start","Alone","Helped","Partner waiting"],rows.map((row,i)=>
       '<tr><td>'+(row.start??"None")+'</td><td>'+isolated[i].pending+'</td><td>'+row.pending+'</td><td>'+row.ledger.find(t=>t.week===now).support.waiting+'</td></tr>').join(""))+
     '<p>Minimum local slots per week across all tested starts · alone '+threshold(alone)+
     ', with help '+threshold(q)+'.</p>'+
     (target?'<h4>Week '+target+' mean sizes without a surge</h4><p>Measurements in millimetres. Only readings available by review enter each projection.</p>'+
       table(["Size","Alone","With help"],names.map((name,i)=>'<tr><td>'+name+'</td><td>'+fmt(alone.projections[0].sizes[i].mean)+'</td><td>'+fmt(r.future[0].updated[i].mean)+'</td></tr>').join("")):"")+
     '<details><summary>Partner workload without a surge</summary>'+
     table(["Week","Own done","Remote","Waiting"],q.ledger.map(({week,support:t})=>'<tr><td>'+week+'</td><td>'+t.own+'</td><td>'+t.helped+'</td><td>'+t.waiting+'</td></tr>').join(""))+
     '</details></div>';
 }
 const outages=q?.interruptions;
 if(outages){
   const row=outages.rows[outages.witness];
   const before=row.surge===null?r.future[0]?.updated:stress.rows.find(x=>x.start===row.surge).projections[0]?.sizes;
   const starts=[...new Set(outages.rows.map(x=>x.start))];
   partnerText+='<div id="outageResults"><h3>When the reporting link goes down</h3>'+
     '<p>'+outages.rows.length+' settings tested. Each interruption stops remote work for '+queue.outageWeeks+' weeks. Both sites continue their own work. The remaining panels assume an open link.</p>'+
     '<p>Minimum local slots per week across all interruptions · '+(outages.minimum??"unreachable with 50 or fewer")+'.</p>'+
     '<p>Largest increase · '+outages.worstExtra+' pending readings for this case. One example starts the outage in week '+row.start+(row.surge===null?' without a surge.':' with a surge starting in week '+row.surge+'.')+' Compare the same demand with the link open and interrupted.</p>'+
     (target?'<h4>Week '+target+' mean sizes in millimetres</h4>'+table(["Size","Open","Interrupted"],names.map((name,i)=>
       '<tr><td>'+name+'</td><td>'+fmt(before[i].mean)+'</td><td>'+fmt(row.projections[0].sizes[i].mean)+'</td></tr>').join("")):"")+
     '<details><summary>Largest increase by outage start</summary><p>Each row shows one surge timing that maximizes extra pending readings compared with an open link. The export includes all pairs.</p>'+
     table(["Outage","Surge","Extra pending"],starts.map(start=>{
       const worst=outages.rows.filter(x=>x.start===start).reduce((a,b)=>b.extraPending>a.extraPending?b:a);
       return '<tr><td>'+start+'</td><td>'+(worst.surge??"None")+'</td><td>'+worst.extraPending+'</td></tr>';
     }).join(""))+'</details></div>';
 }
 if(outages?.recovery){
   const rules=[["none","None"],["first","At outage"],["restored","At return"],["flex","Flexible"]];
   const example=outages.rows[outages.witness];
   partnerText+='<div id="recoveryResults"><h3>When to use extra local slots</h3>'+
     '<p>Offer '+queue.recoverySlots+' slots once at outage onset or once at reconnection. Flexible use starts at outage onset and carries unused slots forward. Extra slots require an open local service and cover work left after normal processing.</p>'+
     '<p>On time counts settings with all selected readings by review out of '+outages.rows.length+'. Worst counts pending readings. Used is the most extra slots spent through review in any one setting.</p>'+
     table(["Rule","On time","Worst","Used"],rules.map(([key,label])=>{
       const v=outages.recovery[key];
       return '<tr><td>'+label+'</td><td>'+v.onTime+'</td><td>'+v.worstPending+'</td><td>'+v.maxUsed+'</td></tr>';
     }).join(""))+
     '<h4>Same example · outage week '+example.start+'</h4>'+
     table(["Rule","Pending","Used"],rules.map(([key,label])=>{
       const v=key==="none"?example:example.recovery[key];
       return '<tr><td>'+label+'</td><td>'+v.pending+'</td><td>'+(v.used??0)+'</td></tr>';
     }).join(""))+
     '<p>Settings have no assigned probabilities. The export marks projections unavailable if faster service would require a reading missing from the open-link baseline.</p></div>';
 }
 if(outages?.priced){
   const choices=[["first","At outage"],["restored","At return"],["flex","Flexible"]];
   partnerText+='<div id="priceResults"><h3>Equal spending limits</h3>'+
     '<p>Each rule books as many slots as possible within '+queue.pricing.credits+' fictional credits and the '+queue.recoverySlots+' slot limit. Unused bookings still cost credits. Without extra slots, '+outages.recovery.none.onTime+' of '+outages.rows.length+' settings meet the deadline.</p>'+
     table(["Rule","Booked","Cost","On time"],choices.map(([key,label])=>{
       const v=outages.priced[key];
       return '<tr><td>'+label+'</td><td>'+v.booked+'</td><td>'+v.cost+'</td><td>'+v.onTime+'</td></tr>';
     }).join(""))+
     '<details><summary>Can fewer credits match that count?</summary><p>Least cost matches each rule’s on-time count. Other outcomes can change. The export includes every booking level up to the slot limit.</p>'+
     table(["Rule","Least cost","Savings"],choices.map(([key,label])=>{
       const v=outages.priced[key];
       return '<tr><td>'+label+'</td><td>'+v.leastCost+'</td><td>'+(v.cost-v.leastCost)+'</td></tr>';
     }).join(""))+'</details></div>';
 }
 if(outages?.recovery){
   const u=outages.uncertainty,plans=u.priced??u.recovery;
   const labels={none:"None",first:"At outage",restored:"At return",flex:"Flexible"};
   if(u.weeks.length)partnerText+='<div id="coverageResults"><h3>How often does the range contain the simulated size?</h3>'+
     '<p>Target · 80%. Forecast reading error · '+noise+' millimetres. Test reading error · '+u.testNoise+' millimetres. Both are standard deviations. Test offsets for head, abdomen and femur in millimetres · '+u.testBias.join(", ")+'. '+(u.priced?"Equal spending limits.":"Equal slot limits.")+'</p>'+
     '<p>Low and high show the smallest and largest modeled coverage across '+outages.rows.length+' settings. The last column counts settings with a narrower range and lower coverage than the same outage without extra slots. These are synthetic probabilities and counts, with no clinical calibration.</p>'+
     u.weeks.map((w,h)=>'<details'+(h===0?' open':'')+'><summary>Week '+w+'</summary>'+
       u.metrics.map((metric,m)=>'<h4>'+metric+'</h4>'+table(["Rule","Low","High","Both"],Object.entries(plans).map(([k,v])=>{
         const x=v.horizons[h].metrics[m];
         return '<tr><td>'+labels[k]+'</td><td>'+fmt(x.low*100)+'%</td><td>'+fmt(x.high*100)+'%</td><td>'+x.narrowerLessCoverage+'</td></tr>';
       }).join(""))).join("")+'</details>').join("")+'</div>';
   if(u.weeks.length&&u.sharedError){
     const points=x=>Math.abs(x)<0.00005?"0.00":(x>0?"+":"")+fmt(100*x);
     if(new Set(u.scanners).size>1)partnerText+='<div id="scannerResults"><h3>What changes with the scanner?</h3>'+
       '<p>For the same size on different scanners, the modeled correlation between reading errors is '+fmt(u.sharedError*u.commonShare)+'. Low and high show coverage changes in percentage points compared with one scanner throughout. Lower counts settings where coverage fell.</p>'+
       u.weeks.map((w,h)=>'<details'+(h===0?' open':'')+'><summary>Week '+w+'</summary>'+
         u.metrics.map((metric,m)=>'<h4>'+metric+'</h4>'+table(["Rule","Low","High","Lower"],Object.entries(plans).map(([k,v])=>{
           const x=v.horizons[h].metrics[m].switchEffect;
           return '<tr><td>'+labels[k]+'</td><td>'+points(x.low)+'</td><td>'+points(x.high)+'</td><td>'+x.lower+'</td></tr>';
         }).join(""))).join("")+'</details>').join("")+'</div>';
     partnerText+='<div id="sharedResults"><h3>What changes when errors persist?</h3>'+
       '<p>'+fmt(100*u.sharedError)+'% of each later reading’s error variance persists for that size on the same scanner. Low and high are coverage changes in percentage points from independent readings under the same reporting schedule. Lower counts settings where coverage fell.</p>'+
       u.weeks.map((w,h)=>'<details'+(h===0?' open':'')+'><summary>Week '+w+'</summary>'+
         u.metrics.map((metric,m)=>'<h4>'+metric+'</h4>'+table(["Rule","Low","High","Lower"],Object.entries(plans).map(([k,v])=>{
           const x=v.horizons[h].metrics[m].paired;
           return '<tr><td>'+labels[k]+'</td><td>'+points(x.low)+'</td><td>'+points(x.high)+'</td><td>'+x.lower+'</td></tr>';
         }).join(""))).join("")+'</details>').join("")+'</div>';
   }
   if(u.weeks.length&&u.testBias.some(x=>x!==0)){
     const signed=x=>Math.abs(x)<.005?"0.00":(x>0?"+":"")+fmt(x);
     partnerText+='<div id="biasResults"><h3>Where does the offset travel?</h3>'+
       '<p>Expected forecast minus simulated size in millimetres. Positive means overestimation. Low and high are the extremes across settings. Correlations can carry an offset into another size.</p>'+
       u.weeks.map((w,h)=>'<details'+(h===0?' open':'')+'><summary>Week '+w+'</summary>'+
         u.metrics.map((metric,m)=>'<h4>'+metric+'</h4>'+table(["Rule","Low","High"],Object.entries(plans).map(([k,v])=>{
           const x=v.horizons[h].metrics[m];
           return '<tr><td>'+labels[k]+'</td><td>'+signed(x.biasLow)+'</td><td>'+signed(x.biasHigh)+'</td></tr>';
         }).join(""))).join("")+'</details>').join("")+'</div>';
   }
   partnerText+='<div id="rangeCompare"><h3>How much uncertainty remains?</h3>'+
     (u.weeks.length?'<p>'+(u.priced?"Equal spending limits":"Equal slot limits")+' · '+outages.rows.length+' settings. Worst is the widest middle 80% model range in millimetres. Narrower and wider count changes against the same outage without extra slots.</p>'+
       '<p>Widths use report timing and model assumptions alone. They cannot establish prediction accuracy. Settings missing a projected mean · '+Object.entries(plans).map(([k,v])=>labels[k]+' '+v.missingMeans).join(", ")+'.</p>'+
       u.weeks.map((w,h)=>'<details'+(h===0?' open':'')+'><summary>Week '+w+'</summary>'+
         u.metrics.map((metric,m)=>'<h4>'+metric+'</h4>'+table(["Rule","Worst","Narrower","Wider"],Object.entries(plans).map(([k,v])=>{
           const result=v.horizons[h].metrics[m];
           return '<tr><td>'+labels[k]+'</td><td>'+fmt(result.worst)+'</td><td>'+result.narrower+'</td><td>'+result.wider+'</td></tr>';
         }).join(""))).join("")+'</details>').join(""):"<p>No future visit falls within the simulation.</p>")+'</div>';
 }
 const queueText=q?'<div id="queueResults"><h3>Report release weeks</h3>'+
   table(["Scan","Head","Abdomen","Femur"],q.arrivals.slice(1).map((row,i)=>'<tr><td>'+scans[i+1].week+'</td>'+row.map(w=>'<td>'+(w??"—")+'</td>').join("")+'</tr>').join(""))+
   '<p>A dash means still waiting after week 40. Dates after review are projected. Minimum weekly slots to release all selected readings by review · '+(q.minimum??"unreachable with 50 or fewer")+'.</p>'+
   '<details><summary>Weekly workload through week 40</summary>'+
   table(["Week","Added","Released","Waiting"],q.ledger.map(t=>'<tr><td>'+t.week+'</td><td>'+(t.other+t.added)+'</td><td>'+t.completed+'</td><td>'+t.waiting+'</td></tr>').join(""))+
   '<p>Counts include other cases. Waiting is the end-of-week backlog.</p></details></div>':"";
 const pending=q?q.pending:arrivals.flat().filter(w=>w>now).length;
 const alternate=r.scannerForecast;
 const scannerText=alternate?'<div id="scannerForecast"><h3>How does scanner history change the forecast?</h3>'+
   '<p>Same readings through week '+now+'. Mean and middle 80% range in millimetres. Independent treats each reading error separately. Scanner allows persistent offsets. Test offsets and test noise do not change these forecasts.</p>'+
   (alternate.status!=="AVAILABLE"?'Scanner forecast unavailable at week '+alternate.week+' · '+alternate.reason:
     alternate.future.length?alternate.future.map((f,j)=>'<b>Week '+f.week+'</b>'+
       table(["Size","Independent","Scanner"],names.map((name,m)=>'<tr><td>'+name+'</td><td>'+cell(r.future[j].updated[m])+'</td><td>'+cell(f.updated[m])+'</td></tr>').join(""))).join(""):"No projected visits at this spacing.")+'</div>':"";
 const scores=r.scannerScores;
 const scoreText=scores?'<div id="scannerScores"><h3>How close were the pre-scan predictions?</h3>'+
   '<p>Both models predict the recorded reading before any reports arrive that week. '+scores.paired+' of '+scores.total+' readings could be scored together by review. Each reading has equal weight.</p>'+
   (scores.paired?table(["Model","Mean error","Interval score"],[["independent","Independent"],["scanner","Scanner"]].map(([key,label])=>
     '<tr><td>'+label+'</td><td>'+fmt(scores[key].absolute)+'</td><td>'+fmt(scores[key].interval)+'</td></tr>').join("")):"")+
   '<p>Lower is better. Mean error uses absolute differences in millimetres. The interval score adds ten times the distance outside the middle 80% range to its width, also in millimetres.</p>'+
   scores.visits.map(v=>'<details><summary>Week '+v.week+' · scanner '+v.scanner+'</summary>'+
     table(["Reading","Independent","Scanner"],v.readings.map((x,m)=>'<tr><td>'+names[m]+'<br>'+(x.value===null?"—":fmt(x.value))+'</td><td>'+cell(x.independent)+'</td><td>'+(x.scanner?cell(x.scanner):"—")+'</td></tr>').join(""))+
     '<p>Predicted means and reading ranges in millimetres. A dash marks a missing reading or unavailable prediction.</p></details>').join("")+'</div>':"";
 const differences=r.scannerDifferences;
 const differenceText=differences?'<div id="scannerDifferences"><h3>How much reading error remains in the change?</h3>'+
   '<p>Later reading minus earlier reading in millimetres. Only scans after the starting scan have scanner assignments. A dash means one or both readings are unavailable.</p>'+
   (differences.length?differences.map(d=>'<b>Weeks '+d.fromWeek+' to '+d.toWeek+' · scanners '+d.fromScanner+' → '+d.toScanner+'</b>'+
     table(["Measurement","Change"],d.changes.map((x,i)=>'<tr><td>'+names[i]+'</td><td>'+(x.millimetres===null?"—":fmt(x.millimetres))+'</td></tr>').join(""))+
     '<p>Assumed error correlation · '+fmt(d.correlation)+'. Standard deviation of the difference error in millimetres · independent '+fmt(d.independentDeviation)+' · shared '+fmt(d.scannerDeviation)+'.</p>').join("")+
     '<p>These hypothetical errors apply to each measurement. A persistent offset can cancel in a difference while both readings remain biased. Growth uncertainty is excluded.</p>':
     '<p>Two follow-up scans are needed.</p>')+'</div>':"";
 out.innerHTML=scannerText+differenceText+scoreText+(scannerModel?'<div id="scannerStudy"></div>':"")+queueText+partnerText+surgeText+(timed?'<p id="reportStatus">Review at week '+now+' · '+pending+' pending. Errors use reports received by review. Earlier predictions stay fixed.</p>':"")+(partial?'<p>Missing readings have no error score. Restart is unavailable after an incomplete scan. History carries earlier evidence forward.</p><p>Scan calendar through week ':'<p>Complete scans through week ')+controls.now+' · '+scans.map(s=>s.week).join(", ")+
   '. Head and abdomen use circumference. Femur uses length. All sizes and errors are in millimetres.</p>'+
   (r.trace.length?'<h3>Absolute error of each pre-scan forecast</h3><p>Lower is closer to the fictional reading. The first comparison shares the same starting scan.</p>'+
    r.trace.map(t=>'<b>Week '+t.week+' · steps of '+t.steps.join(" + ")+' weeks</b>'+
      (timed?table(["Size","Forecast","Error"],names.map((name,i)=>'<tr><td>'+name+'</td><td>'+fmt(t.forecast[i].mean)+'</td><td>'+score(t.forecast[i])+'</td></tr>').join("")):
      table(["Size","Restart","History"],names.map((name,i)=>'<tr><td>'+name+'</td><td>'+(t.baseline?score(t.baseline[i]):"—")+'</td><td>'+score(t.forecast[i])+'</td></tr>').join("")))).join(""):
    '<p>A second complete scan is needed to update the forecast.</p>')+
   '<h3>Projected sizes</h3><p>Mean and middle 80% model range for each size, excluding future reading error. These assumptions have no clinical calibration.</p>'+
   (r.revisions?.length>1&&r.future.length?
     '<h4>How the week '+r.future[0].week+' projection changed</h4><p>Mean sizes after the latest scan and each later report batch, in millimetres.</p>'+
     table(["Review","Head","Abdomen","Femur"],r.revisions.map(row=>'<tr><td>'+row.week+'</td>'+
       row.projections.find(f=>f.week===r.future[0].week).sizes.map(x=>'<td>'+fmt(x.mean)+'</td>').join("")+'</tr>').join("")):"")+
   (r.future.length?r.future.map(f=>'<b>Week '+f.week+'</b>'+table(["Size","Restart","History"],names.map((name,i)=>
     '<tr><td>'+name+'</td><td>'+(f.baseline?cell(f.baseline[i]):"—")+'</td><td>'+cell(f.updated[i])+'</td></tr>').join(""))).join(""):"No projected visits at this spacing.");
 if(scannerModel){
   const devices=scannerModel.scanners;
   mountScannerStudy(el("scannerStudy"),{...controls,anchor:scans[0],noise,
     hospital:queued?{capacity:queue.capacity,other:queue.other,closed:queue.closed,backlog:queue.backlog,
       ...(queue.partner?{partner:queue.partner}:{}),...(queue.surge?{surge:queue.surge}:{}),
       ...(queue.outageWeeks?{outageWeeks:queue.outageWeeks}:{}),
       ...(queue.recoverySlots?{recoverySlots:queue.recoverySlots}:{}),
       ...(queue.pricing?{pricing:queue.pricing}:{})}:undefined,
     scannerModel:{...scannerModel,scanners:[devices[0],devices[1]??devices[0]]}});
 }
 save.onclick=()=>{
   const link=document.createElement("a");
   link.href=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:"application/json"}));
   link.download="joint-scan-replay.json";
   link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 };
}
