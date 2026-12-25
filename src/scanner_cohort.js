"use strict";

// Fixed calendars and covariance settings make the conditional means affine in
// the readings. Recover the coefficients from the production replay itself.
function earlierReports(options){
 if(!options?.study||options.study.hospital!==undefined||options.study.noiseStream===undefined)
   throw RangeError("Select a shared pregnancy study");
 return runScannerStudy(options.study,options);
}
function scannerStudy(input){return runScannerStudy(input,null);}
function scannerMargins(input,branch){
 if(!Number.isInteger(branch)||branch<0||branch>6||input.hospital!==undefined)throw RangeError("Choose a growth scenario from zero through six");
 const margins=Array.from({length:3},()=>Array.from({length:5},()=>[]));
 const study=runScannerStudy(input,null,{branch,margins});
 const last=study.example.revisions.at(-1);
 if(margins.flat().some(a=>a.length!==study.count||!a.every(Number.isFinite)))throw Error("Incomplete interval sample");
 return {margins,widths:last.metrics.map(m=>m.width),count:study.count,week:last.week};
}
function runScannerStudy(input,replay,collect=null){
 if(input.hospital!==undefined)return hospitalScannerStudy(input);
 const api=typeof module==="undefined"?{jointBatch,jointCohortData}:require("./joint_cohort");
 const {anchor,step,spread,noise,persistence,headAbdomen,headFemur,residual,seed,batch,scannerModel}=input;
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!anchor||anchor.week+3*step>40)
   throw RangeError("Three follow-ups through week 40 and a valid seed are required");
 const inputs={anchor,step,spread,noise,persistence,headAbdomen,headFemur,residual,seed,batch,scannerModel};
 const seeds=api.jointBatch(seed,batch,input.block);
 if(seeds.block)inputs.block=seeds.block;
 if(input.noiseStream!==undefined){
   const stream=input.noiseStream;
   if(!Number.isInteger(stream)||stream<0||stream>15)throw RangeError("Invalid case noise stream");
   inputs.noiseStream=stream;
   seeds.noiseSeed=(seeds.noiseSeed+Math.imul(stream,0x27d4eb2d))>>>0;
 }
 const params={anchor,step,spread,noise,persistence,headAbdomen,headFemur,residual};
 if(replay&&(![anchor.week+step,anchor.week+2*step].includes(replay.after)||
   ![-.8,0,.8].includes(replay.persistence)||![0,.25,.5,.75,1].includes(replay.correlation)||
   !Number.isInteger(replay.review)||replay.review<anchor.week+2*step||replay.review>=anchor.week+3*step||
   ![0,1,2].includes(replay.metric)))throw RangeError("Invalid reporting replay");
 const transition=replay?{after:replay.after,persistence:replay.persistence}:null;
 const draws=[];
 const capture=replay||input.noiseStream===undefined?null:(m,column)=>{draws[m]=column;};
 const {model,update,reading}=api.jointCohortData({...params,...seeds,capture,transition,now:anchor.week,actualNoise:noise,actualPersistence:persistence});
 const weeks=model.linked.slice(0,3).map(row=>row.week);
 if(weeks.length!==3||scannerModel?.scanners?.length!==2)throw RangeError("Select two scanners and three follow-up weeks");
 const immediate=weeks.slice(0,2).map(w=>Array(3).fill(w));
 const dates=input.reportWeeks===undefined?immediate:input.reportWeeks;
 if(!Array.isArray(dates)||dates.length!==2||![...dates].every((row,j)=>
   Array.isArray(row)&&row.length===3&&[...row].every(w=>w===null||
     Number.isInteger(w)&&w>=weeks[j]&&w<=40)))throw RangeError("Invalid cohort report weeks");
 inputs.reportWeeks=dates.map(row=>row.slice());
 function basis(schedule,review=weeks[1],widthOnly=false,ratePersistence=persistence){
   const arrivals=[Array(3).fill(anchor.week),...schedule];
   function predict(values){
     const scans=[anchor,...schedule.map((row,j)=>({week:weeks[j],
       sizes:row.map((w,m)=>w===null||w>review?null:values[3*j+m])}))];
     const report=update({...params,persistence:ratePersistence,now:review,scannerModel,scans,arrivals,partial:true});
     if(report.scannerForecast?.future?.[0]?.week!==weeks[2]||report.future[0]?.week!==weeks[2])
       throw Error("Review changed the target week");
     if(report.scannerForecast?.status!=="AVAILABLE")throw RangeError("Scanner forecast unavailable for these assumptions");
     const scored=report.scannerScores.visits[1].readings;
     return [...scored.map(x=>x.independent),...scored.map(x=>x.scanner),
       ...report.future[0].updated,...report.scannerForecast.future[0].updated];
   }
   const zero=predict(Array(6).fill(0));
   if(widthOnly)return zero.slice(9).map(v=>v.high-v.low);
   const weights=Array.from({length:6},(_,j)=>predict(Array.from({length:6},(_,i)=>Number(i===j)))
     .map((x,k)=>x.mean-zero[k].mean));
   for(const [v,w] of schedule.flat().entries()){
     const start=w===null||w>review?12:w>=weeks[1]?6:0;
     if(weights[v].slice(0,start).some(x=>x!==0))throw Error("Unavailable reading entered prediction");
   }
   return {zero,weights};
 }
 // On-demand replay shares the same forecast basis and disagreement
 // rule. Only the simulator receives the alternate growth transition.
 if(replay){
   const {review,metric:m,after,persistence:later,correlation,advance}=replay;
   const delayed=dates.flat().flatMap((w,v)=>w!==null&&w>review?[v]:[]);
   if(advance!=="all"&&!delayed.includes(advance))throw RangeError("Select a dated delayed report");
   const moved=advance==="all"?delayed:[advance];
   const earlier=dates.map((row,j)=>row.map((w,k)=>moved.includes(3*j+k)?review:w));
   function compile(schedule){
     const included=schedule.flat().flatMap((w,v)=>w!==null&&w<=review?[v]:[]);
     const current=basis(schedule,review);
     const alternatives=[-.8,0,.8].map(p=>p===persistence?current:basis(schedule,review,false,p));
     return values=>{
       const observed=included.map(v=>values[v]);
       const k=9+m,z=current.zero[k];
       const shift=observed.reduce((sum,x,j)=>sum+x*current.weights[included[j]][k],0);
       const mean=z.mean+shift;
       const group=classify({included,alternatives},observed,m,mean,z.high-z.low,null);
       return {mean,low:z.low+shift,high:z.high+shift,group};
     };
   }
   const baseline=compile(dates),alternative=moved.length?compile(earlier):baseline;
   const summary={original:0,earlier:0,recovered:0,lost:0,closer:0,farther:0,tied:0};
   const paths=model.paths.map((path,i)=>{
     const x=path[0].map(()=>reading(0)),z=path[1].map(()=>reading(0));
     const values=[...path[0].map((v,k)=>v+x[k]),...path[1].map((v,k)=>
       v+correlation*x[k]+Math.sqrt(1-correlation**2)*z[k])];
     const original=baseline(values),changed=alternative(values);
     const outcome=path[2][m];
     for(const f of [original,changed]){
       f.inside=f.low<=outcome&&outcome<=f.high;
       f.error=Math.abs(f.mean-outcome);
     }
     summary.original+=Number(original.inside);
     summary.earlier+=Number(changed.inside);
     summary.recovered+=Number(!original.inside&&changed.inside);
     summary.lost+=Number(original.inside&&!changed.inside);
     const diff=changed.error-original.error;
     summary[Math.abs(diff)<1e-9?"tied":diff<0?"closer":"farther"]++;
     const readings=earlier.map((row,j)=>row.map((w,k)=>w!==null&&w<=review?values[3*j+k]:null));
     return {number:i+1,readings,original,earlier:changed,outcome};
   });
   return {version:"0.224.0",inputs:{study:inputs,review,metric:m,after,persistence:later,correlation,advance},
     weeks,metrics:model.metrics,dates:earlier,summary,paths,
     scope:"Synthetic reporting replay. Weeks are gestational. Sizes and absolute errors are in millimetres. Metric and advance indices start at zero in visit then measurement order. Path numbers start at one. Readings include only values visible under earlier reporting. Original and earlier use their own cutoffs. Inside uses the middle 80% range. No queue capacity adjustment or clinical validation."};
 }
 const full=basis(immediate);
 const selected=dates.every((row,j)=>row.every(w=>w===weeks[j]))?full:basis(dates);
 const {zero,weights}=selected;
 const {sharedError,commonShare,scanners}=scannerModel;
 const assumed=sharedError*(scanners[0]===scanners[1]?1:commonShare);
 const count=model.paths.length;
 const empty=()=>({absolute:0,interval:0,inside:0,immediateAbsolute:0,timingChange:0,timingM2:0});
 const worlds=[assumed,0].map(correlation=>({correlation,targets:["reading","size"].map((target,j)=>({
   target,week:weeks[j+1],metrics:model.metrics.map(metric=>({metric,independent:empty(),scanner:empty(),
     change:0,m2:0,closer:0,farther:0,tied:0}))
 }))}));
 // Snapshot only when new evidence arrives. Never condition on the target week.
 const revisions=input.noiseStream===undefined?[]:[weeks[1],...new Set(dates.flat()
   .filter(w=>w>weeks[1]&&w<weeks[2]).sort((a,b)=>a-b))].map(week=>({
     week,coefficients:week===weeks[1]?selected:basis(dates,week),
     metrics:model.metrics.map(metric=>({metric,absolute:0,closer:0,farther:0,tied:0}))
   }));
 // Compare the same visible observations under competing forecast models.
 // The grouping function receives no targets or hidden observations.
 const forecasts=new Map();
 const bucket=()=>({count:0,absolute:0,covered:0});
 const groups=()=>({within:bucket(),beyond:bucket()});
 for(const r of revisions){
   const included=dates.flat().flatMap((w,j)=>w!==null&&w<=r.week?[j]:[]);
   const alternatives=[-.8,0,.8].map(p=>p===persistence?r.coefficients:basis(dates,r.week,false,p));
   forecasts.set(r,{included,alternatives});
   for(const stat of r.metrics)stat.sensitivity={visible:included.length,matched:groups()};
 }
 function classify(models,observed,m,reference,width,example){
   let min=reference,max=reference;
   for(const model of models.alternatives)for(let k=6+m;k<=9+m;k+=3){
     let estimate=model.zero[k].mean;
     for(let j=0;j<observed.length;j++)estimate+=model.weights[models.included[j]][k]*observed[j];
     if(example)example.means.push(estimate);
     min=Math.min(min,estimate);
     max=Math.max(max,estimate);
   }
   const span=max-min,group=span>width/2?"beyond":"within";
   if(example)Object.assign(example,{span,group});
   return group;
 }
 function scoreGroup(bucket,error,inside){
   bucket.count++;
   bucket.absolute+=error;
   bucket.covered+=Number(inside);
 }
 // Only the generated second reading changes. Keep all latent paths,
 // random draws, queues and forecast coefficients paired across the grid.
 const grid=[0,.25,.5,.75,1];
 const changes=grid.map(r=>[r-assumed,Math.sqrt(1-r*r)-Math.sqrt(1-assumed*assumed)]);
 // Replay the same standardized rate innovations from the switch onward.
 // The original first visit, observation errors and forecast stay paired.
 const growth=revisions.length?weeks.slice(0,2).flatMap(after=>[-.8,0,.8].map(p=>({
   after,persistence:p,fresh:Math.sqrt(1-p*p),delta:[0,0,0],target:[0,0,0]
 }))):[];
 const challengeIndex=growth.findIndex(b=>b.after===weeks[0]&&b.persistence===-.8);
 const independentIndex=grid.indexOf(0);
 if(revisions.length&&(challengeIndex<0||independentIndex<0))throw Error("Missing sensitivity scenario");
 const rate=typeof module==="undefined"?interval:require("./velocity").interval;
 const rates=growth.length?model.metrics.map(name=>[rate(name,weeks[0],weeks[1]),rate(name,weeks[1],weeks[2])]):[];
 function replayGrowth(i,path){
   for(let m=0;m<3;m++){
     const [second,last]=rates[m];
     const initial=draws[m][i],next=draws[m][count+i],final=draws[m][2*count+i];
     const original=persistence*initial+Math.sqrt(1-persistence**2)*next;
     for(const branch of growth){
       const p=branch.persistence;
       const d=branch.after===weeks[0]?p*initial+branch.fresh*next:original;
       const size=branch.after===weeks[0]?path[0][m]+step*(second.mean+second.spread*d):path[1][m];
       branch.delta[m]=size-path[1][m];
       branch.target[m]=size+step*(last.mean+last.spread*(p*d+branch.fresh*final));
     }
   }
 }
 // Conditional widths depend only on the observed subset under the
 // fixed covariance model. One zero-valued replay covers all paths.
 for(const {week,coefficients,metrics} of revisions){
   for(const [m,stat] of metrics.entries()){
     const current=coefficients.zero[9+m],all=full.zero[9+m];
     stat.width=current.high-current.low;
     stat.immediateWidth=all.high-all.low;
     stat.covered=0;
     stat.stress=grid.map(correlation=>({correlation,covered:0,lost:0,gained:0,absolute:0}));
     stat.growth=growth.map(({after,persistence})=>({after,persistence,covered:0,absolute:0,signed:0,
       combined:grid.map(correlation=>({correlation,groups:groups(),covered:0,lost:0,gained:0,absolute:0,signed:0}))}));
     stat.omissions=[];
   }
   for(const [visit,row] of dates.entries())for(const [m,date] of row.entries()){
     if(date===null||date>week)continue;
     const masked=dates.map(r=>r.slice());
     masked[visit][m]=null;
     const widths=basis(masked,week,true);
     metrics.forEach((stat,k)=>stat.omissions.push({week:weeks[visit],metric:model.metrics[m],width:widths[k]}));
   }
 }
 let example;
 for(const [i,path] of model.paths.entries()){
   if(growth.length)replayGrowth(i,path);
   const first=path[0].map(()=>reading(0)),fresh=path[1].map(()=>reading(0));
   for(const {correlation,targets} of worlds){
     const values=[...path[0].map((x,m)=>x+first[m]),...path[1].map((x,m)=>
       x+correlation*first[m]+Math.sqrt(1-correlation**2)*fresh[m])];
     if(revisions.length&&targets===worlds[0].targets){
       const original=[];
       for(const snapshot of revisions){
         const {week,coefficients,metrics}=snapshot;
         const models=forecasts.get(snapshot);
         const observed=models.included.map(v=>values[v]);
         // Only visible second-visit readings can change the group. A
         // switch after visit two leaves the readings identical across
         // persistence choices, even though the scored targets differ.
         const second=models.included.findIndex(v=>v>=3);
         const challenge=observed.slice();
         const lateGroups=[];
         if(i===0){
           snapshot.visible=dates.map((row,j)=>row.map((w,m)=>w===null||w>week?null:values[3*j+m]));
           snapshot.forecast=[];
         }
         for(const [m,stat] of metrics.entries()){
           lateGroups.length=0;
           const k=9+m;
           const shift=values.reduce((sum,x,v)=>sum+x*coefficients.weights[v][k],0);
           const {mean,low,high}=coefficients.zero[k];
           const err=Math.abs(path[2][m]-(mean+shift));
           if(week===weeks[1])original[m]=err;
           const diff=err-original[m];
           stat.absolute+=err;
           const truth=path[2][m],inside=truth>=low+shift&&truth<=high+shift;
           if(inside)stat.covered++;
           const sensitivity=stat.sensitivity;
           if(!i)sensitivity.means=[];
           const group=classify(models,observed,m,mean+shift,stat.width,i===0?sensitivity:null);
           scoreGroup(sensitivity.matched[group],err,inside);
           // Unreleased measurements have zero weight in this revision.
           let repeated=0,independent=0;
           for(let j=0;j<3;j++){
             const weight=coefficients.weights[j+3][k];
             repeated+=weight*first[j];
             independent+=weight*fresh[j];
           }
           for(let j=0;j<grid.length;j++){
             const row=stat.stress[j];
             const adjusted=shift+changes[j][0]*repeated+changes[j][1]*independent;
             const contains=truth>=low+adjusted&&truth<=high+adjusted;
             row.absolute+=Math.abs(truth-(mean+adjusted));
             if(collect?.branch===0&&snapshot===revisions.at(-1))
               collect.margins[m][j].push(Math.max(0,low+adjusted-truth,truth-(high+adjusted)));
             if(contains)row.covered++;
             if(inside&&!contains)row.lost++;
             if(!inside&&contains)row.gained++;
           }
           for(let j=0;j<growth.length;j++){
             const row=stat.growth[j],branch=growth[j],outcome=branch.target[m];
             let adjusted=shift;
             for(let v=0;v<3;v++)adjusted+=coefficients.weights[3+v][k]*branch.delta[v];
             const prediction=mean+adjusted;
             if(i===0)row.example={mean:prediction,outcome,sizes:[path[0][m],path[1][m]+branch.delta[m],outcome]};
             row.signed+=prediction-outcome;
             row.absolute+=Math.abs(prediction-outcome);
             const growthInside=outcome>=low+adjusted&&outcome<=high+adjusted;
             if(growthInside)row.covered++;
             // Add both changes to the conditional mean before computing
             // nonlinear errors. Compare coverage on the same changed target.
             for(let c=0;c<grid.length;c++){
               const pair=row.combined[c];
               const joint=adjusted+changes[c][0]*repeated+changes[c][1]*independent;
               const estimate=mean+joint;
               if(i===0)pair.exampleMean=estimate;
               pair.signed+=estimate-outcome;
               pair.absolute+=Math.abs(estimate-outcome);
               const contained=outcome>=low+joint&&outcome<=high+joint;
               if(collect?.branch===j+1&&snapshot===revisions.at(-1))
                 collect.margins[m][c].push(Math.max(0,low+joint-outcome,outcome-(high+joint)));
               if(contained)pair.covered++;
               let category=group;
               if(second>=0){
                 const late=branch.after===weeks[1];
                 if(late&&lateGroups[c])category=lateGroups[c];
                 else{
                   for(let a=second;a<challenge.length;a++){
                     const v=models.included[a]-3;
                     challenge[a]=observed[a]+branch.delta[v]+changes[c][0]*first[v]+changes[c][1]*fresh[v];
                   }
                   category=classify(models,challenge,m,estimate,stat.width,null);
                   if(late)lateGroups[c]=category;
                 }
               }
               scoreGroup(pair.groups[category],Math.abs(estimate-outcome),contained);
               if(growthInside&&!contained)pair.lost++;
               if(!growthInside&&contained)pair.gained++;
             }
           }
           stat[Math.abs(diff)<1e-9?"tied":diff<0?"closer":"farther"]++;
           if(i===0)snapshot.forecast.push({metric:stat.metric,mean:mean+shift,low:low+shift,high:high+shift});
         }
       }
       if(i===0){
         const {visible,forecast}=revisions[0];
         example={pathIndex:i,visible,forecast,outcome:path[2].slice(),revisions};
       }
     }
     for(const [j,target] of targets.entries())for(const [m,stat] of target.metrics.entries()){
       const y=j===0?values[3+m]:path[2][m];
       function score(key,k){
         const prediction=zero[k];
         const shift=values.reduce((s,x,v)=>s+x*weights[v][k],0);
         const err=Math.abs(y-(prediction.mean+shift));
         const outside=Math.max(0,prediction.low+shift-y,y-(prediction.high+shift));
         const reference=selected===full?err:Math.abs(y-(full.zero[k].mean+
           values.reduce((s,x,v)=>s+x*full.weights[v][k],0)));
         const row=stat[key],delta=err-reference-row.timingChange;
         row.immediateAbsolute+=reference;
         row.timingChange+=delta/(i+1);
         row.timingM2+=delta*(err-reference-row.timingChange);
         stat[key].absolute+=err;
         stat[key].interval+=prediction.high-prediction.low+10*outside;
         stat[key].inside+=Number(outside===0);
         return err;
       }
       const diff=score("scanner",j*6+m+3)-score("independent",j*6+m);
       stat[Math.abs(diff)<1e-9?"tied":diff<0?"closer":"farther"]++;
       const delta=diff-stat.change;
       stat.change+=delta/(i+1);
       stat.m2+=delta*(diff-stat.change);
     }
   }
 }
 for(const snapshot of revisions){
   delete snapshot.coefficients;
   for(const stat of snapshot.metrics){
     stat.absolute/=count;
     stat.sensitivity.changed=stat.growth[challengeIndex].combined[independentIndex].groups;
     for(const world of [stat.sensitivity.matched,...stat.growth.flatMap(b=>b.combined.map(p=>p.groups))]){
       for(const row of Object.values(world))row.absolute=row.count?row.absolute/row.count:null;
     }
     for(const row of stat.stress)row.absolute/=count;
     for(const row of stat.growth){
       row.absolute/=count;
       row.signed/=count;
       for(const pair of row.combined){
         pair.absolute/=count;
         pair.signed/=count;
       }
     }
   }
 }
 for(const world of worlds)for(const target of world.targets)for(const stat of target.metrics){
   for(const row of [stat.independent,stat.scanner]){
     for(const field of ["absolute","interval","inside","immediateAbsolute"])row[field]/=count;
     row.timingStandardError=Math.sqrt(row.timingM2/(count*(count-1)));
     delete row.timingM2;
   }
   stat.standardError=Math.sqrt(stat.m2/(count*(count-1)));
   delete stat.m2;
 }
 return {version:"0.224.0",inputs,seeds,weeks,count,worlds,...(example?{example}:{}),
   scope:"Synthetic, equally spaced visits. Original review is at the second follow-up. Example revisions include subsequent arrivals strictly before the target. Revision forecasts illustrate path zero. Revision metrics summarize scanner absolute error in millimetres across all matching-correlation paths and compare each path with its original review. Width and immediateWidth span the middle 80% size range in millimetres at review and with both visits fully reported. Omissions give widths after withholding one visible measurement. Covered counts matching paths whose simulated target was inside the review range. Sensitivity records visible follow-up reading count and path-zero means in millimetres for persistence -0.8, 0 and 0.8, each with independent then configured scanner errors. Span includes the original forecast. Beyond means span exceeds half the original middle 80% width. Matched and changed score original forecasts after grouping. Changed uses persistence -0.8 after visit one and independent scanner errors. Growth changes simulated rate persistence after a follow-up week with the forecast and scanner assumptions fixed. Signed error is forecast minus simulated size in millimetres. Growth examples use path zero. Combined rows also vary simulated scanner correlation. Their groups use the same disagreement cutoff applied to each scenario’s visible readings before scoring against its own target. Lost and gained in these rows use the same growth switch with the original scanner correlation as reference. ExampleMean is the first path forecast in millimetres. Stress varies the dimensionless correlation of generated errors between visits for the same measurement. Forecast assumptions stay fixed. Lost and gained count paired outcomes leaving and entering the middle 80% range relative to matching correlation. Absolute is mean absolute error in millimetres. Reading predictions use earlier reports only. Size predictions include review-week reports. Null means missing. Generated targets are scored even if withheld. Timing change is selected minus immediate absolute error in millimetres, averaged over paired paths. Both worlds reuse growth paths and random draws. First world matches assumed reading correlation. Second uses independent errors. Change is scanner minus independent mean absolute error in millimetres. Standard error uses paired paths. Inside is the fraction covered by the middle 80% range. No clinical validation."};
}
// Only two cutoffs affect these forecasts. A change of release week within
// one visibility window leaves both conditioning sets unchanged.
function hospitalScannerStudy({hospital,reportWeeks,...input}){
 if(reportWeeks!==undefined||!hospital||Object.keys(hospital).some(k=>
   !["capacity","backlog","other","closed","partner","surge","outageWeeks","recoverySlots","pricing"].includes(k)))
   throw RangeError("Choose either manual dates or a hospital queue");
 const budget=hospital.recoverySlots;
 if(budget!==undefined&&(!Number.isInteger(budget)||budget<1||budget>50||hospital.outageWeeks===undefined))
   throw RangeError("Recovery needs a remote outage and 1 to 50 extra slots");
 const pricing=(typeof module==="undefined"?reportPricing:require("./joint_update").reportPricing)(hospital);
 const runQueue=typeof module==="undefined"?reportQueue:require("./joint_update").reportQueue;
 const {anchor,step}=input;
 const calendar=[anchor.week,anchor.week+step,anchor.week+2*step];
 const review=calendar[2];
 const selected=runQueue(calendar,hospital);
 const result=scannerStudy({...input,reportWeeks:selected.arrivals.slice(1)});
 const signature=dates=>dates.slice(1).flat().map(w=>w===null||w>review?"-":w===review?"R":"E").join("");
 const active=signature(selected.arrivals);
 const cache=new Map([[active,result.worlds]]);
 function forecasts(arrivals){
   const key=signature(arrivals);
   if(!cache.has(key))cache.set(key,scannerStudy({...input,reportWeeks:arrivals.slice(1)}).worlds);
   return cache.get(key);
 }
 const bands=[];
 for(let capacity=0;capacity<=50;capacity++){
   const {arrivals}=runQueue(calendar,{...hospital,capacity});
   const pattern=signature(arrivals);
   if(bands.at(-1)?.pattern===pattern){
     bands.at(-1).through=capacity;
     continue;
   }

   bands.push({from:capacity,through:capacity,pattern,
     before:[...pattern].filter(c=>c==="E").length,received:6-[...pattern].filter(c=>c==="-").length,
     worlds:forecasts(arrivals)});
 }
 delete result.inputs.reportWeeks;
 result.inputs.hospital=structuredClone(hospital);
 result.reporting={...selected,review,bands,
   minimumForFullHistory:bands.find(b=>b.before===3&&b.received===6)?.from??null};
 result.scope+=" Each path is an alternative for one case in the same baseline queue. Each band varies local weekly slots only. Pattern order is head, abdomen, femur at each follow-up. E means earlier than review, R means review week, - means unavailable at review. Null queue arrivals are unreleased through week 40. Main bands exclude disruptions. Disruption counts exclude recovery.";
 const {surge,outageWeeks}=hospital;
 if(surge!==undefined||outageWeeks!==undefined){
   if(surge!==undefined&&(!surge||Object.keys(surge).some(k=>!["extra","duration"].includes(k))))
     throw RangeError("Expected extra readings and duration for the surge");
   const starts=Array.from({length:review-calendar[1]+1},(_,i)=>calendar[1]+i);
   const scenarios=[],patterns={},capacityCounts=Array(51).fill(0);
   for(const surgeStart of surge===undefined?[null]:starts){
     for(const outageStart of outageWeeks===undefined?[null]:starts){
       const pulse=surgeStart===null?undefined:{...surge,start:surgeStart};
       const outage=outageStart===null?undefined:{start:outageStart,duration:outageWeeks};
       for(let capacity=0;capacity<=50;capacity++){
         const {arrivals}=runQueue(calendar,{...hospital,capacity},pulse,outage);
         const pattern=signature(arrivals);
         if(pattern!=="EEERRR")capacityCounts[capacity]++;
         if(capacity!==hospital.capacity)continue;
         scenarios.push({surgeStart,outageStart,arrivals,pattern});
         if(!patterns[pattern])patterns[pattern]={count:0,worlds:forecasts(arrivals)};
         patterns[pattern].count++;
       }
     }
   }
   const minimum=capacityCounts.indexOf(0);
   result.reporting.disruptions={scenarios,patterns,capacityCounts,
     insufficient:capacityCounts[hospital.capacity],minimumForAll:minimum<0?null:minimum};
   if(budget!==undefined){
     const recovery={budget,patterns:{},rules:{}};
     for(const rule of ["first","restored","flex"]){
       const price=pricing?pricing.perSlot+(rule==="flex"?pricing.premium:0):null;
       const booked=pricing?Math.min(budget,Math.floor(pricing.credits/price)):null;
       const rows=[],curve=[],pricedRows=[];
       for(let limit=0;limit<=budget;limit++){
         let missed=0,used=0,afterReview=0,timely=0;
         const errors=[0,0,0];
         for(const scenario of scenarios){
           const pulse=surge?{...surge,start:scenario.surgeStart}:undefined;
           const outage={start:scenario.outageStart,duration:outageWeeks};
           const plan=limit?runQueue(calendar,hospital,pulse,outage,{rule,budget:limit}):scenario;
           const pattern=signature(plan.arrivals);
           const worlds=forecasts(plan.arrivals);
           if(pattern!=="EEERRR")missed++;
           // First reports must precede review. Second reports can arrive at review.
           for(let i=0;i<6;i++)if(pattern[i]===(i<3?"E":"R"))timely++;
           const work=[];
           for(const {week,extra} of plan.ledger??[]){
             if(!extra)continue;
             if(week<=review)used+=extra;
             else afterReview+=extra;
             if(limit===budget||limit===booked)work.push({week,extra});
           }
           for(const [m,metric] of worlds[0].targets[1].metrics.entries())
             errors[m]+=metric.scanner.absolute/scenarios.length;
           if(limit===budget||limit===booked){
             recovery.patterns[pattern]=worlds;
             const row={surgeStart:scenario.surgeStart,outageStart:scenario.outageStart,
               arrivals:plan.arrivals,pattern,work};
             if(limit===budget)rows.push(row);
             if(limit===booked)pricedRows.push(row);
           }
         }
         curve.push({limit,missed,timely,meanUsedByReview:used/scenarios.length,
           meanUsedAfterReview:afterReview/scenarios.length,errors});
       }
       recovery.rules[rule]={rows,curve,minimumForAll:curve.find(x=>!x.missed)?.limit??null};
       if(pricing){
         const point=curve[booked],cost=booked*price;
         const gained=point.timely-curve[0].timely;
         const unused=pricedRows.reduce((sum,row)=>sum+booked-row.work.reduce((n,w)=>n+w.extra,0),0);
         recovery.rules[rule].priced={price,booked,cost,unspent:pricing.credits-cost,
           meanUnused:unused/scenarios.length,rows:pricedRows,point,
           meanTimelyGain:gained/scenarios.length,
           gainPerCredit:cost?gained/(scenarios.length*cost):null,
           leastCostForMisses:price*curve.find(x=>x.missed<=point.missed).limit};
       }
     }
     result.reporting.disruptions.recovery=recovery;
     result.scope+=" Recovery curves use the selected local capacity. Each rule receives the same maximum slots per outage. Work includes the entire queue through week 40. Errors are mean absolute errors in millimetres at the third follow-up for the scanner model under matching correlation, averaged equally across start schedules.";
     if(pricing)result.scope+=" Priced bookings pay for unused slots. Timely counts each report once across all schedules against its own deadline. Gain per fictional credit compares mean timely reports to no recovery. Zero spend gives null. Least cost matches or improves the missed schedule count only.";
   }
   result.scope+=" Disruption starts span first follow-up through review inclusive, crossing both dates when both enabled. Each capacityCounts index is local slots per week and its value counts schedules missing either cutoff. Counts are unweighted scenarios, not estimated probabilities.";
 }
 return result;
}

