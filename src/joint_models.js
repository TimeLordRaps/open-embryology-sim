"use strict";
const persistenceModels=[-.8,0,.8];
const retentionRules=[0,.5,1];
function logTotal(scores){
 const high=Math.max(...scores);
 return high+Math.log(scores.reduce((s,x)=>s+Math.exp(x-high),0));
}
function retentionFor(inputs){
 const retention=inputs.retention===undefined ? .5 : inputs.retention;
 if(!Number.isFinite(retention)||retention<0||retention>1)throw RangeError("Invalid evidence retention");
 return retention;
}

function modelReplay(inputs,scans){
 const update=typeof module==="undefined"?jointUpdate:require("./joint_update").jointUpdate;
 const run=persistence=>{
   const evidence=[];
   const {trace}=update({...inputs,persistence,scans,now:scans.at(-1).week},x=>evidence.push(x));
   return {trace,evidence};
 };
 const models=persistenceModels.map(run);
 const fixed=models[persistenceModels.indexOf(inputs.persistence)]??run(inputs.persistence);
 const logWeights=models.map(()=>0),recent=models.map(()=>0);
 const retention=retentionFor(inputs);
 // Per-path experts share the same three filters, but retain different amounts of evidence.
 const rules=retentionRules.map(()=>models.map(()=>0));
 const support=retentionRules.map(()=>0);
 function normalize(scores=logWeights){
   const peak=Math.max(...scores);
   const scaled=scores.map(x=>Math.exp(x-peak));
   const sum=scaled.reduce((s,x)=>s+x,0);
   return scaled.map(x=>x/sum);
 }
 return fixed.trace.map(({week,forecast},j)=>{
   const before=normalize(),recentBefore=normalize(recent);
   const predictions=models.map(m=>m.trace[j].forecast.map(s=>s.mean));
   const combine=weights=>forecast.map((_,i)=>weights.reduce((s,w,k)=>s+w*predictions[k][i],0));
   const adaptive=combine(before),discounted=combine(recentBefore),equal=combine(models.map(()=>1/3));
   const ruleBefore=normalize(support);
   const ruleForecasts=rules.map(scores=>combine(normalize(scores)));
   const blend=weights=>forecast.map((_,i)=>weights.reduce((sum,w,k)=>sum+w*ruleForecasts[k][i],0));
   const automatic=blend(ruleBefore),uniformRules=blend(rules.map(()=>1/rules.length));
   const evidence=models.map(m=>m.evidence[j]);
   // Evaluate the joint scan density under each pre-scan mixture in log space.
   const predictive=rules.map(scores=>logTotal(scores.map((x,k)=>x+evidence[k]))-logTotal(scores));
   rules.forEach((scores,i)=>{
     support[i]+=predictive[i]-predictive[0];
     evidence.forEach((x,k)=>scores[k]=retentionRules[i]*scores[k]+(x-evidence[0]));
   });
   evidence.forEach((x,k)=>{
     const relative=x-evidence[0];
     logWeights[k]+=relative;
     recent[k]=retention*recent[k]+relative;
   });
   return {week,ruleBefore,ruleAfter:normalize(support),ruleForecasts,predictive,automatic,uniformRules,
     before,recentBefore,recentAfter:normalize(recent),discounted,adaptive,equal,fixed:forecast.map(s=>s.mean),predictions,evidence,after:normalize()};
 });
}

