"use strict";
// Ohuma et al., Am J Obstet Gynecol 2021, Table 6 (gestational age is the midpoint
// between two scans). Both outputs are millimetres per week. Checked against the
// printed centile tables by tests/velocity_reference_test.js.
function velocityAt(metric,week){
 if(!Number.isFinite(week)||week<16||week>38)throw RangeError("Midpoint outside reference");
 const t=week/10;
 switch(metric){
 case "Head Circumference":return [10.43136+1.377907*t**2-1.431528*t**2*Math.log(t),0.1791373+0.0425136*week];
 case "Abdominal Circumference":return [10.56711+3.392895/t**2-0.0285397*t**3,1.137471+0.0349324*t**3];
 case "Femur Length":return [1.474157+2.899183/t-0.0147426*t**3,0.2507282+0.0035916*t**3];
 default:throw Error("Unknown measurement");
 }
}
function interval(metric,start,end){
 if(!Number.isInteger(start)||!Number.isInteger(end)||end<=start)throw RangeError("Invalid scan order");
 const midpoint=(start+end)/2;
 if(start<14||end>40||end-start<4||end-start>6||midpoint<16||midpoint>38)return null;
 const [mean,spread]=velocityAt(metric,midpoint);
 return {midpoint,mean,spread};
}
function compareScans(metric,history){
 const scans=history.filter(s=>s.observed!==null);
 return scans.slice(1).map(({week,observed},i)=>{
   const prior=scans[i], reference=interval(metric,prior.week,week);
   const elapsed=week-prior.week;
   return {start:prior.week,end:week,rate:(observed-prior.observed)/elapsed,reference,
    estimate:reference?prior.observed+elapsed*reference.mean:null};
 });
}
// Hypothesis only. Gaussian rate deviations with a user-selected adjacent correlation.
// Never use a later scan to initialize paths at an earlier encounter.
function scenarios(metric,history,step,seed,correlation=0,startSpread=0,collect=null,collectPaths=null,mixInnovation=null,transition=null){
 if(!Number.isFinite(startSpread)||startSpread<0||startSpread>10)throw RangeError("Invalid starting spread");
 if(!Number.isFinite(correlation)||Math.abs(correlation)>1)throw RangeError("Invalid correlation");
 if(![4,5,6].includes(step))throw RangeError("Invalid spacing");
 const anchor=history.findLast(s=>s.observed!==null);
 if(!anchor)return [];
 let state=seed;
 function random(){
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return (state+0.5)/4294967296;
 }
 const paths=Array(2000).fill(anchor.observed);
 // Draw one offset per path, keeping the original growth stream untouched.
 if(startSpread>0){
   let salt=(seed^0x9e3779b9)>>>0;
   function uniform(){
     salt=(salt+0x6d2b79f5)>>>0;
     let t=Math.imul(salt^(salt>>>15),1|salt);
     t^=t+Math.imul(t^(t>>>7),61|t);
     return (((t^(t>>>14))>>>0)+0.5)/4294967296;
   }
   for(let i=0;i<paths.length;i++){
     paths[i]+=startSpread*Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
   }
 }
 const previous=new Float64Array(paths.length);
 if(transition!==null&&(!Number.isInteger(transition.after)||transition.after<=anchor.week||
    (transition.after-anchor.week)%step!==0||transition.after+step>40||
    !Number.isFinite(transition.persistence)||Math.abs(transition.persistence)>1))
   throw RangeError("Invalid persistence transition");
 const rows=[];
 let center=anchor.observed;
 for(let start=anchor.week;start+step<=40;start+=step){
   const end=start+step;
   const ref=interval(metric,start,end);
   if(!ref)break;
   const p=transition&&start>=transition.after?transition.persistence:correlation;
   const innovation=Math.sqrt(1-p**2);
   center+=step*ref.mean;
   for(let i=0;i<paths.length;i++){
     const raw=Math.sqrt(-2*Math.log(random()))*Math.cos(2*Math.PI*random());
     const draw=mixInnovation?mixInnovation(raw):raw;
     const deviation=start===anchor.week?draw:p*previous[i]+innovation*draw;
     previous[i]=deviation;
     paths[i]+=step*(ref.mean+ref.spread*deviation);
   }
   const sorted=[...paths].sort((a,b)=>a-b);
   if(end>history.at(-1).week){
     rows.push({week:end,center,low:sorted[199],high:sorted[1799]});
     if(collect)collect(end,sorted);
     if(collectPaths)collectPaths(end,paths.slice());
   }
 }
 return rows;
}
if(typeof module!=="undefined")module.exports={velocityAt,interval,compareScans,scenarios};


// Scalar Gaussian filter for the readings visible by one review cutoff.
// Split a long gap into the fewest supported steps, longer steps first.
function combineVisibleScans(metric,history,spread){
 if(!Number.isFinite(spread)||spread<0||spread>10)throw RangeError("Invalid scan spread");
 const trace=[];
 let previous=-1;
 for(const {week,observed} of history){
   if(!Number.isInteger(week)||week<=previous)throw RangeError("Invalid scan chronology");
   previous=week;
   if(observed===null)continue;
   if(!Number.isFinite(observed))throw RangeError("Invalid scan value");
   const prior=trace.at(-1);
   const {steps,predicted,variance}=advanceScan(metric,prior,week);
   const weight=variance===null?1:variance/(variance+spread**2);
   const mean=predicted===null||spread===0?observed:predicted+weight*(observed-predicted);
   trace.push({week,observed,steps,predicted,variance,weight,mean,spread:spread*Math.sqrt(weight),
     reset:!!prior&&predicted===null});
 }
 return trace;
}
if(typeof module!=="undefined")module.exports.combineVisibleScans=combineVisibleScans;