function scannerSpending(result,rules,labels){
 const pricing=result.inputs.hospital.pricing;
 if(!pricing)return "";
 return '<section id="scannerSpending"><h4>Equal spending limits</h4><p>'+pricing.credits+
   ' fictional credits per outage. Each reservation costs '+pricing.perSlot+' credits plus '+pricing.premium+
   ' for flexible use. Each rule books as many slots as it can afford up to the slot limit. Unused bookings still cost credits.</p>'+
   '<table><thead><tr><th>Rule</th><th>Booked</th><th>Cost</th><th>Misses</th></tr></thead><tbody>'+
   rules.map(([key,{priced:p}])=>'<tr><td>'+labels[key]+'</td><td>'+p.booked+'</td><td>'+p.cost+'</td><td>'+p.point.missed+'</td></tr>').join("")+
   '</tbody></table><p>Each first report must arrive before review and each second report by review. Gain counts additional timely reports per schedule compared with no recovery. A dash means zero spending.</p>'+
   '<table><thead><tr><th>Rule</th><th>Gain</th><th>Gain per credit</th><th>Head error</th></tr></thead><tbody>'+
   rules.map(([key,{priced:p}])=>'<tr><td>'+labels[key]+'</td><td>'+p.meanTimelyGain.toFixed(2)+'</td><td>'+
     (p.gainPerCredit===null?"—":p.gainPerCredit.toFixed(3))+'</td><td>'+p.point.errors[0].toFixed(3)+'</td></tr>').join("")+
   '</tbody></table><details><summary>Unused reservations and cost</summary><p>Mean unused slots count reservations left through week 40. Minimum cost matches or improves the missed schedule count for that rule. It can yield different forecast errors.</p>'+
   rules.map(([key,{priced:p}])=>'<p>'+labels[key]+' · '+p.meanUnused.toFixed(2)+' unused slots on average · '+p.unspent+' unspent credits · minimum cost '+p.leastCostForMisses+' credits</p>').join("")+
   '</details></section>';
}