// The ranking function receives only forecasts made before the optional visit.
function scanPriority(predictions){
 return predictions[0].reduce((sum,_,m)=>{
   const means=predictions.map(row=>row[m]);
   return sum+Math.max(...means)-Math.min(...means);
 },0);
}
function scanAllocation(scores,budget,seed){
 if(!Number.isInteger(budget)||budget<0||budget>scores.length||!scores.every(Number.isFinite))
   throw RangeError("Invalid observation capacity or priority");
 let state=(seed^0x7f4a7c15)>>>0;
 const order=scores.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){
   state=(Math.imul(1664525,state)+1013904223)>>>0;
   const j=Math.floor((i+1)*state/4294967296);
   [order[i],order[j]]=[order[j],order[i]];
 }
 const chosen=ids=>ids.slice(0,budget).map(i=>i+1);
 return {lottery:chosen(order),ranked:chosen([...order].sort((a,b)=>scores[b]-scores[a]))};
}
function capacitySummary(samples,metrics,budget,seed,visitWeek,targetWeek){
 const selected=scanAllocation(samples.map(x=>x.score),budget,seed);
 const ranked=new Set(selected.ranked),lottery=new Set(selected.lottery);
 const count=samples.length;
 const results=metrics.map((metric,m)=>{
   const row={metric,none:0,all:0,ranked:0,lottery:0};
   for(const [i,s] of samples.entries()){
     const absent=s.absent[m],present=s.present[m];
     row.none+=absent;
     row.all+=present;
     row.ranked+=ranked.has(i+1)?present:absent;
     row.lottery+=lottery.has(i+1)?present:absent;
   }
   for(const key of ["none","all","ranked","lottery"])row[key]/=count;
   // Each path has inclusion probability budget/count in a uniform fixed-size draw.
   row.expectedLottery=((count-budget)*row.none+budget*row.all)/count;
   row.change=row.ranked-row.expectedLottery;
   return row;
 });
 return {budget,visitWeek,targetWeek,selected,results};
}

