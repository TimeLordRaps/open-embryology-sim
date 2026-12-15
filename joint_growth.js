"use strict";
const jointScenarios=typeof module==="undefined"?scenarios:require("./velocity").scenarios;
const jointMetrics=typeof module==="undefined"?()=>measurements:()=>require("./growth").measurements;

function jointGrowth({anchor,now,seed,step,persistence,spread,headAbdomen,headFemur,residual,transition=null,capture=null}){
 if(![headAbdomen,headFemur,residual].every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
   throw RangeError("Correlations must be between -1 and 1");
 if(!anchor)return null;
 if(!Number.isInteger(now)||!Number.isInteger(anchor.week)||anchor.week>now||
    !Array.isArray(anchor.sizes)||anchor.sizes.length!==3||!anchor.sizes.every(Number.isFinite))
   throw RangeError("Expected three simultaneous sizes from a visible visit");
 if(Array.isArray(spread)&&(spread.length!==3||![0,1,2].every(i=>Number.isFinite(spread[i])&&spread[i]>=0&&spread[i]<=10)))
   throw RangeError("Expected three measurement spreads");
 const free=x=>Math.sqrt(1-x*x);
 const a=headAbdomen,b=headFemur,c=residual;
 const abdomenFemur=a*b+free(a)*free(b)*c;
 const seeds=[seed,(seed^0x74ac392f)>>>0,(seed^0xd1593cab)>>>0];
 const metrics=jointMetrics();
 function simulate(linked){
   const head=[],abdomen=[];
   const columns=[],ranges=[];
   for(const [m,name] of metrics.entries()){
     let k=0;
     // Share innovations before applying persistence, including elapsed unobserved steps.
     function mix(raw){
       const i=k++;
       if(m===0){head.push(raw);return raw;}
       if(m===1){abdomen.push(raw);return linked?a*head[i]+free(a)*raw:raw;}
       return linked?b*head[i]+free(b)*(c*abdomen[i]+free(c)*raw):raw;
     }
     const innovations=linked&&capture?[]:null;
     const draw=innovations?raw=>{
       const value=mix(raw);
       innovations.push(value);
       return value;
     }:mix;
     const visible=[{week:anchor.week,observed:anchor.sizes[m]}];
     if(now>anchor.week)visible.push({week:now,observed:null});
     const values=[];
     ranges.push(jointScenarios(name,visible,step,seeds[m],persistence,Array.isArray(spread)?spread[m]:spread,null,
       (week,column)=>values.push(column),draw,transition));
     if(innovations)capture(m,innovations);
     columns.push(values);
   }
   const weeks=ranges[0].map(({week},j)=>{
     const stats=ranges.map(r=>r[j]);
     let above=0,inside=0;
     for(let i=0;i<columns[0][j].length;i++){
       if(stats.every((s,m)=>columns[m][j][i]>s.center))above++;
       if(stats.every((s,m)=>columns[m][j][i]>=s.low&&columns[m][j][i]<=s.high))inside++;
     }
     return {week,stats,above,inside};
   });
   return {weeks,columns};
 }
 const trial=simulate(true);
 if(!trial.weeks.length)return null;
 const baseline=simulate(false);
 const paths=trial.columns[0][0].map((_,i)=>trial.weeks.map((_,j)=>trial.columns.map(m=>m[j][i])));
 return {version:"0.90.0",scope:"Fictional sizes and starting spread in millimetres. Time in weeks. Unitless rate correlations.",
   inputs:{anchor,now,seed,step,persistence,spread,headAbdomen,headFemur,residual,...(transition?{transition}:{})},metrics,seeds,abdomenFemur,
   independent:baseline.weeks,linked:trial.weeks,paths};
}
// Use the same rank trim in every measurement and week. Count complete paths,
// preserving ties and the simulated dependence between visits and measurements.
function jointPathBand({linked,paths}){
 const n=paths.length;
 if(!n||!linked.length)throw Error("Missing joint paths");
 const columns=linked.map((w,j)=>w.stats.map((s,m)=>{
   const values=paths.map(p=>p[j]?.[m]);
   if(!values.every(Number.isFinite)||!Number.isFinite(s.low)||!Number.isFinite(s.high)||s.low>s.high)
     throw Error("Invalid joint measurement");
   return values.sort((a,b)=>a-b);
 }));
 const ranges=trim=>columns.map((week,j)=>({week:linked[j].week,
   bounds:week.map(v=>[v[trim],v[n-1-trim]])}));
 const covers=(path,band)=>band.every(({bounds},j)=>bounds.every(([lo,hi],m)=>
   path[j][m]>=lo&&path[j][m]<=hi));
 const count=band=>paths.filter(p=>covers(p,band)).length;
 const pointwise=linked.map(w=>({bounds:w.stats.map(s=>[s.low,s.high])}));
 let low=0,high=Math.ceil(n/2);
 const target=Math.ceil(4*n/5);
 while(high-low>1){
   const mid=Math.floor((low+high)/2);
   if(count(ranges(mid))>=target)low=mid;else high=mid;
 }
 const visits=ranges(low);
 return {target,trimEachTail:low,pointwiseWholePaths:count(pointwise),wholePaths:count(visits),visits};
}
// Compare frozen ranges on a separate simulation batch. Check stream overlap
// including steps before the first displayed visit, using velocity.js recurrences.
function jointBandHoldout(fit,band,mask=0xa5937f19,priorSeeds=[],envelope=null){
 const {anchor,step,seed}=fit.inputs;
 const draws=2*fit.paths.length;
 const steps=(fit.linked.at(-1).week-anchor.week)/step;
 function separate(starts,length,next){
   const initial=new Set(starts);
   if(initial.size!==starts.length)return false;
   for(let state of starts)for(let i=1;i<length;i++){
     state=next(state);
     if(initial.has(state))return false;
   }
   return true;
 }
 const test=jointGrowth({...fit.inputs,seed:(seed^mask)>>>0});
 const starts=[...fit.seeds,...priorSeeds,...test.seeds].map(s=>s>>>0);
 if(!separate(starts,draws*steps,s=>(Math.imul(1664525,s)+1013904223)>>>0)||
    !separate(starts.map(s=>(s^0x9e3779b9)>>>0),draws,s=>(s+0x6d2b79f5)>>>0))
   return {status:"UNKNOWN",reason:"Random streams overlap"};
 if(test.linked.length!==band.visits.length||test.linked.some((w,i)=>w.week!==band.visits[i].week))
   throw Error("Mismatched evaluation visits");
 const firstExit=band.visits.map(v=>({week:v.week,count:0}));
 let pointwiseWholePaths=0,wholePaths=0;
 for(const path of test.paths){
   if(path.every((row,j)=>row.every((v,m)=>{
     const s=fit.linked[j].stats[m];
     return v>=s.low&&v<=s.high;
   })))pointwiseWholePaths++;
   const exit=path.findIndex((row,j)=>row.some((v,m)=>{
     const [lo,hi]=band.visits[j].bounds[m];
     return !(v>=lo&&v<=hi);
   }));
   if(exit<0)wholePaths++;else firstExit[exit].count++;
 }
 const result={status:"SIMULATED",seeds:test.seeds,total:test.paths.length,pointwiseWholePaths,wholePaths,firstExit};
 if(envelope)result.envelopePaths=test.paths.filter(path=>envelope.every((visit,j)=>
   visit.bounds.every(([lo,hi],m)=>lo<=path[j][m]&&path[j][m]<=hi))).length;
 return result;
}
// Use matched draws across persistence settings, disjoint streams across batches.
function jointPersistenceStudy(fit,band){
 if(fit.inputs.transition)return {status:"UNKNOWN",reason:"The comparison needs a constant starting model"};
 const masks=[0xa5937f19,0x32168dc3,0xe7f9a123,0x47c8b315];
 const settings=[...new Set([fit.inputs.persistence,-0.5,0,0.5,0.9])];
 const rows=settings.map(persistence=>({persistence,batches:[]}));
 const prior=[];
 for(const mask of masks){
   for(const row of rows){
     const inputs={...fit.inputs,persistence:row.persistence};
     const result=jointBandHoldout({...fit,inputs},band,mask,prior);
     if(result.status!=="SIMULATED")return result;
     row.batches.push(result);
   }
   prior.push(...rows[0].batches.at(-1).seeds);
 }
 // Fit each assumption with the original training draws only.
 const fitted=settings.map(persistence=>persistence===fit.inputs.persistence?band:
   jointPathBand(jointGrowth({...fit.inputs,persistence})));
 const envelope=band.visits.map(({week,bounds},j)=>({week,bounds:bounds.map((_,m)=>[
   Math.min(...fitted.map(b=>b.visits[j].bounds[m][0])),
   Math.max(...fitted.map(b=>b.visits[j].bounds[m][1]))
 ])}));
 const widths=fit.metrics.map((metric,m)=>{
   const mean=visits=>visits.reduce((sum,v)=>sum+(v.bounds[m][1]-v.bounds[m][0]),0)/visits.length;
   return {metric,original:mean(band.visits),combined:mean(envelope)};
 });
 const evaluation=settings.map(persistence=>({persistence,batches:[]}));
 // The first interval has no prior deviation. Require a persistence-dependent
 // interval on each side, with the change at a displayed projected visit.
 const offsets=[0,2,4].map(spread=>({spread,persistence:fit.inputs.persistence,batches:[]}));
 // Isolate one starting offset at a time against a common zero-offset fit.
 const zeroFit=jointGrowth({...fit.inputs,spread:0});
 const zero=jointPathBand(zeroFit);
 // Scale only from the fitting sample. Keep the resulting shift constant across visits.
 const scaledBias=fit.metrics.flatMap((metric,column)=>{
   const values=zeroFit.paths.map(path=>path[0][column]);
   const mean=values.reduce((a,b)=>a+b,0)/values.length;
   const scale=Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/values.length);
   if(!Number.isFinite(scale)||scale<=Number.EPSILON*Math.max(1,Math.abs(mean))*values.length)
     return [{metric,column,status:"UNKNOWN",reason:"No resolvable variation"}];
   return [-2,-1,0,1,2].map(multiple=>({metric,column,status:"SIMULATED",
     referenceWeek:zero.visits[0].week,scaleMillimetres:scale,multiple,
     offsetMillimetres:multiple*scale,batches:[]}));
 });
 const isolated=fit.metrics.flatMap((metric,m)=>[2,4].map(sd=>{
   const spread=fit.metrics.map((_,i)=>i===m?sd:0);
   const refit=jointPathBand(jointGrowth({...fit.inputs,spread}));
   const widths=fit.metrics.map((name,i)=>{
     const mean=b=>b.visits.reduce((sum,v)=>sum+v.bounds[i][1]-v.bounds[i][0],0)/b.visits.length;
     return {metric:name,zero:mean(zero),refit:mean(refit)};
   });
   return {metric,spread,refit,widths,batches:[]};
 }));
 // In this additive model a biased anchor translates every later prediction
 // by the same amount. Keep evaluation paths at the unbiased anchor.
 const bias=fit.metrics.flatMap((metric,m)=>[-4,-2,0,2,4].map(mm=>({
   metric,column:m,offsetMillimetres:mm,batches:[]
 })));
 const switches=[];
 for(const {week} of fit.linked.slice(0,-1)){
   if(week<fit.inputs.anchor.week+2*fit.inputs.step)continue;
   for(const [persistence,to] of [[-0.5,0.9],[0.9,-0.5]])
     switches.push({persistence,transition:{after:week,persistence:to},batches:[]});
 }
 for(const mask of [0x65218bad,0x1c274d3f]){
   for(const row of [...evaluation,...switches,...offsets]){
     const inputs={...fit.inputs,spread:row.spread??fit.inputs.spread,persistence:row.persistence,transition:row.transition??null};
     const sample=jointBandHoldout({...fit,inputs},band,mask,prior,envelope);
     if(sample.status!=="SIMULATED")return sample;
     row.batches.push(sample);
   }
   for(const row of isolated){
     const inputs={...fit.inputs,spread:row.spread};
     const result=jointBandHoldout({...fit,inputs},zero,mask,prior,row.refit.visits);
     if(result.status!=="SIMULATED")return result;
     row.batches.push({seeds:result.seeds,total:result.total,zeroPaths:result.wholePaths,refitPaths:result.envelopePaths});
   }
   const seeds=offsets[0].batches.at(-1).seeds;
   const unbiased=jointGrowth({...fit.inputs,spread:0,seed:seeds[0]});
   for(const row of [...bias,...scaledBias.filter(v=>v.status==="SIMULATED")]){
     let inside=0,below=0,above=0,other=0;
     for(const path of unbiased.paths){
       let outcome="inside";
       for(const [j,visit] of zero.visits.entries()){
         const m=row.column,[lo,hi]=visit.bounds[m];
         if(path[j][m]<lo+row.offsetMillimetres){outcome="below";break}
         if(path[j][m]>hi+row.offsetMillimetres){outcome="above";break}
         if(visit.bounds.some(([a,b],i)=>i!==m&&(path[j][i]<a||path[j][i]>b))){
           outcome="other";break;
         }
       }
       if(outcome==="inside")inside++;
       else if(outcome==="below")below++;
       else if(outcome==="above")above++;
       else other++;
     }
     row.batches.push({seeds,total:unbiased.paths.length,inside,below,above,other});
   }
   prior.push(...evaluation[0].batches.at(-1).seeds);
 }
 return {status:"SIMULATED",rows,envelope,widths,evaluation,switches,offsets,zero,isolated,bias,scaledBias};
}
// Compare only coincident future weeks. No interpolation or future scan access.
function jointMissingScan(fit,scans){
 const {anchor,now}=fit.inputs;
 const earlier=scans.filter(s=>s.week<anchor.week&&s.week<=now&&s.sizes?.length===3&&
   [0,1,2].every(i=>Number.isFinite(s.sizes[i]))).sort((a,b)=>b.week-a.week)[0];
 if(!earlier)return {status:"UNKNOWN",reason:"No earlier complete scan."};
 const prior=jointGrowth({...fit.inputs,anchor:earlier});
 const visits=[];
 for(const current of fit.linked){
   const old=prior?.linked.find(v=>v.week===current.week);
   if(!old)continue;
   visits.push({week:current.week,metrics:current.stats.map((s,i)=>({
     metric:fit.metrics[i],current:s,omitted:old.stats[i]
   }))});
 }
 return visits.length?{status:"SIMULATED",anchor:earlier,omittedWeek:anchor.week,visits}:
   {status:"UNKNOWN",reason:"No matching future weeks at this spacing."};
}
if(typeof module!=="undefined")module.exports={jointGrowth,jointPathBand,jointBandHoldout,jointPersistenceStudy,jointMissingScan};