function scannerRecovery(result){
 const d=result.reporting.disruptions;
 const r=d.recovery;
 if(!r)return "";
 const labels={first:"Onset",restored:"Return",flex:"Flexible"};
 const rules=Object.entries(r.rules);
 const reference=rules[0][1].curve[0];
 const row=(name,x)=>'<tr><td>'+name+'</td><td>'+x.missed+'</td><td>'+x.meanUsedByReview.toFixed(2)+'</td><td>'+x.errors[0].toFixed(3)+'</td></tr>';
 return '<section id="scannerRecovery"><h4>Extra reporting slots</h4><p>Up to '+r.budget+
   ' extra local slots per outage. Onset offers them once when the outage starts. Return offers them once when the link returns. Flexible carries unused slots forward from onset. Each requires an open local service and work left after normal processing.</p>'+
   '<p>Misses count schedules missing either deadline out of '+d.scenarios.length+'. Used is the average number of extra slots used by review across the whole queue. Head error is week '+result.weeks[2]+' mean absolute error in millimetres for the scanner model with matching correlation.</p>'+
   '<table><thead><tr><th>Rule</th><th>Misses</th><th>Used</th><th>Head error</th></tr></thead><tbody>'+
   row("None",reference)+rules.map(([key,v])=>row(labels[key],v.curve.at(-1))).join("")+
   '</tbody></table><details><summary>Compare smaller slot budgets</summary><p>Schedules missing either deadline by slot limit.</p>'+
   '<table><thead><tr><th>Limit</th><th>Onset</th><th>Return</th><th>Flexible</th></tr></thead><tbody>'+
   r.rules.first.curve.map(({limit})=>'<tr><td>'+limit+'</td>'+rules.map(([,v])=>'<td>'+v.curve[limit].missed+'</td>').join("")+'</tr>').join("")+
   '</tbody></table></details></section>'+scannerSpending(result,rules,labels);
}