function* modelStudy(inputs,collectSamples=null){
 const data=typeof module==="undefined"?jointCohortData:require("./joint_cohort").jointCohortData;
 const {scanBudget}=inputs;
 if(scanBudget!==undefined&&(!Number.isInteger(scanBudget)||scanBudget<0||scanBudget>2000))
   throw RangeError("Choose a whole observation budget from 0 to 2000");
 if(inputs.hospitals!==undefined&&scanBudget===undefined)throw RangeError("Hospital study requires a slot limit");
 const samples=[];
 const {model,reading,anchor}=data(inputs);
 if(model.linked.length<3)throw RangeError("Choose a starting scan with three projected visits");
 if(inputs.transition!=null&&!model.linked.slice(0,-1).some(h=>h.week===inputs.transition.after))
   throw RangeError("Switch after a projected visit with at least one later visit");
 const retention=retentionFor(inputs);
 const count=model.paths.length;
 // Time-major draws keep the first noisy scan identical to the frozen cohort experiment.
 const visits=model.linked.map(({week},j)=>model.paths.map(path=>({week,sizes:path[j].map(reading)})));
 const weeks=model.linked.map(({week})=>({week,ruleWeights:[0,0,0],weights:[0,0,0],recentWeights:[0,0,0],metrics:model.metrics.map(metric=>({
   metric,automatic:0,uniformRules:0,pairedChange:0,m2:0,fixed:0,equal:0,adaptive:0,discounted:0,discountWins:0,discountLosses:0,closer:0,farther:0,tied:0
 }))}));
 let example;
 for(const [i,path] of model.paths.entries()){
   if(i%100===0)yield i;
   const scans=[anchor,...visits.map(column=>column[i])];
   // Forecasts receive no generator settings, transition schedule or latent sizes.
   const {step,persistence,spread,headAbdomen,headFemur,residual,noise}=inputs;
   const settings={step,persistence,spread,headAbdomen,headFemur,residual,noise,retention};
   const rows=modelReplay(settings,scans);
   if(scanBudget!==undefined){
     // Omit exactly the penultimate scan. The final forecast precedes its own reading.
     const without=modelReplay(settings,[...scans.slice(0,-2),scans.at(-1)]).at(-1);
     const errors=row=>row.automatic.map((value,m)=>Math.abs(value-path.at(-1)[m]));
     samples.push({...(collectSamples?{visits:scans.slice(1),truth:path}:{}),score:scanPriority(rows.at(-2).predictions),absent:errors(without),present:errors(rows.at(-1))});
   }
   if(i===0)example={scans,rows};
   for(const [j,row] of rows.entries()){
     const h=weeks[j];
     row.ruleBefore.forEach((w,k)=>h.ruleWeights[k]+=w);
     row.recentBefore.forEach((w,k)=>h.recentWeights[k]+=w);
     row.before.forEach((w,k)=>h.weights[k]+=w);
     for(const [m,a] of h.metrics.entries()){
       const error=key=>Math.abs(row[key][m]-path[j][m]);
       const change=error("adaptive")-error("equal");
       a.discountWins+=Number(error("discounted")<error("adaptive"));
       a.discountLosses+=Number(error("discounted")>error("adaptive"));
       const diff=error("automatic")-error("uniformRules");
       const residual=diff-a.pairedChange;
       a.pairedChange+=residual/(i+1);
       a.m2+=residual*(diff-a.pairedChange);
       for(const method of ["fixed","equal","adaptive","discounted","automatic","uniformRules"])a[method]+=error(method);
       a[change<0?"closer":change>0?"farther":"tied"]++;
     }
   }
 }
 for(const h of weeks){
   h.ruleWeights=h.ruleWeights.map(w=>w/count);
   h.recentWeights=h.recentWeights.map(w=>w/count);
   h.weights=h.weights.map(w=>w/count);
   for(const a of h.metrics){
     for(const method of ["fixed","equal","adaptive","discounted","automatic","uniformRules"])a[method]/=count;
     a.pairedStandardError=Math.sqrt(a.m2/(count*(count-1)));
     delete a.m2;
   }
 }
 const capacity=scanBudget===undefined?null:capacitySummary(samples,model.metrics,scanBudget,inputs.seed,
   weeks.at(-2).week,weeks.at(-1).week);
 if(inputs.hospitals!==undefined){
   const study=typeof module==="undefined"?hospitalStudy:require("./joint_sites").hospitalStudy;
   capacity.hospitals=study(samples,inputs.seed,scanBudget,inputs.hospitals);
   if(collectSamples)collectSamples(samples);
 }
 return {version:"0.224.0",capacity,scope:"Fictional forecasts before each scan. Mean absolute errors in millimetres. Time in weeks.",
   inputs:{...inputs,retention},count,retentionRules:[...retentionRules],candidates:[...persistenceModels],weeks,example};
}
function jointModels(inputs){
 const g=modelStudy(inputs);
 let r;
 do{r=g.next()}while(!r.done);
 return r.value;
}
if(typeof module!=="undefined")module.exports={modelReplay,jointModels,scanPriority,scanAllocation};
function mountJointModels(previous){
 const panel=document.createElement("section");
 panel.id="jointModels";
 panel.innerHTML=`<small>SEQUENTIAL FORECASTS · FICTIONAL SCANS</small>
 <h2>Which growth pattern fits so far?</h2>
 <p>Use the batch and simulation settings above. At every visit each path gets a forecast before the new reading is revealed. Then the three measurements update the weights for the next visit.</p>
 <p>Three models start with equal weight. Their unitless rate persistence is −0.8 for reversals, 0 for independent intervals and +0.8 for persistence. The fixed model uses your forecast setting.</p>
 <h3>Change growth during the simulation</h3>
 <label>Switch after <select id="switchWeek"></select></label>
 <label class="control">Simulated persistence after switch <output id="switchValue"></output><input type="range" min="-1" max="1" step="0.1" value="0.8" id="switchPersistence"></label>
 <p>The switch changes the next interval while preserving each path’s size and previous rate deviation. Forecasts receive no switch announcement.</p>
 <label class="control">Older evidence retained per visit <output id="retainValue"></output><input type="range" min="0" max="1" step="0.1" value="0.5" id="retainEvidence"></label>
 <p>Adaptive uses all previous evidence. Discounted reduces older log likelihood ratios at each visit. Zero uses only the latest scan’s evidence and 100% reproduces adaptive weights. Each underlying growth model still retains its scan history.</p>
 <p>Automatic blends three retention rules (0%, 50%, 100%) on each path. Each scan gives more weight to rules that assigned higher probability density to that reading. The retention slider only controls the separate discounted forecast.</p>
 <h3>Limited observation capacity</h3>
 <label class="control">Available slots for the second-to-last scan <output id="scanSlotsValue"></output><input id="scanSlots" type="range" min="0" max="2000" step="25" value="500"></label>
 <p>One slot supplies all three readings for one path. Compare a lottery with allocating slots where models disagree most before that visit. This synthetic exercise uses the automatic forecast and has no clinical application.</p>
 <button id="runModels">Compare 2,000 paths</button>
 <button id="stopModels" disabled>Stop</button>
 <button id="saveModels" disabled>Export model comparison</button>
 <p id="modelStatus" role="status"></p>
 <div id="modelBody" hidden>
 <div id="individualGrowth"></div>
 <div id="capacityResult"></div>
 <div id="siteStudy">${siteControls()}</div>
 <h3>All scans available</h3>
 <label>Forecast week <select id="modelWeek"></select></label>
 <div id="modelResult"></div>
 <p>Lower mean absolute error is better. Equal and adaptive forecasts combine the same three model means. The discounted forecast adds a second weighting rule. All methods use the same released scans.</p>
 <p>Weights measure relative support within this hypothetical model set. They have no clinical interpretation.</p></div>`;
 previous.after(panel);
}
let modelRevision=0;
function configureJointModels(inputs,disabled){
 const revision=++modelRevision;
 const schedule=el("switchWeek"),later=el("switchPersistence"),retain=el("retainEvidence");
 const prior=schedule.value;
 schedule.replaceChildren(new Option("No switch",""));
 if(!disabled){
   for(let w=inputs.anchor.week+inputs.step;w+inputs.step<=40;w+=inputs.step)
     if(w>inputs.now)schedule.add(new Option("Week "+w,String(w)));
   if([...schedule.options].some(o=>o.value===prior))schedule.value=prior;
 }
 schedule.disabled=disabled;
 later.disabled=!schedule.value;
 el("switchValue").value=schedule.value?later.valueAsNumber.toFixed(1):"Off";
 el("retainValue").value=Math.round(retain.valueAsNumber*100)+"%";
 const slots=el("scanSlots");
 el("scanSlotsValue").value=slots.value+" / 2,000";
 el("individualGrowth").replaceChildren();
 el("capacityResult").replaceChildren();
 clearSiteStudy();
 slots.oninput=schedule.onchange=later.oninput=retain.oninput=()=>configureJointModels(inputs,disabled);
 const transition=schedule.value?{after:Number(schedule.value),persistence:later.valueAsNumber}:null;
 const run=el("runModels"),stop=el("stopModels"),save=el("saveModels"),status=el("modelStatus");
 const body=el("modelBody"),select=el("modelWeek"),out=el("modelResult");
 run.disabled=disabled;
 stop.disabled=save.disabled=body.hidden=true;
 save.onclick=select.onchange=null;
 select.replaceChildren();
 out.replaceChildren();
 status.textContent=disabled?"Choose an earlier scan with room for three projected visits.":
   "Batch "+inputs.batch+" · simulated persistence "+inputs.actualPersistence+" · fixed persistence "+inputs.persistence+".";
 stop.onclick=()=>{configureJointModels(inputs,disabled);status.textContent="Stopped. Partial results discarded.";};
 run.onclick=async()=>{
   run.disabled=save.disabled=body.hidden=true;
   stop.disabled=false;
   select.replaceChildren();
   save.onclick=select.onchange=null;
   try{
     let replaySamples;
     const g=modelStudy({...inputs,retention:retain.valueAsNumber,transition,scanBudget:slots.valueAsNumber,hospitals:siteSettings()},
       samples=>{replaySamples=samples;});
     let r=g.next();
     while(!r.done){
       status.textContent="Compared "+r.value+" of 2,000 paths";
       await new Promise(resolve=>setTimeout(resolve,0));
       if(revision!==modelRevision)return;
       r=g.next();
     }
     const result=r.value;
     status.textContent="2,000 paths · batch "+inputs.batch+" · simulated persistence "+inputs.actualPersistence+" · fixed persistence "+inputs.persistence;
     if(transition)status.textContent+=" · after week "+transition.after+" → "+transition.persistence;
     const cap=result.capacity;
     bindIndividual(result,replaySamples);
     bindSiteStudy(result,replaySamples);
     el("capacityResult").innerHTML='<h3>Week '+cap.visitWeek+' · '+cap.budget+' slots</h3>'+
       '<p>Mean absolute error at week '+cap.targetWeek+' across 2,000 paths in millimetres. Disagreement sums the three ranges of model means in millimetres. Ties follow lottery order.</p>'+
       '<table><thead><tr><th>Allocation</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody>'+
       [["none","No slots"],["lottery","Lottery"],["expectedLottery","Lottery mean"],["ranked","Disagreement"],["all","All slots"]].map(([key,label])=>
         '<tr><td>'+label+'</td>'+cap.results.map(a=>'<td>'+a[key].toFixed(3)+'</td>').join("")+'</tr>').join("")+
       '</tbody></table><p>The lottery mean averages over all equally likely allocations at this budget. Lower error is better. Only the second-to-last visit varies.</p>';
     for(const h of result.weeks)select.add(new Option(String(h.week),String(h.week)));
     select.selectedIndex=result.weeks.length-1;
     const pct=x=>(100*x).toFixed(1)+"%";
     function draw(){
       const j=select.selectedIndex,h=result.weeks[j],example=result.example.rows[j];
       const moved=result.weeks.slice(0,j+1).some(x=>x.metrics.some(a=>a.pairedStandardError>1e-12));
       out.innerHTML='<h3>Automatic retention · week '+h.week+'</h3>'+
         '<table><thead><tr><th>Retained</th><th>Mean weight</th><th>Path 1</th></tr></thead><tbody>'+
         result.retentionRules.map((v,k)=>'<tr><td>'+pct(v)+'</td><td>'+pct(h.ruleWeights[k])+
           '<div style="background:#ffc289;height:6px;border-radius:3px;width:'+pct(h.ruleWeights[k])+'"></div></td><td>'+pct(example.ruleBefore[k])+'</td></tr>').join("")+
         '</tbody></table><p>'+(moved?'Weights use only earlier scans.':'No measurable separation from the uniform blend yet. Short schedules may end before the rules can learn.')+'</p>'+
         '<p>Compare mean absolute errors in millimetres. Uniform gives each retention rule one third of the weight.</p>'+
         '<table><thead><tr><th>Size</th><th>Uniform</th><th>Automatic</th></tr></thead><tbody>'+
         h.metrics.map((a,i)=>'<tr><td>'+["Head","Abdomen","Femur"][i]+'</td><td>'+a.uniformRules.toFixed(3)+'</td><td>'+a.automatic.toFixed(3)+'</td></tr>').join("")+
         '</tbody></table><p>Automatic minus uniform · paired change and standard error in millimetres</p>'+
         h.metrics.map(a=>'<div>'+a.metric+' · '+a.pairedChange.toFixed(4)+' ('+a.pairedStandardError.toFixed(4)+')</div>').join("")+
         '<h3>Growth model weights before week '+h.week+'</h3>'+
         '<table><thead><tr><th>Model</th><th>Adaptive</th><th>Discounted</th></tr></thead><tbody>'+
         ["Reversal","Independent","Persistent"].map((name,k)=>'<tr><td>'+name+'</td><td>'+pct(h.weights[k])+
           '<div style="background:#93e4c2;height:6px;border-radius:3px;width:'+pct(h.weights[k])+'"></div></td><td>'+pct(h.recentWeights[k])+'</td></tr>').join("")+
         '</tbody></table><p>Mean weights across all paths. Path 1 adaptive weights · '+example.before.map(pct).join(" / ")+
         '<br>Path 1 discounted weights · '+example.recentBefore.map(pct).join(" / ")+'</p><h3>Mean absolute error in millimetres</h3>'+
         h.metrics.map(a=>'<b>'+a.metric+'</b><table><thead><tr><th>Fixed</th><th>Equal</th><th>Adaptive</th></tr></thead><tbody><tr>'+
           ["fixed","equal","adaptive"].map(k=>'<td>'+a[k].toFixed(2)+'</td>').join("")+
           '</tr></tbody></table><p><b>Discounted · '+a.discounted.toFixed(2)+'</b> · change from adaptive '+(a.discounted-a.adaptive).toFixed(2)+
           '<br>Discounted versus adaptive · '+a.discountWins+' closer · '+a.discountLosses+' farther · '+(result.count-a.discountWins-a.discountLosses)+' tied<br>Adaptive versus equal · '+a.closer+' closer · '+a.farther+' farther · '+a.tied+' tied</p>').join("");
     }
     select.onchange=draw;
     draw();
     save.disabled=body.hidden=false;
     save.onclick=()=>{
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
       link.download="joint-models.json";
       link.click();
       setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
   }catch(error){status.textContent=error.message;}
   finally{if(revision===modelRevision){stop.disabled=true;run.disabled=false;}}
 };
}
