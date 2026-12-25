"use strict";
// A stage is the unit of evaluation. Never update the model between
// specimens of one stage or impute through missing stages.
function stageForecast(rows,column,paired=false,method="linear",target=null,horizon=1){
 if(![1,2,3].includes(horizon))throw Error("Invalid horizon");
 const windowSize=horizon+2;
 if(target!==null&&(!Number.isInteger(target)||target<9+horizon||target>23))throw Error("Invalid target stage");
 const candidates=["baseline","limited","linear","logistic"];
 const totals=Object.fromEntries(candidates.map(name=>[name,0]));
 if(method!=="adaptive"&&!candidates.includes(method))throw Error("Unknown stage model");
 const observations=Array.from({length:24},()=>[]),seen=new Set();
 for(const [stage,id,,fields] of rows){
   if(target!==null&&stage>target-horizon)continue;
   if(!Number.isInteger(stage)||stage<7||stage>23||!id||seen.has(id))throw Error("Invalid specimen");
   seen.add(id);
   const [state,y]=fields[column];
   if(state==="matched"){
     if(!Number.isFinite(y)||y<0||y>1)throw Error("Invalid fraction");
     observations[stage].push(y);
   }else if(!["missing","unpaired"].includes(state)||y!==null)throw Error("Invalid observation");
 }
 const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 const clamp=x=>Math.min(1,Math.max(0,x));
 const history=[],errors=[],tests=[],pending=[];
 for(let stage=7;stage<=23;stage++){
   const values=observations[stage],n=values.length;
   // For an explicit target the intervening stages are entirely unread.
   if(target!==null&&stage>target-horizon&&stage<target)continue;
   if(stage===target){
     if(history.length<3)return null;
     history.splice(0,history.length-3);
   }
   if(stage!==target&&(!n||(paired&&n!==2))){
     history.length=0;errors.length=0;pending.length=0;
     for(const name of candidates)totals[name]=0;
     continue;
   }
   if(history.length===windowSize||stage===target){
     while(pending.length&&pending[0].stage<=stage-horizon){
       const scored=pending.shift();
       errors.push(scored.error);
       for(const name of candidates)totals[name]+=scored.losses[name];
     }
     const baseline=history[2];
     // Least-squares line through three equally weighted stage means,
     // evaluated directly at the requested horizon.
     const line=a=>mean(a.slice(0,3))+(horizon+1)*(a[2]-a[0])/2;
     const a=history[1]-history[0],b=baseline-history[1];
     const step=Math.sign(a)===Math.sign(b)?Math.sign(a)*Math.min(Math.abs(a),Math.abs(b)):0;
     const boundary=history.slice(0,3).some(p=>p===0||p===1);
     const z=boundary?0:line(history.slice(0,3).map(p=>Math.log(p)-Math.log1p(-p)));
     const forecasts={baseline,limited:clamp(baseline+horizon*step),linear:clamp(line(history)),
       logistic:boundary?baseline:z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z))};
     // Freeze the decision before scoring any specimen at this stage.
     const prior=errors.length;
     let selected=method;
     if(method==="adaptive"){
       const best=Math.min(...Object.values(totals));
       selected=prior<3?"baseline":candidates.find(name=>totals[name]<=best+1e-12);
     }
     const trend=forecasts[selected],fallback=selected==="logistic"&&boundary;
     // Descriptive extrapolation check only. Units are fractions per stage.
     const maxStep=Math.max(Math.abs(a),Math.abs(b));
     const flagged=Math.abs(trend-baseline)>horizon*maxStep+1e-12;
     const radius=errors.length>=4?Math.max(...errors):null;
     const interval=radius===null?null:[clamp(trend-radius),clamp(trend+radius)];
     if(stage===target)return {stage,maxStep,flagged,prior,selected,fallback,baseline,trend,interval};
     const loss=p=>mean(values.map(x=>Math.abs(x-p)));
     const covered=interval?values.every(x=>x>=interval[0]&&x<=interval[1]):null;
     tests.push({stage,n,maxStep,flagged,prior,selected,fallback,baseline,trend,interval,covered,
       baselineError:loss(baseline),trendError:loss(trend)});
     pending.push({stage,error:Math.max(...values.map(x=>Math.abs(x-trend))),
       losses:Object.fromEntries(candidates.map(name=>[name,loss(forecasts[name])]))});

   }
   history.push(mean(values));
   if(history.length>windowSize)history.shift();
 }
 const ready=tests.filter(t=>t.prior>=3);
 const comparison={count:ready.length,baseline:mean(ready.map(t=>t.baselineError)),
   trend:mean(ready.map(t=>t.trendError))};
 const eligible=tests.filter(t=>t.interval);
 return {method,tests,comparison,baseline:mean(tests.map(t=>t.baselineError)),trend:mean(tests.map(t=>t.trendError)),
   measured:eligible.length,covered:eligible.filter(t=>t.covered).length,
   width:mean(eligible.map(t=>t.interval[1]-t.interval[0]))};
}
function matchedHorizons(rows,column,paired,method){
 const runs=[1,2,3].map(h=>stageForecast(rows,column,paired,method,null,h));
 const targets=new Set(runs[2].tests.map(t=>t.stage));
 return runs.map((run,i)=>{
   const tests=run.tests.filter(t=>targets.has(t.stage));
   if(tests.length!==targets.size)throw Error("Unmatched targets");
   const mean=(a,f)=>a.length?a.reduce((sum,t)=>sum+f(t),0)/a.length:null;
   const ranges=tests.filter(t=>t.interval);
   const flagged=tests.filter(t=>t.flagged);
   const worse=t=>t.trendError>t.baselineError+1e-12;
   const audit={warnings:flagged.length,worse:flagged.filter(worse).length,
     better:flagged.filter(t=>t.baselineError>t.trendError+1e-12).length,
     missed:tests.filter(t=>!t.flagged&&worse(t)).length,
     fallbackError:mean(tests,t=>t.flagged?t.baselineError:t.trendError)};
   return {horizon:i+1,tests,audit,trend:mean(tests,t=>t.trendError),baseline:mean(tests,t=>t.baselineError),
     covered:ranges.filter(t=>t.covered).length,measured:ranges.length,
     width:mean(ranges,t=>t.interval[1]-t.interval[0])};
 });
}
if(typeof module!=="undefined")module.exports={stageForecast,matchedHorizons};