function scannerDisruptions(result){
 const d=result.reporting.disruptions;
 if(!d)return "";
 const total=d.scenarios.length;
 const minimum=d.minimumForAll===null?"No capacity through 50 slots meets both deadlines in every scenario.":
   "Fewest local slots per week meeting both deadlines in every scenario · "+d.minimumForAll+".";
 const baseline=result.worlds[0].targets[1].metrics;
 const average=m=>Object.values(d.patterns).reduce((sum,p)=>
   sum+p.count*p.worlds[0].targets[1].metrics[m].scanner.absolute,0)/total;
 const rows=[];
 for(const [capacity,count] of d.capacityCounts.entries()){
   if(rows.at(-1)?.count===count)rows.at(-1).last=capacity;
   else rows.push({first:capacity,last:capacity,count});
 }
 return '<section id="scannerDisruptions"><h4>Disrupted reporting</h4><p>'+d.insufficient+' of '+total+
   ' start schedules miss at least one deadline at '+result.inputs.hospital.capacity+' local slots per week. '+minimum+
   '</p><p>Each enabled event starts once from week '+result.weeks[0]+' through '+result.weeks[1]+'. All combinations have equal weight here. Their frequency does not estimate real-world risk.</p>'+
   '<p>Week '+result.weeks[2]+' mean absolute error in millimetres for the scanner model when the assumed correlation holds.</p>'+
   '<table><thead><tr><th>Size</th><th>Baseline</th><th>Disrupted</th></tr></thead><tbody>'+
   ["Head","Abdomen","Femur"].map((name,m)=>'<tr><td>'+name+'</td><td>'+baseline[m].scanner.absolute.toFixed(3)+'</td><td>'+average(m).toFixed(3)+'</td></tr>').join("")+
   '</tbody></table><details><summary>Missed deadlines by capacity</summary><table><thead><tr><th>Slots per week</th><th>Schedules missing a deadline</th></tr></thead><tbody>'+
   rows.map(r=>'<tr><td>'+ (r.first===r.last?r.first:r.first+'–'+r.last)+'</td><td>'+r.count+' of '+total+'</td></tr>').join("")+
   '</tbody></table></details><details><summary>Inspect start weeks</summary><p>Start weeks and report counts before and through review. A dash means the event is disabled.</p>'+
   '<table><thead><tr><th>Surge</th><th>Outage</th><th>Before</th><th>Through</th></tr></thead><tbody>'+
   d.scenarios.map(s=>'<tr><td>'+(s.surgeStart??"—")+'</td><td>'+(s.outageStart??"—")+'</td><td>'+[...s.pattern].filter(c=>c==="E").length+'</td><td>'+[...s.pattern].filter(c=>c!=="-").length+'</td></tr>').join("")+
   '</tbody></table></details></section>'+scannerRecovery(result)+'<h4>Baseline forecast comparison</h4>';
}