function mountJointGrowth(){
 const panel=document.createElement("section");
 panel.id="jointGrowth";
 panel.innerHTML='<small>THREE MEASUREMENTS · FICTIONAL SCANS</small><h2>One pregnancy, three growth paths</h2>'+
   '<p>Adjust how growth rates move together. These unitless correlations apply to deviations from the model means. They are hypothetical and carry no clinical interpretation.</p>'+
   [["headAbdomen","Head and abdomen"],["headFemur","Head and femur"],["residual","Abdomen and femur after removing the shared head component"]].map(([id,label])=>
     '<label class="control">'+label+'<output id="'+id+'Value"></output><input id="'+id+'" type="range" min="-1" max="1" step="0.1" value="0"></label>').join("")+
   '<p id="jointRelationship"></p><p>Spacing, persistence and starting spread follow the settings above. Starting offsets are independent across measurements. Each comparison reuses the same random draws.</p>'+
   '<div id="jointResult" aria-live="polite"></div>'+
   '<div id="jointBand"></div>'+
   '<label class="control">Trace a joint path <output id="jointNumber"></output><input id="jointIndex" type="range" min="1" max="2000" value="1"></label>'+
   '<div id="jointTrace"></div><button id="jointSave">Export joint paths</button>';
 el("wholePath").closest("section").after(panel);
 mountJointUpdate(panel);
}