function advanceScan(metric,prior,week){
   const steps=[];
   let predicted=null,variance=null;
   if(prior){
     const gap=week-prior.week,n=Math.ceil(gap/6);
     if(prior.week>=14&&week<=40&&gap>=4*n){
       predicted=prior.mean;
       variance=prior.spread**2;
       let start=prior.week;
       for(let i=0;i<n;i++){
         const length=Math.floor(gap/n)+(i<gap%n?1:0);
         const ref=interval(metric,start,start+length);
         predicted+=length*ref.mean;
         variance+=(length*ref.spread)**2;
         steps.push(length);
         start+=length;
       }
     }
   }
   return {steps,predicted,variance};
}

// Reconstruct estimates strictly before the visit, separately from scoring.
// Target measurement noise enters the predictive variance exactly once.
function preVisitEstimate(metric,earlier,week,spread){
 const history=earlier.filter(r=>r.week<week&&r.status==="Available"&&
   Number.isInteger(r.release)&&r.release<week*168&&r.observed!==null);
 const trace=combineVisibleScans(metric,history,spread);
 if(!trace.length)return null;
 const last=trace.at(-1);
 function project(prior){
   const {steps,predicted,variance}=advanceScan(metric,prior,week);
   if(predicted===null)return null;
   const deviation=Math.sqrt(variance+spread**2);
   const radius=1.2815515655446004*deviation;
   return {steps,mean:predicted,deviation,low:predicted-radius,high:predicted+radius};
 }
 const combined=project(last);
 if(!combined)return null;
 return {week,inputs:history.map(r=>r.week),combined,
   latest:project({week:last.week,mean:last.observed,spread})};
}
function scoreVisit(estimate,target,now){
 if(!estimate)return {status:"No supported earlier estimate"};
 if(target.week!==estimate.week)throw Error("Mismatched target week");
 if(target.status!=="Available"||!Number.isInteger(target.release)||target.release>now||
    !Number.isFinite(target.observed))return {status:"Reading unavailable",estimate};
 function score({mean,low,high}){
   const error=target.observed-mean;
   return {error,absolute:Math.abs(error),inside:target.observed>=low&&target.observed<=high};
 }
 return {status:"Scored",estimate,observed:target.observed,
   combined:score(estimate.combined),latest:score(estimate.latest),
   ...(estimate.persistent?{persistent:score(estimate.persistent)}:{}),
   ...(estimate.fitted?{fitted:score(estimate.fitted)}:{}),
   ...(estimate.frozen?{frozen:score(estimate.frozen)}:{})};
}
if(typeof module!=="undefined")Object.assign(module.exports,{advanceScan,preVisitEstimate,scoreVisit});

// Two-state Gaussian filter. Size is in millimetres, rate deviation is
// dimensionless. Keep scheduled intervals even when a reading is late.
function persistentEstimate(metric,earlier,week,spread,rho){
 if(!Number.isFinite(rho)||Math.abs(rho)>=1)throw RangeError("Forecast correlation must be strictly between −1 and 1.");
 if(!Number.isFinite(spread)||spread<0||spread>10)throw RangeError("Invalid scan spread");
 const noise=spread**2;
 let size=null,rate=0,sizeVar=noise,rateVar=1,cov=0,previous=null;
 const trace=[],inputs=[];
 const target={week};
 for(const row of [...earlier,target]){
   if(!Number.isInteger(row.week)||(row!==target&&row.week>=week)||
      previous!==null&&row.week<=previous)throw RangeError("Expected scheduled visits before target");
   const visible=row.week<week&&row.status==="Available"&&Number.isInteger(row.release)&&row.release<week*168;
   if(size!==null){
     const ref=interval(metric,previous,row.week);
     if(!ref)return null;
     const length=row.week-previous,scale=length*ref.spread;
     rate*=rho;
     rateVar=rho*rho*rateVar+(1-rho*rho);
     cov*=rho;
     size+=length*ref.mean+scale*rate;
     sizeVar+=2*scale*cov+scale*scale*rateVar;
     cov+=scale*rateVar;
   }
   if(visible&&row.observed!==null){
     if(!Number.isFinite(row.observed))throw RangeError("Invalid scan value");
     inputs.push(row.week);
     if(size===null)size=row.observed;
     else{
       const innovation=row.observed-size,denominator=sizeVar+noise;
       rate+=cov/denominator*innovation;
       size=noise===0?row.observed:size+sizeVar/denominator*innovation;
       rateVar=Math.max(0,rateVar-cov*cov/denominator);
       sizeVar*=noise/denominator;
       cov*=noise/denominator;
     }
   }
   previous=row.week;
   if(size!==null)trace.push({week:row.week,size,rate,sizeVar,rateVar,cov,used:inputs.at(-1)===row.week});
 }
 if(size===null)return null;
 const deviation=Math.sqrt(sizeVar+noise),radius=1.2815515655446004*deviation;
 return {inputs,trace,mean:size,deviation,low:size-radius,high:size+radius};
}
if(typeof module!=="undefined")module.exports.persistentEstimate=persistentEstimate;