function scannerQueueSummary(result){
 const q=result.reporting;
 if(!q)return "";
 const dates=q.arrivals.slice(1).map((row,i)=>'<p>Week '+result.weeks[i]+' releases · '+
   row.map((w,m)=>["Head","Abdomen","Femur"][m]+' '+(w??"pending through week 40")).join(' · ')+'</p>').join("");
 const threshold=q.minimumForFullHistory===null?"Full history unavailable at 0–50 local slots per week.":
   "Fewest local slots per week for all first reports before review and all six by review · "+q.minimumForFullHistory+".";
 return '<h4>Hospital reporting capacity</h4>'+dates+'<p>'+threshold+'</p>'+
   '<details><summary>Compare local capacity</summary><p>Each row covers capacities with the same available readings. Counts show reports before and through week '+q.review+'. The last column shows week '+result.weeks[2]+' head circumference mean absolute error in millimetres for the scanner model when the assumed correlation holds.</p>'+
   '<table><thead><tr><th>Slots per week</th><th>Before</th><th>Through</th><th>Error</th></tr></thead><tbody>'+
   q.bands.map(b=>'<tr><td>'+(b.from===b.through?b.from:b.from+'–'+b.through)+'</td><td>'+b.before+'</td><td>'+b.received+'</td><td>'+b.worlds[0].targets[1].metrics[0].scanner.absolute.toFixed(3)+'</td></tr>').join("")+
   '</tbody></table></details>'+scannerDisruptions(result);
}
if(typeof module!=="undefined")module.exports={scannerStudy,earlierReports,scannerMargins};