function drawJointGrowth(anchor,now,seed,scans){
 const knobs=["headAbdomen","headFemur","residual"];
 const index=el("jointIndex"),save=el("jointSave");
 const controls={anchor,now,seed,step:Number(el("spacing").value),persistence:Number(el("rho").value),spread:Number(el("startSpread").value)};
 function refresh(){
   for(const key of knobs){
     controls[key]=Number(el(key).value);
     el(key+"Value").value=controls[key].toFixed(1);
   }
   drawJointUpdate(scans,controls);
   const r=jointGrowth(controls);
   save.disabled=index.disabled=!r;
   save.onclick=index.oninput=null;
   el("jointNumber").value="";
   el("jointTrace").replaceChildren();
   el("jointBand").replaceChildren();
   el("jointRelationship").textContent="";
   if(!r){el("jointResult").textContent="No projected visits with a complete starting scan.";return;}
   el("jointRelationship").textContent="Implied abdomen and femur rate correlation · "+r.abdomenFemur.toFixed(2)+
     (Math.abs(controls.headAbdomen)===1||Math.abs(controls.headFemur)===1?" · No residual freedom remains for this pair.":"");
   const pct=n=>(100*n/r.paths.length).toFixed(1)+"%";
   el("jointResult").innerHTML='<h3>All three sizes above their model means</h3><p>Starting scan · week '+anchor.week+
     '. Each bar compares 2,000 paths. Blue uses independent rates across measurements. Gold uses your settings.</p>'+
     r.linked.map((w,j)=>'<b>Week '+w.week+'</b>'+[r.independent[j],w].map((v,i)=>
       '<div style="display:grid;grid-template-columns:1fr 4em;gap:8px;align-items:center"><div style="background:#102629;border-radius:3px"><div style="height:9px;border-radius:3px;background:'+
       (i?"#ffc289":"#70cfe6")+';width:'+pct(v.above)+'"></div></div>'+pct(v.above)+'</div>').join("")).join("")+
     '<p>Bar scale runs from zero to 100%. Being above the model mean has no assigned health meaning.</p>';
   const band=jointPathBand(r);
   const holdout=jointBandHoldout(r,band);
   const missingScan=jointMissingScan(r,scans);
   el("jointBand").innerHTML=`<h3>How many paths stay inside every range?</h3>
     <p>The separate 10th to 90th percentile ranges contain all three measurements at every projected visit
     for <strong>${band.pointwiseWholePaths} of ${r.paths.length}</strong> paths.</p>
     <p>The ranges below contain <strong>${band.wholePaths} of ${r.paths.length}</strong> complete paths.
     We trim the same number of values from each end of every sorted measurement, keeping at least 80% of paths inside.
     These shares describe the fictional sample. Coverage in real pregnancies is unknown.</p>
     <div style="overflow-x:auto"><table><caption>Whole-path ranges in millimetres</caption>
     <thead><tr><th>Week</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody>${band.visits.map(v=>
       '<tr><td>'+v.week+'</td>'+v.bounds.map(([a,b])=>'<td>'+a.toFixed(1)+'–'+b.toFixed(1)+'</td>').join("")+'</tr>').join("")}</tbody></table></div>
     <p>Displayed limits are rounded. Counts use full precision.</p>`;
   const evaluation=document.createElement("div");
   evaluation.id="jointHoldout";
   evaluation.innerHTML=holdout.status==="SIMULATED"?`<h3>Fresh simulated paths</h3>
     <p>Keeping the ranges fixed, ${holdout.pointwiseWholePaths} of ${holdout.total} new paths stayed within
     all separate ranges. <b>${holdout.wholePaths} of ${holdout.total}</b> stayed within the whole-path ranges.
     Both batches use the same fictional growth assumptions.</p>
     <table><caption>First visit outside the whole-path ranges</caption><thead><tr><th>Week</th><th>Paths</th></tr></thead>
     <tbody>${holdout.firstExit.map(v=>'<tr><td>'+v.week+'</td><td>'+v.count+'</td></tr>').join("")}</tbody></table>`:
     "Fresh path coverage unknown. "+holdout.reason+".";
   el("jointBand").append(evaluation);
   const omission=document.createElement("div");
   omission.id="jointOmission";
   omission.innerHTML="<h3>What if the latest complete scan were missing?</h3>"+(missingScan.status==="SIMULATED"?
     `<p>Compare projections starting at week ${anchor.week} with projections using only the earlier week ${missingScan.anchor.week} scan.
     Only matching future weeks appear. Each cell shows the model mean followed by the 10th to 90th percentile range, in millimetres.</p>
     <div style="overflow-x:auto"><table><thead><tr><th>Week</th><th>Measurement</th><th>Latest scan</th><th>Earlier scan only</th></tr></thead>
     <tbody>${missingScan.visits.map(v=>v.metrics.map(m=>{
       const cell=s=>'<td>'+s.center.toFixed(1)+' ('+s.low.toFixed(1)+'–'+s.high.toFixed(1)+')</td>';
       return '<tr><td>'+v.week+'</td><th scope="row">'+m.metric+'</th>'+cell(m.current)+cell(m.omitted)+'</tr>';
     }).join("")).join("")}</tbody></table></div>`:missingScan.reason);
   el("jointBand").append(omission);
   let stress=null;
   const run=document.createElement("button"),results=document.createElement("div");
   run.id="jointStressRun";
   run.textContent="Compare growth persistence across four batches";
   results.id="jointStress";
   results.setAttribute("aria-live","polite");
   el("jointBand").append(run,results);
   run.onclick=()=>{
     stress=jointPersistenceStudy(r,band);
     if(stress.status!=="SIMULATED"){results.textContent="Coverage unknown. "+stress.reason+".";return}
     const pct=x=>(100*x).toFixed(2)+"%";
     results.innerHTML=`<h3>How sensitive are the ranges to growth persistence?</h3>
       <p>Persistence is the unitless correlation of growth-rate deviations between successive intervals.
       The first row uses your setting. Each row reuses the same four batches of 2,000 fictional paths,
       including the fresh batch above. The ranges stay fixed. The minimum and maximum describe variation
       across batches under each assumption.</p>
       <div style="overflow-x:auto"><table><caption>Share inside all whole-path ranges</caption>
       <thead><tr><th>Persistence</th><th>Overall</th><th>Minimum</th><th>Maximum</th></tr></thead>
       <tbody>${stress.rows.map(row=>{
         const shares=row.batches.map(b=>b.wholePaths/b.total);
         return '<tr><th scope="row">'+row.persistence+'</th><td>'+pct(shares.reduce((a,b)=>a+b,0)/shares.length)+
           '</td><td>'+pct(Math.min(...shares))+'</td><td>'+pct(Math.max(...shares))+'</td></tr>';
       }).join("")}</tbody></table></div>
       <section id="jointEnvelope"><h3>How much wider are the combined ranges?</h3>
       <p>At each visit we took the lowest and highest limits across the persistence settings above,
       using only the original fitting draws. Wider ranges can include sizes that never occurred together.</p>
       <table><caption>Mean range width across visits in millimetres</caption>
       <thead><tr><th>Measurement</th><th>Original</th><th>Combined</th></tr></thead><tbody>
       ${stress.widths.map((v,i)=>'<tr><th scope="row">'+["Head circumference","Abdominal circumference","Femur length"][i]+
         '</th><td>'+v.original.toFixed(2)+'</td><td>'+v.combined.toFixed(2)+'</td></tr>').join("")}</tbody></table>
       <p>Two further batches test both sets of frozen ranges on the same 4,000 fresh fictional paths per setting.
       Real pregnancy coverage remains unknown.</p>
       <table id="jointValidation"><caption>Paths inside every range at every visit</caption>
       <thead><tr><th>Persistence</th><th>Original</th><th>Combined</th></tr></thead><tbody>
       ${stress.evaluation.map(row=>{
         const share=key=>pct(row.batches.reduce((s,b)=>s+b[key],0)/row.batches.reduce((s,b)=>s+b.total,0));
         return '<tr><th scope="row">'+row.persistence+'</th><td>'+share("wholePaths")+'</td><td>'+share("envelopePaths")+'</td></tr>';
       }).join("")}</tbody></table>
       <h3>What if the starting scan is less precise?</h3>
       <p>Each measurement gets an independent fictional starting offset with the standard deviation shown.
       The ranges stay fixed. These scenarios reuse the evaluation draws at your persistence setting.</p>
       <table id="jointOffsets"><caption>Complete paths inside every range</caption>
       <thead><tr><th>Standard deviation (millimetres)</th><th>Original</th><th>Combined</th></tr></thead><tbody>
       ${stress.offsets.map(row=>{
         const share=key=>pct(row.batches.reduce((s,b)=>s+b[key],0)/row.batches.reduce((s,b)=>s+b.total,0));
         return '<tr><th scope="row">'+row.spread+'</th><td>'+share("wholePaths")+'</td><td>'+share("envelopePaths")+'</td></tr>';
       }).join("")}</tbody></table>
       <h3>Which starting measurement is uncertain?</h3>
       <p>Only the named measurement has a starting offset. Compare a fit assuming no starting error
       with a fit using the specified standard deviation. Both are tested on the same 4,000 fictional paths.
       Coverage requires all three sizes at every visit. Widths average the named measurement across visits.</p>
       <div style="overflow-x:auto"><table id="jointIsolated"><caption>Starting error and range width in millimetres</caption>
       <thead><tr><th>Measurement</th><th>Standard deviation</th><th>Zero-error fit</th><th>Refitted</th>
       <th>Original width</th><th>Refitted width</th></tr></thead><tbody>
       ${stress.isolated.map(row=>{
         const share=key=>pct(row.batches.reduce((s,b)=>s+b[key],0)/row.batches.reduce((s,b)=>s+b.total,0));
         const w=row.widths.find(v=>v.metric===row.metric);
         return '<tr><th scope="row">'+row.metric+'</th><td>'+Math.max(...row.spread)+'</td><td>'+share("zeroPaths")+
           '</td><td>'+share("refitPaths")+'</td><td>'+w.zero.toFixed(2)+'</td><td>'+w.refit.toFixed(2)+'</td></tr>';
       }).join("")}</tbody></table></div>
       <h3>What if a starting measurement is consistently high or low?</h3>
       <p>Each row shifts one starting measurement by a fixed number of millimetres, with no random starting error.
       In this additive model its projected limits shift equally at every visit. The same 4,000 unshifted fictional paths
       test each scenario. Positive offsets mean the scan reads high.</p>
       <div style="overflow-x:auto"><table id="jointBias"><caption>Coverage and first exits from the shifted ranges</caption>
       <thead><tr><th>Measurement</th><th>Offset (millimetres)</th><th>Inside all ranges</th><th>Below</th><th>Above</th><th>Other</th></tr></thead>
       <tbody>${stress.bias.map(row=>{
         const sum=key=>row.batches.reduce((s,b)=>s+b[key],0);
         return '<tr><th scope="row">'+row.metric+'</th><td>'+row.offsetMillimetres+'</td><td>'+pct(sum("inside")/sum("total"))+
           '</td><td>'+sum("below")+'</td><td>'+sum("above")+'</td><td>'+sum("other")+'</td></tr>';
       }).join("")}</tbody></table></div>
       <p>Below and above count paths outside the named range at the first missed visit.
       Other counts paths where only another measurement missed at that visit.</p>
       <h3>How do equal relative offsets compare?</h3>
       <p>One unit is the standard deviation across the 2,000 simulated sizes at week ${stress.zero.visits[0].week},
       fitted with no starting error. It measures simulated spread, not scanner precision.
       Each offset stays fixed in millimetres across visits. All rows reuse the same evaluation paths.</p>
       <div style="overflow-x:auto"><table id="jointScaledBias"><caption>Coverage after scaling by each measurement’s spread</caption>
       <thead><tr><th>Measurement</th><th>Standard deviations</th><th>Offset (millimetres)</th><th>Inside every range</th></tr></thead>
       <tbody>${stress.scaledBias.map(row=>{
         const label='<tr><th scope="row">'+row.metric+'</th>';
         if(row.status==="UNKNOWN")return label+'<td colspan="3">Unknown · '+row.reason+'</td></tr>';
         const sum=key=>row.batches.reduce((s,b)=>s+b[key],0);
         return label+'<td>'+row.multiple+'</td><td>'+row.offsetMillimetres.toFixed(3)+'</td><td>'+
           pct(sum("inside")/sum("total"))+'</td></tr>';
       }).join("")}</tbody></table></div>
       <h3>What if persistence changes between visits?</h3>
       <div id="jointSwitches">${stress.switches.length?`<p>Each row switches the correlation for intervals starting
       at the listed week. We reuse the two evaluation batches and keep both sets of ranges fixed.
       The first interval has no previous rate to carry forward.</p>
       <div style="overflow-x:auto"><table><caption>Complete paths inside the ranges</caption>
       <thead><tr><th>Week</th><th>Before → after</th><th>Original</th><th>Combined</th></tr></thead>
       <tbody>${stress.switches.map(row=>{
         const share=key=>pct(row.batches.reduce((s,b)=>s+b[key],0)/row.batches.reduce((s,b)=>s+b.total,0));
         return '<tr><th scope="row">'+row.transition.after+'</th><td>'+row.persistence+' → '+row.transition.persistence+
           '</td><td>'+share("wholePaths")+'</td><td>'+share("envelopePaths")+'</td></tr>';
       }).join("")}</tbody></table></div>`:"No projected visit leaves a persistence-dependent interval on both sides."}</div></section>`;
   };
   function trace(){
     el("jointNumber").value=index.value;
     const path=r.paths[Number(index.value)-1];
     el("jointTrace").innerHTML='<table><caption>Sizes in millimetres · head and abdominal circumference, femur length</caption><thead><tr><th>Week</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody>'+
       path.map((sizes,j)=>'<tr><td>'+r.linked[j].week+'</td>'+sizes.map(v=>'<td>'+v.toFixed(1)+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
   }
   index.oninput=trace;
   trace();
   save.onclick=()=>{
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify({...r,band,holdout,missingScan,...(stress?{stress}:{}),selectedPath:Number(index.value)})],{type:"application/json"}));
     link.download="joint-growth.json";
     link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),1000);
   };
 }
 for(const id of knobs)el(id).oninput=refresh;
 el("updateNoise").oninput=()=>drawJointUpdate(scans,controls);
 refresh();
}
