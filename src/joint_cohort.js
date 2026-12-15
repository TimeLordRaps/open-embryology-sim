"use strict";
function jointCohortData(inputs){
 const generate=typeof module==="undefined"?jointGrowth:require("./joint_growth").jointGrowth;
 const update=typeof module==="undefined"?jointUpdate:require("./joint_update").jointUpdate;
 const {anchor,seed,now,step,actualNoise,actualPersistence,noiseSeed}=inputs;
 if(!anchor||!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(noiseSeed)||
    noiseSeed<0||noiseSeed>4294967295||!Number.isFinite(actualNoise)||actualNoise<.5||actualNoise>10||
    !Number.isFinite(actualPersistence)||Math.abs(actualPersistence)>1)
   throw RangeError("Invalid generator settings");
 update({...inputs,scans:[anchor]});
 const model=generate({...inputs,persistence:actualPersistence});
 if(!model||model.linked.length<2)throw RangeError("Two future visits are needed");
 const week=model.linked[0].week;
 // Separate deterministic stream for independent reading errors.
 let state=noiseSeed;
 function uniform(){
   state=(state+0x6d2b79f5)>>>0;
   let t=Math.imul(state^(state>>>15),1|state);
   t^=t+Math.imul(t^(t>>>7),61|t);
   return (((t^(t>>>14))>>>0)+.5)/4294967296;
 }
 function reading(x){
   return x+actualNoise*Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
 }
 return {model,update,reading,week,anchor};
}
function recoveryDraw(seed,path,trial){
 let x=(seed^0xa12fb539^path^(trial<<16))>>>0;
 x=Math.imul(x^(x>>>16),0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}

// Identifiers 0 and 1 are reserved for the trial mode and common outcome.
function recoveryFlags(seed,paths,trial,percent,sharedPercent){
 const shared=recoveryDraw(seed,0,trial)<sharedPercent/100;
 return paths.map(id=>recoveryDraw(seed,shared?1:id,trial)<percent/100);
}

// Reuse the same path-level outcomes for both queues and every horizon.
function repeatRecovery(h,cache,selection,power,seed){
 const trials=256,{paths}=selection.missing;
 const {percent,sharedPercent}=selection.recoverable;
 const shared=sharedPercent/100,miss=1-percent/100;
 const rows=Array.from({length:paths.length+1},(_,attempts)=>({
   attempts,expectedRecovered:attempts*percent/100,
   zeroProbability:attempts===0?1:shared*miss+(1-shared)*miss**attempts,
   different:0,orders:["Largest first","Smallest first"].map(order=>({
     order,counts:Array(attempts+1).fill(0),choices:h.candidates.map(()=>0)
   }))
 }));
 const weights=h.candidates.map(c=>c.coefficient**power);
 for(let trial=0;trial<trials;trial++){
   const success=recoveryFlags(seed,paths,trial,percent,sharedPercent);
   const winners=[];
   for(let q=0;q<2;q++){
     const sums=cache.base.slice();
     let count=0;
     for(const row of rows){
       const rank=q?paths.length-row.attempts:row.attempts-1;
       if(row.attempts&&success[rank]){
         count++;
         for(let c=0;c<sums.length;c++)sums[c]+=cache.loss[rank][c];
       }
       // Full attempts restore identical paths in both orders.
       const winner=q&&row.attempts===paths.length?winners[row.attempts]:sums.indexOf(Math.min(...sums));
       const order=row.orders[q];
       order.counts[count]++;
       order.choices[winner]++;
       if(!q)winners.push(winner);
       else if(weights[winner]!==weights[winners[row.attempts]])row.different++;
     }
   }
 }
 for(const row of rows)for(const order of row.orders){
   order.meanRecovered=order.counts.reduce((s,n,i)=>s+n*i,0)/trials;
   order.metrics=h.metrics.map(({metric},m)=>{
     const average=key=>order.choices.reduce((s,n,i)=>s+n*cache.effects[i][m][key],0)/trials;
     return {metric,change:average("change")/selection.testing,
       highChange:selection.missing.high?average("highChange")/selection.missing.high:null};
   });
 }
 return {trials,rows};
}
// Each team has its own shared-outcome draw. Teams operate independently.
function teamRecovery(attempts,teams,percent,sharedPercent){
 if(![attempts,teams,percent,sharedPercent].every(Number.isInteger)||
    attempts<0||attempts>25||teams<1||teams>25||percent<0||percent>100||sharedPercent<0||sharedPercent>100)
   throw RangeError("Invalid team recovery settings");
 const p=percent/100,s=sharedPercent/100;
 const loads=Array.from({length:teams},(_,i)=>Math.floor(attempts/teams)+Number(i<attempts%teams));
 function combine(a,b){
   const sums=Array(a.length+b.length-1).fill(0);
   a.forEach((x,i)=>b.forEach((y,j)=>sums[i+j]+=x*y));
   return sums;
 }
 let probabilities=[1];
 for(const n of loads){
   if(!n)continue;
   let independent=[1];
   for(let i=0;i<n;i++)independent=combine(independent,[1-p,p]);
   const mixture=independent.map(x=>(1-s)*x);
   mixture[0]+=s*(1-p);
   mixture[n]+=s*p;
   probabilities=combine(probabilities,mixture);
 }
 const atLeast=Array(attempts+1);
 let tail=0;
 for(let i=attempts;i>=0;i--)atLeast[i]=Math.min(1,tail+=probabilities[i]);
 return {teams,loads,probabilities,atLeast};
}

function constrainedRecovery(budget,teams,percent,sharedPercent,setup,outage){
 if(![budget,teams,percent,sharedPercent].every(Number.isInteger)||budget<0||budget>25||
    teams<1||teams>25||percent<0||percent>100||sharedPercent<0||sharedPercent>100||
    !Number.isInteger(setup)||setup<0||setup>25||!Number.isInteger(outage)||outage<0||outage>100)
   throw RangeError("Invalid coordination cost or outage probability");
 const cost=(teams-1)*setup;
 const available=budget-cost;
 if(available<0)return {teams,cost,available:null,probabilities:null,atLeast:null};
 const {loads,probabilities}=teamRecovery(available,teams,percent,sharedPercent);
 const down=outage/100;
 const adjusted=probabilities.map((p,i)=>p*(1-down)+(i===0?down:0));
 const atLeast=Array(available+1);
 let total=0;
 for(let n=available;n>0;n--)atLeast[n]=Math.min(1-down,total+=adjusted[n]);
 atLeast[0]=1;
 return {teams,cost,available,loads,probabilities:adjusted,atLeast,expected:available*(percent/100)*(1-down)};
}

// Only equal rates permit removing equivalent permutations.
function capacityStudy(limits,percent,shared,setup,outage,rates=Array(4).fill(percent),drop=0,affected=1){
 if(!Number.isInteger(affected)||affected<1||affected>4)throw RangeError("Invalid affected team count");
 const groups=[];
 for(let size=1;size<=affected;size++)for(let mask=1;mask<16;mask++){
   const group=[1,2,3,4].filter(team=>mask&(1<<(team-1)));
   if(group.length===size)groups.push(group);
 }
 if(!Number.isInteger(drop)||drop<0||drop>100)throw RangeError("Invalid team rate reduction");
 if(!Array.isArray(rates)||rates.length!==4||
    !Array.from(rates).every(v=>Number.isInteger(v)&&v>=0&&v<=100))
   throw RangeError("Four team percentages from zero to 100 are required");
 if(!Array.isArray(limits)||limits.length!==4||
    !Array.from(limits).every(v=>Number.isInteger(v)&&v>=0&&v<=25))
   throw RangeError("Four team limits from zero to 25 are required");
 constrainedRecovery(0,1,percent,shared,setup,outage);
 const order=[0,1,2,3].sort((a,b)=>limits[b]-limits[a]);
 const equal=rates.every(r=>r===rates[0]);
 const single=rates.map(r=>Array.from({length:26},(_,n)=>teamRecovery(n,1,r,shared).probabilities));
 const degraded=drop?rates.map(r=>Array.from({length:26},(_,n)=>
   teamRecovery(n,1,Math.max(0,r-drop),shared).probabilities)):single;
 function combine(a,b){
   const next=Array(a.length+b.length-1).fill(0);
   a.forEach((p,i)=>b.forEach((q,j)=>next[i+j]+=p*q));
   return next;
 }
 const subsets=equal?order.map((_,i)=>order.slice(0,i+1)):
   Array.from({length:15},(_,mask)=>order.filter(id=>(mask+1)&(1<<id)));
 const up=1-outage/100;
 return Array.from({length:26},(_,budget)=>{
   const targets=Array(26).fill(null),robust=Array(26).fill(null);
   let tested=0;
   for(const active of subsets){
     const teams=active.length;
     const cost=(teams-1)*setup;
     const attempts=Math.min(budget-cost,active.reduce((s,i)=>s+limits[i],0));
     if(attempts<teams||limits[active[teams-1]]===0)continue;
     const loads=[0,0,0,0];
     function visit(depth,left,max,distribution,stressed){
       if(depth===teams){
         if(left)return;
         tested++;
         const tails=groups.map(()=>0);
         let tail=0;
         for(let t=attempts;t>=1;t--){
           tail+=distribution[t];
           const probability=Math.min(1,tail)*up;
           const byGroup=stressed.map((distribution,k)=>Math.min(1,tails[k]+=distribution[t])*up);
           const worst=Math.min(probability,...byGroup);
           const plan=()=>({loads:loads.slice(),attempts,cost,unused:budget-cost-attempts,probability,
             byTeam:byGroup.slice(0,4),byGroup,worst});
           const prior=robust[t];
           if(!prior||worst>prior.worst+1e-14||
              (Math.abs(worst-prior.worst)<=1e-14&&(probability>prior.probability+1e-14||
              (Math.abs(probability-prior.probability)<=1e-14&&attempts>prior.attempts))))
             robust[t]=plan();
           const old=targets[t];
           if(!old||probability>old.probability+1e-14||
              (Math.abs(probability-old.probability)<=1e-14&&attempts>old.attempts))
             targets[t]=plan();
         }
         return;
       }
       const id=active[depth],remaining=teams-depth;
       const minimum=equal?Math.ceil(left/remaining):
         Math.max(1,left-active.slice(depth+1).reduce((sum,k)=>sum+limits[k],0));
       const maximum=Math.min(equal?max:25,limits[id],left-remaining+1);
       for(let n=minimum;n<=maximum;n++){
         loads[id]=n;
         const next=combine(distribution,single[id][n]);
         const scenarios=stressed.map((prior,k)=>{
           if(!drop)return next;
           if(groups[k].includes(id+1))return combine(prior,degraded[id][n]);
           return prior===distribution?next:combine(prior,single[id][n]);
         });
         visit(depth+1,left-n,n,next,scenarios);
       }
     }
     const initial=[1];
     visit(0,attempts,attempts,initial,Array(groups.length).fill(initial));
   }
   return {budget,tested,targets,robust,drop,affected,groups};
 });
}

// Re-select from recovered historical readings only. Hold evaluation paths fixed.
function allocationImpact(result,week,budget,target,group=0){
 const {selection:s,inputs}=result;
 const h=s.horizons.find(v=>v.week===week),study=s.capacity[budget];
 if(!h||!Number.isInteger(budget)||!study||!Number.isInteger(target)||target<1||target>25||
    !Number.isInteger(group)||group<0||group>study.groups.length)throw RangeError("Invalid allocation comparison");
 if(!study.targets[target])return null;
 const affected=group?study.groups[group-1]:[];
 const trials=256,seed=inputs.noiseSeed;
 const plans=[study.targets[target],study.robust[target]].map(plan=>{
   const queue=[];
   for(let round=0;round<Math.max(...plan.loads);round++)
     plan.loads.forEach((n,id)=>{if(round<n)queue.push(id);});
   function replay(queue){
     const choices=h.candidates.map(()=>0),winners=[];
     let returned=0,met=0;
     for(let t=0;t<trials;t++){
       const sums=h.recoveryData.base.slice();
       let count=0;
       if(recoveryDraw(seed,100,t)>=(inputs.networkOutage??0)/100){
         queue.forEach((id,rank)=>{
           const common=recoveryDraw(seed,110+id,t)<s.recoverable.sharedPercent/100;
           const rate=Math.max(0,s.rates[id]-(affected.includes(id+1)?study.drop:0));
           if(recoveryDraw(seed,common?120+id:s.missing.paths[rank],t)>=rate/100)return;
           count++;
           h.recoveryData.loss[rank].forEach((value,k)=>sums[k]+=value);
         });
       }
       returned+=count;
       if(count>=target)met++;
       const winner=sums.indexOf(Math.min(...sums));
       winners.push(winner);
       choices[winner]++;
     }
     const metrics=h.metrics.map(({metric},m)=>{
       const average=field=>choices.reduce((sum,n,k)=>sum+n*h.recoveryData.effects[k][m][field],0)/trials;
       return {metric,change:average("change")/s.testing,
         highChange:s.missing.high?average("highChange")/s.missing.high:null};
     });
     return {queue:queue.map(id=>id+1),choices,winners,meanRecovered:returned/trials,met,metrics};
   }
   const original=replay(queue);
   // Stable ties preserve the round-robin order. Never sort on the disruption.
   const ranked=replay(queue.slice().sort((a,b)=>s.rates[b]-s.rates[a]));
   const paired=h.metrics.map(({metric},m)=>{
     const effects=h.recoveryData.effects;
     let change=0,m2=0;
     for(let i=0;i<trials;i++){
       const delta=(effects[ranked.winners[i]][m].change-effects[original.winners[i]][m].change)/s.testing;
       const d=delta-change;
       change+=d/(i+1);
       m2+=d*(delta-change);
     }
     return {metric,change,standardError:Math.sqrt(m2/(trials*(trials-1)))};
   });
   // Each choice count weights a frozen forecast on the same evaluation path.
   const power=s.horizons.indexOf(h)+1;
   const weights=h.candidates.map(c=>c.coefficient**power);
   const individual=h.recoveryData.evaluation.map(({path,offset,residual})=>{
     const metrics=residual.map((value,m)=>{
       const errors=weights.map(w=>Math.abs(value-offset[m]*w));
       const mean=choices=>choices.reduce((sum,n,k)=>sum+n*errors[k],0)/trials;
       const first=mean(original.choices),second=mean(ranked.choices);
       return {original:first,ranked:second,change:second-first};
     });
     return {path,metrics};
   });
   const sensitivity=paired.map(({metric,change},m)=>{
     const values=individual.map(r=>r.metrics[m].change);
     const average=values.reduce((a,b)=>a+b,0)/values.length;
     if(Math.abs(average-change)>1e-9)throw Error("Path and cohort comparisons disagree");
     const tolerance=1e-9;
     const improved=values.filter(x=>x< -tolerance).length;
     const worse=values.filter(x=>x>tolerance).length;
     return {metric,improved,worse,tied:values.length-improved-worse,
       minimum:Math.min(...values),maximum:Math.max(...values)};
   });
   const different=ranked.winners.filter((k,i)=>k!==original.winners[i]).length;
   delete original.winners;
   delete ranked.winners;
   return {loads:plan.loads,...original,ranked,paired,different,individual,sensitivity,
     probability:group?plan.byGroup[group-1]:plan.probability};
 });
 return {week,budget,target,affected,trials,plans};
}

function jointCohort(inputs){
 const {recoveryPercent=100,sharedPercent=0,teamSetup=0,networkOutage=0}=inputs;
 if(!Number.isInteger(sharedPercent)||sharedPercent<0||sharedPercent>100)
   throw RangeError("Shared outcome percentage must be a whole number from zero to 100");
 if(!Number.isInteger(recoveryPercent)||recoveryPercent<0||recoveryPercent>100)
   throw RangeError("Recovery percentage must be a whole number from zero to 100");
 const {readingCorrelation=0,forecastCorrelation=0,testCorrelation=readingCorrelation}=inputs;
 if(!Number.isFinite(testCorrelation)||Math.abs(testCorrelation)>1)
   throw RangeError("Test correlation must be between -1 and 1");
 if(!Number.isFinite(forecastCorrelation)||Math.abs(forecastCorrelation)>1)
   throw RangeError("Forecast correlation must be between -1 and 1");
 const reference=typeof module==="undefined"?interval:require("./velocity").interval;
 if(!Number.isFinite(readingCorrelation)||Math.abs(readingCorrelation)>1)
   throw RangeError("Reading correlation must be between -1 and 1");
 const {model,update,reading,week,anchor}=jointCohortData(inputs);
 const empty=()=>({error:0,inside:0,width:0,intervalScore:0});
 const horizons=model.linked.slice(1).map(row=>({week:row.week,leadWeeks:row.week-week,metrics:model.metrics.map(metric=>({
   metric,reading:{adjusted:empty(),updated:empty(),baseline:empty(),trendError:0,reversals:0},trend:{error:0,gain:0,closer:0,farther:0,tied:0},baseline:empty(),updated:empty(),better:0,worse:0,ties:0,change:0,m2:0
 }))}));
 // Forward sensitivity of future size to the first follow-up rate deviation.
 const sensitivity=model.metrics.map(()=>0);
 const loadings=horizons.map(({week:end},j)=>model.metrics.map((metric,m)=>{
   sensitivity[m]+=inputs.step*reference(metric,end-inputs.step,end).spread*inputs.persistence**(j+1);
   return sensitivity[m];
 }));
 const count=model.paths.length;
 // Preserve the original follow-up draws. Later blocks are for scoring only.
 const scans=model.paths.map(path=>({week,sizes:path[0].map(reading)}));
 // Each path and measurement retains its own error across consecutive visits.
 const last=scans.map((scan,i)=>scan.sizes.map((v,m)=>v-model.paths[i][0][m]));
 const training=500;
 const alternate=last.slice(training).map(errors=>errors.slice());
 const shifted=horizons.map(()=>alternate.map(()=>[]));
 const alternateScale=Math.sqrt(1-testCorrelation**2);
 const scale=Math.sqrt(1-readingCorrelation**2);
 const targets=horizons.map((_,j)=>model.paths.map((path,i)=>path[j+1].map((size,m)=>{
   const draw=reading(0);
   if(i>=training){
     const errors=alternate[i-training];
     errors[m]=testCorrelation*errors[m]+alternateScale*draw;
     shifted[j][i-training][m]=size+errors[m];
   }
   last[i][m]=readingCorrelation*last[i][m]+scale*draw;
   return size+last[i][m];
 })));
 // Use only the first scoring visit of the training histories.
 const scores=()=>({history:0,manual:0,fitted:0,gain:0,m2:0});
 const fit={training,testCorrelation,testing:count-training,week:horizons[0].week,coefficient:null,
   horizons:horizons.map(h=>({week:h.week,metrics:model.metrics.map(metric=>({
     metric,...scores(),shifted:scores(),contrast:{change:0,m2:0}
   }))}))};
 // A separate comparison within the shifted paths. Never change the evaluation set.
 const sizes=[10,50,100,250,500];
 const boundary=training+sizes.at(-1);
 const adaptation={testing:count-boundary,week:fit.week,refits:[],
   horizons:horizons.map(h=>({week:h.week,metrics:model.metrics.map(metric=>({
     metric,history:0,frozen:0,results:sizes.map(n=>({n,error:0,gain:0,m2:0}))
   }))}))};
 const validation=250,cutoff=boundary+validation;
 const blockSize=25;
 const recoveryCache=new Map();
 const selection={validation,testing:count-cutoff,week:fit.week,candidates:[],choice:null,
   horizons:horizons.map(h=>({week:h.week,metrics:model.metrics.map(metric=>({
     metric,history:0,frozen:0,selected:0,gain:0,m2:0,matched:{error:0,gain:0,m2:0}
   }))}))};
 let prior;
 const discrepancy=scan=>scan.sizes.reduce((sum,x,m)=>sum+Math.abs(x-prior[m]),0)/prior.length;
 let crossSum=0,squareSum=0;
 let numerator=0,denominator=0;
 for(const [i,path] of model.paths.entries()){
   if(i===training){
     if(!(denominator>0))throw Error("No variation for fitting");
     fit.coefficient=Math.max(-1,Math.min(1,numerator/denominator));
   }
   if(sizes.includes(i-training)){
     if(!(squareSum>0))throw Error("No variation for recalibration");
     adaptation.refits.push({n:i-training,coefficient:Math.max(-1,Math.min(1,crossSum/squareSum))});
   }
   if(i===boundary){
     // First follow-up forecasts share a common anchor, before any reading is seen.
     const ranked=scans.slice(boundary,cutoff).map((s,k)=>({path:boundary+k+1,value:discrepancy(s)}))
       .sort((a,b)=>b.value-a.value||a.path-b.path);
     const removed=ranked.slice(0,blockSize);
     selection.missing={paths:removed.map(r=>r.path),threshold:removed.at(-1).value};
     selection.missing.high=scans.slice(cutoff).filter(s=>discrepancy(s)>=selection.missing.threshold).length;
     selection.missing.prior=prior;
     // One reproducible draw per path, shared by all orders, budgets and weeks.
     const flags=recoveryFlags(inputs.noiseSeed,selection.missing.paths,0,recoveryPercent,sharedPercent);
     const successful=selection.missing.paths.filter((path,index)=>flags[index]);
     selection.recoverable={percent:recoveryPercent,sharedPercent,paths:successful};
     selection.teams=Array.from({length:blockSize+1},(_,attempts)=>
       [1,2,3,4].map(n=>teamRecovery(attempts,n,recoveryPercent,sharedPercent)));
     selection.limits=inputs.teamLimits===undefined?[25,25,25,25]:inputs.teamLimits;
     selection.rates=inputs.teamRates===undefined?Array(4).fill(recoveryPercent):inputs.teamRates;
     selection.capacity=capacityStudy(selection.limits,recoveryPercent,sharedPercent,teamSetup,networkOutage,selection.rates,inputs.rateDrop,inputs.affectedTeams);
     selection.constrained=selection.teams.map((plans,budget)=>plans.map(({teams})=>
       constrainedRecovery(budget,teams,recoveryPercent,sharedPercent,teamSetup,networkOutage)));
     const candidates=[{label:"No correction",coefficient:0},
       {label:"Frozen",coefficient:fit.coefficient},
       ...adaptation.refits.map(r=>({label:"Refit on "+r.n,coefficient:r.coefficient}))]
       .map(c=>({...c,error:0}));
     for(const h of selection.horizons){
       h.candidates=candidates.map(c=>({...c}));
       recoveryCache.set(h,{base:candidates.map(()=>0),
         loss:removed.map(()=>candidates.map(()=>0)),
         evaluation:[],effects:candidates.map(()=>model.metrics.map(()=>({change:0,highChange:0}))) });
       h.recovery=["Largest first","Smallest first"].flatMap(order=>
         Array.from({length:blockSize+1},(_,attempts)=>{
           const paths=selection.missing.paths.slice();
           if(order==="Smallest first")paths.reverse();
           const recovered=paths.slice(0,attempts).filter(id=>successful.includes(id));
           return {order,attempts,recovered,restored:recovered.length,errors:candidates.map(()=>0),
             metrics:model.metrics.map(metric=>({metric,error:0,change:0,highChange:0}))};
         }));
       h.systematic=h.recovery[0];
       h.omissions=Array.from({length:validation/blockSize},(_,k)=>({
         first:boundary+1+k*blockSize,last:boundary+(k+1)*blockSize,
         errors:candidates.map(()=>0)
       }));
     }
   }
   if(i===cutoff){
     for(const h of selection.horizons){
       for(const c of h.candidates)c.error/=validation*model.metrics.length;
       // Stable ties prefer no correction, then frozen, then smaller refits.
       h.choice=h.candidates.reduce((a,b)=>b.error<a.error?b:a);
       const power=1+selection.horizons.indexOf(h);
       const weight=h.choice.coefficient**power;
       for(const omission of [...h.omissions,...h.recovery]){
         omission.errors=omission.errors.map(sum=>sum/((validation-blockSize+(omission.restored??0))*model.metrics.length));
         const winner=omission.errors.indexOf(Math.min(...omission.errors));
         omission.label=h.candidates[winner].label;
         omission.weight=h.candidates[winner].coefficient**power;
       }
       const weights=[weight,...h.omissions.map(o=>o.weight)];
       h.stability={weight,changes:h.omissions.filter(o=>o.weight!==weight).length,
         span:Math.max(...weights)-Math.min(...weights)};
     }
     selection.candidates=selection.horizons[0].candidates;
     selection.choice=selection.horizons[0].choice;
   }
   const scan=scans[i];
   const highDiscrepancy=i>=cutoff&&discrepancy(scan)>=selection.missing.threshold;
   // Only the first synthetic follow-up enters this forecast, even at long horizons.
   const {future,state,trace}=update({...inputs,scans:[anchor,scan],now:week});
   if(i===0)prior=trace[0].forecast.map(p=>p.mean);
   for(const [j,row] of future.entries()){
     if(row.week!==horizons[j].week)throw Error("Prediction and scoring weeks disagree");
     for(const [m,acc] of horizons[j].metrics.entries()){
       const y=path[j+1][m];
       const offset=scan.sizes[m]-state.mean[m];
       const residual=targets[j][i][m]-row.updated[m].mean;
       if(i<training){
         if(j===0){
           numerator+=offset*residual;
           denominator+=offset*offset;
         }
       }else{
         const stats=fit.horizons[j].metrics[m];
         function accumulate(group,difference){
           const history=Math.abs(difference);
           const fitted=Math.abs(difference-offset*fit.coefficient**(j+1));
           group.history+=history;
           group.manual+=Math.abs(difference-offset*forecastCorrelation**(j+1));
           group.fitted+=fitted;
           const improvement=history-fitted;
           const delta=improvement-group.gain;
           group.gain+=delta/(i-training+1);
           group.m2+=delta*(improvement-group.gain);
           return improvement;
         }
         const original=accumulate(stats,residual);
         const testResidual=shifted[j][i-training][m]-row.updated[m].mean;
         const changed=accumulate(stats.shifted,testResidual);
         if(i<boundary){
           if(j===0){
             crossSum+=offset*testResidual;
             squareSum+=offset*offset;
           }
         }else{
           const comparison=adaptation.horizons[j].metrics[m];
           const frozen=Math.abs(testResidual-offset*fit.coefficient**(j+1));
           if(i<cutoff){
             const h=selection.horizons[j];
             h.candidates.forEach((c,index)=>{
               const loss=Math.abs(testResidual-offset*c.coefficient**(j+1));
               c.error+=loss;
               const rank=selection.missing.paths.indexOf(i+1);
               const cache=recoveryCache.get(h);
               (rank<0?cache.base:cache.loss[rank])[index]+=loss;
               for(const plan of h.recovery){
                 if(rank<0||plan.recovered.includes(i+1))plan.errors[index]+=loss;
               }
               for(const o of h.omissions)if(i+1<o.first||i+1>o.last)o.errors[index]+=loss;
             });
           }else{
             const record=selection.horizons[j].metrics[m];
             const error=Math.abs(testResidual-offset*selection.choice.coefficient**(j+1));
             const matched=record.matched;
             const spread=Math.abs(offset)*selection.horizons[j].stability.span;
             record.meanSpan=(record.meanSpan??0)+spread;
             record.maxSpan=Math.max(record.maxSpan??0,spread);
             const matchedError=Math.abs(testResidual-offset*selection.horizons[j].choice.coefficient**(j+1));
             const horizon=selection.horizons[j];
             const data=recoveryCache.get(horizon);
             if(m===0)data.evaluation.push({path:i+1,offset:[],residual:[],mean:[],...(j===0?{firstScan:scan.sizes,firstSize:path[0]}:{}),latent:path[j+1],reading:shifted[j][i-training]});
             data.evaluation.at(-1).mean.push(row.updated[m].mean);
             data.evaluation.at(-1).offset.push(offset);
             data.evaluation.at(-1).residual.push(testResidual);
             const effects=data.effects;
             horizon.candidates.forEach((c,index)=>{
               const change=Math.abs(testResidual-offset*c.coefficient**(j+1))-matchedError;
               effects[index][m].change+=change;
               if(highDiscrepancy)effects[index][m].highChange+=change;
             });
             for(const reduced of selection.horizons[j].recovery){
             const reducedError=Math.abs(testResidual-offset*reduced.weight);
             const score=reduced.metrics[m];
             score.error+=reducedError;
             score.change+=reducedError-matchedError;
             if(highDiscrepancy)score.highChange+=reducedError-matchedError;
             }
             matched.error+=matchedError;
             const improvement=error-matchedError;
             const d=improvement-matched.gain;
             matched.gain+=d/(i-cutoff+1);
             matched.m2+=d*(improvement-matched.gain);
             record.selected+=error;
             record.history+=Math.abs(testResidual);
             record.frozen+=frozen;
             const gain=frozen-error;
             const difference=gain-record.gain;
             record.gain+=difference/(i-cutoff+1);
             record.m2+=difference*(gain-record.gain);
           }
           comparison.history+=Math.abs(testResidual);
           comparison.frozen+=frozen;
           comparison.results.forEach((r,index)=>{
             const error=Math.abs(testResidual-offset*adaptation.refits[index].coefficient**(j+1));
             r.error+=error;
             const benefit=frozen-error;
             const difference=benefit-r.gain;
             r.gain+=difference/(i-boundary+1);
             r.m2+=difference*(benefit-r.gain);
           });
         }
         const change=changed-original;
         const d=change-stats.contrast.change;
         stats.contrast.change+=d/(i-training+1);
         stats.contrast.m2+=d*(change-stats.contrast.change);
       }
       function score(key,measured=false){
         let {low,high,mean}=row[key==="adjusted"?"updated":key][m];
         const a=(measured?acc.reading:acc)[key];
         const target=measured?targets[j][i][m]:y;
         if(measured){
           const z=1.2815515655446004;
           let half=Math.hypot((high-low)/2,z*inputs.noise);
           if(key==="adjusted"&&forecastCorrelation!==0){
             // Conditional on the observed scan, its error is observation minus latent size.
             const r=forecastCorrelation**(j+1);
             const initial=state.cov[m][m];
             const cross=initial+loadings[j][m]*state.cov[m+3][m];
             mean+=r*(scan.sizes[m]-state.mean[m]);
             const variance=row.state.cov[m][m]+r*r*initial-2*r*cross+(1-r*r)*inputs.noise**2;
             if(!Number.isFinite(variance)||variance< -1e-9)throw Error("Invalid conditional reading variance");
             half=z*Math.sqrt(Math.max(0,variance));
           }
           low=mean-half;
           high=mean+half;
         }
         const outside=Math.max(0,low-target,target-high);
         const error=Math.abs(mean-target);
         a.error+=error;
         a.inside+=Number(outside===0);
         a.width+=high-low;
         a.intervalScore+=high-low+10*outside;
         return error;
       }
       const historyError=score("updated");
       const delta=historyError-score("baseline");
       // Freeze the straight line at the first follow-up for every target.
       const slope=(scan.sizes[m]-anchor.sizes[m])/(week-anchor.week);
       const trendError=Math.abs(scan.sizes[m]+slope*(row.week-week)-y);
       const gain=trendError-historyError;
       score("adjusted",true);
       const measuredDelta=score("updated",true)-score("baseline",true);
       acc.reading.trendError+=Math.abs(scan.sizes[m]+slope*(row.week-week)-targets[j][i][m]);
       if(delta*measuredDelta<0)acc.reading.reversals++;
       acc.trend.error+=trendError;
       acc.trend.gain+=gain;
       acc.trend[gain>0?"closer":gain<0?"farther":"tied"]++;
       acc[delta<0?"better":delta>0?"worse":"ties"]++;
       const diff=delta-acc.change;
       acc.change+=diff/(i+1);
       acc.m2+=diff*(delta-acc.change);
     }
   }
 }
 for(const h of horizons)for(const a of h.metrics){
   for(const k of ["updated","baseline"])for(const f of ["error","width","intervalScore"]){
     a[k][f]/=count;
     a.reading[k][f]/=count;
   }
   for(const field of ["error","width","intervalScore"])a.reading.adjusted[field]/=count;
   a.reading.adjusted.gain=a.reading.updated.error-a.reading.adjusted.error;
   a.reading.trendError/=count;
   a.trend.error/=count;
   a.trend.gain/=count;
   a.standardError=Math.sqrt(a.m2/(count*(count-1)));
   delete a.m2;
 }
 for(const h of fit.horizons)for(const metric of h.metrics)for(const a of [metric,metric.shifted]){
   for(const key of ["history","manual","fitted"])a[key]/=fit.testing;
   a.standardError=Math.sqrt(a.m2/(fit.testing*(fit.testing-1)));
   delete a.m2;
 }
 for(const h of fit.horizons)for(const {contrast} of h.metrics){
   contrast.standardError=Math.sqrt(contrast.m2/(fit.testing*(fit.testing-1)));
   delete contrast.m2;
 }
 for(const h of adaptation.horizons)for(const a of h.metrics){
   a.history/=adaptation.testing;
   a.frozen/=adaptation.testing;
   for(const r of a.results){
     r.error/=adaptation.testing;
     r.standardError=Math.sqrt(r.m2/(adaptation.testing*(adaptation.testing-1)));
     delete r.m2;
   }
 }
 for(const [j,h] of selection.horizons.entries()){
   h.recoveryData=recoveryCache.get(h);
   h.repeated=repeatRecovery(h,h.recoveryData,selection,j+1,inputs.noiseSeed);
 }
 for(const h of selection.horizons)for(const plan of h.recovery)for(const a of plan.metrics){
   a.error/=selection.testing;
   a.change/=selection.testing;
   a.highChange=selection.missing.high?a.highChange/selection.missing.high:null;
 }
 for(const h of selection.horizons)for(const a of h.metrics){
   for(const key of ["selected","history","frozen"])a[key]/=selection.testing;
   a.standardError=Math.sqrt(a.m2/(selection.testing*(selection.testing-1)));
   a.meanSpan/=selection.testing;
   a.matched.error/=selection.testing;
   a.matched.standardError=Math.sqrt(a.matched.m2/(selection.testing*(selection.testing-1)));
   delete a.matched.m2;
   delete a.m2;
 }
 const result={version:"0.141.0",scope:"Synthetic underlying sizes and noisy later scans. Time in weeks and errors, widths and interval scores in millimetres.",
   inputs,count,updateWeek:week,horizons,fit,adaptation,selection};
 // These histories are outside both the schedule search and its final test.
 result.sequenceValidation=Array.from({length:validation},(_,index)=>{
   const i=boundary+index;
   return {path:i+1,readings:[scans[i].sizes,...shifted.slice(0,-1).map(h=>h[i-training])],
     sizes:model.paths[i].slice(1)};
 });
 result.revisions=revisionStudy(result,update);
 const {stressNoise=6,stressPersistence=0}=inputs;
 const stress=jointCohortData({...inputs,actualNoise:stressNoise,actualPersistence:stressPersistence});
 result.stress={noise:stressNoise,persistence:stressPersistence};
 result.omissions=measurementStudy(result,update,model.paths,stress.model.paths);
 result.visitPlans=visitPlans(inputs.visitResources);
 refreshVisitDecisions(result);
 return result;
}
function jointBatch(seed,batch,block=0){
 if(!Number.isInteger(block)||block<0||block>99)throw RangeError("Choose a batch block from zero through 99");
 if(!Number.isInteger(batch)||batch<1||batch>5)throw RangeError("Choose batch 1 through 5");
 const index=5*block+batch-1;
 return {batch,...(block?{block}:{}),seed:(seed+Math.imul(index,0x9e3779b9))>>>0,noiseSeed:(39713+Math.imul(index,0x85ebca6b))>>>0};
}
if(typeof module!=="undefined")module.exports={jointCohort,jointBatch,jointCohortData,teamRecovery,constrainedRecovery,capacityStudy,allocationImpact,pregnancyTrace,visitDecisions,sharedVisits,sequencePlan,slotResources,bookingWindows,availableWindow,repackWeek,moveOne};

// For fixed dates and missingness the covariance recursion is independent of
// observed values. Evaluate the affine forecast on basis vectors once per mask.
function measurementStudy(result,update,paths,stressPaths){
 const visits=result.selection.horizons;
 const records=visits.map(v=>v.recoveryData.evaluation);
 const names=result.horizons[0].metrics.map(a=>a.metric);
 const rows=[];
 const weeks=[result.updateWeek,...visits.map(v=>v.week)];
 const observations=records[0].map(({firstScan},i)=>[...firstScan,...records.flatMap(rs=>rs[i].reading)]);
 // Couple both worlds by reusing growth innovations and standardized scan errors.
 const worlds=[
   ["growthOnly",stressPaths,1],
   ["noiseOnly",paths,result.stress.noise/result.inputs.actualNoise],
   ["stress",stressPaths,result.stress.noise/result.inputs.actualNoise]
 ].map(([name,history,scale])=>({name,history,readings:observations.map((values,i)=>{
   const index=records[0][i].path-1;
   return values.map((value,k)=>{
     const j=Math.floor(k/3),m=k%3;
     return history[index][j][m]+(value-paths[index][j][m])*scale;
   });
 })}));
 const summary=()=>({error:0,gain:0,better:0,worse:0,tied:0});
 function observeGain(c,name,value,i){
   const delta=value-c.selectionGains[name];
   c.selectionGains[name]+=delta/(i+1);
   c.selectionStandardErrors[name]+=delta*(value-c.selectionGains[name]);
 }
 for(let t=0;t<visits.length;t++){
   const issued=weeks[t],length=3*(t+1);
   function basis(mask){
     function predict(axis){
       const scans=[result.inputs.anchor];
       for(let j=0;j<=t;j++)scans.push({week:weeks[j],sizes:names.map((_,m)=>
         j===t&&!(mask&(1<<m))?null:Number(axis===3*j+m)*256)});
       return update({...result.inputs,scans,partial:true,now:issued}).future.flatMap(h=>h.updated.map(p=>p.mean));
     }
     const base=predict(-1);
     const weights=Array.from({length},(_,i)=>predict(i).map((v,k)=>(v-base[k])/256));
     return (values,k)=>weights.reduce((v,w,i)=>v+w[k]*values[i],base[k]);
   }
   const forecasts=Array.from({length:8},(_,mask)=>basis(mask));
   for(let j=t;j<visits.length;j++){
     const metrics=names.map((metric,m)=>{
       const k=3*(j-t)+m;
       const split=Math.floor(observations.length/2),held=observations.length-split;
       const combinations=forecasts.map((_,mask)=>({mask,latent:0,reading:0,
         selectionError:0,selectionStandardErrors:{original:0,growthOnly:0,noiseOnly:0,stress:0},selectionGains:{original:0,growthOnly:0,noiseOnly:0,stress:0},stress:summary(),growthOnly:summary(),noiseOnly:summary(),interaction:0,squares:0,test:{latent:0,reading:0,gain:0,pairedSquares:0,better:0,worse:0,tied:0}}));
       const scores=names.map(omitted=>({omitted,latent:{},reading:{}}));
       for(const key of ["latent","reading"]){
         scores.forEach(s=>s[key]={without:0,with:0,better:0,worse:0,tied:0});
         records[j].forEach((r,i)=>{
           if(r.path!==records[0][i].path)throw Error("Unpaired measurement study");
           const y=r[key][m],x=observations[i],errors=forecasts.map(fn=>Math.abs(fn(x,k)-y));
           const b=errors[7];
           if(key==="latent"){
             const contrasts=errors.map(e=>errors[0]-e);
             for(const {name,history,readings} of worlds){
               const target=history[r.path-1][j+1][m];
               const losses=forecasts.map(fn=>Math.abs(fn(readings[i],k)-target));
               combinations.forEach((c,index)=>{
                 const gain=losses[0]-losses[index],s=c[name];
                 if(i<split){
                   observeGain(c,name,gain,i);
                   return;
                 }
                 s.error+=losses[index]/held;
                 s.gain+=gain/held;
                 s[Math.abs(gain)<1e-10?"tied":gain>0?"better":"worse"]++;
                 contrasts[index]+=name==="stress"?gain:-gain;
               });
             }
             combinations.forEach((c,index)=>{
               if(i<split){
                 observeGain(c,"original",errors[0]-errors[index],i);
                 return;
               }
               const delta=contrasts[index]-c.interaction;
               c.interaction+=delta/(i-split+1);
               c.squares+=delta*(contrasts[index]-c.interaction);
             });
           }
           combinations.forEach((c,index)=>{
             c[key]+=errors[index]/observations.length;
             if(i<split){
               if(key==="latent")c.selectionError+=errors[index]/split;
               return;
             }
             const test=c.test;
             test[key]+=errors[index]/held;
             if(key==="latent"){
               const gain=errors[0]-errors[index];
               const delta=gain-test.gain;
               test.gain+=delta/(i-split+1);
               test.pairedSquares+=delta*(gain-test.gain);
               test[Math.abs(gain)<1e-10?"tied":gain>0?"better":"worse"]++;
             }
           });
           scores.forEach((s,d)=>{
             const a=errors[7^(1<<d)],score=s[key];
             score.without+=a/observations.length;
             score.with+=b/observations.length;
             score[Math.abs(a-b)<1e-10?"tied":a>b?"better":"worse"]++;
           });
         });
       }
       for(const c of combinations){
         const {test}=c;
         for(const [name,sum] of Object.entries(c.selectionStandardErrors)){
           c.selectionStandardErrors[name]=Math.sqrt(Math.max(0,sum)/(split*(split-1)));
         }
         c.interactionStandardError=Math.sqrt(Math.max(0,c.squares)/(held*(held-1)));
         delete c.squares;
         test.standardError=Math.sqrt(Math.max(0,test.pairedSquares)/(held*(held-1)));
         delete test.pairedSquares;
       }
       return {metric,scores,combinations};
     });
     rows.push({issued,week:visits[j].week,count:observations.length,metrics});
   }
 }
 return rows;
}
function visitPlans(resources=[1,1,1,0,2]){
 if(!Array.isArray(resources)||resources.length!==5||![...resources].every((v,i)=>Number.isInteger(v)&&v>=0&&v<=(i===4?40:10)))
   throw RangeError("Expected three costs, setup and budget in whole resource units");
 return Array.from({length:8},(_,mask)=>{
   const cost=resources.slice(0,3).reduce((sum,v,i)=>sum+((mask&(1<<i))?v:0),mask?resources[3]:0);
   return {mask,cost,affordable:cost<=resources[4]};
 });
}
function visitFloor(c,multiplier,extra){
 return Math.min(...Object.entries(c.selectionGains).map(([name,mean])=>
   mean-(multiplier+(name==="stress"?extra:0))*c.selectionStandardErrors[name]));
}
// Greedy additions across visits. Plan from model uncertainty before reading any outcomes.
const slotFields=[
 ["operators","On-duty operators",0,375,2],
 ["scanners","Working scanners",0,375,2],
 ["days","Open days per week",0,7,5],
 ["hours","Open hours per day",0,24,8],
 ["minutes","Base appointment minutes including turnover",1,1440,30],
 ["extraMinutes","Minutes per additional measurement",0,1440,0],
 ["shiftMinutes","Shift minutes including break",1,1440,1440],
 ["stagger","Even-numbered pair start delay in minutes",0,1440,0],
 ["breakMinutes","Midshift break in minutes",0,1440,0],
 ["oddSkills","Odd pair capabilities",0,7,7],
 ["evenSkills","Even pair capabilities",0,7,7]
];
// Each operator stays with one scanner. Times are minutes from daily opening.
function bookingWindows({pairs,days,hours,shiftMinutes=1440,stagger=0,breakMinutes=0}){
 const windows=[];
 for(let day=1;day<=days;day++)for(let pair=1;pair<=pairs;pair++){
   const start=pair%2?0:stagger,end=Math.min(hours*60,start+shiftMinutes);
   if(end-start<=breakMinutes)continue;
   if(!breakMinutes)windows.push({day,pair,start,end});
   else{
     const pause=start+Math.floor((end-start-breakMinutes)/2);
     if(pause>start)windows.push({day,pair,start,end:pause});
     if(pause+breakMinutes<end)windows.push({day,pair,start:pause+breakMinutes,end});
   }
 }
 return windows;
}
const profileFields=[["operatorSkills","Operator codes"],["scannerSkills","Scanner codes"]];
const orderFields=[["operatorOrder","Operator order"],["scannerOrder","Scanner order"]];
function roster(count,priority){
 const active=new Set(priority.filter(id=>id<=count));
 for(let i=1;i<=count;i++)active.add(i);
 return [...active];
}
function supports(pair,mask,{oddSkills=7,evenSkills=7,operatorSkills,scannerSkills,operatorOrder,scannerOrder}={}){
 const operator=operatorOrder?.[pair-1]??pair,scanner=scannerOrder?.[pair-1]??pair;
 const allowed=(pair%2?oddSkills:evenSkills)&(operatorSkills?.[operator-1]??7)&(scannerSkills?.[scanner-1]??7);
 return (allowed&mask)===mask;
}
function availableWindow(windows,duration,tight=false,mask=0,resources){
 let best=null;
 for(const w of windows){
   if(w.start+duration>w.end||!supports(w.pair,mask,resources))continue;
   if(tight&&best){
     const difference=(w.end-w.start)-(best.end-best.start);
     if(difference<0)best=w;
     if(difference!==0)continue;
   }
   if(!best||w.day<best.day||w.day===best.day&&(w.start<best.start||w.start===best.start&&w.pair<best.pair))best=w;
 }
 return best;
}
// Work on fresh windows. A failed attempt must leave the accepted roster intact.
// Only the last booking before a free tail can move. Keep other starts fixed.
function moveOne(windows,accepted,request,resources){
 const duration=request.end-request.start;
 for(const [i,b] of accepted.entries()){
   const source=windows.find(w=>w.day===b.day&&w.pair===b.pair&&w.start===b.end&&w.end-b.start>=duration);
   if(!source||!supports(b.pair,request.mask??0,resources))continue;
   const length=b.end-b.start;
   const dest=availableWindow(windows.filter(w=>w!==source),length,true,b.mask,resources);
   if(!dest)continue;
   const {day,pair,start}=dest;
   const bookings=accepted.slice();
   bookings[i]={...b,day,pair,start,end:start+length};
   bookings.push({...request,day:b.day,pair:b.pair,start:b.start,end:b.start+duration});
   return {bookings,windows:windows.map(w=>({...w,start:w===source?b.start+duration:w===dest?start+length:w.start})),
     moves:[{path:b.path,from:[b.day,b.pair,b.start],to:[day,pair,start]}]};
 }
 return null;
}
// Equal-duration jobs can exchange slots without changing any free interval.
function retainStarts(accepted,trial,resources){
 if(!trial)return null;
 const groups=new Map();
 const group=b=>{
   if(!groups.has(b.mask))groups.set(b.mask,Array.from({length:resources.pairs},(_,i)=>Number(supports(i+1,b.mask,resources))).join(""));
   return (b.end-b.start)+"/"+groups.get(b.mask);
 };
 const key=b=>[b.day,b.pair,b.start,group(b)].join("/");
 const remaining=new Map(trial.bookings.map(b=>[key(b),b]));
 const bookings=[],moves=[];
 accepted.forEach((b,i)=>{
   if(remaining.delete(key(b)))bookings[i]={...b};
 });
 const pools=new Map();
 for(const slot of remaining.values()){
   const duration=group(slot);
   if(!pools.has(duration))pools.set(duration,[]);
   pools.get(duration).push(slot);
 }
 trial.bookings.forEach((b,i)=>{
   if(bookings[i])return;
   const {day,pair,start,end}=pools.get(group(b)).pop();
   bookings[i]={...b,day,pair,start,end};
   if(i<accepted.length){
     const previous=accepted[i];
     moves.push({path:b.path,from:[previous.day,previous.pair,previous.start],to:[day,pair,start]});
   }
 });
 return {windows:trial.windows,bookings,moves};
}
function repackWeek(resources,accepted,request){
 const jobs=[...accepted,request].map((b,i)=>({i,duration:b.end-b.start,b}));
 jobs.sort((a,b)=>b.duration-a.duration||a.i-b.i);
 const windows=bookingWindows(resources),bookings=[],moves=[];
 for(const {i,duration,b} of jobs){
   const w=availableWindow(windows,duration,true,b.mask,resources);
   if(!w)return null;
   const {day,pair,start}=w;
   w.start+=duration;
   bookings[i]={...b,day,pair,start,end:w.start};
   if(i<accepted.length&&(day!==b.day||pair!==b.pair||start!==b.start))
     moves.push({path:b.path,from:[b.day,b.pair,b.start],to:[day,pair,start]});
 }
 return {windows,bookings,moves};
}
function slotResources(config,lastWeek){
 if(config===undefined)return ceiling=>({slots:ceiling,limiting:["Manual limit"]});
 const plain=v=>v&&typeof v==="object"&&Object.getPrototypeOf(v)===Object.prototype;
 const valid=(row,partial)=>plain(row)&&Object.keys(row).every(k=>[...slotFields,...profileFields,...orderFields].some(([key])=>key===k))&&
   orderFields.every(([k])=>!Object.hasOwn(row,k)||Array.isArray(row[k])&&row[k].length<=375&&
     new Set(row[k]).size===row[k].length&&Array.from(row[k]).every(v=>Number.isInteger(v)&&v>=1&&v<=375))&&
   profileFields.every(([k])=>!Object.hasOwn(row,k)||Array.isArray(row[k])&&row[k].length<=375&&
     Array.from(row[k]).every(v=>Number.isInteger(v)&&v>=0&&v<=7))&&
   slotFields.every(([key,,min,max],i)=>(partial||i>=5)&&!Object.hasOwn(row,key)||
     Number.isInteger(row[key])&&row[key]>=min&&row[key]<=max);
 if(!plain(config)||Object.keys(config).some(k=>!["usual","weeks"].includes(k))||
    !valid(config.usual,false)||!plain(config.weeks)||
    !Object.entries(config.weeks).every(([k,v])=>/^[1-9][0-9]*$/.test(k)&&Number(k)<=lastWeek&&valid(v,true)))
   throw RangeError("Invalid hospital operating resources");
 return (ceiling,week)=>{
   const values={...config.usual,...config.weeks[week]};
   const {operators,scanners,days,hours,minutes}=values;
   if(values.operatorOrder)values.operatorOrder=roster(operators,values.operatorOrder);
   if(values.scannerOrder)values.scannerOrder=roster(scanners,values.scannerOrder);
   const daily=Math.floor(hours*60/minutes);
   const pairs=Math.min(operators,scanners);
   const windows=bookingWindows({...values,pairs});
   const capacity=windows.reduce((s,w)=>s+Math.floor((w.end-w.start)/minutes),0);
   const slots=Math.min(ceiling,capacity);
   const limiting=[];
   if(ceiling===slots)limiting.push("Manual limit");
   if(capacity===slots){
     if(!days||!daily)limiting.push("Opening time");
     if(capacity<days*daily*pairs)limiting.push("Shift or break");
     if(days&&daily||pairs===0){
       if(operators===pairs)limiting.push("Operators");
       if(scanners===pairs)limiting.push("Scanners");
     }
   }
   return {...values,ceiling,pairs,daily,capacity,slots,limiting};
 };
}
// Consume one completed synthetic history at a time. The monitor sees no change label.
function monitorCoverage(initial){
 const windowSize=32,threshold=.68,rank=Math.ceil(.8*(windowSize+1));
 const recent=[];
 let alarm=null,count=0;
 function observe(errors){
   if(errors.length!==initial.length||!Array.from(errors).every(e=>Number.isFinite(e)&&e>=0))
     throw RangeError("Invalid absolute forecast errors");
   const radii=alarm===null?initial:initial.map((_,i)=>recent.map(x=>x.errors[i]).sort((a,b)=>a-b)[rank-1]);
   function score(r){
     let inside=0,width=0,penalty=0;
     errors.forEach((e,i)=>{
       inside+=Number(e<=r[i]);
       width+=2*r[i];
       penalty+=10*Math.max(0,e-r[i]);
     });
     return {inside,width:width/r.length,intervalScore:(width+penalty)/r.length};
   }
   const fixed=score(initial),adaptive=score(radii);
   recent.push({errors:errors.slice(),inside:fixed.inside});
   if(recent.length>windowSize)recent.shift();
   count++;
   const coverage=recent.length===windowSize?recent.reduce((n,r)=>n+r.inside,0)/(windowSize*initial.length):null;
   if(alarm===null&&coverage!==null&&coverage<threshold)alarm=count;
   return {fixed,adaptive,coverage,alarm};
 }
 return {observe,windowSize,threshold,rank};
}
// Delays affect the monitoring copy of each outcome, not the predictor's scheduled scans.
function delayedCoverage(stream,rows,weeks,unchanged){
 const events=[],pending=new Map(),recent=[],history=rows.map(()=>[]);
 const windowSize=128,threshold=.68;
 let alarm=null,missing=0;
 stream.forEach((errors,i)=>errors.forEach((error,k)=>{
   const t=Math.floor(k/3),start=1+Math.floor(i/8);
   const issued=start+weeks[t]-weeks[0],due=start+weeks[t+1]-weeks[0];
   if((i*7+k*3)%5===0){missing++;return;}
   const arrival=due+(i*3+k)%4;
   events.push({issued,arrival,i,k,error});
 }));
 events.sort((a,b)=>a.issued-b.issued||a.i-b.i||a.k-b.k);
 const last=Math.max(...events.map(e=>e.arrival)),timeline=[];
 const totals={fixed:{inside:0,score:0},adaptive:{inside:0,score:0}};
 let cursor=0,count=0,refitted=0;
 for(let week=1;week<=last;week++){
   // Freeze all predictions before receiving any reports from this week.
   while(cursor<events.length&&events[cursor].issued===week){
     const e=events[cursor++],past=history[e.k];
     e.fixed=rows[e.k].originalFit.width/2;
     e.adaptive=e.fixed;
     if(alarm!==null&&past.length===32){
       e.adaptive=past.slice().sort((a,b)=>a-b)[26];
       refitted++;
     }
     if(!pending.has(e.arrival))pending.set(e.arrival,[]);
     pending.get(e.arrival).push(e);
   }
   const received=pending.get(week)??[];
   for(const e of received){
     const past=history[e.k];
     past.push(e.error);
     if(past.length>32)past.shift();
     recent.push(Number(e.error<=e.fixed));
     if(recent.length>windowSize)recent.shift();
     if(e.i<unchanged)continue;
     count++;
     for(const key of ["fixed","adaptive"]){
       totals[key].inside+=Number(e.error<=e[key]);
       totals[key].score+=2*e[key]+10*Math.max(0,e.error-e[key]);
     }
   }
   const coverage=recent.length===windowSize?recent.reduce((a,b)=>a+b,0)/windowSize:null;
   if(alarm===null&&coverage!==null&&coverage<threshold)alarm=week;
   timeline.push({week,received:received.length,coverage,refitted});
 }
 const firstChanged=Math.min(...events.filter(e=>e.i>=unchanged).map(e=>e.arrival));
 return {windowSize,threshold,missing,reported:events.length,firstChanged,alarm,count,totals,timeline};
}
function sequencePlan(result){
 const update=typeof module==="undefined"?jointUpdate:require("./joint_update").jointUpdate;
 const {inputs,visitPlans:plans,selection}=result;
 const {sequenceBudget=6}=inputs;
 if(!Number.isInteger(sequenceBudget)||sequenceBudget<0||sequenceBudget>240)throw RangeError("Invalid sequence budget");
 const weeks=[result.updateWeek,...selection.horizons.map(h=>h.week)];
 const n=weeks.length-1;
 function forecast(masks,axis=-1,noise=inputs.noise){
   const scans=[inputs.anchor,...weeks.map((week,j)=>({week,sizes:[0,1,2].map(m=>
     j<n&&(masks[j]&(1<<m))?(axis===3*j+m?256:0):null)}))];
   const {trace}=update({...inputs,noise,scans,now:weeks[n],partial:true});
   return trace.slice(1).flatMap(row=>row.forecast);
 }
 const width=rows=>rows.reduce((sum,r)=>sum+r.high-r.low,0)/rows.length;
 let masks=Array(n).fill(0),spent=0;
 const empty=forecast(masks);
 let current=width(empty);
 while(true){
   let best=null;
   for(let j=0;j<n;j++)for(const p of plans){
     const old=masks[j];
     if(!p.affordable||old===p.mask||(old&p.mask)!==old)continue;
     const cost=p.cost-plans[old].cost;
     if(spent+cost>sequenceBudget)continue;
     const next=masks.slice();
     next[j]=p.mask;
     const objective=width(forecast(next)),gain=current-objective;
     if(gain<=1e-10)continue;
     const rate=cost===0?Infinity:gain/cost;
     if(!best||rate>best.rate||(rate===best.rate&&gain>best.gain))best={next,cost,objective,gain,rate};
   }
   if(!best)break;
   masks=best.next;
   spent+=best.cost;
   current=best.objective;
 }
 // Recover the joint reading covariance from single-reading conditional means.
 // A Gaussian regression slope times the observed variance is the cross covariance.
 const size=3*(n+1),z=1.2815515655446004;
 const blank=Array(n).fill(0);
 const covariance=Array.from({length:size},()=>new Float64Array(size));
 const records=selection.horizons.map(h=>h.recoveryData.evaluation);
 const split=Math.floor(records[0].length/2);
 // One reusable prediction buffer per visit depth. Only selection paths enter the search.
 const means=Array.from({length:n+1},()=>Array.from({length:size},()=>new Float64Array(split)));
 const readings=[],truth=[];
 for(let t=0;t<n;t++)for(let m=0;m<3;m++){
   readings.push(Float64Array.from({length:split},(_,i)=>t?records[t-1][i].reading[m]:records[0][i].firstScan[m]));
   truth.push(Float64Array.from({length:split},(_,i)=>records[t][i].latent[m]));
 }
 for(let t=0;t<=n;t++){
   const scans=[inputs.anchor,...weeks.slice(0,t+1).map(week=>({week,sizes:[null,null,null]}))];
   const state=update({...inputs,scans,now:weeks[t],partial:true}).state;
   const prior=state.cov;
   for(let m=0;m<3;m++)means[0][3*t+m].fill(state.mean[m]);
   for(let a=0;a<3;a++)for(let b=0;b<3;b++)
     covariance[3*t+a][3*t+b]=prior[a][b]+(a===b?inputs.noise**2:0);
   if(t===n)break;
   for(let a=0;a<3;a++){
     const one=blank.slice(),i=3*t+a;
     one[t]=1<<a;
     const zero=forecast(one),unit=forecast(one,i);
     for(let j=3*(t+1);j<size;j++){
       covariance[i][j]=covariance[j][i]=(unit[j-3].mean-zero[j-3].mean)*covariance[i][i]/256;
     }
   }
 }
 let evaluated=0,winner=null,accurate=null;
 const prefix=[];
 // Store the narrowest feasible continuation of every completed visit history.
 const continuations=new Map();
 function enumerate(t,used,sum,cov,loss){
   for(const plan of plans){
     const cost=used+plan.cost;
     if(!plan.affordable||cost>sequenceBudget)continue;
     const next=plan.mask?cov.map(row=>row.slice()):cov;
     const predicted=means[t+1];
     for(let a=3*t;a<size;a++)predicted[a].set(means[t][a]);
     for(let d=0;d<3;d++)if(plan.mask&(1<<d)){
       const i=3*t+d;
       for(let a=i+1;a<size;a++){
         const gain=next[a][i]/next[i][i],dest=predicted[a],source=predicted[i],values=readings[i];
         for(let r=0;r<split;r++)dest[r]+=gain*(values[r]-source[r]);
       }
       for(let a=i+1;a<size;a++)for(let b=a;b<size;b++)
         next[a][b]=next[b][a]=next[a][b]-next[a][i]*next[i][b]/next[i][i];
     }
     let total=sum;
     for(let i=3*(t+1);i<3*(t+2);i++)total+=2*z*Math.sqrt(next[i][i]);
     prefix[t]=plan.mask;
     let absolute=loss;
     for(let m=0;m<3;m++){
       const y=truth[3*t+m],mu=predicted[3*t+m+3];
       for(let r=0;r<split;r++)absolute+=Math.abs(y[r]-mu[r]);
     }
     if(t+1<n)enumerate(t+1,cost,total,next,absolute);
     else{
       evaluated++;
       const value=total/(3*n),error=absolute/(3*n*split);
       for(let end=0;end<n;end++){
         const key=prefix.slice(0,end+1).join(",");
         const previous=continuations.get(key);
         if(!previous||value<previous.width-1e-10||(Math.abs(value-previous.width)<=1e-10&&cost<previous.spent))
           continuations.set(key,{width:value,spent:cost,masks:prefix.slice()});
       }
       if(!accurate||error<accurate.error-1e-10||(Math.abs(error-accurate.error)<=1e-10&&cost<accurate.spent))
         accurate={error,spent:cost,masks:prefix.slice()};
       if(!winner||value<winner.width-1e-10||(Math.abs(value-winner.width)<=1e-10&&cost<winner.spent))
         winner={width:value,spent:cost,masks:prefix.slice()};
     }
   }
 }
 enumerate(0,0,0,covariance,0);
 const replay=width(forecast(winner.masks));
 if(!Number.isFinite(replay)||Math.abs(winner.width-replay)>1e-7||replay>current+1e-7)
   throw Error("Schedule covariance and forecast replay disagree");
 const validation=result.sequenceValidation;
 if(validation.length!==250||validation.some((v,i)=>v.path!==1001+i))
   throw RangeError("Expected separate schedule validation histories");
 function validationErrors(schedule){
   const base=forecast(schedule);
   const weights=Array.from({length:3*n},(_,i)=>forecast(schedule,i).map((p,k)=>(p.mean-base[k].mean)/256));
   return validation.map(({readings,sizes})=>{
     let error=0;
     for(let k=0;k<base.length;k++){
       const j=Math.floor(k/3);
       let mean=base[k].mean;
       for(let t=0;t<=j;t++)for(let d=0;d<3;d++)if(schedule[t]&(1<<d))
         mean+=weights[3*t+d][k]*readings[t][d];
       error+=Math.abs(mean-sizes[j][k%3])/base.length;
     }
     return error;
   });
 }
 const widthErrors=validationErrors(winner.masks),accuracyErrors=validationErrors(accurate.masks);
 const differences=widthErrors.map((v,i)=>v-accuracyErrors[i]);
 const average=values=>values.reduce((a,b)=>a+b,0)/values.length;
 const gain=average(differences);
 const standardError=Math.sqrt(differences.reduce((s,d)=>s+(d-gain)**2,0)/(validation.length*(validation.length-1)));
 if(!Number.isFinite(standardError))throw RangeError("Invalid schedule validation data");
 const gate={count:validation.length,widthError:average(widthErrors),accuracyError:average(accuracyErrors),
   gain,standardError,choice:gain>standardError+1e-10?"accuracy":"optimal"};
 const accuracy=score(accurate.masks,accurate.spent,width(forecast(accurate.masks)));
 if(!Number.isFinite(accurate.error)||Math.abs(accuracy.selectionError-accurate.error)>1e-7)
   throw Error("Schedule selection error and replay disagree");
 const optimal=score(winner.masks,winner.spent,replay);
 const fixed=gate.choice==="accuracy"?accuracy:optimal;
 const planned=fixed.visits.map(v=>v.mask);
 const errors=s=>s.visits.map(v=>average(v.metrics.map(m=>m.error)));
 const baseline=errors(fixed);
 const disruptions=planned.map((mask,onset)=>{
   const missed=planned.slice();
   missed[onset]=0;
   const unspent=plans[mask].cost;
   const spent=fixed.spent-unspent;
   const missedWidth=width(forecast(missed));
   const outage=mask?errors(score(missed,spent,missedWidth)):baseline;
   const noise=errors(score(planned,fixed.spent,fixed.width,onset));
   const both=mask?errors(score(missed,spent,missedWidth,onset)):noise;
   const next=mask?continuations.get(missed.slice(0,onset+1).join(",")):
     {width:missedWidth,masks:missed,spent};
   const recoveredWidth=width(forecast(next.masks));
   if(Math.abs(recoveredWidth-next.width)>1e-7||recoveredWidth>missedWidth+1e-7)
     throw Error("Recovery schedule failed forecast replay");
   const changed=next.masks.some((v,i)=>v!==missed[i]);
   const replanned=changed?errors(score(next.masks,next.spent,recoveredWidth)):outage;
   const replannedNoise=changed?errors(score(next.masks,next.spent,recoveredWidth,onset)):both;
   let left=sequenceBudget;
   const recovery={changed,spent:next.spent,remaining:sequenceBudget-next.spent,
     missedWidth,width:recoveredWidth,gain:average(outage)-average(replanned),
     noiseGain:average(both)-average(replannedNoise),
     visits:next.masks.map((v,i)=>{
       const cost=plans[v].cost;
       left-=cost;
       return {week:weeks[i],mask:v,cost,remaining:left};
     })};
   return {onset:weeks[onset],mask,spent,unspent,remaining:sequenceBudget-spent,recovery,
     visits:baseline.map((base,j)=>({week:weeks[j+1],baseline:base,outage:outage[j],noise:noise[j],both:both[j],replanned:replanned[j],replannedNoise:replannedNoise[j]})),
     average:{baseline:average(baseline),outage:average(outage),noise:average(noise),both:average(both),replanned:average(replanned),replannedNoise:average(replannedNoise)}};
 });
 // null retains the normal visit limit. A closed visit also excludes free readings.
 const {visitCaps=Array(n).fill(null)}=inputs;
 if(!Array.isArray(visitCaps)||visitCaps.length!==n||
    ![...visitCaps].every(c=>c===null||(Number.isInteger(c)&&c>=-1&&c<=40)))
   throw RangeError("Expected one temporary capacity per visit");
 const accepts=(mask,cap)=>cap===null||(cap===-1?mask===0:plans[mask].cost<=cap);
 let active=planned.slice();
 const skipped=planned.map((v,t)=>accepts(v,visitCaps[t])?v:0);
 function adjust(current,t,cap){
   if(!accepts(current[t],cap)){
     let best=null;
     for(const p of plans){
       if(!p.affordable||!accepts(p.mask,cap))continue;
       const candidate=continuations.get([...current.slice(0,t),p.mask].join(","));
       if(!candidate)continue;
       if(!best||candidate.width<best.width-1e-10||
          (Math.abs(candidate.width-best.width)<=1e-10&&candidate.spent<best.spent))best=candidate;
     }
     if(!best)throw Error("Missing feasible continuation");
     return best.masks;
   }
   return current;
 }
 const decisions=[];
 for(let t=0;t<n;t++){
   const cap=visitCaps[t],expected=active[t];
   active=adjust(active,t,cap);
   decisions.push({cap,expected,after:active.slice()});
 }
 function execute(schedule){
   const used=schedule.reduce((a,m)=>a+plans[m].cost,0);
   return score(schedule,used,width(forecast(schedule)));
 }
 const adaptive=execute(active),unchanged=execute(skipped);
 const repeated={decisions,adaptive,unchanged,
   gain:average(errors(unchanged))-average(errors(adaptive))};
 // One slot covers a nonempty combination. Allocate before inspecting test outcomes.
 const {hospitalSlots=250,hospitalBudget=90000,arrivalWeeks=1}=inputs;
 if(!Number.isInteger(arrivalWeeks)||arrivalWeeks<1||arrivalWeeks>26)
   throw RangeError("Expected one to 26 arrival weeks");
 if(!Number.isInteger(hospitalBudget)||hospitalBudget<0||hospitalBudget>90000)
   throw RangeError("Invalid shared hospital budget");
 const population=records[0].length-split;
 if(!Number.isInteger(hospitalSlots)||hospitalSlots<0||hospitalSlots>population)
   throw RangeError("Invalid hospital slot count");
 const predictors=new Map();
 // The coprime stride distributes the 375 paths across the arrival window.
 // Only the hospital clock shifts. Growth and visit limits use gestational weeks.
 const calendar=new Map();
 const dates=Array.from({length:population},(_,i)=>{
   const first=1+Math.floor(((i*137)%population)*arrivalWeeks/population);
   return weeks.slice(0,n).map((week,t)=>{
     const date=first+week-weeks[0];
     if(!calendar.has(date))calendar.set(date,[]);
     calendar.get(date).push({i,t});
     return date;
   });
 });
 const timeline=[...calendar].sort(([a],[b])=>a-b);
 const {weeklySlots={}}=inputs;
 const lastPossible=26+weeks[n-1]-weeks[0];
 const resourcesForWeek=slotResources(inputs.operatingResources,lastPossible);
 if(!weeklySlots||typeof weeklySlots!=="object"||Array.isArray(weeklySlots)||
    Object.getPrototypeOf(weeklySlots)!==Object.prototype||
    !Object.entries(weeklySlots).every(([key,value])=>/^[1-9][0-9]*$/.test(key)&&Number(key)<=lastPossible&&
      Number.isInteger(value)&&value>=0&&value<=population))
   throw RangeError("Invalid weekly hospital slots");
 function simulateHospital(rotate,tight=false,repack=false,priorityDepth=0){
   const cases=Array.from({length:population},(_,i)=>({path:records[0][split+i].path,
     calendarWeeks:dates[i],masks:planned,denied:0,requests:[],spent:0,denials:[]}));
   const rounds=[];
   const completed=Array(population).fill(0);
   let cursor=0,balance=hospitalBudget;
   for(const [calendarWeek,due] of timeline){
     const ceiling=Object.hasOwn(weeklySlots,calendarWeek)?weeklySlots[calendarWeek]:hospitalSlots;
     const resources=resourcesForWeek(ceiling,calendarWeek),slots=resources.slots;
     let windows=resources.minutes?bookingWindows(resources):null;
     let bookings=[];
     const revisions=[],failedMasks=new Set();
     let durationDenied=0;
     const requests=[],demand=new Map();
     for(const {i,t} of due){
       const c=cases[i];
       c.masks=adjust(c.masks,t,visitCaps[t]);
       c.requests.push(c.masks[t]);
       if(!demand.has(t))demand.set(t,{gestationalWeek:weeks[t],due:0,requested:0,served:0});
       const group=demand.get(t);
       group.due++;
       if(c.masks[t]){
         requests.push(i);
         group.requested++;
       }
     }
     if(rotate)requests.sort((a,b)=>cases[b].denied-cases[a].denied||
       (a-cursor+population)%population-(b-cursor+population)%population);
     // Stable tie order retains the chosen queue within each group.
     if(priorityDepth)requests.sort((a,b)=>Math.min(priorityDepth,completed[a])-Math.min(priorityDepth,completed[b]));
     const opening=balance;
     let served=0,slotDenied=0,budgetDenied=0,bothDenied=0;
     for(const i of requests){
       const c=cases[i],t=c.requests.length-1,price=plans[c.masks[t]].cost;
       const mask=c.masks[t];
       const duration=windows?resources.minutes+(resources.extraMinutes??0)*([1,2,4].filter(bit=>mask&bit).length-1):0;
       const window=windows&&served<slots?availableWindow(windows,duration,tight,mask,resources):null;
       let noFit=Boolean(windows&&served<slots&&!window);
       const short=price>balance;
       if(repack&&noFit&&!short&&!failedMasks.has(mask)){
         const request={path:c.path,week:weeks[t],mask,start:0,end:duration};
         let trial=repack==="single"?moveOne(windows,bookings,request,resources):repackWeek(resources,bookings,request);
         if(repack==="retain")trial=retainStarts(bookings,trial,resources);
         if(trial){
           windows=trial.windows;
           bookings=trial.bookings;
           revisions.push({admitted:c.path,moves:trial.moves});
           noFit=false;
         }else failedMasks.add(mask);
       }
       const full=served>=slots||noFit;
       if(noFit)durationDenied++;
       if(!full&&!short){
         if(window){
           const {day,pair,start}=window;
           window.start+=duration;
           bookings.push({path:c.path,week:weeks[t],mask,day,pair,start,end:window.start});
         }
         failedMasks.clear();
         balance-=price;
         served++;
         completed[i]++;
         demand.get(t).served++;
         cursor=(i+1)%population;
         continue;
       }
       if(full&&short)bothDenied++;
       else if(full)slotDenied++;
       else budgetDenied++;
       c.denials.push({calendarWeek,week:weeks[t],slots:full,budget:short});
       c.denied++;
       c.masks=adjust(c.masks,t,-1);
     }
     let spent=0;
     for(const {i,t} of due){
       const c=cases[i],cost=plans[c.masks[t]].cost;
       c.spent+=cost;
       spent+=cost;
     }
     if(opening-balance!==spent||balance<0)throw Error("Hospital spending mismatch");
     const groups=[...demand.values()].sort((a,b)=>a.gestationalWeek-b.gestationalWeek);
     const shortMinutes=windows?windows.reduce((sum,w)=>{
       const left=w.end-w.start;
       return sum+(left<resources.minutes?left:0);
     },0):null;
     rounds.push({calendarWeek,slots,resources,bookings,revisions,durationDenied,shortMinutes,unused:slots-served,week:groups.length===1?groups[0].gestationalWeek:null,groups,
       requested:requests.length,served,denied:requests.length-served,
       slotDenied,budgetDenied,bothDenied,opening,spent,remaining:balance});
   }
   // Score each path against its own simulated sizes using only performed readings.
   cases.forEach((c,index)=>{
     const key=c.masks.join(",");
     if(!predictors.has(key)){
       const base=forecast(c.masks);
       const weights=Array.from({length:3*n},(_,i)=>forecast(c.masks,i).map((p,k)=>(p.mean-base[k].mean)/256));
       predictors.set(key,{base,weights});
     }
     const {base,weights}=predictors.get(key),i=split+index;
     c.errors=Array.from({length:n},(_,j)=>{
       let error=0;
       for(let m=0;m<3;m++){
         const k=3*j+m;
         let mean=base[k].mean;
         for(let t=0;t<=j;t++){
           const values=t?records[t-1][i].reading:records[0][i].firstScan;
           for(let d=0;d<3;d++)if(c.masks[t]&(1<<d))mean+=weights[3*t+d][k]*values[d];
         }
         error+=Math.abs(records[j][i].latent[m]-mean)/3;
       }
       return error;
     });
   });
   return {rounds,cases,remaining:balance,spent:hospitalBudget-balance,meanError:average(cases.map(c=>average(c.errors))),
     missedRepeatedly:cases.filter(c=>c.denied>=2).length,
     unserved:cases.filter(c=>c.denied>0&&!c.masks.some(Boolean)).length};
 }
 const hospital={hospitalSlots,hospitalBudget,arrivalWeeks,population,rotation:simulateHospital(true),fixed:simulateHospital(false)};
 if(inputs.operatingResources)hospital.tightest={rotation:simulateHospital(true,true),fixed:simulateHospital(false,true)};
 if(inputs.operatingResources)hospital.single={rotation:simulateHospital(true,true,"single"),fixed:simulateHospital(false,true,"single")};
 if(inputs.operatingResources)hospital.repacked={rotation:simulateHospital(true,true,true),fixed:simulateHospital(false,true,true)};
 if(hospital.single){
   hospital.retained={rotation:simulateHospital(true,true,"retain"),fixed:simulateHospital(false,true,"retain")};
   hospital.firstAccess={rotation:simulateHospital(true,true,"retain",1),fixed:simulateHospital(false,true,"retain",1)};
   hospital.followUp={rotation:simulateHospital(true,true,"retain",2),fixed:simulateHospital(false,true,"retain",2)};
   hospital.coveragePlan={};
   hospital.additions={};
   const histories=hospital.measurementHistories={};
   const widthCache=new Map();
   function ranges(schedule){
     const key=schedule.join(",");
     if(!widthCache.has(key)){
       const rows=predictors.get(key)?.base??forecast(schedule);
       widthCache.set(key,rows.map(p=>p.high-p.low));
     }
     return widthCache.get(key);
   }
   function describe(schedule){
     const key=schedule.join(",");
     if(histories[key])return histories[key];
     const widths=ranges(schedule),omissions=[];
     schedule.forEach((mask,t)=>{
       for(let m=0;m<3;m++)if(mask&(1<<m)){
         const reduced=schedule.slice();
         reduced[t]^=1<<m;
         const without=ranges(reduced);
         const increase=without.map((v,i)=>v-widths[i]);
         omissions.push({week:weeks[t],measurement:["Head","Abdomen","Femur"][m],
           increase,meanLater:average(increase.slice(3*t))});
       }
     });
     return histories[key]={weeks:weeks.slice(1),widths,omissions};
   }
   for(const order of ["rotation","fixed"]){
     const before=hospital.firstAccess[order],after=hospital.followUp[order];
     // Freeze the complete first-access calendar. Only use adjacent idle minutes.
     const options=[],byPath=new Map(before.cases.map(c=>[c.path,c]));
     for(const round of before.rounds){
       const windows=bookingWindows(round.resources);
       const nextStart=new Map();
       for(const b of round.bookings.slice().sort((a,b)=>b.start-a.start)){
         const slot=b.day+"/"+b.pair;
         const stop=Math.min(nextStart.get(slot)??Infinity,windows.find(w=>w.day===b.day&&w.pair===b.pair&&w.start<=b.start&&w.end>=b.end).end);
         nextStart.set(slot,b.start);
         const end=b.end+(round.resources.extraMinutes??0);
         if(end>stop)continue;
         const c=byPath.get(b.path),t=c.calendarWeeks.indexOf(round.calendarWeek);
         for(const bit of [1,2,4]){
           const mask=b.mask|bit,price=plans[mask].cost-plans[b.mask].cost;
           if(mask===b.mask||!plans[mask].affordable||!accepts(mask,visitCaps[t])||
             c.spent+price>sequenceBudget||price>before.remaining||!supports(b.pair,mask,round.resources))continue;
           const next=c.masks.slice();
           next[t]=mask;
           const prior=ranges(c.masks),updated=ranges(next);
           const gain=average(prior)-average(updated);
           if(gain<=1e-9||updated.some((v,j)=>v>prior[j]+1e-9))continue;
           options.push({path:b.path,calendarWeek:round.calendarWeek,week:b.week,day:b.day,pair:b.pair,
             start:b.start,end,originalMask:b.mask,mask,price,gain});
         }
       }
     }
     options.sort((a,b)=>(b.price?b.gain/b.price:Infinity)-(a.price?a.gain/a.price:Infinity)||
       b.gain-a.gain||a.path-b.path||a.calendarWeek-b.calendarWeek||a.mask-b.mask);
     const used=new Set(),chosen=[];
     let remaining=before.remaining;
     for(const o of options){
       if(used.has(o.path)||o.price>remaining)continue;
       used.add(o.path);
       remaining-=o.price;
       chosen.push(o);
     }
     hospital.additions[order]={eligible:options.length,chosen,remaining,
       meanReduction:chosen.reduce((sum,o)=>sum+o.gain,0)/population};
     const gained=[],lost=[],firstLost=[],firstGained=[],thirdLost=[],thirdGained=[];
     after.cases.forEach((c,i)=>{
       const a=before.cases[i].masks.filter(Boolean).length,b=c.masks.filter(Boolean).length;
       if(!a&&b)firstGained.push(c.path);
       if(a&&!b)firstLost.push(c.path);
       if(a<2&&b>=2)gained.push(c.path);
       if(a>=2&&b<2)lost.push(c.path);
       if(a<3&&b>=3)thirdGained.push(c.path);
       if(a>=3&&b<3)thirdLost.push(c.path);
     });
     after.coverageChanges={firstGained,firstLost,gained,lost,thirdGained,thirdLost};
     // Offline comparison only. Never rank schedules by realized forecast errors.
     const delayed=[];
     const visitWeeks=c=>c.calendarWeeks.filter((week,t)=>c.masks[t]).slice(0,2);
     before.cases.forEach((c,i)=>{
       const candidate=after.cases[i];
       if(candidate.path!==c.path)throw Error("Mismatched schedule paths");
       const next=visitWeeks(candidate);
       visitWeeks(c).forEach((week,t)=>{
         if(next[t]>week)delayed.push({path:c.path,visit:t+1,week,later:next[t]});
       });
     });
     const reasons=[];
     if(firstLost.length)reasons.push("First visit lost");
     if(lost.length)reasons.push("Second visit lost");
     if(delayed.length)reasons.push("Visit delayed");
     if(!firstGained.length&&!gained.length)reasons.push("No coverage gain");
     const wider=[],narrower=[];
     after.cases.forEach((c,i)=>{
       const prior=describe(before.cases[i].masks),next=describe(c.masks);
       if(next.widths.some((v,j)=>v-prior.widths[j]>1e-9))wider.push(c.path);
       if(next.widths.some((v,j)=>prior.widths[j]-v>1e-9))narrower.push(c.path);
     });
     hospital.coveragePlan[order]={selected:reasons.length?"firstAccess":"followUp",reasons,delayed,wider,narrower};
   }
   hospital.accessChanges={};
   for(const key of ["rotation","fixed"]){
     const gained=[],lost=[],changed=[];
     const other=hospital.repacked[key].cases;
     hospital.single[key].cases.forEach(({masks,path},i)=>{
       const baseline=other[i].masks;
       if(masks.some((mask,t)=>mask!==baseline[t]))changed.push(path);
       if(masks.some(Boolean)&&!baseline.some(Boolean))gained.push(path);
       if(!masks.some(Boolean)&&baseline.some(Boolean))lost.push(path);
     });
     hospital.accessChanges[key]={gained,lost,changed};
   }
 }
 // Fixed greedy plan. The first scan stays unchanged when subsequent noise shifts.
 // Stress replay: arrival times gate measurements, never the reference outcomes.
 function inputReplay(start,ratio,temporary=false){
   const duration=inputs.interruptionWeeks===undefined?8:inputs.interruptionWeeks;
   if(![2,4,8].includes(duration))throw RangeError("Expected 2, 4 or 8 interruption weeks");
   const onset=11,recovery=onset+duration;
   const delayLimit=temporary&&inputs.reportDelayWeeks!==undefined?inputs.reportDelayWeeks:3;
   const linked=!temporary||inputs.monitorDelayWeeks===undefined;
   const monitorLimit=linked?delayLimit:inputs.monitorDelayWeeks;
   if(!Number.isInteger(monitorLimit)||monitorLimit<0||monitorLimit>3)throw RangeError("Expected 0 to 3 weeks of monitoring delay");
   if(!Number.isInteger(delayLimit)||delayLimit<0||delayLimit>3)throw RangeError("Expected 0 to 3 weeks of reporting delay");
   // Noise follows specimen collection time, even if a report arrives after recovery.
   function readingAt(i,t,d){
     const row=records[Math.max(0,t-1)][start+i];
     const value=t?row.reading[d]:row.firstScan[d];
     const week=1+Math.floor(i/8)+weeks[t]-weeks[0];
     if(temporary?(week<onset||week>=recovery):!t)return value;
     const size=t?row.latent[d]:row.firstSize[d];
     return size+ratio*(value-size);
   }
   const modes=["timely","discard","delayed"];
   const totals=Object.fromEntries(modes.map(key=>[key,{absolute:0,width:0,inside:0}]));
   const paths=[];
   let missing=0,late=0,reused=0,scheduled=0;
   for(let i=start;i<records[0].length;i++){
     const path=records[0][i].path;
     const arrivals=[],forecasts=[];
     for(let t=0;t<n;t++)for(let d=0;d<3;d++)if(masks[t]&(1<<d)){
       const j=i-start,k=t*3+d;
       const delay=(7*j+3*k)%5===0?null:Math.min(delayLimit,(3*j+k)%4);
       scheduled++;
       if(delay===null)missing++;
       else if(delay>0){
         late++;
         if(weeks[t]+delay<=weeks[n-1])reused++;
       }
       arrivals.push({t,d,available:delay===null?null:weeks[t]+delay,
         reported:delay===null?null:weeks[t]+Math.min(monitorLimit,(3*j+k)%4)});
     }
     paths.push({path,arrivals,forecasts});
   }
   const {expediteSlots=0,expediteRule="gain",expediteBudget:budget=18800,expediteCosts:costs=[1,1,1]}=inputs;
   if(!Number.isInteger(expediteSlots)||expediteSlots<0||expediteSlots>188||!["gain","queue","value"].includes(expediteRule)
      ||!Number.isInteger(budget)||budget<0||budget>18800||!Array.isArray(costs)||costs.length!==3
      ||[...costs].some(x=>!Number.isInteger(x)||x<1||x>100))
     throw RangeError("Invalid expedited reporting settings");
   const expedited={slots:expediteSlots,rule:expediteRule,budget,costs:costs.slice(),spent:0,weekly:[],eligible:0,chosen:[]};
   if(temporary){
     const queues=new Map(),cache=new Map();
     paths.forEach(({path,arrivals},index)=>{
       for(const reading of arrivals){
         const {t,d,available}=reading;
         if(available===null||available<=weeks[t])continue;
         const week=1+Math.floor(index/8)+weeks[t]-weeks[0];
         if(!queues.has(week))queues.set(week,[]);
         queues.get(week).push({path,reading,arrivals});
         expedited.eligible++;
       }
     });
     function span(used,t){
       const key=t+":"+used.join(",");
       if(!cache.has(key))cache.set(key,width(forecast(used).slice(3*t,3*t+3)));
       return cache.get(key);
     }
     for(const [week,queue] of [...queues].sort(([a],[b])=>a-b)){
       const ledger={week,eligible:queue.length,spent:0,remaining:budget};
       expedited.weekly.push(ledger);
       for(let slot=0;slot<expediteSlots&&queue.length;slot++){
         let best=-1,gain=-Infinity,priority=-Infinity;
         for(const [index,{reading:{t,d},arrivals}] of queue.entries()){
           if(costs[d]>ledger.remaining)continue;
           const used=Array(n).fill(0);
           for(const a of arrivals)if(a.t<=t&&a.available!==null&&a.available<=weeks[t])used[a.t]|=1<<a.d;
           const old=span(used,t);
           used[t]|=1<<d;
           const reduction=old-span(used,t);
           const score=expediteRule==="value"?reduction/costs[d]:reduction;
           if(score>priority+1e-10){best=index;gain=reduction;priority=score;}
           if(expediteRule==="queue")break;
         }
         if(best<0||(expediteRule!=="queue"&&gain<=1e-10))break;
         const {path,reading}=queue.splice(best,1)[0];
         const {t,d,available}=reading;
         const price=costs[d];
         ledger.remaining-=price;
         ledger.spent+=price;
         expedited.spent+=price;
         expedited.chosen.push({week,path,t,d,available,gain,price});
         reading.available=weeks[t];
       }
     }
   }
   for(const [index,{arrivals,forecasts}] of paths.entries()){
     const i=start+index;
     for(let j=0;j<n;j++)for(const mode of modes){
       const used=Array(n).fill(0);
       for(const {t,d,available} of arrivals){
         if(t>j)continue;
         if(mode==="timely"||available!==null&&available<=(mode==="discard"?weeks[t]:weeks[j]))used[t]|=1<<d;
       }
       const key=used.join(",");
       if(!predictors.has(key)){
         const base=forecast(used);
         const weights=Array.from({length:3*n},(_,axis)=>used[Math.floor(axis/3)]&(1<<(axis%3))?
           forecast(used,axis).map((p,k)=>(p.mean-base[k].mean)/256):null);
         predictors.set(key,{base,weights});
       }
       const {base,weights}=predictors.get(key),means=[],widths=[];
       for(let m=0;m<3;m++){
         const k=j*3+m;
         let mean=base[k].mean;
         for(let t=0;t<=j;t++)for(let d=0;d<3;d++)if(used[t]&(1<<d)){
           const value=readingAt(i-start,t,d);
           mean+=weights[3*t+d][k]*value;
         }
         const target=records[j][i],size=target.latent[m],reading=readingAt(i-start,j+1,m);
         const span=base[k].high-base[k].low;
         totals[mode].absolute+=Math.abs(mean-size);
         totals[mode].width+=span;
         totals[mode].inside+=Number(Math.abs(mean-reading)<=span/2);
         means.push(mean);
         widths.push(span);
       }
       if(mode==="delayed")forecasts.push({issued:weeks[j],target:weeks[j+1],used:used.slice(0,j+1),means,widths});
     }
   }
   // Only returned scheduled readings can enter feedback. First scans lack an earlier forecast.
   const reports=[],issues=[];
   function residual(i,t,d){
     return Math.abs(readingAt(i,t+1,d)-paths[i].forecasts[t].means[d]);
   }
   paths.forEach(({arrivals,forecasts},i)=>{
     const offset=1+Math.floor(i/8)-weeks[0];
     forecasts.forEach((f,t)=>issues.push({week:offset+f.issued,i,t,f}));
     for(const {t,d,reported} of arrivals)if(t>0&&reported!==null)
       reports.push({week:offset+reported,i,t:t-1,d});
   });
   issues.sort((a,b)=>a.week-b.week);
   reports.sort((a,b)=>a.week-b.week||a.i-b.i||a.t-b.t||a.d-b.d);
   const recent=[],samples=[[],[],[]],timeline=[];
   const grid=[...new Set([inputs.noise,1,3,5,7,10])],losses=[],models=new Map();
   const learned={grid,absolute:0,width:0,score:0,inside:0,changed:0};
   const guarded={absolute:0,width:0,score:0,inside:0,changed:0};
   let incumbent=0;
   function predict(i,t,f,noise){
     if(noise===inputs.noise)return {means:f.means,widths:f.widths};
     const mask=Array.from({length:n},(_,j)=>f.used[j]??0);
     const key=[noise,...mask].join(",");
     if(!models.has(key)){
       const base=forecast(mask,-1,noise);
       const terms=[];
       mask.forEach((code,j)=>{
         for(let d=0;d<3;d++)if(code&(1<<d)){
           const weights=forecast(mask,3*j+d,noise).map((p,k)=>(p.mean-base[k].mean)/256);
           terms.push({j,d,weights});
         }
       });
       models.set(key,{base,terms});
     }
     const {base,terms}=models.get(key);
     const target=base.slice(3*t,3*t+3);
     const means=target.map(p=>p.mean);
     for(const {j,d,weights} of terms){
       const value=readingAt(i,j,d);
       for(let m=0;m<3;m++)means[m]+=weights[3*t+m]*value;
     }
     return {means,widths:target.map(p=>p.high-p.low)};
   }
   let alarm=null,cursor=0,updated=0;
   const scores={fixed:{inside:0,width:0,score:0},adaptive:{inside:0,width:0,score:0}};
   for(let week=1;week<=Math.max(issues.at(-1).week,reports.at(-1)?.week??0);week++){
     const factors=samples.map(pool=>alarm!==null&&pool.length===32?
       Math.max(1,pool.slice().sort((a,b)=>a-b)[26]):1);
     const priorCount=losses.length;
     const sums=grid.map((_,k)=>losses.reduce((v,row)=>v+row[k],0));
     const noise=priorCount<64?inputs.noise:grid[sums.indexOf(Math.min(...sums))];
     // Require improvement in both chronological halves of the same report window.
     const candidate=grid.indexOf(noise),previous=incumbent;
     const gains=[0,0];
     if(priorCount>=64&&candidate!==previous){
       losses.forEach((row,j)=>gains[Number(j>=Math.floor(priorCount/2))]+=row[previous]-row[candidate]);
       if(gains.every(g=>g>0)&&gains[0]+gains[1]>=2)incumbent=candidate;
     }
     const guardedNoise=grid[incumbent];
     // Compare recent predictions against the configured model afresh each week.
     const tail=losses.slice(-48);
     const recentLoss=grid.map((_,k)=>tail.reduce((v,row)=>v+row[k],0));
     const best=recentLoss.indexOf(Math.min(...recentLoss));
     const recentNoise=tail.length===48&&recentLoss[0]-recentLoss[best]>=2?grid[best]:inputs.noise;
     // Permit one change point when two separate fits beat the pooled fit.
     let windowCount=priorCount,windowLoss=sums,splitGain=0;
     for(const count of [24,48,72,96]){
       if(priorCount-count<24)continue;
       const part=losses.slice(-count);
       const right=grid.map((_,k)=>part.reduce((sum,row)=>sum+row[k],0));
       const left=sums.map((v,k)=>v-right[k]);
       const improvement=Math.min(...sums)-Math.min(...left)-Math.min(...right);
       if(improvement>=3&&improvement>splitGain){
         windowCount=count;
         windowLoss=right;
         splitGain=improvement;
       }
     }
     const minimum=Math.min(...windowLoss);
     const windowNoise=priorCount>=48&&windowLoss[0]-minimum>=3?
       grid[windowLoss.indexOf(minimum)]:inputs.noise;
     while(cursor<issues.length&&issues[cursor].week===week){
       const {f,i,t}=issues[cursor++];
       f.learned=predict(i,t,f,noise);
       f.guarded=guardedNoise===noise?f.learned:predict(i,t,f,guardedNoise);
       if(temporary)f.recent=recentNoise===noise?f.learned:predict(i,t,f,recentNoise);
       if(temporary)f.windowed=windowNoise===noise?f.learned:predict(i,t,f,windowNoise);
       if(incumbent!==0)guarded.changed++;
       if(noise!==inputs.noise)learned.changed++;
       f.calendarWeek=week;
       f.adaptiveWidths=f.widths.map((span,d)=>{
         if(factors[d]>1)updated++;
         return span*factors[d];
       });
     }
     let received=0;
     for(const r of reports)if(r.week===week){
       const issued=paths[r.i].forecasts[r.t];
       const actual=readingAt(r.i,r.t+1,r.d);
       losses.push(grid.map(candidate=>{
         const p=predict(r.i,r.t,issued,candidate);
         const sigma=p.widths[r.d]/(2*1.2815515655446004);
         return Math.log(sigma)+.5*((actual-p.means[r.d])/sigma)**2;
       }));
       if(losses.length>128)losses.shift();
       const span=paths[r.i].forecasts[r.t].widths[r.d];
       const standardized=2*residual(r.i,r.t,r.d)/span;
       const pool=samples[r.d];
       pool.push(standardized);
       if(pool.length>32)pool.shift();
       recent.push(Number(standardized<=1));
       if(recent.length>128)recent.shift();
       received++;
     }
     const coverage=recent.length===128?recent.reduce((a,b)=>a+b,0)/128:null;
     if(coverage!==null&&coverage<.68&&alarm===null)alarm=week;
     timeline.push({week,received,coverage,factors,priorCount,noise,previousNoise:grid[previous],gains,guardedNoise,recentNoise,recentGain:recentLoss[0]-recentLoss[best],windowNoise,windowCount,splitGain});
   }
   // Complete simulated outcomes are used only for retrospective scoring.
   for(const {i,t,f} of issues)for(let d=0;d<3;d++){
     const error=residual(i,t,d);
     const obs=records[t][start+i],size=obs.latent[d];
     for(const [stats,p] of [[learned,f.learned],[guarded,f.guarded]]){
       const span=p.widths[d],miss=Math.abs(readingAt(i,t+1,d)-p.means[d]);
       stats.absolute+=Math.abs(size-p.means[d]);
       stats.inside+=Number(miss<=span/2);
       stats.width+=span;
       stats.score+=span+10*Math.max(0,miss-span/2);
     }
     for(const key of ["fixed","adaptive"]){
       const span=(key==="fixed"?f.widths:f.adaptiveWidths)[d];
       scores[key].inside+=Number(error<=span/2);
       scores[key].width+=span;
       scores[key].score+=span+10*Math.max(0,error-span/2);
     }
   }
   if(temporary){
     const phases=["before","during","after"].map(phase=>{
       const subset=issues.filter(({week})=>(week<onset?"before":week<recovery?"during":"after")===phase);
       const estimates={};
       for(const [key,field] of [["fixed",null],["estimated","learned"],["guarded","guarded"],["recent","recent"],["windowed","windowed"]]){
         let absolute=0,inside=0;
         for(const {f,i,t} of subset)for(let d=0;d<3;d++){
           const p=field?f[field]:f;
           absolute+=Math.abs(p.means[d]-records[t][start+i].latent[d]);
           inside+=Number(Math.abs(p.means[d]-readingAt(i,t+1,d))<=p.widths[d]/2);
         }
         estimates[key]={error:absolute/(3*subset.length),coverage:inside/(3*subset.length)};
       }
       return {phase,count:subset.length,...estimates};
     });
     const active=new Set(issues.map(x=>x.week));
     const decisions=timeline.filter(r=>active.has(r.week)).map(({week,noise,guardedNoise,recentNoise,recentGain,priorCount,windowNoise,windowCount,splitGain})=>({week,noise,guardedNoise,recentNoise,recentGain,priorCount,windowNoise,windowCount,splitGain}));
     // Audit after scoring. Collection phase is never supplied to an estimator.
     const lastDecision=decisions.filter(r=>r.week<recovery).at(-1).week;
     const timing={scheduled:0,missing:0,usable:0,tooLate:0,lastDecision};
     paths.forEach(({arrivals},i)=>{
       const offset=1+Math.floor(i/8)-weeks[0];
       for(const {t,reported} of arrivals){
         const collected=offset+weeks[t];
         if(!t||collected<onset||collected>=recovery)continue;
         timing.scheduled++;
         if(reported===null)timing.missing++;
         else if(offset+reported<lastDecision)timing.usable++;
         else timing.tooLate++;
       }
     });
     return {onset,recovery,delayLimit,monitorLimit,linked,timing,phases,decisions,paths,expedited};
   }
   const feedback={alarm,reported:reports.length,updated,timeline,scores,learned,guarded};
   return {scheduled,missing,late,reused,paths,totals,count:paths.length*3*n,feedback};
 }
 function calibrationStudy(){
   const base=forecast(masks),ratio=result.stress.noise/inputs.actualNoise;
   const weights=Array.from({length:3*n},(_,i)=>forecast(masks,i).map((p,k)=>(p.mean-base[k].mean)/256));
   const fitCount=Math.floor(population/2),testCount=population-fitCount;
   const rank=Math.ceil(.8*(fitCount+1));
   const unchanged=64,stream=Array.from({length:testCount},()=>[]);
   const rows=base.map((prediction,k)=>{
     const j=Math.floor(k/3),m=k%3;
     const original=[],shifted=[];
     for(let i=split;i<records[0].length;i++){
       let normal=prediction.mean,stress=prediction.mean;
       for(let t=0;t<=j;t++){
         const r=records[Math.max(0,t-1)][i];
         for(let d=0;d<3;d++)if(masks[t]&(1<<d)){
           const value=t?r.reading[d]:r.firstScan[d],weight=weights[3*t+d][k];
           normal+=weight*value;
           stress+=weight*(t?r.latent[d]+ratio*(value-r.latent[d]):value);
         }
       }
       const target=records[j][i],y=target.reading[m],x=target.latent[m];
       original.push(Math.abs(y-normal));
       shifted.push(Math.abs(x+ratio*(y-x)-stress));
     }
     const radius=errors=>errors.slice(0,fitCount).sort((a,b)=>a-b)[rank-1];
     function evaluate(errors,r){
       const test=errors.slice(fitCount);
       return {width:2*r,inside:test.filter(e=>e<=r).length,
         intervalScore:2*r+10*average(test.map(e=>Math.max(0,e-r)))};
     }
     const r=radius(original),nominal=(prediction.high-prediction.low)/2;
     stream.forEach((v,i)=>v.push((i<unchanged||ratio===1?original:shifted)[fitCount+i]));
     return {week:weeks[j+1],metric:prediction.metric,original:evaluate(original,nominal),
       originalFit:evaluate(original,r),shift:evaluate(shifted,nominal),
       stale:evaluate(shifted,r),refit:evaluate(shifted,radius(shifted))};
   });
   const detector=monitorCoverage(rows.map(r=>r.originalFit.width/2));
   const replay=stream.map(errors=>detector.observe(errors));
   const alarm=replay.at(-1).alarm;
   const summary={};
   for(const key of ["fixed","adaptive"]){
     const tail=replay.slice(unchanged).map(r=>r[key]);
     summary[key]={coverage:average(tail.map(x=>x.inside))/rows.length,width:average(tail.map(x=>x.width)),
       intervalScore:average(tail.map(x=>x.intervalScore))};
   }
   const monitor={delayed:delayedCoverage(stream,rows,weeks,unchanged),unchanged,windowSize:detector.windowSize,threshold:detector.threshold,rank:detector.rank,
     alarm,summary,replay};
   return {temporary:inputReplay(split+fitCount,ratio,true),inputReplay:inputReplay(split+fitCount,ratio),fitCount,testCount,rank,firstFit:records[0][split].path,firstTest:records[0][split+fitCount].path,rows,monitor};
 }
 return {...score(masks,spent,current),calibration:calibrationStudy(),optimal,accuracy,gate,evaluated,widthGap:current-replay,
   hospital,repeated,disruptions,changedNoise:result.stress.noise,originalNoise:inputs.actualNoise};

 function score(masks,spent,current,onset=Infinity){
 const base=forecast(masks);
 const weights=Array.from({length:3*n},(_,i)=>forecast(masks,i).map((p,k)=>(p.mean-base[k].mean)/256));
 const start=split,count=records[0].length-start;
 let selectionError=0;
 let remaining=sequenceBudget;
 const visits=masks.map((mask,j)=>{
   const cost=plans[mask].cost;
   remaining-=cost;
   const metrics=[0,1,2].map(m=>{
     const k=3*j+m;
     let error=0,noScans=0;
     for(let i=0;i<records[0].length;i++){
       let mean=base[k].mean;
       for(let t=0;t<=j;t++){
         const values=t===0?records[0][i].firstScan:records[t-1][i].reading;
         for(let d=0;d<3;d++)if(masks[t]&(1<<d)){
           let reading=values[d];
           if(t>=onset&&i>=split&&result.stress.noise!==inputs.actualNoise){
             const size=t===0?records[0][i].firstSize[d]:records[t-1][i].latent[d];
             reading=size+(reading-size)*(result.stress.noise/inputs.actualNoise);
           }
           mean+=weights[3*t+d][k]*reading;
         }
       }
       const y=records[j][i].latent[m];
       if(i<split){
         selectionError+=Math.abs(mean-y)/(3*n*split);
         continue;
       }
       error+=Math.abs(mean-y)/count;
       noScans+=Math.abs(empty[k].mean-y)/count;
     }
     return {metric:base[k].metric,error,noScans,gain:noScans-error,width:base[k].high-base[k].low};
   });
   return {issued:weeks[j],week:weeks[j+1],mask,cost,remaining,metrics};
 });
 return {sequenceBudget,spent,count,selectionCount:split,selectionError,initialWidth:width(empty),width:current,visits};
 }
}
function expeditePanel(plan){
 const e=plan.calibration.temporary.expedited;
 return '<h4>Expedite forecast inputs</h4><label>Readings per week <input id="expediteSlots" type="number" min="0" max="188" step="1" required value="'+e.slots+'"></label> <label>Weekly budget (fictional units) <input id="expediteBudget" type="number" required min="0" max="18800" value="'+e.budget+'"></label> '+
 ["Head","Abdomen","Femur"].map((name,i)=>'<label>'+name+' cost <input id="expediteCost'+i+'" type="number" min="1" max="100" required value="'+e.costs[i]+'"></label>').join(" ")+
 ' <label>Priority <select id="expediteRule"><option value="value"'+(e.rule==="value"?" selected":"")+'>Width reduction per unit</option><option value="gain"'+(e.rule==="gain"?" selected":"")+'>Largest predicted width reduction</option><option value="queue"'+(e.rule==="queue"?" selected":"")+'>Path order</option></select></label><p id="expediteSummary">'+e.chosen.length+' of '+e.eligible+' delayed readings expedited. Total spent '+e.spent+' fictional units. Each reading uses one slot. Unused funds expire weekly. Missing readings and monitoring delivery times stay unchanged. The ranking uses the next forecast only. The temporary replay below includes these changes.</p>';
}
function temporaryPanel(plan){
 const {onset,recovery,phases,decisions,delayLimit,monitorLimit,linked,timing}=plan.calibration.temporary;
 const rows=phases.map(p=>"<tr><td>"+p.phase+"</td><td>"+p.count+"</td>"+["fixed","estimated","guarded","recent","windowed"].map(key=>"<td>"+p[key].error.toFixed(3)+"</td>").join("")+"</tr>");
 const trend=decisions.map(r=>"<tr><td>"+[r.week,r.priorCount,r.noise,r.guardedNoise,r.recentNoise,r.windowNoise,r.windowCount].join("</td><td>")+"</td></tr>").join("");
 return '<h4>Temporary change in scan reliability</h4><label>Interruption weeks <select id="interruptionWeeks">'+[2,4,8].map(n=>'<option'+(recovery-onset===n?' selected':'')+'>'+n+'</option>').join("")+'</select></label> <label>Maximum forecast input delay in weeks <select id="reportDelayWeeks">'+[0,1,2,3].map(n=>'<option'+(delayLimit===n?' selected':'')+'>'+n+'</option>').join("")+'</select></label> <label>Maximum monitoring delay in weeks <select id="monitorDelayWeeks"><option value="">Match forecast inputs</option>'+[0,1,2,3].map(n=>'<option'+(!linked&&monitorLimit===n?' selected':'')+'>'+n+'</option>').join("")+'</select></label><p id="reportTiming">Of '+timing.scheduled+' scheduled readings with a prior prediction collected during the interruption, '+timing.usable+' reached the monitor before the week '+timing.lastDecision+' decision, '+timing.tooLate+' arrived too late and '+timing.missing+' never arrived. Forecast inputs use a maximum delay of '+delayLimit+' weeks and monitoring uses '+monitorLimit+'. Both channels share the same missing readings.</p><p>The recent rule uses the latest 48 earlier reports and returns to the configured setting unless another setting improves total log loss by at least two. Reading noise changes from '+plan.originalNoise+' to '+plan.changedNoise+' millimetres of standard deviation for scans collected in replay weeks '+onset+' through '+(recovery-1)+'. The variable window uses up to 128 reports and shortens when separate fits improve total log loss by at least three. Group forecasts by issue week. Values are mean absolute size errors in millimetres.</p><table id="temporaryCompare"><thead><tr><th>Phase</th><th>Forecasts</th><th>Fixed</th><th>Estimated</th><th>Guarded</th><th>Recent</th><th>Variable</th></tr></thead><tbody>'+rows.join("")+'</tbody></table><details><summary>Weekly noise choices in millimetres</summary><table id="temporaryWeeks"><thead><tr><th>Week</th><th>Reports available (up to 128)</th><th>Estimated</th><th>Guarded</th><th>Recent</th><th>Variable</th><th>Window reports</th></tr></thead><tbody>'+trend+'</tbody></table></details>';
}
function noisePanel(plan){
 const {feedback:f,count,totals}=plan.calibration.inputReplay;
 const rows=[{...f.scores.fixed,absolute:totals.delayed.absolute},f.learned,f.guarded].map((v,i)=>
   "<tr><td>"+["Fixed","Estimated","Guarded"][i]+"</td><td>"+(v.absolute/count).toFixed(3)+"</td><td>"+(100*v.inside/count).toFixed(2)+"%</td><td>"+(v.width/count).toFixed(3)+"</td><td>"+(v.score/count).toFixed(3)+"</td></tr>");
 return '<h4>Estimate noise from returned readings</h4><p>Compare assumed standard deviations of '+f.learned.grid.join(", ")+' millimetres. After 64 reports, each week uses the best predictive log score over up to 128 earlier reports. The estimate changed the noise setting for '+f.learned.changed+' of '+count/3+' forecasts. The guarded rule changes settings only when the candidate beats the current setting in both halves of the report window and improves summed log loss by at least two. It used a non-default setting for '+f.guarded.changed+' forecasts.</p><table id="noiseCompare"><thead><tr><th>Noise</th><th>Size error (millimetres)</th><th>Coverage</th><th>Width (millimetres)</th><th>Score (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function feedbackPanel(plan){
 const {feedback:f,count}=plan.calibration.inputReplay;
 const status=f.alarm===null?(f.reported<128?"Insufficient reports":"No alert"):"Alert in replay week "+f.alarm;
 const rows=["fixed","adaptive"].map(key=>{
   const v=f.scores[key];
   return "<tr><td>"+(key==="fixed"?"Original":"With feedback")+"</td><td>"+(100*v.inside/count).toFixed(2)+"%</td><td>"+(v.width/count).toFixed(3)+"</td><td>"+(v.score/count).toFixed(3)+"</td></tr>";
 });
 return '<h4>Update individual intervals from returned scans</h4><p id="feedbackStatus">'+status+'. '+f.reported+' scheduled readings had an earlier prediction. Feedback widened '+f.updated+' of '+count+' intervals. Each week uses only earlier reports. Forecast centres stay fixed. Scores include all simulated outcomes, even when no report returned.</p><table id="feedbackCompare"><thead><tr><th>Delayed inputs</th><th>Coverage</th><th>Width (millimetres)</th><th>Score (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function inputPanel(plan){
 const data=plan.calibration.inputReplay;
 const rows=Object.entries(data.totals).map(([key,v])=>{
   const label={timely:"All on time",discard:"Discard late readings",delayed:"Use when available"}[key];
   return "<tr><td>"+label+"</td><td>"+(v.absolute/data.count).toFixed(3)+"</td><td>"+(v.width/data.count).toFixed(3)+"</td><td>"+(100*v.inside/data.count).toFixed(2)+"%</td></tr>";
 });
 return '<h4>When scan inputs arrive late</h4><p>Across '+data.paths.length+' fictional histories, '+data.missing+' of '+data.scheduled+' scheduled readings never arrived. Of '+data.late+' late readings, '+data.reused+' arrived in time for a later forecast. Use the changed noise level after the first scan. Score size errors against simulated sizes and interval coverage against all simulated readings.</p><table id="inputCompare"><thead><tr><th>Inputs</th><th>Mean absolute size error (millimetres)</th><th>Mean interval width (millimetres)</th><th>Coverage</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function delayedPanel(plan){
 const d=plan.calibration.monitor.delayed;
 const status=d.alarm===null?"No alert":"Alert in replay week "+d.alarm;
 const rows=["fixed","adaptive"].map(key=>{
   const v=d.totals[key];
   return "<tr><td>"+(key==="fixed"?"Frozen fit":"Rolling after alert")+"</td><td>"+(100*v.inside/d.count).toFixed(2)+"%</td><td>"+(v.score/d.count).toFixed(3)+"</td></tr>";
 });
 return '<h4>Delayed and missing reports</h4><p>'+status+'. Eight histories start per week. The monitor received '+d.reported+' reports and missed '+d.missing+'. Scheduled scan inputs remain timely. An alert below 68% coverage across the latest 128 reports enables refitting from 32 earlier reports per measurement and forecast week. Scores use '+d.count+' returned reports from the later cohort.</p><table id="delayedCompare"><thead><tr><th>Interval rule</th><th>Coverage</th><th>Score (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function monitorPanel(plan){
 const m=plan.calibration.monitor;
 const status=m.alarm===null?"No alert":m.alarm<=m.unchanged||plan.originalNoise===plan.changedNoise?
   "False alert at history "+m.alarm:"Alert after "+(m.alarm-m.unchanged)+" changed histories";
 const rows=["fixed","adaptive"].map(key=>{
   const s=m.summary[key];
   return "<tr><td>"+(key==="fixed"?"Frozen fit":"Rolling after alert")+"</td><td>"+(100*s.coverage).toFixed(2)+"%</td><td>"+s.width.toFixed(3)+"</td><td>"+s.intervalScore.toFixed(3)+"</td></tr>";
 });
 return '<h4>Detect falling coverage</h4><p id="coverageAlert">'+status+'. Replay complete fictional histories in path order. After '+m.unchanged+' histories switch to the configured noise level. An alert below '+(100*m.threshold).toFixed(0)+'% coverage over '+m.windowSize+' histories starts rolling recalibration on the next history. Results below cover the remaining histories after the simulated switch, including detection delay.</p><table id="monitorCompare"><thead><tr><th>Interval rule</th><th>Coverage</th><th>Width (millimetres)</th><th>Score (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function calibrationPanel(plan){
 const c=plan.calibration;
 const methods=["original","originalFit","shift","stale","refit"];
 const rows=methods.map((method,i)=>{
   const results=c.rows.map(r=>r[method]);
   const mean=key=>results.reduce((a,b)=>a+b[key],0)/results.length;
   const values=[["Original model","Original refit","Changed noise","Changed noise, old fit","Changed noise, new fit"][i],
     (100*mean("inside")/c.testCount).toFixed(2)+"%",mean("width").toFixed(3),mean("intervalScore").toFixed(3)];
   return "<tr>"+values.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 });
 return '<h4>Do 80% intervals cover later readings?</h4><p>Fixed greedy schedule. After the first scan, simulated reading noise changes from '+plan.originalNoise+' to '+plan.changedNoise+' millimetres of standard deviation. Fit each interval radius on '+c.fitCount+' paths and check it on '+c.testCount+' different paths. Each path contributes multiple readings. Lower interval scores reward narrow intervals and penalize misses.</p><table id="calibrationCompare"><thead><tr><th>Scenario</th><th>Coverage</th><th>Width (millimetres)</th><th>Score (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function bookingPanel(run,label){
 const rows=run.rounds.flatMap(r=>r.bookings.map(b=>[r.calendarWeek,b.day,b.pair,b.start,b.end,b.path,b.week,r.resources.operatorOrder?.[b.pair-1]??b.pair,r.resources.scannerOrder?.[b.pair-1]??b.pair]));
 if(!rows.length)return "";
 return '<details class="bookingDetails"><summary>'+label+' · '+rows.length+' bookings</summary><p>Times are minutes after opening. Each pair identifies one operator and one scanner. Rows follow allocation order.</p>'+
   '<div style="overflow:auto;max-height:320px"><table><thead><tr><th>Hospital week</th><th>Day</th><th>Pair</th><th>Start</th><th>End</th><th>Path</th><th>Gestational week</th><th>Operator</th><th>Scanner</th></tr></thead><tbody>'+
   rows.map(row=>"<tr>"+row.map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("")+"</tbody></table></div></details>";
}
function placementPanel(rotation,fixed,tightest){
 if(!tightest)return "";
 const rows=[["Prior misses first",rotation,tightest.rotation],["Fixed path order",fixed,tightest.fixed]]
   .map(([label,early,tight])=>[early,tight].map((run,i)=>{
     const sum=key=>run.rounds.reduce((s,r)=>s+r[key],0);
     const columns=[label,i?"Smallest fit":"Earliest",sum("requested"),sum("served"),sum("shortMinutes"),
       run.unserved,run.spent,run.meanError.toFixed(4)];
     return "<tr>"+columns.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("")).join("");
 return '<section><h4>Appointment placement</h4><p>Smallest fit uses the shortest uninterrupted window that can hold the request. Equal lengths favor earlier starts. Short minutes are leftover operator and scanner time in gaps shorter than one base appointment. Both rules use the same starting limits. Denials can change later requests.</p>'+
   '<div style="overflow:auto"><table id="placementCompare"><thead><tr><th>Order</th><th>Placement</th><th>Requested</th><th>Served</th><th>Short minutes</th><th>Never served after requesting</th><th>Spent</th><th>Mean absolute error in millimetres</th></tr></thead><tbody>'+rows+"</tbody></table></div>"+
   bookingPanel(tightest.rotation,"Smallest fit · prior misses first")+bookingPanel(tightest.fixed,"Smallest fit · fixed order")+"</section>";
}
function additionPanel(additions){
 if(!additions)return "";
 const rows=["rotation","fixed"].map(key=>{
   const p=additions[key],label=key==="rotation"?"Prior misses first":"Fixed path order";
   const fields=[label,p.eligible,p.chosen.length,p.chosen.reduce((n,o)=>n+o.price,0),p.remaining,p.meanReduction.toFixed(6)];
   return "<tr>"+fields.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 });
 return '<h4>Use spare time for another measurement</h4><p>Offline scenario starting from first-visit priority. Keep every booking and add at most one reading per fictional path. Rank eligible additions by predicted interval narrowing per fictional unit, with free additions first. Only use remaining funds and time before the next booking, break or closing. Width reduction averages all paths, forecasts and measurements.</p><table id="additionCompare"><thead><tr><th>Order</th><th>Options</th><th>Added</th><th>Extra spending</th><th>Left</th><th>Width reduction (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function scheduleMeasurementPanel(first,follow,plans,histories){
 if(!plans)return "";
 const rows=["rotation","fixed"].map(order=>{
   const {wider,narrower}=plans[order];
   const label=order==="rotation"?"Prior misses first":"Fixed path order";
   return "<tr><td>"+label+"</td><td>"+wider.length+"</td><td>"+narrower.length+"</td></tr>";
 });
 const details=Object.entries(histories).map(([key,h])=>{
   const entries=h.omissions.map(o=>"<tr><td>"+o.week+"</td><td>"+o.measurement+"</td><td>"+o.meanLater.toFixed(4)+"</td></tr>").join("");
   const users=[];
   for(const [name,run] of [["First",first],["Second",follow]])for(const order of ["rotation","fixed"]){
     const ids=run[order].cases.filter(c=>c.masks.join(",")===key).map(c=>c.path);
     if(ids.length)users.push("<p>"+name+" visit · "+(order==="rotation"?"prior misses":"fixed")+" · paths "+ids.join(", ")+"</p>");
   }
   return "<details><summary>Weekly codes "+key+"</summary>"+(entries?"<table><thead><tr><th>Week</th><th>Omitted measurement</th><th>Mean increase (millimetres)</th></tr></thead><tbody>"+entries+"</tbody></table>":"No measurements to omit.")+users.join("")+"</details>";
 });
 return '<h4>What does each measurement contribute?</h4><p>Compared with first-visit priority, second-visit priority can widen one forecast interval and narrow another for the same path. Counts include either change above one billionth of a millimetre. This comparison runs even for rejected schedules.</p><table id="measurementCompare"><thead><tr><th>Order</th><th>Any wider</th><th>Any narrower</th></tr></thead><tbody>'+rows.join("")+'</tbody></table><p>Open a history to see how much wider later forecast intervals become on average when one reading is removed and the other readings stay scheduled. Codes add head (1), abdomen (2) and femur (4). Zero means no readings. Effects overlap and cannot be added.</p><div id="measurementDetails">'+details.join("")+'</div>';
}
function coveragePanel(first,follow,plans){
 if(!plans)return "";
 const rows=["rotation","fixed"].map(key=>{
   const plan=plans[key],use=plan.selected==="followUp",changes=follow[key].coverageChanges;
   const fields=[key==="rotation"?"Prior misses first":"Fixed path order",use?"Second visit":"First visit",
     plan.reasons.join(", ")||"Coverage improved",plan.delayed.length,use?changes.firstGained.length:0,
     use?changes.gained.length:0,use?changes.thirdLost.length:0,use?follow[key].spent-first[key].spent:0];
   return "<tr>"+fields.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 });
 return '<h4>Protect the first two visits across weeks</h4><p>Offline comparison using the full simulated calendar. Choose second-visit priority only if it adds first or second visits and nobody loses or waits an extra week for either. Later visits and measurement types can change. Delays count candidate visits, even when rejected. Gains, losses and spending reflect the selected schedule relative to first-visit priority.</p><div style="overflow:auto"><table id="coveragePlan"><thead><tr><th>Order</th><th>Priority</th><th>Reason</th><th>Candidate delays</th><th>First gained</th><th>Second gained</th><th>Third lost</th><th>Net spending</th></tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
}
function followUpPanel(firstAccess,followUp){
 if(!followUp)return "";
 const rows=["rotation","fixed"].map(key=>{
   const a=firstAccess[key],b=followUp[key],d=b.coverageChanges;
   const values=[key==="rotation"?"Prior misses first":"Fixed path order",
     d.firstGained.length,d.firstLost.length,d.gained.length,d.lost.length,d.thirdGained.length,d.thirdLost.length,
     b.spent-a.spent,(b.meanError-a.meanError).toFixed(4)];
   return "<tr>"+values.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 });
 return '<h4>Protect a second visit</h4><p>Requests with no previous visits still go first. Those with one visit come next. Compare with first-visit priority alone. Each column counts fictional paths crossing a visit threshold over the full run. A path can cross several thresholds.</p><div style="overflow:auto"><table id="followUpCompare"><thead><tr><th>Order</th><th>First gained</th><th>First lost</th><th>Second gained</th><th>Second lost</th><th>Third gained</th><th>Third lost</th><th>Net spending</th><th>Change in mean absolute error (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table></div>'+
   bookingPanel(followUp.rotation,"Second visit · prior misses first")+bookingPanel(followUp.fixed,"Second visit · fixed order");
}
function firstAccessPanel(retained,firstAccess){
 if(!firstAccess)return "";
 const count=c=>c.masks.filter(Boolean).length;
 const rows=["rotation","fixed"].map(key=>{
   const before=retained[key],after=firstAccess[key];
   const gained=[],lost=[];
   let fewer=0;
   after.cases.forEach((c,i)=>{
     const a=count(before.cases[i]),b=count(c);
     if(!a&&b)gained.push(c.path);
     if(a&&!b)lost.push(c.path);
     if(a>b)fewer++;
   });
   const visits=run=>run.rounds.reduce((n,r)=>n+r.served,0);
   const fields=[key==="rotation"?"Prior misses first":"Fixed path order",gained.length,lost.length,fewer,
     visits(after)-visits(before),after.spent-before.spent,(after.meanError-before.meanError).toFixed(4)];
   return "<tr>"+fields.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 });
 return '<h4>Prioritize a first visit</h4><p>Each week, fictional paths with no completed visit go first. Within each group the existing queue order applies. Changes compare against matched schedules with identical resources. Fewer visits includes paths losing all access.</p><div style="overflow:auto"><table id="firstAccessCompare"><thead><tr><th>Order</th><th>Gained access</th><th>Lost access</th><th>Paths with fewer visits</th><th>Net visits</th><th>Net spending</th><th>Change in mean absolute error (millimetres)</th></tr></thead><tbody>'+rows.join("")+'</tbody></table></div>'+
   bookingPanel(firstAccess.rotation,"First visit · prior misses first")+bookingPanel(firstAccess.fixed,"First visit · fixed order");
}
function retainedPanel(repacked,retained){
 if(!retained)return "";
 const moves=run=>run.rounds.reduce((n,r)=>n+r.revisions.reduce((m,e)=>m+e.moves.length,0),0);
 const rows=["rotation","fixed"].map(key=>{
   const a=repacked[key],b=retained[key];
   const changed=b.cases.filter((c,i)=>c.masks.some((m,t)=>m!==a.cases[i].masks[t])).length;
   const label=key==="rotation"?"Prior misses first":"Fixed path order";
   return "<tr><td>"+label+"</td><td>"+moves(a)+"</td><td>"+moves(b)+"</td><td>"+changed+"</td></tr>";
 });
 return '<h4>Keep existing appointment times</h4><p>After each longest-first rearrangement, preserve matching slots with the same duration and eligible pairs. Moves count repeat changes. Measurement histories compare all weeks.</p><table id="retainedCompare"><thead><tr><th>Order</th><th>Original moves</th><th>Moves after matching</th><th>Changed histories</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>'+
   bookingPanel(retained.rotation,"Matched · prior misses first")+bookingPanel(retained.fixed,"Matched · fixed order");
}
function accessPanel(changes){
 if(!changes)return "";
 const rows=["rotation","fixed"].map(key=>{
   const {gained,lost,changed}=changes[key];
   const label=key==="rotation"?"Prior misses first":"Fixed path order";
   return "<tr><td>"+label+"</td><td>"+changed.length+"</td><td>"+(gained.join(", ")||"None")+"</td><td>"+(lost.join(", ")||"None")+"</td></tr>";
 });
 return '<h4>Who gets a visit?</h4><p>Switching from longest-first rearrangement to one move per admission. Access means at least one completed visit across all weeks. Changed measurements include missed visits. Numbers in the last two columns identify fictional paths.</p><table id="accessChanges"><thead><tr><th>Order</th><th>Paths with changed measurements</th><th>Gained access</th><th>Lost access</th></tr></thead><tbody>'+rows.join("")+'</tbody></table>';
}
function provisionalPanel(tightest,repacked,one=false){
 if(!repacked)return "";
 const rows=["rotation","fixed"].map(key=>{
   const run=repacked[key],events=run.rounds.flatMap(r=>r.revisions);
   const moved=events.reduce((sum,e)=>sum+e.moves.length,0);
   const served=r=>r.rounds.reduce((sum,w)=>sum+w.served,0);
   const values=[key==="rotation"?"Prior misses first":"Fixed path order",events.length,moved,served(run),
     served(run)-served(tightest[key]),run.unserved,run.spent,run.meanError.toFixed(4)];
   return "<tr>"+values.map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 }).join("");
 const title=one?"Single move":"Rearranged";
 return (one?'<section><h4>Move one booking per admission</h4><p>Try moving the final appointment before a free interval into another opening within the same week. Count each move separately. Net visits compare the full run with smallest fit.</p>':'<section><h4>Rearrange provisional bookings</h4><p>When smallest fit runs out of room, try placing the longest bookings first within that week. Keep the change only if every accepted request and the new one fit. Moves count repeated changes. Net visits compare the full run with smallest fit.</p>')+
   '<div style="overflow:auto"><table id="'+(one?'singleCompare':'provisionalCompare')+'"><thead><tr><th>Order</th><th>Admitted by rearranging</th><th>Moves</th><th>Served</th><th>Net visits</th><th>Never served after requesting</th><th>Spent</th><th>Mean absolute error in millimetres</th></tr></thead><tbody>'+rows+"</tbody></table></div>"+
   bookingPanel(repacked.rotation,title+" · prior misses first")+bookingPanel(repacked.fixed,title+" · fixed order")+"</section>";
}
function hospitalPanel({rotation,fixed,population,hospitalBudget,arrivalWeeks,tightest,repacked,single,accessChanges,retained,firstAccess,followUp,coveragePlan,measurementHistories,additions}){
 const rows=[["Prior misses first",rotation],["Fixed path order",fixed]].map(([label,run])=>
   "<tr>"+[label,run.missedRepeatedly,run.unserved,run.spent,run.remaining,run.meanError.toFixed(4)].map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("");
 const demand=run=>run.rounds.map(r=>"<tr>"+[r.calendarWeek,r.slots,r.unused,r.durationDenied,r.resources.limiting.join(" + "),r.groups.map(g=>g.gestationalWeek+" ("+g.requested+")").join(", "),r.requested,r.served,r.slotDenied,r.budgetDenied,r.bothDenied,r.spent,r.remaining].map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("");
 return "<p>"+population+" fictional pregnancies start follow-up across "+arrivalWeeks+" hospital weeks. Hospital week 1 is the earliest first follow-up. Gestational weeks show request counts in parentheses. Weeks without scheduled visits are omitted. Each nonempty combination uses one slot. Requests with more previous denials go first, with rotating ties. A denied visit costs nothing and triggers replanning. Temporary limits above apply before requests.</p>"+
   "<p>Each order starts with "+hospitalBudget+" fictional units for all weeks. Unused units carry forward. If a request cannot fit, later affordable requests can still use available slots. Denial reasons are counted separately at decision time.</p>"+
   [["Prior misses first","hospitalDemand",rotation],["Fixed path order","fixedDemand",fixed]].map(([label,id,run])=>
     '<div style="overflow:auto"><table id="'+id+'"><caption>'+label+'</caption><thead><tr><th>Hospital week</th><th>Base slots</th><th>Unused count</th><th>No compatible time</th><th>Limiting resource</th><th>Gestational weeks (requests)</th><th>Requests</th><th>Served</th><th>Slots only</th><th>Budget only</th><th>Both</th><th>Spent</th><th>Left</th></tr></thead><tbody>'+demand(run)+"</tbody></table></div>").join("")+
   bookingPanel(rotation,"Prior misses first")+bookingPanel(fixed,"Fixed path order")+
   '<div style="overflow:auto"><table id="hospitalCompare"><thead><tr><th>Simulation order</th><th>Denied at least twice</th><th>Requested but never served</th><th>Total units spent</th><th>Left</th><th>Mean absolute size error in millimetres</th></tr></thead><tbody>'+rows+"</tbody></table></div>"+placementPanel(rotation,fixed,tightest)+provisionalPanel(tightest,repacked)+provisionalPanel(tightest,single,true)+accessPanel(accessChanges)+retainedPanel(repacked,retained)+firstAccessPanel(retained,firstAccess)+followUpPanel(firstAccess,followUp)+coveragePanel(firstAccess,followUp,coveragePlan)+scheduleMeasurementPanel(firstAccess,followUp,coveragePlan,measurementHistories)+additionPanel(additions);
}
function repeatedPanel(plan){
 const {adaptive,unchanged,decisions,gain}=plan.repeated;
 const names=adaptive.visits[0].metrics.map(m=>m.metric);
 const label=mask=>names.filter((_,i)=>mask&(1<<i)).join(" + ")||"None";
 const rows=adaptive.visits.map((v,i)=>{
   const decision=decisions[i];
   const delta=v.metrics.reduce((sum,a,m)=>sum+unchanged.visits[i].metrics[m].error-a.error,0)/3;
   return "<tr>"+[v.issued,label(decision.expected),label(v.mask),v.cost,v.remaining,v.week,delta.toFixed(4)].map(x=>"<td>"+x+"</td>").join("")+"</tr>";
 }).join("");
 return "<p>Replanning spent "+adaptive.spent+" units versus "+unchanged.spent+" when skipping unaffordable visits. Average error reduction was "+gain.toFixed(4)+" millimetres. Negative values indicate increased error.</p>"+
   '<div style="overflow:auto"><table><thead><tr><th>Visit</th><th>Before change</th><th>Performed</th><th>Cost</th><th>Left</th><th>Target week</th><th>Gain in millimetres</th></tr></thead><tbody>'+rows+"</tbody></table></div>";
}
function recoverySchedulePanel(plan){
 const names=plan.visits[0].metrics.map(m=>m.metric);
 const rows=plan.disruptions.filter(d=>d.mask).map(d=>{
   const r=d.recovery;
   const later=r.visits.filter(v=>v.week>d.onset).map(v=>{
     const label=names.filter((_,m)=>v.mask&(1<<m)).join(" + ")||"No readings";
     return "Week "+v.week+" · "+label+" ("+v.cost+" units)";
   }).join("<br>")||"No later visits";
   return "<tr>"+[d.onset,later,r.spent,r.remaining,r.gain.toFixed(4),r.noiseGain.toFixed(4)].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 }).join("");
 return '<section id="scheduleRecovery"><h4>Replan after a cancellation</h4>'+
   (rows?'<p>Keep prior visits and skip the canceled one. Reassign remaining units to minimize predicted interval width. Gains are reductions in mean absolute size error in millimetres versus leaving later visits unchanged, averaged over all forecast weeks. Negative gains indicate worse forecasts. Spending includes earlier visits.</p>'+
   '<div style="overflow:auto"><table><thead><tr><th>Missed week</th><th>Remaining schedule</th><th>Spent</th><th>Left</th><th>Gain</th><th>Gain with changed noise</th></tr></thead><tbody>'+rows+"</tbody></table></div>":
   "<p>No scheduled readings to cancel.</p>")+"</section>";
}
function disruptionPanel(plan){
 const rows=plan.disruptions.map(d=>{
   const columns=r=>[r.baseline,r.outage,r.noise,r.both].map(v=>"<td>"+v.toFixed(4)+"</td>").join("");
   const detail=d.visits.map(v=>"<tr><td>"+v.week+"</td>"+columns(v)+"</tr>").join("");
   return "<tr><td>"+d.onset+"</td><td>"+(d.mask?"Yes":"No")+"</td><td>"+d.spent+"</td><td>"+d.remaining+"</td>"+columns(d.average)+"</tr>"+
     '<tr><td colspan="8"><details><summary>Forecast errors by target week</summary><table><thead><tr><th>Week</th><th>Original</th><th>Missed</th><th>Noise</th><th>Both</th></tr></thead><tbody>'+detail+"</tbody></table></details></td></tr>";
 }).join("");
 return '<section id="disruptionStudy"><h4>What if a visit is missed?</h4><p>Keep the selected schedule fixed. Each row removes one visit before any cost is incurred, changes reading error from week of onset onward, or does both. Unused units stay available. Spending and remaining units shown assume the missed visit.</p>'+
   '<p>Reading error standard deviation changes from '+plan.originalNoise+' to '+plan.changedNoise+' millimetres using the budget stress noise control. Growth stays fixed. Mean absolute size errors in millimetres include all forecast weeks and measurements across '+plan.count+' test histories.</p>'+
   '<div style="overflow:auto"><table><thead><tr><th>Onset week</th><th>Planned readings</th><th>Spent</th><th>Left</th><th>Original</th><th>Missed</th><th>Noise</th><th>Both</th></tr></thead><tbody>'+rows+"</tbody></table></div></section>";
}
function sequencePanel(plan){
 const scheduleRows=s=>s.visits.map(v=>{
   const included=v.metrics.filter((_,m)=>v.mask&(1<<m)).map(a=>a.metric).join(" + ")||"No new readings";
   return "<tr>"+[v.issued,included,v.cost,v.remaining,v.week,...v.metrics.map(a=>a.gain.toFixed(3))].map(x=>"<td>"+x+"</td>").join("")+"</tr>";
 }).join("");
 const rows=scheduleRows(plan);
 const meanError=s=>s.visits.flatMap(v=>v.metrics).reduce((sum,m)=>sum+m.error,0)/(3*s.visits.length);
 const headers='<thead><tr><th>Visit</th><th>Included</th><th>Cost</th><th>Left</th><th>Forecast week</th>'+
   plan.visits[0].metrics.map(a=>"<th>"+a.metric+" gain (millimetres)</th>").join("")+"</tr></thead>";
 return "<h4>Greedy schedule</h4><p>Spent "+plan.spent+" of "+plan.sequenceBudget+" fictional units. Average next-reading interval widths before and after planning are "+plan.initialWidth.toFixed(3)+" and "+plan.width.toFixed(3)+" millimetres.</p>"+
   "<p>The schedule adds affordable readings by expected interval narrowing per unit. Earlier gaps persist. Gains compare mean absolute size error with no follow-ups on "+plan.count+" test histories. Negative values mean greater error. The schedule uses the assumed model and ignores stress penalties.</p>"+
   '<div style="overflow:auto"><table id="greedySchedule">'+headers+"<tbody>"+rows+"</tbody></table></div>"+
   "<h4>Minimum predicted interval width</h4><p>Compared "+plan.evaluated+" affordable schedules. The narrowest spends "+plan.optimal.spent+" units. Its mean width is "+plan.optimal.width.toFixed(4)+" millimetres, a reduction of "+plan.widthGap.toFixed(4)+" from greedy. Mean absolute size error on test histories is "+meanError(plan.optimal).toFixed(4)+" millimetres versus "+meanError(plan).toFixed(4)+" for greedy.</p>"+
   '<div style="overflow:auto"><table id="optimalSchedule">'+headers+"<tbody>"+scheduleRows(plan.optimal)+"</tbody></table></div>"+
   "<h4>Minimum selection error</h4><p>Using "+plan.selectionCount+" separate histories, this schedule minimizes mean absolute next-visit size error across all weeks and measurements. It spends "+plan.accuracy.spent+" units. Selection error was "+plan.accuracy.selectionError.toFixed(4)+" millimetres versus "+plan.optimal.selectionError.toFixed(4)+" for the narrowest intervals. On the "+plan.count+" test histories, errors were "+meanError(plan.accuracy).toFixed(4)+" and "+meanError(plan.optimal).toFixed(4)+" millimetres respectively.</p>"+
   '<div style="overflow:auto"><table id="accuracySchedule">'+headers+"<tbody>"+scheduleRows(plan.accuracy)+"</tbody></table></div>"+
   '<section id="scheduleGate"><h4>Independent schedule check</h4><p>Use the accuracy schedule only when its average advantage on '+plan.gate.count+' separate simulated histories exceeds one paired standard error. This exploratory rule gives no confidence guarantee.</p>'+
   '<p>Validation gain '+plan.gate.gain.toFixed(4)+' millimetres · standard error '+plan.gate.standardError.toFixed(4)+' millimetres. Selected <b>'+(plan.gate.choice==="accuracy"?"minimum selection error":"minimum predicted interval width")+'</b>. Mean absolute error on the separate test histories was '+meanError(plan[plan.gate.choice]).toFixed(4)+' millimetres.</p></section>'+disruptionPanel(plan)+recoverySchedulePanel(plan);
}
function refreshVisitDecisions(result){
 result.visitDecisions=visitDecisions(result);
 result.sharedVisits=sharedVisits(result,result.visitDecisions);
 result.sequence=sequencePlan(result);
}
function sharedVisits(result,decisions=visitDecisions(result)){
 const {visitPenalty=1,stressExtra=0}=result.inputs;
 return [...new Set(result.omissions.map(p=>p.issued))].map(issued=>{
   const targets=result.omissions.flatMap((p,i)=>p.issued!==issued?[]:p.metrics.map((metric,m)=>({
     week:p.week,metric,individual:decisions[i].metrics[m].penalized
   })));
   const union=targets.reduce((mask,t)=>mask|t.individual.mask,0);
   const candidates=result.visitPlans.filter(p=>p.affordable).map(({mask,cost})=>{
     const score=targets.reduce((sum,t)=>sum+visitFloor(t.metric.combinations[mask],visitPenalty,stressExtra),0)/targets.length;
     return {mask,cost,score};
   });
   const best=Math.max(...candidates.map(c=>c.score));
   const plan=candidates.filter(c=>best-c.score<1e-10).sort((a,b)=>a.cost-b.cost||a.mask-b.mask)[0];
   const outcomes=targets.map(({week,metric,individual})=>{
     const c=metric.combinations[plan.mask];
     const minimum=Math.min(c.test.gain,c.growthOnly.gain,c.noiseOnly.gain,c.stress.gain);
     return {week,metric:metric.metric,individualMask:individual.mask,individualMinimum:individual.testMinimum,
       minimum,change:minimum-individual.testMinimum};
   });
   return {issued,...plan,union:{...result.visitPlans[union]},outcomes,
     meanMinimum:outcomes.reduce((sum,t)=>sum+t.minimum,0)/outcomes.length};
 });
}
function visitDecisions(result){
 const {visitPenalty=1,stressExtra=0}=result.inputs;
 if(!Number.isFinite(stressExtra)||stressExtra<0||stressExtra>4)throw RangeError("Expected additional stress penalty from zero to four");
 if(!Number.isFinite(visitPenalty)||visitPenalty<0||visitPenalty>4)throw RangeError("Expected penalty from zero to four");
 const plans=result.visitPlans.filter(p=>p.affordable);
 return result.omissions.map(({issued,week,count,metrics})=>({
   issued,week,selectionCount:Math.floor(count/2),testCount:Math.ceil(count/2),
   metrics:metrics.map(({metric,combinations})=>{
     const best=Math.min(...plans.map(p=>combinations[p.mask].selectionError));
     const choice=plans.filter(p=>combinations[p.mask].selectionError-best<1e-10)
       .sort((a,b)=>a.cost-b.cost||a.mask-b.mask)[0];
     const {selectionError,test,stress,growthOnly,noiseOnly,interaction,interactionStandardError}=combinations[choice.mask];
     // Only selection paths determine the worst-scenario choice.
     function choose(multiplier,extra=0){
       const ranked=plans.map(p=>{
         const c=combinations[p.mask];
         const floor=visitFloor(c,multiplier,extra);
         return {...p,floor};
       });
       const best=Math.max(...ranked.map(p=>p.floor));
       return ranked.filter(p=>best-p.floor<1e-10).sort((a,b)=>a.cost-b.cost||a.mask-b.mask)[0];
     }
     const safe=choose(0),adjusted=choose(visitPenalty,stressExtra);
     const selected=combinations[adjusted.mask];
     const adjustedGains={original:selected.test.gain,growthOnly:selected.growthOnly.gain,
       noiseOnly:selected.noiseOnly.gain,stress:selected.stress.gain};
     const penalized={mask:adjusted.mask,cost:adjusted.cost,multiplier:visitPenalty,stressMultiplier:visitPenalty+stressExtra,score:adjusted.floor,
       gains:adjustedGains,testMinimum:Math.min(...Object.values(adjustedGains))};
     const candidate=combinations[safe.mask];
     const gains={original:candidate.test.gain,growthOnly:candidate.growthOnly.gain,
       noiseOnly:candidate.noiseOnly.gain,stress:candidate.stress.gain};
     const robust={mask:safe.mask,cost:safe.cost,selectionMinimum:Math.min(...Object.values(candidate.selectionGains)),
       gains,testMinimum:Math.min(...Object.values(gains)),
       originalPlanMinimum:Math.min(test.gain,growthOnly.gain,noiseOnly.gain,stress.gain)};
     const lostBenefit=test.gain>=1e-10?Object.entries({growthOnly,noiseOnly,stress})
       .filter(([,s])=>s.gain<1e-10).map(([name])=>name):[];
     return {metric,robust,penalized,mask:choice.mask,cost:choice.cost,selectionError,test:{...test},growthOnly:{...growthOnly},noiseOnly:{...noiseOnly},
       interaction,interactionStandardError,lostBenefit,stress:{...stress,gainChange:stress.gain-test.gain}};
   })
 }));
}
function sharedVisitPanel(result,issue,names){
 const visit=result.sharedVisits.find(v=>v.issued===issue);
 const label=mask=>names.filter((_,i)=>mask&(1<<i)).join(" + ")||"No new readings";
 const rows=visit.outcomes.map(t=>"<tr>"+[t.week,t.metric,label(t.individualMask),t.individualMinimum.toFixed(4),
   t.minimum.toFixed(4),t.change.toFixed(4)].map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("");
 return '<section id="sharedVisit"><h4>One budget for all week '+issue+' forecasts</h4>'+
   '<p>Separate choices together cost '+visit.union.cost+' fictional units ('+(visit.union.affordable?"within budget":"over budget")+'). Shared choice <b>'+label(visit.mask)+'</b> costs '+visit.cost+'.</p>'+
   '<p>Each future week and measurement has equal weight. The plan maximizes the average of their lowest uncertainty-adjusted selection gains. Mean of the lowest test gains in millimetres '+visit.meanMinimum.toFixed(4)+'. Negative change means less gain than choosing separately. Separate choices are scored individually, even when their combined cost exceeds the budget.</p>'+
   '<div style="overflow:auto"><table><thead><tr><th>Target week</th><th>Measurement</th><th>Separate choice</th><th>Separate minimum</th><th>Shared minimum</th><th>Change</th></tr></thead><tbody>'+rows+"</tbody></table></div></section>";
}
function visitPanel(result,issue,m){
 const names=result.omissions[0].metrics.map(a=>a.metric);
 const rows=result.omissions.filter(p=>p.issued===issue).map(p=>{
   const choices=p.metrics[m].combinations.map(c=>({...c,...result.visitPlans[c.mask]}));
   const best=Math.min(...choices.filter(c=>c.affordable).map(c=>c.latent));
   return choices.map(c=>{
     const label=names.filter((_,i)=>c.mask&(1<<i)).join(" + ")||"No new readings";
     const status=!c.affordable?"Over budget":c.latent-best<1e-10?"Lowest size error":"Within budget";
     return "<tr>"+[p.week,label,c.cost,c.latent.toFixed(4),c.reading.toFixed(4),status].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("");
 }).join("");
 const held=result.visitDecisions.filter(p=>p.issued===issue).map(p=>{
   const c=p.metrics[m],s=c.test;
   const label=names.filter((_,i)=>c.mask&(1<<i)).join(" + ")||"No new readings";
   return "<tr>"+[p.week,label,c.cost,c.selectionError.toFixed(4),s.latent.toFixed(4),s.reading.toFixed(4),
     s.gain.toFixed(4),s.standardError.toFixed(4),s.better,s.worse,s.tied].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
 }).join("");
 return sharedVisitPanel(result,issue,names)+"<h4>Week "+issue+" combinations for "+names[m]+"</h4>"+
   "<p>Paths 1251–1625 select the affordable combination with lowest mean absolute size error. Paths 1626–2000 test it. Gain compares size error against no new readings on those same test paths. Positive gain means lower error. Standard error measures sampling uncertainty in that paired gain. All errors and gains are in millimetres.</p>"+
   '<div style="overflow:auto"><table id="heldVisitPlans"><thead><tr><th>Week</th><th>Selected</th><th>Cost</th><th>Selection error</th><th>Test size error</th><th>Test reading error</th><th>Gain</th><th>Standard error</th><th>Better</th><th>Worse</th><th>Tied</th></tr></thead><tbody>'+held+"</tbody></table></div>"+
   "<h4>Same choices under changed conditions</h4><p>Growth persistence "+result.stress.persistence.toFixed(1)+" (unitless), reading error standard deviation "+result.stress.noise.toFixed(1)+" millimetres. The same 375 test paths reuse the same random draws. Earlier readings change too. Gain compares against no new readings in each scenario. Negative change means less benefit.</p>"+
   '<div style="overflow:auto"><table id="stressVisits"><thead><tr><th>Week</th><th>Size error</th><th>Gain</th><th>Gain change</th><th>Better</th><th>Worse</th><th>Tied</th></tr></thead><tbody>'+
   result.visitDecisions.filter(p=>p.issued===issue).map(p=>{
     const s=p.metrics[m].stress;
     return "<tr>"+[p.week,s.error.toFixed(4),s.gain.toFixed(4),s.gainChange.toFixed(4),s.better,s.worse,s.tied].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("")+"</tbody></table></div>"+
   "<h4>Which change affected the gain?</h4><p>Each gain compares the selected plan with no new readings in that scenario. Interaction is the combined change minus the two separate changes. Its standard error uses paired paths. Loss means a positive original mean gain fell to zero or below. Values in millimetres.</p>"+
   '<div style="overflow:auto"><table id="factorVisits"><thead><tr><th>Week</th><th>Original</th><th>Growth only</th><th>Noise only</th><th>Both</th><th>Interaction</th><th>Standard error</th><th>Loss of benefit</th></tr></thead><tbody>'+
   result.visitDecisions.filter(p=>p.issued===issue).map(p=>{
     const c=p.metrics[m],labels={growthOnly:"Growth",noiseOnly:"Noise",stress:"Both"};
     const loss=c.test.gain<1e-10?"No initial benefit":c.lostBenefit.map(key=>labels[key]).join(", ")||"None";
     const values=[c.test.gain,c.growthOnly.gain,c.noiseOnly.gain,c.stress.gain,c.interaction,c.interactionStandardError];
     return "<tr>"+[p.week,...values.map(v=>v.toFixed(4)),loss].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("")+"</tbody></table></div>"+
   "<h4>Choosing for the worst scenario</h4><p>Maximize the smallest average gain across the four scenarios on 375 selection histories. No new readings gives zero gain. Compare both plans on 375 separate test histories. A negative test minimum means the plan increased average error in at least one scenario. All gains are in millimetres.</p>"+
   '<div style="overflow:auto"><table id="robustVisits"><thead><tr><th>Week</th><th>Selected for worst case</th><th>Cost</th><th>Selection minimum</th><th>Original plan test minimum</th><th>New plan test minimum</th><th>Original conditions</th><th>Growth only</th><th>Noise only</th><th>Both</th></tr></thead><tbody>'+
   result.visitDecisions.filter(p=>p.issued===issue).map(p=>{
     const r=p.metrics[m].robust;
     const label=names.filter((_,i)=>r.mask&(1<<i)).join(" + ")||"No new readings";
     const values=[r.selectionMinimum,r.originalPlanMinimum,r.testMinimum,...Object.values(r.gains)];
     return "<tr>"+[p.week,label,r.cost,...values.map(v=>v.toFixed(4))].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("")+"</tbody></table></div>"+
   "<h4>Allowing for sampling uncertainty</h4><p>Use "+(result.inputs.visitPenalty??1)+" standard errors for original conditions and either change alone, and "+((result.inputs.visitPenalty??1)+(result.inputs.stressExtra??0))+" for both changes together. Subtract the chosen multiple of each paired gain’s standard error before comparing scenario minima on the selection paths. This is a sensitivity check, without a confidence guarantee. Test gains are unadjusted, in millimetres.</p>"+
   '<div style="overflow:auto"><table id="penaltyVisits"><thead><tr><th>Week</th><th>Selected</th><th>Cost</th><th>Adjusted score</th><th>Test minimum without penalty</th><th>Test minimum with penalty</th><th>Change</th></tr></thead><tbody>'+
   result.visitDecisions.filter(p=>p.issued===issue).map(p=>{
     const {robust,penalized:a}=p.metrics[m];
     const label=names.filter((_,i)=>a.mask&(1<<i)).join(" + ")||"No new readings";
     const values=[a.score,robust.testMinimum,a.testMinimum,a.testMinimum-robust.testMinimum];
     return "<tr>"+[p.week,label,a.cost,...values.map(v=>v.toFixed(4))].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("")+"</tbody></table></div>"+
   "<h4>Retrospective comparison on all 750 paths</h4>"+
   '<div style="overflow:auto"><table id="allVisitPlans"><thead><tr><th>Week</th><th>Included</th><th>Cost</th><th>Size error</th><th>Reading error</th><th>Budget comparison</th></tr></thead><tbody>'+rows+"</tbody></table></div>";
}
function measurementPanel(result,issue,m){
 const rows=result.omissions.filter(p=>p.issued===issue).flatMap(p=>p.metrics[m].scores.flatMap(s=>
   ["latent","reading"].map(key=>{
     const a=s[key];
     return "<tr>"+[p.week,s.omitted,key==="latent"?"Size":"Reading",a.without.toFixed(4),a.with.toFixed(4),
       (a.without-a.with).toFixed(4),a.better,a.worse,a.tied].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }))).join("");
 return "<h4>What did each week "+issue+" measurement add for "+result.omissions[0].metrics[m].metric+"?</h4>"+
   "<p>Across "+result.omissions[0].count+" fictional histories, remove one reading at this visit and keep all others through this week. Positive gain means including it reduced mean absolute error in millimetres. Better and worse count histories. These gains overlap and do not establish clinical utility.</p>"+
   '<div style="overflow:auto"><table><thead><tr><th>Target week</th><th>Omitted</th><th>Target</th><th>Without</th><th>With</th><th>Gain</th><th>Better</th><th>Worse</th><th>Tied</th></tr></thead><tbody>'+rows+"</tbody></table></div>";
}

function revisionStudy(result,update){
 const visits=result.selection.horizons;
 const records=visits.map(v=>v.recoveryData.evaluation);
 const pairs=[];
 for(let start=1;start<visits.length;start++){
   const issued=visits[start-1].week;
   const targets=visits.slice(start).map(h=>({issued,week:h.week,count:records[0].length,
     metrics:result.horizons[0].metrics.map(({metric})=>({metric,...Object.fromEntries(
       ["latent","reading"].map(key=>[key,{original:0,revised:0,better:0,worse:0,tied:0}]))}))}));
   records[0].forEach(({path,firstScan},i)=>{
     const scans=[result.inputs.anchor,{week:result.updateWeek,sizes:firstScan}];
     for(let j=0;j<start;j++)scans.push({week:visits[j].week,sizes:records[j][i].reading});
     const {future}=update({...result.inputs,scans,now:issued});
     targets.forEach((target,k)=>{
       const r=records[start+k][i];
       if(r.path!==path||future[k].week!==target.week)throw Error("Unpaired revision");
       target.metrics.forEach((metric,m)=>{
         for(const key of ["latent","reading"]){
           const a=Math.abs(r.mean[m]-r[key][m]);
           const b=Math.abs(future[k].updated[m].mean-r[key][m]);
           const score=metric[key];
           score.original+=a/target.count;
           score.revised+=b/target.count;
           score[Math.abs(a-b)<1e-10?"tied":a>b?"better":"worse"]++;
         }
       });
     });
   });
   pairs.push(...targets);
 }
 return pairs;
}
function revisionPanel(result,m){
 const rows=result.revisions.map(pair=>{
   const metric=pair.metrics[m];
   return ["latent","reading"].map(key=>{
     const s=metric[key];
     return "<tr>"+[pair.issued,pair.week,key==="latent"?"Size":"Reading",s.original.toFixed(3),s.revised.toFixed(3),
       (s.original-s.revised).toFixed(3),s.better,s.worse,s.tied].map(v=>"<td>"+v+"</td>").join("")+"</tr>";
   }).join("");
 }).join("");
 if(!rows)return "<p>Another follow-up is needed to compare revisions.</p>";
 return "<h4>Do later visits improve "+result.revisions[0].metrics[m].metric+" forecasts?</h4>"+
   "<p>Each row compares the same "+result.revisions[0].count+" fictional histories with week "+result.updateWeek+
   " forecasts. Mean absolute errors and gains are in millimetres. Positive gain means lower error. Counts compare individual errors. Readings use the second error pattern.</p>"+
   '<div style="overflow:auto"><table><thead><tr><th>Issued</th><th>Week</th><th>Target</th><th>Original</th><th>Revised</th><th>Gain</th><th>Better</th><th>Worse</th><th>Tied</th></tr></thead><tbody>'+rows+"</tbody></table></div>";
}

function pregnancyTrace(result,path,metricIndex,issued=result.updateWeek){
 const visits=result.selection.horizons;
 const start=[result.updateWeek,...visits.slice(0,-1).map(h=>h.week)].indexOf(issued);
 if(start<0)throw RangeError("Expected a visit with remaining forecasts");
 if(start>0){
   const update=typeof module==="undefined"?jointUpdate:require("./joint_update").jointUpdate;
   const first=visits[0].recoveryData.evaluation.find(r=>r.path===path);
   if(!first?.firstScan)throw RangeError("Missing initial follow-up");
   const scans=[result.inputs.anchor,{week:result.updateWeek,sizes:first.firstScan}];
   for(const h of visits.slice(0,start)){
     scans.push({week:h.week,sizes:h.recoveryData.evaluation.find(r=>r.path===path).reading});
   }
   const {future}=update({...result.inputs,scans,now:issued});
   const original=pregnancyTrace(result,path,metricIndex);
   const points=original.points.slice(start).map((p,i)=>{
     if(future[i].week!==p.week)throw Error("Forecast week mismatch");
     const {mean,low,high}=future[i].updated[metricIndex];
     const half=Math.hypot((high-low)/2,1.2815515655446004*result.inputs.noise);
     return {...p,mean,low:mean-half,high:mean+half,frozen:p.mean};
   });
   return {...original,issued,points};
 }
 const points=result.selection.horizons.map((h,j)=>{
   const entry=h.recoveryData.evaluation.find(r=>r.path===path);
   const score=result.horizons[j].metrics[metricIndex];
   if(!entry||!Number.isInteger(metricIndex)||!score)throw RangeError("Unknown evaluation path or measurement");
   const mean=entry.mean[metricIndex],half=score.reading.updated.width/2;
   return {week:h.week,mean,low:mean-half,high:mean+half,
     latent:entry.latent[metricIndex],reading:entry.reading[metricIndex]};
 });
 return {path,issued:result.updateWeek,metric:result.horizons[0].metrics[metricIndex].metric,points};
}
function tracePanel(trace,focus){
 const rows=trace.points;
 const values=rows.flatMap(r=>[r.low,r.high,r.reading,r.latent]);
 const min=Math.floor(Math.min(...values))-1,max=Math.ceil(Math.max(...values))+1;
 const y=v=>175-150*(v-min)/(max-min);
 const x=i=>rows.length===1?212:58+310*i/(rows.length-1);
 const line=key=>rows.map((r,i)=>x(i)+","+y(r[key]));
 const ticks=Array.from({length:4},(_,i)=>min+(max-min)*i/3);
 const chart='<svg role="img" aria-label="Forecast and later fictional readings in millimetres" viewBox="0 0 410 215" style="width:100%;max-width:740px;background:#10232f;border-radius:12px;font-size:13px" fill="#d6e8ea">'+
   ticks.map(v=>'<path stroke="#37505d" d="M45 '+y(v)+'H390"/><text x="39" y="'+(y(v)+4)+'" text-anchor="end">'+v.toFixed(1)+'</text>').join("")+
   '<polygon fill="#37b8bc" opacity=".22" points="'+line("low").concat(line("high").reverse()).join(" ")+'"/>'+
   '<polyline fill="none" stroke="#63e2cf" stroke-width="2" points="'+line("mean").join(" ")+'"/>'+
   rows.map((r,i)=>'<g transform="translate('+x(i)+' 0)"><path stroke="#63e2cf" d="M0 '+y(r.low)+'V'+y(r.high)+'"/>'+
     '<circle r="3" cy="'+y(r.mean)+'" fill="#63e2cf"/><rect x="-4" y="'+(y(r.latent)-4)+'" width="8" height="8" fill="none" stroke="white"/>'+
     '<circle r="5" cy="'+y(r.reading)+'" fill="#ffbd67" stroke="#122530"/><text text-anchor="middle" y="200" font-weight="'+(r.week===focus?'bold':'normal')+'">'+r.week+'</text></g>').join("")+'</svg>';
 return '<h4>'+trace.metric+' · forecast issued at week '+trace.issued+'</h4><p>Weeks across, millimetres vertically. Teal shows the selected forecast mean and middle 80% reading interval. Gold dots show later fictional readings under the second error pattern. White squares show underlying simulated size. Lines connect scored weeks for orientation only.</p>'+chart+
   '<details><summary>Values by week in millimetres</summary><div style="overflow:auto"><table><thead><tr><th>Week</th><th>Mean</th><th>Lower</th><th>Upper</th><th>Size</th><th>Reading</th>'+(rows[0].frozen===undefined?'':'<th>Original mean</th>')+'</tr></thead><tbody>'+
   rows.map(r=>'<tr><td>'+r.week+'</td>'+[r.mean,r.low,r.high,r.latent,r.reading,r.frozen].filter(v=>v!==undefined).map(v=>'<td>'+v.toFixed(2)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></details>';
}

function mountJointCohort(previous){
 const panel=document.createElement("section");
 panel.id="jointCohort";
 panel.innerHTML=`<small>PAIRED SIMULATION · FICTIONAL SIZES</small>
 <h2>When does retaining scan history help?</h2>
 <p>Start 2,000 paths from the latest complete scan. Reveal one noisy future scan to both methods. Compare their forecasts with the hidden simulated sizes at every later visit.</p>
 <p id="cohortSettings"></p>
 <label class="control">Simulated rate persistence <output id="actualPersistenceValue"></output><input type="range" id="actualPersistence" min="-1" max="1" step="0.1" value="0.5"></label>
 <label class="control">Simulated reading error · standard deviation in millimetres <output id="actualNoiseValue"></output><input type="range" id="actualNoise" min="0.5" max="10" step="0.5" value="3"></label>
 <label class="control">Reading error correlation between consecutive visits · unitless <output id="readingCorrelationValue"></output><input type="range" id="readingCorrelation" min="-1" max="1" step="0.1" value="0"></label>
 <p>Zero draws independent errors. At 1 the same error repeats for each measurement. At −1 its sign alternates. This changes only later scoring readings in this comparison. The original forecasts assume independent errors.</p>
 <label class="control">Adjusted history forecast · assumed error correlation per visit (unitless) <output id="forecastCorrelationValue"></output><input type="range" id="forecastCorrelation" min="-1" max="1" step="0.1" value="0"></label>
 <label class="control">Second test on withheld histories · error correlation per visit (unitless) <output id="testCorrelationValue"></output><input type="range" id="testCorrelation" min="-1" max="1" step="0.1" value="0"></label>
 <p>Only the second test changes. It reuses the same growth paths, first readings, random draws and fitted coefficient.</p>
 <p>The adjusted method estimates the part of the first follow-up error expected to recur. Only its predictions of later readings change. Match forecast assumptions sets both correlations to zero.</p>
 <p>Change these assumptions independently of the forecasts. Both methods share the starting spread and growth relationships above. Restart treats the new reading as a fresh starting scan.</p>
 <label class="control">Budget stress test · growth persistence (unitless) <output id="stressPersistenceValue"></output><input type="range" id="stressPersistence" min="-1" max="1" step="0.1" value="0"></label>
 <label class="control">Budget stress test · reading error standard deviation in millimetres <output id="stressNoiseValue"></output><input type="range" id="stressNoise" min="0.5" max="10" step="0.5" value="6"></label>
 <p><label>Simulation batch <select id="jointBatchNumber"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label><br>Keep the same batch to compare assumptions. Change it to redraw growth and reading errors.</p>
 <button id="matchJoint">Match forecast assumptions</button>
 <label class="control">Chance of recovering each missing history <output id="recoveryChanceValue"></output><input id="recoveryChance" type="range" min="0" max="100" value="100"></label>
 <label class="control">Chance all attempts share one outcome <output id="sharedRecoveryValue"></output><input id="sharedRecovery" type="range" min="0" max="100" value="0"></label>
 <p>In a shared trial, all attempts succeed or all fail together. Otherwise each missing history gets a separate draw. Both orders use the same outcomes across visits. Each attempt uses a slot even when it fails. No retries.</p>
 <label class="control">Attempt slots spent coordinating each additional team <output id="teamSetupValue"></output><input id="teamSetup" type="range" min="0" max="25" value="0"></label>
 <label class="control">Chance an outage stops every team <output id="networkOutageValue"></output><input id="networkOutage" type="range" min="0" max="100" value="0"></label>
 <p>Coordination and outages apply only to the team comparison below.</p>
 <fieldset><legend>Attempt limits for the four-team allocation search</legend>
 ${[1,2,3,4].map(i=>'<label class="control">Team '+i+' <output id="limitValue'+i+'"></output><input id="teamLimit'+i+'" type="range" min="0" max="25" value="25"></label>').join("")}</fieldset>
 <fieldset><legend>Recovery rates for the allocation search</legend>
 <label><input type="checkbox" id="useTeamRates"> Set separate team rates</label>
 ${[1,2,3,4].map(i=>'<label class="control">Team '+i+' success <output id="rateValue'+i+'"></output><input id="teamRate'+i+'" type="range" min="0" max="100" value="60"></label>').join("")}</fieldset>
 <label class="control">Each affected team loses this many percentage points <output id="rateDropValue"></output><input id="rateDrop" type="range" min="0" max="100" value="0"></label>
 <label class="control">Maximum teams affected together <output id="affectedTeamsValue"></output><input id="affectedTeams" type="range" min="1" max="4" value="1"></label>
 <button id="runJoint">Run 2,000 paths</button>
 <button id="exportJointStudy" disabled>Export comparison</button>
 <p id="jointStatus" role="status"></p>
 <div id="jointStudyBody" hidden>
 <label>Scored week <select id="jointHorizon"></select></label>
 <div id="jointScores"></div>
 <p>Errors, range widths, interval scores and standard errors use millimetres. Lower absolute error and interval score are better. The score adds ten times the distance outside the range to its width. Coverage targets 80% per measurement.</p>
 <p>Standard error describes sampling variation in the paired mean change under this simulation. The same paths recur across weeks. No clinical calibration.</p></div>`;
 previous.after(panel);
 mountJointModels(panel);
}

function configureJointCohort(controls){
 const run=el("runJoint"),save=el("exportJointStudy"),body=el("jointStudyBody"),status=el("jointStatus");
 const p=el("actualPersistence"),n=el("actualNoise"),select=el("jointHorizon");
 const correlation=el("readingCorrelation"),assumed=el("forecastCorrelation"),test=el("testCorrelation");
 const {anchor,now,step,persistence,noise}=controls;
 const first=anchor?anchor.week+(Math.floor((now-anchor.week)/step)+1)*step:null;
 el("cohortSettings").textContent="Forecast persistence · "+persistence.toFixed(1)+" (unitless). Assumed reading error · "+noise.toFixed(1)+" millimetres.";
 const studyInputs=()=>({...controls,actualPersistence:p.valueAsNumber,actualNoise:n.valueAsNumber,...jointBatch(controls.seed,Number(el("jointBatchNumber").value))});
 function reset(){
   for(const i of [1,2,3,4])el("limitValue"+i).value=el("teamLimit"+i).value;
   for(const i of [1,2,3,4]){
     const rate=el("teamRate"+i);
     rate.disabled=!el("useTeamRates").checked;
     if(rate.disabled)rate.value=el("recoveryChance").value;
     el("rateValue"+i).value=rate.value+"%";
   }
   el("teamSetupValue").value=el("teamSetup").value;
   el("affectedTeamsValue").value=el("affectedTeams").value;
   el("rateDropValue").value=el("rateDrop").value;
   el("networkOutageValue").value=el("networkOutage").value+"%";
   el("sharedRecoveryValue").value=el("sharedRecovery").value+"%";
   el("recoveryChanceValue").value=el("recoveryChance").value+"%";
   el("testCorrelationValue").value=test.valueAsNumber.toFixed(1);
   el("forecastCorrelationValue").value=assumed.valueAsNumber.toFixed(1);
   el("readingCorrelationValue").value=correlation.valueAsNumber.toFixed(1);
   for(const key of ["stressNoise","stressPersistence"])el(key+"Value").value=el(key).valueAsNumber.toFixed(1);
   el("actualPersistenceValue").value=p.valueAsNumber.toFixed(1);
   el("actualNoiseValue").value=n.valueAsNumber.toFixed(1);
   body.hidden=true;
   el("jointScores").replaceChildren();
   select.replaceChildren();
   save.disabled=true;
   save.onclick=select.onchange=null;
   run.disabled=!anchor||first+step>40;
   configureJointModels(studyInputs(),run.disabled||first+2*step>40);
   status.textContent=run.disabled?"Choose an earlier visit with a complete scan and room for two projected visits.":
     "Start at week "+anchor.week+" · update at week "+first+" · score from week "+(first+step)+".";
 }
 el("stressNoise").oninput=el("stressPersistence").oninput=p.oninput=n.oninput=correlation.oninput=assumed.oninput=test.oninput=el("recoveryChance").oninput=el("sharedRecovery").oninput=el("teamSetup").oninput=el("networkOutage").oninput=el("rateDrop").oninput=el("affectedTeams").oninput=reset;
 for(const i of [1,2,3,4])el("teamLimit"+i).oninput=el("teamRate"+i).oninput=reset;
 el("useTeamRates").onchange=reset;
 el("jointBatchNumber").onchange=reset;
 el("matchJoint").onclick=()=>{p.value=persistence;n.value=noise;correlation.value=assumed.value=test.value=0;reset();};
 reset();
 run.onclick=()=>{
   reset();
   const result=jointCohort({...studyInputs(),stressNoise:el("stressNoise").valueAsNumber,stressPersistence:el("stressPersistence").valueAsNumber,readingCorrelation:correlation.valueAsNumber,forecastCorrelation:assumed.valueAsNumber,testCorrelation:test.valueAsNumber,recoveryPercent:el("recoveryChance").valueAsNumber,sharedPercent:el("sharedRecovery").valueAsNumber,teamSetup:el("teamSetup").valueAsNumber,networkOutage:el("networkOutage").valueAsNumber,rateDrop:el("rateDrop").valueAsNumber,affectedTeams:el("affectedTeams").valueAsNumber,teamRates:[1,2,3,4].map(i=>el("teamRate"+i).valueAsNumber),teamLimits:[1,2,3,4].map(i=>el("teamLimit"+i).valueAsNumber)});
   for(const h of result.horizons)select.add(new Option(String(h.week),String(h.week)));
   const fmt=x=>x.toFixed(2);
   let budget=5,target=5,group=0,example=1251,traceMetric=0,issue=result.updateWeek;
   function draw(){
     const h=result.horizons[select.selectedIndex];
     const fit=result.fit;
     const held=fit.horizons[select.selectedIndex];
     const trial=result.adaptation;
     const evaluation=trial.horizons[select.selectedIndex];
     const decision=result.selection;
     const scored=decision.horizons[select.selectedIndex];
     el("jointScores").innerHTML='<section><h3>Follow one fictional pregnancy</h3><label class="control">Evaluation path <output id="impactPathValue"></output><input id="impactPath" type="range" min="1251" max="2000" value="1251"></label>'+
       '<label>Measurement <select id="traceMetric">'+h.metrics.map(a=>'<option>'+a.metric+'</option>').join("")+'</select></label><label>Forecast after week <select id="issueWeek">'+[result.updateWeek,...result.horizons.slice(0,-1).map(a=>a.week)].map(w=>'<option>'+w+'</option>').join("")+'</select></label><p>Uses all three measurements through the chosen week and assumes independent reading errors. The week selector updates the individual chart, its table and the measurement comparison.</p><div id="pregnancyTrace"></div><section><h4>Visit budget</h4><p>Fictional units per visit. Setup applies once for any nonempty combination. Earlier visits stay fixed. Lowest mean absolute size error is marked separately for each future week across 750 simulated histories. Both errors are in millimetres. This retrospective comparison cannot guide clinical orders.</p>'+[...h.metrics.map(a=>a.metric),"Setup","Budget"].map((name,i)=>'<label class="control">'+name+' <output id="visitValue'+i+'"></output><input id="visitCost'+i+'" type="range" min="0" max="'+(i===4?40:10)+'"></label>').join("")+'<label class="control">Uncertainty penalty · standard error multiplier (unitless) <output id="visitPenaltyValue"></output><input id="visitPenalty" type="range" min="0" max="4" step="0.25"></label><label class="control">Extra multiplier for combined stress only (unitless) <output id="stressExtraValue"></output><input id="stressExtra" type="range" min="0" max="4" step="0.25"></label><h4>Budget across all follow-ups</h4><label class="control">Total fictional units <output id="sequenceValue"></output><input id="sequenceBudget" type="range" min="0" max="240"></label><section><h4>Repeated disruptions</h4><p>Set a temporary limit in fictional units or close a visit. Each change becomes known at that visit. If the planned readings no longer fit, the simulator minimizes predicted interval width from the current visit onward. Later visits are assumed to have normal capacity until they arrive.</p><div id="capacityControls"></div><div id="repeatedResults"></div></section><section><h4>Shared hospital capacity</h4><label class="control">Slots per visit week <output id="hospitalSlotValue"></output><input id="hospitalSlots" type="range" min="0" max="375"></label><label>Hospital budget across all weeks (fictional units) <input id="hospitalBudget" type="number" min="0" max="90000" step="1" required></label><label class="control">First follow-up window in weeks <output id="arrivalWeeksValue"></output><input id="arrivalWeeks" type="range" min="1" max="26"></label><label><input id="useOperating" type="checkbox"> Limit slots by operators, scanners and opening time</label><section id="operatingPanel" hidden><p>One operator stays paired with one scanner. Shifts end at closing or the shift limit. A break splits working time evenly. Base slots count single measurements. Longer bookings must fit before a break or closing. No compatible time counts requests blocked by duration or pair capabilities despite remaining base slots, including those also over budget. The manual slot limit still applies. Example settings are fictional.</p><div id="operatingBase"></div><details><summary>Temporary operating changes by hospital week</summary><p>Leave blank to use the usual setting. Leave a field to apply changes.</p><div id="operatingWeeks" style="overflow:auto"></div></details></section><details id="weeklyCapacity"><summary>Change slots by hospital week</summary><p>Leave blank for the usual capacity, or enter 0 to close a week. Enter a whole number through 375 and leave the field to apply it. Overrides persist when the arrival window changes. Inactive weeks have no visits.</p><div id="weeklyInputs"></div><button type="button" id="clearWeeklySlots">Restore usual capacity</button></details><div id="hospitalResults"></div></section><div id="sequenceResults"></div><div id="visitComparison"></div></section><div id="measurementValue"></div><div id="revisionStudy"></div></section>'+'<p>The straight line extends the change from the starting scan to the first follow-up. Each comparison uses the same '+result.count+' simulated paths and scores underlying sizes first. The later scan comparison uses simulated reading noise with adjacent correlation '+result.inputs.readingCorrelation.toFixed(1)+' and widens each interval using the assumed reading error. The cohort scores below always use forecasts frozen at the first follow-up.</p>'+h.metrics.map(a=>{
       const row=(label,fn)=>'<tr><td>'+label+'</td><td>'+fn(a.baseline)+'</td><td>'+fn(a.updated)+'</td></tr>';
       return '<h3>'+a.metric+'</h3><table><thead><tr><th>Measure</th><th>Restart</th><th>History</th></tr></thead><tbody>'+
         row("Mean absolute error",x=>fmt(x.error))+row("Coverage",x=>(100*x.inside/result.count).toFixed(1)+"%")+
         row("Mean width",x=>fmt(x.width))+row("Interval score",x=>fmt(x.intervalScore))+'</tbody></table>'+
         '<p>History minus restart · '+fmt(a.change)+' millimetres<br>Standard error · '+a.standardError.toFixed(3)+
         '<br>History closer · '+a.better+' · farther · '+a.worse+' · tied · '+a.ties+'</p>'+
         '<p class="trendScore">'+h.leadWeeks+' weeks ahead · straight-line mean absolute error '+fmt(a.trend.error)+
         ' millimetres. History reduces error by '+fmt(a.trend.gain)+' millimetres on average (negative means worse).<br>History closer than straight line · '+a.trend.closer+' · farther · '+a.trend.farther+' · tied · '+a.trend.tied+'</p>'+
         '<div class="readingScore"><b>Against a noisy later scan</b><table><thead><tr><th>Measure</th><th>Restart</th><th>History</th></tr></thead><tbody>'+
         Object.entries({error:"Mean absolute error",inside:"Coverage",width:"Mean width",intervalScore:"Interval score"}).map(([k,label])=>
           '<tr><td>'+label+'</td>'+["baseline","updated"].map(key=>'<td>'+(k==="inside"?(100*a.reading[key][k]/result.count).toFixed(1)+"%":fmt(a.reading[key][k]))+'</td>').join("")+'</tr>').join("")+
         '</tbody></table><p class="adjustedReading">Adjusted history · mean absolute error '+fmt(a.reading.adjusted.error)+' millimetres · gain over history '+fmt(a.reading.adjusted.gain)+' millimetres (negative means worse) · coverage '+(100*a.reading.adjusted.inside/result.count).toFixed(1)+'% · mean width '+fmt(a.reading.adjusted.width)+' millimetres · interval score '+fmt(a.reading.adjusted.intervalScore)+' millimetres.</p><p>Straight-line mean absolute error · '+fmt(a.reading.trendError)+' millimetres. The closer method between history and restart switched on '+a.reading.reversals+' of '+result.count+' paths, excluding ties from the switch count.</p></div>';
     }).join("")+
       '<section id="heldReadings"><h3>Can earlier histories improve later scan predictions?</h3>'+
       '<p>Fitted coefficient '+fit.coefficient.toFixed(3)+' (unitless) using '+fit.training+' simulated histories through week '+fit.week+'. Scored on '+fit.testing+' separate histories at week '+held.week+'. Original and second test correlations are '+result.inputs.readingCorrelation.toFixed(1)+' and '+fit.testCorrelation.toFixed(1)+' (unitless). Errors and gains are in millimetres.</p>'+
       '<p>Mean absolute errors use the same withheld histories. Positive gain favors the fitted prediction over unadjusted history. Standard error describes variation across those histories with this fit held fixed.</p>'+
       held.metrics.map(a=>'<article><b>'+a.metric+'</b><p>History '+fmt(a.history)+' · manual '+fmt(a.manual)+' · fitted '+fmt(a.fitted)+'<br>Gain '+a.gain.toFixed(3)+' · standard error '+a.standardError.toFixed(3)+'</p><p class="shiftScore">Second test · history '+fmt(a.shifted.history)+' · manual '+fmt(a.shifted.manual)+' · fitted '+fmt(a.shifted.fitted)+'<br>Gain '+a.shifted.gain.toFixed(3)+' · standard error '+a.shifted.standardError.toFixed(3)+'</p><p>Change in gain (second minus original) '+a.contrast.change.toFixed(3)+' · paired standard error '+a.contrast.standardError.toFixed(3)+'</p></article>').join("")+'</section>'+
       '<section id="refitStudy"><h3>How much does recalibration help?</h3><p>Refit from the first 10 to 500 histories under the second error pattern through week '+trial.week+'. Compare every fit on the same final '+trial.testing+' histories at week '+evaluation.week+'. These histories also contribute to the larger comparison above.</p>'+
       '<p>Errors, gains and paired standard errors are in millimetres. Positive gain means lower mean absolute error than the frozen correction. Coefficients are unitless.</p>'+
       evaluation.metrics.map(a=>'<details><summary>'+a.metric+' · history '+fmt(a.history)+' · frozen '+fmt(a.frozen)+'</summary><div style="overflow:auto"><table><thead><tr><th>Histories</th><th>Coefficient</th><th>Error</th><th>Gain</th><th>Standard error</th></tr></thead><tbody>'+
         a.results.map((r,i)=>'<tr>'+[r.n,trial.refits[i].coefficient.toFixed(3),r.error.toFixed(3),r.gain.toFixed(3),r.standardError.toFixed(3)].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></details>').join("")+'</section>'+
       '<section id="selectedCorrection"><h3>Which correction did earlier readings favor?</h3><p><b>'+decision.choice.label+'</b> had the lowest mean absolute error across all three measurements at week '+decision.week+' on '+decision.validation+' selection histories. The same choice applies at every horizon.</p>'+
       '<details><summary>Selection errors in millimetres</summary>'+decision.candidates.map(c=>'<p>'+c.label+' · '+c.error.toFixed(3)+'</p>').join("")+'</details>'+
       '<p>Week '+scored.week+' · final '+decision.testing+' histories, excluded from fitting and selection. These are a subset of the comparison above. Positive gain favors the selected correction over frozen. All errors and gains are in millimetres.</p>'+
       scored.metrics.map(a=>'<article><b>'+a.metric+'</b><p>History '+fmt(a.history)+' · frozen '+fmt(a.frozen)+' · selected '+fmt(a.selected)+'<br>Gain '+a.gain.toFixed(3)+' · paired standard error '+a.standardError.toFixed(3)+'</p></article>').join("")+'</section>'+
       '<section id="matchedCorrection"><h3>What if selection uses the same forecast horizon?</h3><p><b>'+scored.choice.label+'</b> had the lowest pooled error using week '+scored.week+' readings from the same '+decision.validation+' selection histories. This comparison requires historical readings through that week.</p>'+
       '<details id="selectionStability"><summary>Prediction weight changed in '+scored.stability.changes+' of '+scored.omissions.length+' omission tests</summary>'+
       '<p>Each test leaves out 25 of the 250 selection histories with all their measurements. The weight is the chosen coefficient raised to the number of visits ahead. Different choices can give the same weight.</p>'+
       scored.omissions.map(o=>'<p>Omit paths '+o.first+'–'+o.last+' · '+o.label+' · unitless weight '+o.weight.toFixed(4)+'</p>').join("")+
       '<p>Prediction range across all choices above and the full selection, in millimetres over the final '+decision.testing+' histories. This measures sensitivity to omitted histories only.</p>'+
       scored.metrics.map(a=>'<p>'+a.metric+' · mean '+a.meanSpan.toFixed(4)+' · maximum '+a.maxSpan.toFixed(4)+'</p>').join("")+'</details>'+
       '<details id="missingFollowups"><summary>Missing follow-ups after unexpected readings · '+scored.systematic.label+'</summary>'+
       '<p>Remove the 25 selection histories with the largest mean absolute difference from the first follow-up forecast across three measurements. The cutoff was '+decision.missing.threshold.toFixed(3)+' millimetres. Keep all 750 evaluation histories, including '+decision.missing.high+' at or above this cutoff.</p>'+
       '<p>Positive changes mean higher mean absolute error than selection with complete histories. Values are in millimetres. This is a fictional missing-data scenario.</p>'+
       scored.systematic.metrics.map(a=>'<p>'+a.metric+' · error '+a.error.toFixed(3)+' · change overall '+a.change.toFixed(3)+' · change above or at cutoff '+(a.highChange===null?'Unavailable':a.highChange.toFixed(3))+'</p>').join("")+'</details>'+
       '<section id="recoveryStudy"><h3>What if only some follow-ups return?</h3><p>Restore histories in order of first reading discrepancy within the missing group. Compare both orders with complete selection. Positive changes mean more error, in millimetres.</p>'+
       '<label class="control">Attempts out of 25 <output id="recoveredCount"></output><input type="range" id="recoveredPaths" min="0" max="25" value="5"></label><div id="recoveryScores" aria-live="polite"></div>'+
       '<h4>Can independent teams meet the recovery target?</h4><p>Divide the same attempts evenly. Shared outcomes apply within each team. This separate calculation assumes independent teams with no added cost. It does not change the forecast trials above.</p>'+
       '<label class="control">Minimum histories needed <output id="teamTargetValue"></output><input id="teamTarget" type="range" min="1" max="25" value="5"></label>'+
       '<div style="overflow:auto"><table><thead><tr><th>Teams</th><th>Attempts per team</th><th>Zero recovered</th><th>Target met</th></tr></thead><tbody id="teamRows"></tbody></table></div>'+
       '<h4>After coordination and network outages</h4><p>Pay '+result.inputs.teamSetup+' slots per additional team before splitting the remaining attempts. With '+result.inputs.networkOutage+'% probability the entire network stops. Otherwise teams operate independently.</p>'+
       '<div style="overflow:auto"><table><thead><tr><th>Teams</th><th>Setup slots required</th><th>Attempts per team</th><th>Mean recovered</th><th>Zero recovered</th><th>Target met</th></tr></thead><tbody id="constrainedRows"></tbody></table></div>'+
       '<h4>Highest target probability within team limits</h4><p>Only active teams incur setup after the first. Team success rates · '+decision.rates.join("% / ")+'%. The equal splits above use the common rate and ignore individual limits.</p><p id="capacityChoice" aria-live="polite"></p>'+
       '<h4>What if teams fall short together?</h4><p>Maximum affected teams · '+result.inputs.affectedTeams+'. Hold each assignment fixed and lower each affected rate by '+result.inputs.rateDrop+' percentage points, stopping at zero. The alternative maximizes the lowest target probability.</p><div id="robustChoice" aria-live="polite"></div>'+
       '<h4>How do those assignments change the forecast?</h4><label>Affected teams <select id="impactGroup"><option>Original rates</option>'+decision.capacity[0].groups.map(g=>'<option>'+g.join(" + ")+'</option>').join("")+'</select></label>'+
       '<p>Take the largest first-scan discrepancies first, cycling through teams in numerical order until each load is filled. Each trial uses the same outage and team draws for both assignments. Recovered readings only affect correction selection.</p>'+
       '<div id="allocationImpact" aria-live="polite"></div>'+
       '<section id="pathComparison">'+
       '<p>Mean absolute reading errors in millimetres across 256 recovery trials. Each line compares round-robin with higher original rates first. Positive change means more error. Counts refer to all 750 evaluation paths.</p><div id="pathErrors"></div></section></section>'+
       '<details><summary>Week '+scored.week+' selection errors in millimetres</summary>'+scored.candidates.map(c=>'<p>'+c.label+' · '+c.error.toFixed(3)+'</p>').join("")+'</details>'+
       '<p>Same '+decision.testing+' evaluation histories. Positive gain means lower mean absolute error than selecting at week '+decision.week+'. All values below are in millimetres.</p>'+
       scored.metrics.map(a=>'<article><b>'+a.metric+'</b><p>Mean absolute error '+a.matched.error.toFixed(3)+' · gain '+a.matched.gain.toFixed(3)+' · paired standard error '+a.matched.standardError.toFixed(3)+'</p></article>').join("")+'</section>';
     const scenario=el("impactGroup");
     scenario.selectedIndex=group;
     scenario.onchange=()=>{
       group=scenario.selectedIndex;
       const impact=allocationImpact(result,scored.week,budget,target,group);
       el("pathComparison").hidden=!impact;
       const pathControl=el("impactPath");
       pathControl.value=String(example);
       const metricChoice=el("traceMetric");
       metricChoice.selectedIndex=traceMetric;
       const issueChoice=el("issueWeek");
       const resources=result.inputs.visitResources??[1,1,1,0,2];
       const total=el("sequenceBudget");
       total.value=el("sequenceValue").value=String(result.sequence.sequenceBudget);
       const caps=result.sequence.repeated.decisions.map(d=>d.cap);
       const weekly=el("weeklyInputs");
       const enabled=el("useOperating");
       const operating=result.inputs.operatingResources??{usual:Object.fromEntries(slotFields.map(([k,,,,v])=>[k,v])),weeks:{}};
       enabled.checked=Boolean(result.inputs.operatingResources);
       el("operatingPanel").hidden=!enabled.checked;
       const resourceFields=[...slotFields,...profileFields,...orderFields];
       function operatingField([key,label,min,max],week){
         if(min===undefined){
           const list=(week?operating.weeks[week]:operating.usual)?.[key]??[];
           return '<input type="text" id="resource'+key+week+'" data-key="'+key+'" data-week="'+week+'" aria-label="'+label+(week?" week "+week:"")+'" placeholder="'+(key.endsWith("Order")?"2, 1":"7, 3, 1")+'" value="'+list.join(", ")+'">';
         }
         const value=week?operating.weeks[week]?.[key]??"":operating.usual[key];
         return '<input type="number" style="width:6em" id="resource'+key+week+'" data-key="'+key+'" data-week="'+week+
           '" aria-label="'+label+(week?" week "+week:"")+'" min="'+min+'" max="'+max+'" step="1" value="'+value+'"'+(week?"":" required")+'>';
       }
       el("operatingBase").innerHTML='<p>For each operator and scanner group, add the codes for supported measurements. Head = 1, abdomen = 2, femur = 4. Use 0 for none or 7 for all. Each appointment needs one pair that supports every requested measurement. Base slots count time before these restrictions.</p><p>Enter capability codes in resource number order, separated by commas. To change pairings enter distinct operator or scanner numbers in priority order. For example, scanner order 2, 1 swaps scanners. Numbers above the active count are skipped. Unlisted active numbers follow in ascending order. Shifts and group restrictions stay with the pair position. Both codes and the group must allow each measurement. Omitted positions allow all. A weekly list replaces the entire usual list. Leave blank to inherit.</p>'+resourceFields.map(field=>'<label>'+field[1]+" "+operatingField(field,0)+'</label> ').join("");
       function updateOperating(){
         el("operatingPanel").hidden=!enabled.checked;
         if(enabled.checked)result.inputs.operatingResources=operating;
         else delete result.inputs.operatingResources;
         result.sequence=sequencePlan(result);
         drawSequence();
       }
       enabled.onchange=updateOperating;
       el("operatingPanel").onchange=e=>{
         const field=e.target,key=field.dataset.key,day=Number(field.dataset.week);
         if(!key)return;
         const row=day?operating.weeks[day]??{}:operating.usual;
         if(!field.checkValidity()){
           field.value=row[key]??"";
           return;
         }
         if(field.value==="")delete row[key];
         else if(field.type==="text"){
           const codes=field.value.split(",").map(v=>v.trim());
           const ordering=orderFields.some(([k])=>k===key);
           if(codes.length>375||(ordering?new Set(codes).size!==codes.length||codes.some(v=>!/^[1-9][0-9]{0,2}$/.test(v)||Number(v)>375):codes.some(v=>!/^[0-7]$/.test(v)))){
             field.value=(row[key]??[]).join(", ");
             field.setCustomValidity(ordering?"Use distinct resource numbers from 1 through 375. Previous settings retained.":"Use up to 375 comma-separated codes from 0 through 7. Previous settings retained.");
             field.reportValidity();
             field.setCustomValidity("");
             return;
           }
           row[key]=codes.map(Number);
         }else row[key]=field.valueAsNumber;
         if(day){
           if(Object.keys(row).length)operating.weeks[day]=row;
           else delete operating.weeks[day];
         }
         updateOperating();
       };
       function drawWeeklyInputs(){
         const hospital=result.sequence.hospital,overrides=result.inputs.weeklySlots??{};
         const active=new Set(hospital.rotation.rounds.map(r=>r.calendarWeek));
         const dates=[...new Set([...active,...Object.keys(overrides).map(Number)])].sort((a,b)=>a-b);
         const opDates=[...new Set([...active,...Object.keys(operating.weeks).map(Number)])].sort((a,b)=>a-b);
         el("operatingWeeks").innerHTML='<table><thead><tr><th>Week</th>'+resourceFields.map(f=>"<th>"+f[1]+"</th>").join("")+
           "</tr></thead><tbody>"+opDates.map(day=>"<tr><th>"+day+(active.has(day)?"":" (inactive)")+"</th>"+
           resourceFields.map(f=>"<td>"+operatingField(f,day)+"</td>").join("")+"</tr>").join("")+"</tbody></table>";
         weekly.innerHTML=dates.map(day=>'<label>Week '+day+(active.has(day)?"":" (inactive)")+
           ' <input style="width:6em" type="number" min="0" max="375" step="1" id="weekSlots'+day+
           '" data-week="'+day+'" placeholder="'+hospital.hospitalSlots+'" value="'+(overrides[day]??"")+'"></label> ').join("");
       }
       weekly.onchange=event=>{
         const field=event.target,day=field.dataset.week,overrides={...result.inputs.weeklySlots};
         if(!field.checkValidity()){
           field.value=overrides[day]??"";
           return;
         }
         if(field.value==="")delete overrides[day];
         else overrides[day]=field.valueAsNumber;
         result.inputs.weeklySlots=overrides;
         result.sequence=sequencePlan(result);
         drawSequence();
       };
       el("clearWeeklySlots").onclick=()=>{
         delete result.inputs.weeklySlots;
         result.sequence=sequencePlan(result);
         drawWeeklyInputs();
         drawSequence();
       };
       drawWeeklyInputs();
       const drawSequence=()=>{
         el("sequenceResults").innerHTML=sequencePanel(result.sequence);
         el("repeatedResults").innerHTML=repeatedPanel(result.sequence);
         el("hospitalResults").innerHTML=calibrationPanel(result.sequence)+monitorPanel(result.sequence)+delayedPanel(result.sequence)+inputPanel(result.sequence)+feedbackPanel(result.sequence)+noisePanel(result.sequence)+expeditePanel(result.sequence)+temporaryPanel(result.sequence)+hospitalPanel(result.sequence.hospital);
         for(let i=0;i<3;i++)el("expediteCost"+i).onchange=e=>{
           const costs=(result.inputs.expediteCosts??[1,1,1]).slice();
           if(!e.target.checkValidity()){e.target.value=costs[i];return;}
           costs[i]=e.target.valueAsNumber;
           result.inputs.expediteCosts=costs;
           result.sequence=sequencePlan(result);
           drawSequence();
         };
         for(const key of ["interruptionWeeks","reportDelayWeeks","monitorDelayWeeks","expediteSlots","expediteBudget","expediteRule"])el(key).onchange=e=>{
           if(key.startsWith("expedite")&&!e.target.checkValidity()){e.target.value=result.inputs[key]??(key==="expediteBudget"?18800:0);return;}
           if(key==="expediteRule")result.inputs[key]=e.target.value;
           else if(e.target.value==="")delete result.inputs[key];
           else result.inputs[key]=Number(e.target.value);
           result.sequence=sequencePlan(result);
           drawSequence();
         };
       };
       el("capacityControls").innerHTML=result.sequence.visits.map((v,i)=>
         '<label>Week '+v.issued+' <select id="visitCap'+i+'"><option value="">Normal</option><option value="-1">Closed</option>'+
         Array.from({length:41},(_,c)=>'<option>'+c+'</option>').join("")+'</select></label> ').join("");
       caps.forEach((cap,i)=>{
         const selector=el("visitCap"+i);
         selector.value=cap===null?"":String(cap);
         selector.onchange=()=>{
           caps[i]=selector.value===""?null:Number(selector.value);
           result.inputs.visitCaps=caps;
           result.sequence=sequencePlan(result);
           drawSequence();
         };
       });
       drawSequence();
       total.oninput=()=>{
         el("sequenceValue").value=total.value;
         result.inputs.sequenceBudget=total.valueAsNumber;
         result.sequence=sequencePlan(result);
         drawSequence();
       };
       const hospitalBudget=el("hospitalBudget");
       hospitalBudget.value=String(result.sequence.hospital.hospitalBudget);
       hospitalBudget.onchange=()=>{
         if(!hospitalBudget.checkValidity()){
           hospitalBudget.value=String(result.sequence.hospital.hospitalBudget);
           return;
         }
         result.inputs.hospitalBudget=hospitalBudget.valueAsNumber;
         result.sequence=sequencePlan(result);
         drawSequence();
       };
       const arrivals=el("arrivalWeeks");
       arrivals.value=el("arrivalWeeksValue").value=String(result.sequence.hospital.arrivalWeeks);
       arrivals.oninput=()=>{
         el("arrivalWeeksValue").value=arrivals.value;
         result.inputs.arrivalWeeks=arrivals.valueAsNumber;
         result.sequence=sequencePlan(result);
         drawWeeklyInputs();
         drawSequence();
       };
       const slots=el("hospitalSlots");
       slots.value=el("hospitalSlotValue").value=String(result.sequence.hospital.hospitalSlots);
       slots.oninput=()=>{
         el("hospitalSlotValue").value=slots.value;
         result.inputs.hospitalSlots=slots.valueAsNumber;
         result.sequence=sequencePlan(result);
         drawWeeklyInputs();
         drawSequence();
       };

       const penalty=el("visitPenalty");
       penalty.value=el("visitPenaltyValue").value=String(result.inputs.visitPenalty??1);
       const extra=el("stressExtra");
       extra.value=el("stressExtraValue").value=String(result.inputs.stressExtra??0);
       extra.oninput=penalty.oninput=()=>{
         el("stressExtraValue").value=extra.value;
         result.inputs.stressExtra=extra.valueAsNumber;
         el("visitPenaltyValue").value=penalty.value;
         result.inputs.visitPenalty=penalty.valueAsNumber;
         refreshVisitDecisions(result);
         el("visitComparison").innerHTML=visitPanel(result,issue,traceMetric);
       };
       resources.forEach((v,i)=>{
         const slider=el("visitCost"+i),value=el("visitValue"+i);
         slider.value=value.value=String(v);
         slider.oninput=()=>{
           value.value=slider.value;
           resources[i]=slider.valueAsNumber;
           result.inputs.visitResources=resources;
           result.visitPlans=visitPlans(resources);
           refreshVisitDecisions(result);
           drawSequence();
           el("visitComparison").innerHTML=visitPanel(result,issue,traceMetric);
         };
       });
       issueChoice.value=String(issue);
       issueChoice.onchange=metricChoice.onchange=()=>{
         issue=Number(issueChoice.value);
         traceMetric=metricChoice.selectedIndex;
         el("visitComparison").innerHTML=visitPanel(result,issue,traceMetric);
         el("measurementValue").innerHTML=measurementPanel(result,issue,traceMetric);
         el("revisionStudy").innerHTML=revisionPanel(result,traceMetric);
         el("pregnancyTrace").innerHTML=tracePanel(pregnancyTrace(result,example,traceMetric,issue),scored.week);
       };
       pathControl.oninput=()=>{
         example=pathControl.valueAsNumber;
         el("impactPathValue").value=String(example);
         metricChoice.onchange();
         el("pathErrors").innerHTML=impact?impact.plans.map((plan,i)=>{
           const entry=plan.individual.find(r=>r.path===example);
           return '<div class="impactExample"><b>'+(i?"Best worst case":"Original")+' · week '+impact.week+'</b>'+
             entry.metrics.map((r,m)=>{
               const a=plan.sensitivity[m];
               return '<p>'+a.metric+' · '+r.original.toFixed(5)+' → '+r.ranked.toFixed(5)+' · change '+r.change.toFixed(5)+
                 '<br>Across paths · '+a.improved+' improved · '+a.worse+' worse · '+a.tied+' tied · range '+a.minimum.toFixed(5)+' to '+a.maximum.toFixed(5)+'</p>';
             }).join("")+'</div>';
         }).join(""):"";
       };
       pathControl.oninput();
       el("allocationImpact").innerHTML=impact?
         '<p>Week '+impact.week+' · changes in mean absolute error against complete selection on the same '+decision.testing+' evaluation histories, in millimetres. Positive means worse. The subgroup uses the original discrepancy cutoff.</p>'+
         impact.plans.map((p,i)=>'<div class="impactPlan"><b>'+(i?"Best worst case":"Original")+'</b><p>Mean recovered '+p.meanRecovered.toFixed(2)+' · target met in '+p.met+' of '+impact.trials+' trials · modeled probability '+(100*p.probability).toFixed(2)+'%</p>'+
         p.metrics.map(a=>'<p>'+a.metric+' · overall '+a.change.toFixed(4)+' · subgroup '+(a.highChange===null?'Unavailable':a.highChange.toFixed(4))+'</p>').join("")+
         '<details class="orderImpact"><summary>Highest original success rate first · '+p.different+' correction choices changed</summary>'+
         '<p>Same workload and target probability. Teams in round-robin order · '+p.queue.join(", ")+'. In descending rate order · '+p.ranked.queue.join(", ")+'. Ties retain the original order.</p>'+
         '<p>Mean recovered '+p.ranked.meanRecovered.toFixed(2)+' · target met in '+p.ranked.met+' of '+impact.trials+' trials. Positive differences mean more error than round-robin order. Paired standard errors cover recovery draws only.</p>'+
         p.paired.map(a=>'<p>'+a.metric+' · difference '+a.change.toFixed(5)+' · paired standard error '+a.standardError.toFixed(5)+' millimetres</p>').join("")+'</details></div>').join(""):"Insufficient capacity.";
     };
     const slider=el("recoveredPaths");
     slider.value=String(budget);
     const goal=el("teamTarget");
     goal.value=String(target);
     goal.oninput=()=>{
       target=goal.valueAsNumber;
       el("teamTargetValue").value=String(target);
       const pct=x=>(100*x).toPrecision(4)+"%";
       const study=decision.capacity[budget],choice=study.targets[target];
       scenario.onchange();
       const alternative=study.robust[target];
       el("robustChoice").innerHTML=alternative?[choice,alternative].map((p,i)=>
         '<p><b>'+(i?"Best worst case":"Original")+'</b> · '+p.loads.join(" + ")+' attempts · original rates '+pct(p.probability)+' · worst case '+pct(p.worst)+
         '<br>Target probability by affected group · '+p.byGroup.map((v,k)=>study.groups[k].join('+')+' → '+pct(v)).join(' · ')+'</p>').join(""):"Insufficient capacity.";
       el("capacityChoice").textContent=choice?
         'Team 1 through 4 attempts · '+choice.loads.join(" + ")+' · setup '+choice.cost+' · unused '+choice.unused+' · target probability '+pct(choice.probability)+' · '+study.tested+' distinct full-load splits tested.':
         'Insufficient capacity for this target. Modeled probability 0%.';
       el("constrainedRows").innerHTML=decision.constrained[budget].map(r=>
         '<tr><td>'+r.teams+'</td><td>'+r.cost+'</td>'+(r.available===null?'<td colspan="4">Over budget</td>':
         '<td>'+r.loads.join(" + ")+'</td><td>'+r.expected.toFixed(2)+'</td><td>'+pct(r.probabilities[0])+'</td><td>'+pct(r.atLeast[target]??0)+'</td>')+'</tr>').join("");
       el("teamRows").innerHTML=decision.teams[budget].map(r=>'<tr><td>'+r.teams+'</td><td>'+r.loads.join(" + ")+'</td><td>'+pct(r.probabilities[0])+'</td><td>'+pct(r.atLeast[target]??0)+'</td></tr>').join("");
     };
     slider.oninput=()=>{
       budget=slider.valueAsNumber;
       goal.oninput();
       el("recoveredCount").value=String(budget);
       const repeated=scored.repeated.rows[budget];
       el("recoveryScores").innerHTML=scored.recovery.filter(p=>p.attempts===budget).map(p=>
         '<div class="recoveryPlan"><b>'+p.order+' · '+p.restored+' recovered in '+p.attempts+' attempts · '+p.label+'</b>'+p.metrics.map(a=>'<p>'+a.metric+' · overall '+a.change.toFixed(4)+
           ' · at or above cutoff '+(a.highChange===null?'Unavailable':a.highChange.toFixed(4))+'</p>').join("")+'</div>').join("")+
         '<h4>Repeated recovery attempts</h4><p id="recoveryRisk">Expected recoveries '+repeated.expectedRecovered.toFixed(2)+' · modeled chance of zero recoveries '+(100*repeated.zeroProbability).toPrecision(4)+'% for either order.</p><p>The two orders gave different forecast weights in '+repeated.different+' of '+scored.repeated.trials+' paired trials, including the example above. Only recovery draws vary.</p>'+
         repeated.orders.map(o=>'<div class="trialOrder"><b>'+o.order+' · mean recovered '+o.meanRecovered.toFixed(2)+' · zero recoveries in '+o.counts[0]+' trials</b>'+
           o.metrics.map(a=>'<p>'+a.metric+' · mean change in millimetres '+a.change.toFixed(4)+' · at or above cutoff '+(a.highChange===null?'Unavailable':a.highChange.toFixed(4))+'</p>').join("")+'</div>').join("");
     };
     slider.oninput();
   }
   select.onchange=draw;
   draw();
   body.hidden=false;
   save.disabled=false;
   save.onclick=()=>{
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
     link.download="joint-cohort.json";
     link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),1000);
   };
 };
}