function mountScannerStudy(host,setup){
 const {anchor,step}=setup;
 if(anchor.week+3*step>40){
   host.textContent="A cohort comparison needs three follow-up weeks through week 40. Choose an earlier starting visit or shorter spacing.";
   return;
 }
 host.innerHTML='<h3>Does scanner history help across pregnancies?</h3>'+
   '<p>Generate 2,000 paths from the first complete scan. Only the starting sizes and model controls are reused. The first two scanner selections apply to new visits at weeks '+(anchor.week+step)+' and '+(anchor.week+2*step)+'. Review occurs at the second visit. Reports arriving that week inform the later size forecast only. Missing readings remain available to the simulation for scoring only. Later case values are excluded.</p>'+
   (setup.hospital?'<p>Using the shared reporting queue on this new calendar. Each path represents one alternative pregnancy with the same workload. Partner support applies when enabled. Enabled surges and remote outages are compared separately against baseline. The slot comparison uses the full limit. Enable equal spending limits for a separate priced comparison.</p>':
   [1,2].map(j=>'<fieldset><legend>Week '+(anchor.week+j*step)+' report arrivals</legend>'+
     ["Head","Abdomen","Femur"].map((label,m)=>'<label>'+label+' <select id="studyWeek'+j+m+'">'+
       Array.from({length:41-anchor.week-j*step},(_,k)=>anchor.week+j*step+k).map(w=>'<option value="'+w+'">Week '+w+'</option>').join("")+
       '<option value="missing">Missing</option></select></label> ').join("")+'</fieldset>').join(""))+
   '<label>Random batch <select id="scannerBatch">'+[1,2,3,4,5].map(n=>'<option>'+n+'</option>').join("")+'</select></label> '+
   '<button id="runScannerStudy">Compare 2,000 paths</button> <button id="saveScannerStudy" disabled>Export comparison</button>'+
   '<div id="scannerStudyResults" aria-live="polite"></div><div id="pairedHospital"></div>';
 const output=host.querySelector("#scannerStudyResults"),save=host.querySelector("#saveScannerStudy"),batch=host.querySelector("#scannerBatch");
 const clear=()=>{output.replaceChildren();save.disabled=true;save.onclick=null;};
 for(const select of host.querySelectorAll("select"))select.onchange=clear;
 if(setup.hospital)mountSharedPregnancies(host.querySelector("#pairedHospital"),setup,batch);
 host.querySelector("#runScannerStudy").onclick=()=>{
   clear();
   try{
     const reportWeeks=setup.hospital?undefined:[1,2].map(j=>[0,1,2].map(m=>{
       const value=host.querySelector("#studyWeek"+j+m).value;
       return value==="missing"?null:Number(value);
     }));
     const result=scannerStudy({...setup,reportWeeks,batch:Number(batch.value)});
     const fmt=x=>x.toFixed(3);
     output.innerHTML=scannerQueueSummary(result)+'<p>Mean absolute errors in millimetres. Each pair uses the same paths. Negative change favors the scanner model. The paired standard error describes sampling variation in that change. Timing changes compare each model with immediate reports on identical paths. Positive timing changes mean higher error. These synthetic comparisons cannot establish clinical accuracy.</p>'+
       result.worlds.map((world,i)=>'<h4>'+(i?"Independent errors":"Assumed correlation holds")+' · '+world.correlation.toFixed(2)+'</h4>'+
         world.targets.map(t=>'<p>Week '+t.week+(t.target==="reading"?" recorded reading":" underlying size")+'</p>'+
           '<table><thead><tr><th>Size</th><th>Independent</th><th>Scanner</th></tr></thead><tbody>'+
           t.metrics.map((s,m)=>'<tr><td>'+["Head","Abdomen","Femur"][m]+'</td><td>'+fmt(s.independent.absolute)+'</td><td>'+fmt(s.scanner.absolute)+'</td></tr>').join("")+
           '</tbody></table><details><summary>Paired changes and coverage</summary>'+
           t.metrics.map(s=>'<p>'+s.metric+' · change '+fmt(s.change)+' millimetres, standard error '+fmt(s.standardError)+' millimetres. Middle 80% coverage · independent '+(100*s.independent.inside).toFixed(1)+'%, scanner '+(100*s.scanner.inside).toFixed(1)+'%.</p>').join("")+'</details><details><summary>Effect of report timing</summary>'+
           t.metrics.map(s=>'<p>'+s.metric+' · change in mean absolute error in millimetres (paired standard error in parentheses)</p>'+
             ["independent","scanner"].map(key=>key+' '+fmt(s[key].timingChange)+' ('+fmt(s[key].timingStandardError)+')').join(' · ')).join("")+'</details>').join("")).join("");
     save.disabled=false;
     save.onclick=()=>{
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));
       link.download="scanner-cohort.json";
       link.click();
       setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
   }catch(error){output.textContent=error.message;}
 };
}
