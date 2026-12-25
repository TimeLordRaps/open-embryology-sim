"use strict";
const get=id=>document.getElementById(id);
const picker=get("file"),viewer=get("viewer"),menu=get("label"),main=get("sections")||document.querySelector("main");
let revision=0,activeTransport;
function transportWindow(values,dims,cursor,width){
 if(![16,32,48].includes(width)||dims.length!==3||cursor.length!==3||
    dims.some((n,i)=>!Number.isInteger(n)||n<2||!Number.isInteger(cursor[i])||cursor[i]<0||cursor[i]>=n)||
    dims.reduce((a,b)=>a*b,1)!==values.length)throw RangeError("Invalid window.");
 const size=dims.map(n=>Math.min(n,width));
 const origin=dims.map((n,i)=>Math.max(0,Math.min(n-size[i],cursor[i]-Math.floor(size[i]/2))));
 return extractBox(values,dims,cursor,origin,size);
}
function extractBox(values,dims,cursor,origin,size){
 const [w,h,d]=size,patch=new Uint16Array(w*h*d);
 for(let z=0;z<d;z++)for(let y=0;y<h;y++){
   const start=origin[0]+dims[0]*(origin[1]+y+dims[1]*(origin[2]+z));
   patch.set(values.subarray(start,start+w),w*(y+h*z));
 }
 return {patch,scope:{originXYZ:origin,dimensionsXYZ:size,sourceDimensionsXYZ:dims.slice(),
   cursorAtCaptureXYZ:cursor.slice(),boundary:"reflecting",coordinates:"zero-based local indices"}};
}
// Offline worker source consists exclusively of these bundled functions.
function stationTrial(data){
 const {mask,patch,size,spacing,label,marked,indices,compareUniform,selective,diffusivity,reach,timeCheck,branches,station}=data;
 const samples=field=>indices.map(i=>i===null?null:field[i]);
 const reference=[];
 function solve(marks){
   const frames=[];
   const {mean,...stats}=adaptiveStation(mask,patch,size,spacing,label,marks,32,(step,field)=>{
     frames.push({step,samples:samples(field)});
     if(compareUniform||timeCheck)frames.at(-1).field=field;
   },diffusivity,reach);
   for(const frame of frames)frame.seconds=frame.step/stats.steps;
   if(reach)stats.requestedSteps=32;
   return {frames,stats};
 }
 let {frames,stats}=solve(marked);
 if(timeCheck){
   const fineSteps=2*stats.steps;
   if(fineSteps>1024||fineSteps*stats.activeCells>30000000){
     stats.timeCheck={status:"UNKNOWN",reason:"work budget",fineSteps};
   }else{
     let peak=0,compared=0;
     const fine=adaptiveStation(mask,patch,size,spacing,label,marked,fineSteps,(step,field)=>{
       if(step%(fineSteps/16))return;
       const frame=frames[compared++];
       if(frame.step*2!==step)throw Error("Temporal frame mismatch");
       let maximum=0;
       for(let j=0;j<mask.length;j++)if(mask[j])
         maximum=Math.max(maximum,Math.abs(frame.field[j]-field[j]));
       peak=Math.max(peak,maximum);
       frame.timeCheck={maximum,samples:samples(field)};
     },diffusivity);
     if(compared!==17||!Number.isFinite(peak))throw Error("Invalid temporal comparison");
     stats.timeCheck={status:"COMPARED",fineSteps,peak,residualAttomoles:fine.residualAttomoles};
   }
   if(!compareUniform)for(const frame of frames)delete frame.field;
 }
 let spatialReason=null;
 if(reach&&compareUniform){
   if(stats.activeCells===stats.uniformActiveCells)spatialReason="already uniformly refined";
   else if(stats.steps*stats.uniformActiveCells>30000000)spatialReason="uniform grid exceeds work budget";
 }
 if(compareUniform&&!spatialReason){
   let uniform;
   try{
     uniform=adaptiveStation(mask,patch,size,spacing,label,mask,stats.steps,(step,field)=>{
       if(step%(stats.steps/16)===0)reference.push(field);
     },diffusivity);
   }catch(error){
     if(!reach||error.message!=="Unstable adaptive time step")throw error;
     spatialReason="uniform grid unstable at matched time step";
   }
   if(uniform){
     if(reference.length!==17||frames.some((f,i)=>f.step!==i*stats.steps/16))
       throw Error("Spatial frame mismatch");
     const threshold=1e-5,hot=new Uint8Array(mask.length);
     function compare(rows,flag){
       return rows.map((frame,i)=>{
         const field=reference[i];
         let maximum=0,sum=0,count=0;
         for(let j=0;j<mask.length;j++)if(mask[j]){
           const gap=Math.abs(frame.field[j]-field[j]);
           if(flag&&gap>threshold)hot[j]=1;
           maximum=Math.max(maximum,gap);
           sum+=gap*gap;
           count++;
         }
         delete frame.field;
         const rootMeanSquare=Math.sqrt(sum/count);
         frame.uniformComparison={maximum,rootMeanSquare,count,samples:samples(field)};
         return {maximum,rootMeanSquare};
       });
     }
     const before=compare(frames,selective);
     if(selective){
       const audit={thresholdMicromolesPerLitre:threshold,before,initialCells:stats.activeCells,
         flagged:hot.reduce((a,b)=>a+b,0),decision:"below threshold"};
       if(audit.flagged){
         const neighbors=expandStationFaces(mask,size,hot);
         const next=marked.map((m,i)=>m||neighbors[i]);
         audit.decision="no new cells";
         if(next.some((m,i)=>m!==marked[i])){
           const candidate=solve(next);
           audit.candidateCells=candidate.stats.activeCells;
           audit.after=compare(candidate.frames,false);
           const accept=preferStationGrid(before,audit.after);
           audit.decision=accept?"refined":"original retained";
           if(accept)({frames,stats}=candidate);
         }
       }
       stats.refinement=audit;
     }
     stats.uniformResidualAttomoles=uniform.residualAttomoles;
   }
 }
 if(reach){
   for(const frame of frames)delete frame.field;
   const summarize=(key,requested,reason)=>{
     if(!requested)return {status:"UNCHECKED"};
     if(reason)return {status:"UNKNOWN",reason};
     const maxima=frames.map(f=>f[key].maximum);
     if(maxima.length!==17||!maxima.every(Number.isFinite))throw Error("Invalid sensitivity series");
     const peak=Math.max(...maxima);
     return {status:"COMPARED",peak,firstPeakSeconds:frames[maxima.indexOf(peak)].seconds};
   };
   stats.sensitivity={version:1,units:"micromoles per litre",frameCount:frames.length,
     baselineSteps:stats.steps,baselineCells:stats.activeCells,
     spatial:summarize("uniformComparison",compareUniform,spatialReason),
     temporal:summarize("timeCheck",timeCheck,stats.timeCheck?.reason)};
 }
 if(branches){
   // Change only loss membership, never the active mask, transport grid or source labels.
   const selected=Uint8Array.from(patch,(id,i)=>Number(mask[i]&&id===label));
   const expanded=expandStationFaces(mask,size,selected);
   const alternate=patch.slice();
   let added=0;
   for(let i=0;i<mask.length;i++)if(expanded[i]&&!selected[i]){
     alternate[i]=label;
     added++;
   }
   const report=stats.branches={version:2,station,added,steps:stats.steps,activeCells:stats.activeCells,
     units:"micromoles per litre",baselineLossPerSecond:.1,alternateLossPerSecond:.15,
     boundary:"one active face layer",probabilities:"UNKNOWN",residualAttomoles:{}};
   const grids=[{key:null,marks:marked,steps:stats.steps,cells:stats.activeCells}];
   if(stats.sensitivity.spatial.status==="COMPARED")
     grids.push({key:"uniformComparison",marks:mask,steps:stats.steps,cells:stats.uniformActiveCells});
   if(stats.sensitivity.temporal.status==="COMPARED")
     grids.push({key:"timeCheck",marks:marked,steps:stats.timeCheck.fineSteps,cells:stats.activeCells});
   report.checkResidualsAttomoles={};
   function branch(key,labels,loss){
     for(const grid of grids){
       let n=0;
       const result=adaptiveStation(mask,labels,size,spacing,label,grid.marks,grid.steps,(step,field)=>{
         if(step%(grid.steps/16))return;
         const frame=frames[n++];
         if(frame.seconds!==step/grid.steps)throw Error("Unmatched branch frame");
         const row=grid.key?frame[grid.key]:frame;
         row.branches??={};
         row.branches[key]=samples(field);
       },diffusivity,false,loss);
       if(n!==17||result.activeCells!==grid.cells)throw Error("Unmatched station grid");
       if(grid.key){
         report.checkResidualsAttomoles[grid.key]??={};
         report.checkResidualsAttomoles[grid.key][key]=result.residualAttomoles;
       }else report.residualAttomoles[key]=result.residualAttomoles;
     }
   }
   branch("loss",patch,.15);
   if(added){
     branch("boundary",alternate,.1);
     branch("joint",alternate,.15);
     report.status="COMPARED";
   }else{
     report.status="LOSS_ONLY";
     report.reason="no included neighbors to add";
   }
 }
 if(branches){
   const counts=stats.branches.postStartCounts={};
   for(const frame of frames){
     frame.effects=stationEffects(frame,station);
     if(frame.step===0)continue;
     for(const [key,e] of Object.entries(frame.effects)){
       const tally=counts[key]??={};
       tally[e.status]=(tally[e.status]??0)+1;
     }
   }
 }
 return {frames,stats};
}
function stationGridTrial(data){
 let extraFrames;
 const {frames,stats}=stationTrial(data);
 if(data.pairGrids){
   const report=stats.gridPair={version:1,status:"UNKNOWN",originalLayers:data.layers};
   const marks=expandStationFaces(data.mask,data.size,data.marked);
   if(data.layers>=8)report.reason="layer limit";
   else if(!marks.some((m,i)=>m!==data.marked[i]))report.reason="no distinct grid";
   else if(stats.sensitivity.spatial.status!=="COMPARED"||stats.sensitivity.temporal.status!=="COMPARED")
     report.reason="original checks unavailable";
   else{
     let other;
     try{other=stationTrial({...data,marked:marks})}
     catch(error){
       if(error.message!=="Stable time step exceeds station work budget")throw error;
       report.reason="extra layer exceeds work budget";
     }
     if(other){
       report.extraStats=other.stats;
       if(other.stats.steps!==stats.steps)report.reason="different time grids";
       else if(other.stats.sensitivity.spatial.status!=="COMPARED"||
               other.stats.sensitivity.temporal.status!=="COMPARED")report.reason="extra grid checks unavailable";
       else{
         report.status="COMPARED";
         extraFrames=other.frames;
         const counts=report.postStartCounts={};
         if(other.frames.length!==17||frames.length!==17)throw Error("Invalid paired timeline");
         frames.forEach((frame,i)=>{
           const second=other.frames[i];
           if(frame.seconds!==second.seconds)throw Error("Unmatched grid times");
           frame.gridPair={};
           for(const [key,effect] of Object.entries(frame.effects)){
             const extra=second.effects[key];
             const status=pairedStationStatus(effect,extra);
             frame.gridPair[key]={extra,status};
             if(i){
               const tally=counts[key]??={};
               tally[status]=(tally[status]??0)+1;
             }
           }
         });
       }
     }
   }
 }
 return {frames,stats,extraFrames};
}
function windowTrial(data){
 const runs=[data,...data.neighbors].map(({mask,patch,indices})=>{
   const rows=[];
   const {mean,...stats}=adaptiveStation(mask,patch,data.size,data.spacing,data.label,mask,32,
     (step,field)=>rows.push({step,samples:indices.map(j=>j===null?null:field[j])}),10,true);
   if(rows.length!==17)throw Error("Incomplete overlap trajectory");
   return {rows,stats};
 });
 const {rows:frames,stats}=runs[0];
 const coverage=data.indices.map((_,i)=>runs.filter(r=>r.rows[0].samples[i]!==null).length);
 const report=stats.overlap={version:1,coverage,units:"micromoles per litre",
   windows:runs.map(r=>({activeCells:r.stats.activeCells,steps:r.stats.steps,residualAttomoles:r.stats.residualAttomoles})),
   status:"UNKNOWN"};
 const matched=runs.every(r=>r.stats.steps===stats.steps);
 if(!matched)report.reason="different time steps";
 else if(runs.length===1)report.reason="no distinct crop";
 else if(!coverage.some(n=>n>1))report.reason="no shared route positions";
 else report.status="COMPARED";
 frames.forEach((f,t)=>{
   f.seconds=f.step/stats.steps;
   if(runs.some(r=>r.rows[t].step/r.stats.steps!==t/16))throw Error("Unmatched overlap time");
   f.neighborSamples=runs.slice(1).map(r=>r.rows[t].samples);
   f.windowSpread=coverage.map((n,i)=>{
     if(n<2||!matched)return null;
     const values=runs.map(r=>r.rows[t].samples[i]).filter(v=>v!==null);
     if(values.length!==n||!values.every(Number.isFinite))throw Error("Invalid overlap sample");
     const gap=Math.max(...values)-Math.min(...values);
     if(!report.peak||gap>report.peak.value)report.peak={value:gap,seconds:f.seconds,position:i};
     return gap;
   });
 });
 const union=report.union={status:"UNKNOWN"};
 if(runs.length===1)union.reason="no distinct crop";
 else{
   const {patch,mask,indices,origin,dims}=joinStationWindows([data,...data.neighbors],data.windowScopes);
   const rows=[],factor=data.spacing.reduce((a,b)=>a*b,.001);
   let solved;
   try{
     solved=adaptiveStation(mask,patch,dims,data.spacing,data.label,mask,32,(step,field)=>{
       rows.push({step,samples:indices.map(j=>j===null?null:field[j]),
         amountAttomoles:field.reduce((a,b)=>a+b,0)*factor});
     },10,true);
   }catch(error){
     if(error.message!=="Stable time step exceeds station work budget")throw error;
     union.reason="joined solve exceeds work budget";
   }
   if(solved){
     const {mean,...details}=solved;
     Object.assign(union,details,{originXYZ:origin,dimensionsXYZ:dims,status:"SOLVED",
       sourceCells:mask.reduce((a,b)=>a+b,0),matchedSteps:matched&&stats.steps===solved.steps});
     if(rows.length!==17)throw Error("Incomplete joined timeline");
     // Hold the time grid fixed even when the coarser mesh could use fewer steps.
     const coarse=[];
     const low=adaptiveStation(mask,patch,dims,data.spacing,data.label,mask,solved.steps,(step,field)=>{
       if(step%(solved.steps/16)===0)
         coarse.push(indices.map(i=>i===null?null:field[i]));
     },10,false,.1,2);
     if(coarse.length!==17||low.steps!==solved.steps)throw Error("Unmatched spatial comparison");
     const probe=routeProbes(mask,patch,dims,data.spacing,data.label,indices,data.station);
     const spatial=union.spatial={probe,station:data.station,subdivisions:[2,4],steps:low.steps,coarseCells:low.activeCells,
       coarseResidualAttomoles:low.residualAttomoles,units:report.units,peak:null};
     frames.forEach((frame,t)=>{
       const row=rows[t];
       if(row.step/solved.steps!==frame.seconds)throw Error("Mismatched joined timeline");
       frame.union=row;
       row.coarseSamples=coarse[t];
       row.gridChange=row.samples.map((value,i)=>{
         if(value===null)return null;
         const gap=Math.abs(value-coarse[t][i]);
         if(!Number.isFinite(gap))throw Error("Invalid spatial comparison");
         if(!spatial.peak||gap>spatial.peak.value)spatial.peak={value:gap,seconds:frame.seconds,position:i};
         return gap;
       });
       row.maxCropChange=row.samples.map((value,i)=>{
         if(value===null||!union.matchedSteps)return null;
         const crops=runs.map(r=>r.rows[t].samples[i]).filter(v=>v!==null);
         if(!crops.length)throw Error("Missing crop coverage");
         const gap=Math.max(...crops.map(v=>Math.abs(v-value)));
         if(!union.peak||gap>union.peak.value)union.peak={value:gap,position:i,seconds:frame.seconds};
         return gap;
       });
     });
   }
 }
 function evaluateBox(box,key){
 const expanded=report[key]={status:"UNKNOWN",reason:box?"joined solve unavailable":"no additional domain"};
 if(box&&union.status==="SOLVED"){
   const {mask,patch,indices,scope}=box,rows=[];
   let result;
   try{
     result=adaptiveStation(mask,patch,scope.dimensionsXYZ,data.spacing,data.label,mask,32,
       (step,field)=>rows.push({step,samples:indices.map(i=>i===null?null:field[i])}),10,true);
   }catch(error){
     if(!["Invalid adaptive work size","Stable time step exceeds station work budget"].includes(error.message))throw error;
     expanded.reason=key+" solve exceeds work budget";
   }
   if(result){
     if(rows.length!==17||rows.some((r,t)=>r.step/result.steps!==t/16))throw Error("Invalid expanded timeline");
     delete expanded.reason;
     Object.assign(expanded,{status:"SOLVED",scope,steps:result.steps,activeCells:result.activeCells,
       residualAttomoles:result.residualAttomoles,matchedSteps:result.steps===union.steps,
       covered:indices.filter(i=>i!==null).length,added:indices.filter((v,i)=>v!==null&&!coverage[i]).length});
     frames.forEach((f,t)=>{
       const row=f[key]=rows[t];
       row.change=row.samples.map((v,i)=>{
         const base=f.union.samples[i];
         if(base===null||!expanded.matchedSteps)return null;
         if(!Number.isFinite(v))throw Error("Lost joined position");
         const gap=Math.abs(v-base);
         if(!expanded.peak||gap>expanded.peak.value)expanded.peak={position:i,seconds:f.seconds,value:gap};
         return gap;
       });
     });
   }
 }
 }
 evaluateBox(data.padded,"expanded");
 const sensitivity=report.sensitivity={status:"UNKNOWN",reason:"three distinct domains required"};
 if(data.inner&&report.expanded.matchedSteps){
   evaluateBox(data.inner,"inner");
   if(!report.inner.matchedSteps)sensitivity.reason=report.inner.reason||"different time steps";
   else{
     const previous=coverage.map(()=>0),last=coverage.map(()=>0);
     frames.forEach(f=>{
       f.lastChange=f.union.samples.map((v,i)=>{
         if(v===null)return null;
         const gap=Math.abs(f.expanded.samples[i]-f.inner.samples[i]);
         previous[i]=Math.max(previous[i],f.inner.change[i]);
         last[i]=Math.max(last[i],gap);
         return gap;
       });
     });
     const counts={smaller:0,larger:0,unresolved:0};
     const trend=coverage.map((n,i)=>{
       if(!n)return null;
       const delta=last[i]-previous[i];
       const status=Math.abs(delta)<=128*Number.EPSILON?"unresolved":delta<0?"smaller":"larger";
       counts[status]++;
       return {firstPeak:previous[i],lastPeak:last[i],status};
     });
     delete sensitivity.reason;
     Object.assign(sensitivity,{status:"COMPARED",trend,counts,peak:last.reduce((a,b)=>Math.max(a,b),0)});
   }
 }else if(data.inner)sensitivity.reason=report.expanded.reason||"different time steps";
 return {frames,stats};
}
function stationWorker({data}){
 if(data.sourceRoute){
   const solve=finest=>routeProbes(data.mask,data.patch,data.size,data.spacing,data.label,data.indices,data.station,data.batchLimit,finest);
   let probe=solve(8);
   if(probe.status==="UNKNOWN"){
     const reason=probe.reason;
     probe=solve(4);
     if(probe.status!=="SOLVED")throw Error("Eight subdivisions: "+reason+". Four subdivisions: "+probe.reason);
     probe.fallback={requested:8,reason};
   }
   if(probe.status!=="SOLVED")throw Error(probe.reason);
   if(probe.plans.some(plan=>plan.jumps>plan.n*data.margin))throw Error("Insufficient source context");
   const frames=Array.from({length:17},(_,t)=>({seconds:t/16,
     samples:probe.slots.map(j=>j===null?null:probe.byLevel[2][j][t])}));
   self.postMessage({ticket:data.ticket,frames,stats:{probe}});
   return;
 }
 if(data.neighbors){
   self.postMessage({ticket:data.ticket,...windowTrial(data)});
   return;
 }
 const {frames,stats,extraFrames}=stationGridTrial(data);
 if(data.pairDepths){
   const depth=data.alternateSpacing;
   const report=stats.sensitivity.depthPair={version:1,status:"UNKNOWN",alternateSpacing:depth,
     mapping:"UNKNOWN",clinicalValidity:"UNKNOWN"};
   if(!depth||depth[2]===data.spacing[2])report.reason="no distinct depth";
   else if(stats.gridPair.status!=="COMPARED")report.reason=stats.gridPair.reason;
   else if(Math.ceil(4*Math.sqrt(2*data.diffusivity)/Math.min(...depth))!==data.layers)
     report.reason="depth changes the layer plan";
   else{
     let alt;
     try{alt=stationGridTrial({...data,spacing:depth})}
     catch(error){
       if(error.message!=="Stable time step exceeds station work budget")throw error;
       report.reason="alternate depth exceeds work budget";
     }
     if(alt){
       report.alternateStats=alt.stats;
       if(alt.stats.gridPair.status!=="COMPARED")report.reason=alt.stats.gridPair.reason;
       else if(alt.stats.steps!==stats.steps)report.reason="different time grids across depths";
       else{
         if(alt.frames.length!==17||alt.stats.activeCells!==stats.activeCells||
            alt.stats.gridPair.extraStats.activeCells!==stats.gridPair.extraStats.activeCells)
           throw Error("Unmatched depth grids");
         report.status="COMPARED";
         report.routeCoverage={positions:data.indices.length,inWindow:data.indices.filter(v=>v!==null).length,
           uniqueCells:new Set(data.indices.filter(v=>v!==null)).size};
         const counts=report.postStartCounts={};
         frames.forEach((f,i)=>{
           const other=alt.frames[i];
           if(other.seconds!==f.seconds)throw Error("Unmatched depth times");
           // Rows follow route order. Null positions are outside this fixed window.
           const keys=Object.keys(f.effects);
           f.routeScreen=Object.fromEntries(keys.map(key=>[key,[]]));
           data.indices.forEach((cell,j)=>{
             const rows=cell===null?null:[f,extraFrames[i],other,alt.extraFrames[i]].map(row=>stationEffects(row,j));
             for(const key of keys)f.routeScreen[key].push(rows?
               stationDepthStatus(rows[0][key],rows[1][key],rows[2][key],rows[3][key]):null);
           });
           f.depthPair={};
           for(const [key,a] of Object.entries(f.effects)){
             const b=f.gridPair[key].extra,c=other.effects[key],d=other.gridPair[key].extra;
             const status=stationDepthStatus(a,b,c,d);
             if(f.routeScreen[key][data.station]!==status)throw Error("Route screen mismatch");
             f.depthPair[key]={status,alternate:c,alternateExtra:d,
               maximumDepthShift:Math.max(Math.abs(a.value-c.value),Math.abs(b.value-d.value))};
             if(i){
               const tally=counts[key]??={};
               tally[status]=(tally[status]??0)+1;
             }
           }
         });
       }
     }
   }
 }
 self.postMessage({ticket:data.ticket,frames,stats});
}
const stationProgram='"use strict";\n'+routeProbes.toString()+'\n'+stationProbe.toString()+'\n'+joinStationWindows.toString()+'\n'+windowTrial.toString()+'\n'+stationDepthStatus.toString()+'\n'+stationGridTrial.toString()+'\n'+pairedStationStatus.toString()+'\n'+stationTrial.toString()+'\n'+stationEffects.toString()+'\n'+expandStationFaces.toString()+'\n'+preferStationGrid.toString()+'\n'+adaptiveStation.toString()+'\nself.onmessage='+stationWorker.toString()+';';
// Experimental only. Fresh workers had lower median latency.
let reuseStationWorkers=false;
// Reuse one completed worker. Busy workers are never shared or queued.
let idleStation=null,stationExpiry,stationTicket=0;
const activeStations=new Set();
function dropIdleStation(){
 clearTimeout(stationExpiry);
 idleStation?.terminate();
 idleStation=null;
}
function resetStations(){
 dropIdleStation();
 for(const cancel of activeStations)cancel();
}
window.addEventListener("pagehide",resetStations);
function startStation(data,metadata){
 const ticket=++stationTicket;
 let worker=idleStation;
 idleStation=null;
 clearTimeout(stationExpiry);
 if(!worker){
   const url=URL.createObjectURL(new Blob([stationProgram],{type:"text/javascript"}));
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
 }
 let cancel;
 const result=new Promise((resolve,reject)=>{
   let done=false;
   function finish(error,output){
     if(done)return;
     done=true;
     activeStations.delete(cancel);
     worker.onmessage=worker.onerror=worker.onmessageerror=null;
     if(error){worker.terminate();reject(error);return}
     if(!reuseStationWorkers||idleStation)worker.terminate();
     else{
       idleStation=worker;
       stationExpiry=setTimeout(dropIdleStation,30000);
     }
     resolve({...metadata,frames:output.frames,stats:output.stats,execution:"worker"});
   }
   cancel=()=>finish(new DOMException("Station superseded","AbortError"));
   activeStations.add(cancel);
   worker.onmessage=({data:output})=>{
     if(output?.ticket!==ticket)return;
     finish(null,output);
   };
   worker.onerror=e=>{e.preventDefault();finish(Error(e.message||"Worker unavailable"))};
   worker.onmessageerror=()=>finish(Error("Unreadable worker result"));
   try{worker.postMessage({...data,ticket},[data.mask.buffer,data.patch.buffer,...(data.sourceRoute?[]:[data.marked.buffer])])}
   catch(error){finish(error)}
 });
 return {result,cancel};
}
// Separate synthetic trial. The source-grid indices are shared with the route inspector.
function routeOxygen(values,dims,scale,exterior,label,cells,k,refine=false,spatial=false,widthOnly=0,extraLayer=false,compareUniform=false,selective=false,reach=false,diffusivity=10,timeCheck=false,branches=false,usePublishedDepth=false,extendReach=false,pairGrids=false,pairDepths=false,overlap=false){
 if(overlap&&(widthOnly!==16||reach||compareUniform||extraLayer||refine||spatial))
   throw Error("Window comparison requires fixed uniform refinement");
 if(pairDepths&&!pairGrids)throw Error("Depth pairing requires both grids");
 if(pairGrids&&(!branches||!timeCheck||!compareUniform||!reach||extendReach))
   throw Error("Paired layers require the original spacing grid and all branch checks");
 if(extendReach&&!reach)throw Error("Extended reach requires spacing-based layers");
 if(branches&&!reach)throw Error("Branch comparison requires spacing-based layers");
 if(timeCheck&&!reach)throw Error("Time check requires spacing-based layers");
 if(!reach&&diffusivity!==10)throw Error('Variable diffusivity requires spacing-based layers');
 if(reach&&(widthOnly!==16||selective||extraLayer))throw Error("Spacing rule requires its own 16-cell mode");
 if(selective&&!compareUniform)throw Error("Selective refinement requires a uniform check");
 if(compareUniform&&(widthOnly!==16||(!extraLayer&&!reach)))throw Error("Uniform check requires 16 cells with extra or spacing-based layers");
 const spacing=usePublishedDepth?scale.publishedDepth:scale.centres;
 if(usePublishedDepth&&(!reach||!Array.isArray(spacing)||spacing.length!==3||
    spacing.some(v=>!Number.isFinite(v)||v<=0)||spacing[0]!==scale.centres[0]||spacing[1]!==scale.centres[1]))
   throw Error("Missing or incompatible published depth assumption");
 const alternateSpacing=pairDepths?(usePublishedDepth?scale.centres:scale.publishedDepth):null;
 if(alternateSpacing!=null&&(!Array.isArray(alternateSpacing)||alternateSpacing.length!==3||
    alternateSpacing.some(v=>!Number.isFinite(v)||v<=0)||alternateSpacing[0]!==spacing[0]||alternateSpacing[1]!==spacing[1]))
   throw Error("Incompatible paired depth");
 const excluded=new Set([0,...exterior]);
 if(excluded.has(label)||!cells.length||!cells[k])throw Error("Missing tissue station");
 if(widthOnly===-1||widthOnly===-2){
   const batchLimit=widthOnly===-2?24:8;
   if(reach||extraLayer||compareUniform||refine||spatial||overlap)throw Error("Incompatible source route mode");
   if(dims.length!==3||dims.some(v=>!Number.isSafeInteger(v)||v<1)||dims.reduce((a,b)=>a*b,1)!==values.length)
     throw Error("Invalid source dimensions");
   const low=dims.slice(),high=[0,0,0],margin=48;
   for(const cell of cells){
     if(cell.length!==3||cell.some((v,i)=>!Number.isInteger(v)||v<0||v>=dims[i]))throw Error("Invalid source route");
     for(let i=0;i<3;i++){low[i]=Math.min(low[i],cell[i]);high[i]=Math.max(high[i],cell[i])}
   }
   const origin=low.map(v=>Math.max(0,v-margin));
   const size=high.map((v,i)=>Math.min(v+1+margin,dims[i])-origin[i]);
   if(size.reduce((a,b)=>a*b,1)>8000000)throw Error("Route context exceeds eight million source cells");
   const {patch,scope}=extractBox(values,dims,cells[k],origin,size);
   const mask=Uint8Array.from(patch,id=>!excluded.has(id));
   const indices=cells.map(([x,y,z])=>x-origin[0]+size[0]*(y-origin[1]+size[1]*(z-origin[2])));
   if(indices.some(j=>!mask[j]||patch[j]!==label))throw Error("Source route label mismatch");
   return startStation({sourceRoute:true,batchLimit,mask,patch,size,spacing,label,indices,station:k,margin},
     {model:"source-route-probe-1",batchLimit,widthOnly,station:k,sourceCell:cells[k],label,scope,margin,
      spacingMicrometres:spacing,excludedLabels:[...excluded],calibration:"HYPOTHETICAL",measurement:"NONE",
      humanRequirements:"UNKNOWN",initialMicromolesPerLitre:1,diffusivitySquareMicrometresPerSecond:10,
      selectedLossPerSecond:.1,otherLossPerSecond:0,seconds:1});
 }
 if(widthOnly){
   if(![16,32].includes(widthOnly))throw Error("Unsupported adaptive window");
   const {patch,scope}=transportWindow(values,dims,cells[k],widthOnly);
   const mask=Uint8Array.from(patch,id=>!excluded.has(id)),size=scope.dimensionsXYZ;
   const boundary=lossInterfaces(mask,patch,size,label);
   const plan=reach?stationReach(mask,size,spacing,boundary,diffusivity):null;
   if(extendReach){
     if(plan.layers>=8)throw RangeError("Extended reach exceeds eight layers");
     plan.marks=expandStationFaces(mask,size,plan.marks);
     plan.layers++;
   }
   const marked=plan?plan.marks:extraLayer?expandStationFaces(mask,size,boundary):boundary;
   const locate=(patch,scope,size=scope.dimensionsXYZ)=>cells.map(point=>{
     const q=point.map((v,j)=>v-scope.originXYZ[j]);
     if(q.some((v,j)=>v<0||v>=size[j]))return null;
     const i=q[0]+size[0]*(q[1]+size[1]*q[2]);
     if(patch[i]!==label)throw Error("Adaptive station label mismatch");
     return i;
   });
   const indices=locate(patch,scope);
   let neighbors,windowScopes,inner,padded;
   if(overlap){
     neighbors=[];
     windowScopes=[scope];
     const spans=dims.map((length,j)=>{
       if(length<=size[j])return -1;
       let lo=length,hi=0;
       for(const cell of cells){lo=Math.min(lo,cell[j]);hi=Math.max(hi,cell[j])}
       return hi-lo;
     });
     const axis=spans.indexOf(Math.max(...spans));
     for(const shift of [-4,4]){
       const cursor=cells[k].slice();
       cursor[axis]=Math.max(0,Math.min(dims[axis]-1,cursor[axis]+shift));
       const other=transportWindow(values,dims,cursor,16);
       if(windowScopes.some(s=>s.originXYZ[axis]===other.scope.originXYZ[axis]))continue;
       const ids=locate(other.patch,other.scope);
       if(ids[k]===null)throw Error("Shift lost the selected station");
       neighbors.push({mask:Uint8Array.from(other.patch,id=>!excluded.has(id)),patch:other.patch,indices:ids});
       windowScopes.push(other.scope);
     }
     const low=dims.map((_,j)=>Math.min(...windowScopes.map(s=>s.originXYZ[j])));
     const high=dims.map((_,j)=>Math.max(...windowScopes.map(s=>s.originXYZ[j]+size[j])));
     function surround(n){
       const start=low.map(v=>Math.max(0,v-n));
       const extent=high.map((v,j)=>Math.min(dims[j],v+n)-start[j]);
       if(!neighbors.length||!extent.some((v,j)=>v>high[j]-low[j]))return;
       const box=extractBox(values,dims,cells[k],start,extent);
       return {...box,indices:locate(box.patch,box.scope),mask:Uint8Array.from(box.patch,id=>!excluded.has(id))};
     }
     padded=surround(2);
     if(padded&&low.some((v,j)=>v>=2||dims[j]-high[j]>=2))inner=surround(1);
   }
   return startStation({mask,patch,size,spacing,label,marked,indices,neighbors,windowScopes,inner,padded,compareUniform,selective,diffusivity,reach,timeCheck,branches,station:k,pairGrids,pairDepths,alternateSpacing,layers:plan?.layers},
     {model:overlap?"route-window-comparison-1":"adaptive-route-oxygen-1",overlap,windowScopes,widthOnly,extraLayer,compareUniform,selective,timeCheck,branches,extendReach,pairGrids,pairDepths,depthAssumption:usePublishedDepth?"publishedDepth":"centres",reachLayers:plan?.layers??null,station:k,sourceCell:cells[k],label,scope,
     spacingMicrometres:spacing,excludedLabels:[...excluded],calibration:"HYPOTHETICAL",measurement:"NONE",
     humanRequirements:"UNKNOWN",initialMicromolesPerLitre:1,diffusivitySquareMicrometresPerSecond:diffusivity,
     selectedLossPerSecond:0.1,otherLossPerSecond:0,seconds:1});
 }
 const runs=[16,32].map(width=>{
   const {patch,scope}=transportWindow(values,dims,cells[k],width);
   const mask=Uint8Array.from(patch,id=>!excluded.has(id));
   const indices=cells.map(point=>{
     const q=point.map((v,j)=>v-scope.originXYZ[j]);
     if(q.some((v,j)=>v<0||v>=scope.dimensionsXYZ[j]))return null;
     const i=q[0]+scope.dimensionsXYZ[0]*(q[1]+scope.dimensionsXYZ[1]*q[2]);
     if(patch[i]!==label)throw Error("Route and transport grid disagree");
     return i;
   });
   const scenarios=[0.05,0.1,0.15].map(loss=>{
     const rates=Float64Array.from(patch,id=>id===label?loss:0),frames=[];
     function capture(step,seconds,field){
       const samples=indices.map(i=>i===null?null:field[i]);
       if(samples.some(v=>v!==null&&!Number.isFinite(v)))throw Error("Invalid station value");
       frames.push({step,seconds,samples});
     }
     const result=diffuseField(mask,mask,scope.dimensionsXYZ,spacing,10,1,rates,"heun",1,16,capture);
     return {lossPerSecond:loss,frames,steps:result.steps,residualAttomoles:result.residual};
   });
   const base=scenarios[1];
   if(scenarios.some(s=>s.steps!==base.steps||s.frames.length!==base.frames.length||
     s.frames.some((f,i)=>f.seconds!==base.frames[i].seconds)))throw Error("Unmatched trial times");
   const contrasts=width===32?stationContrasts(mask,patch,scope.dimensionsXYZ,indices[k],label,scale,scenarios):null;
   if(contrasts&&refine){
     contrasts.refinements=[2,4].map(factor=>stationContrasts(mask,patch,scope.dimensionsXYZ,indices[k],label,scale,scenarios,factor));
   }
   const gridStudy=width===16&&spatial?stationGridStudy(mask,patch,scope.dimensionsXYZ,indices[k],label,spacing,base):null;
   return {scope,gridStudy,scenarios,contrasts,samples:base.frames.at(-1).samples,steps:base.steps,residualAttomoles:base.residualAttomoles};
 });
 if(runs[0].steps!==runs[1].steps)throw Error("Unmatched time steps");
 const differences=runs[0].samples.map((v,i)=>v===null||runs[1].samples[i]===null?null:Math.abs(v-runs[1].samples[i]));
 return {model:"synthetic-route-oxygen-7",refine,spatial,station:k,sourceCell:cells[k],label,spacingMicrometres:spacing,
   calibration:"HYPOTHETICAL",measurement:"NONE",humanRequirements:"UNKNOWN",method:"heun",lossIntegration:"exact exponential half steps",seconds:1,
   excludedLabels:[...excluded],initialMicromolesPerLitre:1,diffusivitySquareMicrometresPerSecond:10,
   selectedLossPerSecond:0.1,otherLossPerSecond:0,runs,differences};
}
// Compare averages over identical source cells, including the ring and its surroundings.
function lossInterfaces(mask,patch,dims,label){
 const [w,h]=dims;
 const boundary=new Uint8Array(mask.length);
 for(let i=0;i<mask.length;i++)if(mask[i]){
   const coords=[i%w,Math.floor(i/w)%h,Math.floor(i/(w*h))];
   for(const [axis,stride] of [1,w,w*h].entries()){
     if(coords[axis]+1>=dims[axis])continue;
     const j=i+stride;
     if(mask[j]&&(patch[i]===label)!==(patch[j]===label))boundary[i]=boundary[j]=1;
   }
 }
 return boundary;
}
function stationGridStudy(mask,patch,dims,index,label,spacing,base){
 const [w,h]=dims,boundary=lossInterfaces(mask,patch,dims,label);
 function compare(a,b){
   let squares=0,peak=0,n=0,edgeSquares=0,edgeCount=0,otherSquares=0;
   for(let j=0;j<mask.length;j++)if(mask[j]){
     const diff=Math.abs(a[j]-b[j]);
     squares+=diff*diff;peak=Math.max(peak,diff);n++;
     if(boundary[j]){edgeCount++;edgeSquares+=diff*diff}
     else otherSquares+=diff*diff;
   }
   return {maximum:peak,rootMeanSquare:Math.sqrt(squares/n),count:n,edgeCount,
     edgeRootMeanSquare:edgeCount?Math.sqrt(edgeSquares/edgeCount):null,
     otherRootMeanSquare:n>edgeCount?Math.sqrt(otherSquares/(n-edgeCount)):null,
     edgeFraction:squares?edgeSquares/squares:null};
 }
 let previous=null,previousFiner=null;
 const levels=[1,2,4].map(factor=>{
   const size=dims.map(n=>n*factor),pitch=spacing.map(n=>n/factor);
   const count=mask.length*factor**3,parents=new Uint32Array(count);
   const active=new Uint8Array(count),loss=new Float64Array(count),children=[];
   for(let i=0;i<count;i++){
     const x=i%size[0],y=Math.floor(i/size[0])%size[1],z=Math.floor(i/(size[0]*size[1]));
     const j=Math.floor(x/factor)+w*(Math.floor(y/factor)+h*Math.floor(z/factor));
     parents[i]=j;active[i]=mask[j];loss[i]=patch[j]===label?0.1:0;
     if(j===index)children.push(i);
   }
   if(children.length!==factor**3||!mask[index])throw Error("Invalid ring volume");
   const samples=[];
   const result=diffuseField(active,active,size,pitch,10,1,loss,"heun",1,base.steps,(step,seconds,field)=>{
     const frame=base.frames[samples.length];
     if(frame?.step!==step||frame.seconds!==seconds)throw Error("Unmatched spatial comparison times");
     samples.push(children.reduce((sum,i)=>sum+field[i],0)/children.length);
   });
   if(samples.length!==base.frames.length)throw Error("Incomplete spatial comparison");
   const average=new Float64Array(mask.length);
   for(let i=0;i<count;i++)average[parents[i]]+=result.field[i]/children.length;
   const finer=diffuseField(active,active,size,pitch,10,1,loss,"heun",1,base.steps*2);
   if(finer.steps!==2*result.steps)throw Error("Unmatched refinement ratio");
   const mean=new Float64Array(mask.length);
   for(let i=0;i<count;i++)mean[parents[i]]+=finer.field[i]/children.length;
   const finalDifference=previous?compare(average,previous):null;
   const timeCheck={steps:finer.steps,residualAttomoles:finer.residual,change:compare(mean,average),
     spatialChange:previousFiner?compare(mean,previousFiner):null};
   previous=average;previousFiner=mean;
   return {factor,dimensions:size,spacingMicrometres:pitch,steps:result.steps,samples,
     initialAttomoles:result.initial,residualAttomoles:result.residual,
     finalDifference,timeCheck};
 });
 const {mean,...stats}=adaptiveStation(mask,patch,dims,spacing,label,boundary,base.steps*2);
 const adaptive={...stats,ring:mean[index],uniformRing:previousFiner[index],difference:compare(mean,previousFiner)};
 return {levels,adaptive,unit:"micromoles per litre",geometry:"replicated source labels",continuumError:"UNKNOWN"};
}
// Keep the route and cell fixed. Bits select loss, diffusivity and depth respectively.
function stationContrasts(mask,patch,dims,index,label,scale,scenarios,factor=1){
 const base=scenarios[1],trials=[];
 for(let flags=0;flags<8;flags++){
   const loss=flags&1?0.15:0.10,diffusivity=flags&2?20:10;
   const spacing=flags&4?scale.publishedDepth:scale.centres;
   const rates=Float64Array.from(patch,id=>id===label?loss:0),samples=[];
   const result=diffuseField(mask,mask,dims,spacing,diffusivity,1,rates,"heun",1,base.steps*factor,(step,seconds,field)=>{
     if(step%factor)return;
     const reference=base.frames[samples.length];
     if(!reference||step!==reference.step*factor||seconds!==reference.seconds||!Number.isFinite(field[index]))
       throw Error("Unmatched sensitivity sample");
     samples.push(field[index]);
   });
   if(samples.length!==base.frames.length)throw Error("Incomplete time series");
   trials.push({lossPerSecond:loss,diffusivitySquareMicrometresPerSecond:diffusivity,spacingMicrometres:spacing,
     samples,residualAttomoles:result.residual});
 }
 const effects=base.frames.map((frame,i)=>{
   const changes=trials.map(t=>t.samples[i]);
   for(const bit of [1,2,4])for(let j=0;j<8;j++)if(j&bit)changes[j]-=changes[j^bit];
   return {seconds:frame.seconds,baseline:changes[0],loss:changes[1],diffusivity:changes[2],lossDiffusivity:changes[3],
     depth:changes[4],lossDepth:changes[5],diffusivityDepth:changes[6],threeWay:changes[7]};
 });
 return {steps:base.steps*factor,trials,effects,unit:"micromoles per litre",depthMapping:"UNKNOWN"};
}
// Only the two inspected Amira byte streams have a separate specimen record here.
function atlasScale(hash,volume){
 // Specimen number, stage, recorded size (mm) and section thickness (micrometres) from O'Rahilly and
 // Muller 1987, Appendix 1, cited as facts with their source.
 const entry={
   d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7:[836,13,4,15,"CS13-836"],
   "900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e":[9226,23,31,12,"CS23-9226"]
 }[hash];
 if(!entry||!volume.bounds)return null;
 // Captured sections and calculated depth come from the de Bakker thesis, Table S1, which is not
 // redistributed (licence not cleared): data/derived/table_s1.js (build_local_data.py).
 const table=typeof module!=="undefined"&&typeof require==="function"?require("./derived").derived("table_s1.js"):
   derived("table_s1.js",typeof tableS1==="undefined"?undefined:tableS1);
 const published=table?.[entry[4]];
 if(!published)return null;
 const [specimen,stage,sizeMillimetres,sectionMicrometres]=entry;
 const {sections:capturedSections,depth:calculatedDepthMicrometres}=published;
 if(volume.dims[2]!==capturedSections)return null;
 const span=volume.dims.map((n,i)=>volume.bounds[2*i+1]-volume.bounds[2*i]);
 const centres=span.map((v,i)=>v/(volume.dims[i]-1));
 const edges=span.map((v,i)=>v/volume.dims[i]);
 return {specimen,stage,sizeMillimetres,sectionMicrometres,
   catalog:"https://embryology.med.unsw.edu.au/embryology/index.php?title=1987_Developmental_Stages_In_Human_Embryos_-_Appendix_1",
   publication:{url:"https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=41",table:"S1",printedPage:82,methodsPage:61,
     recheckedChapterSHA256:"b018547ed4155cb95fb48b19eafba57cd3297022df4e8ef6765b767650d37568",
     chapterSHA256:"ed3ac3a378014cd2a13d5ff8cb1b2506b19ce04258320c837d9f374e31719d2d",
     capturedSections,calculatedDepthMicrometres,sectionThicknessMicrometres:sectionMicrometres,
     fileDepthMapping:"UNKNOWN",samplingStride:"UNKNOWN"},
   publishedDepth:[centres[0],centres[1],calculatedDepthMicrometres],
   volumeChangePercentFromCentres:100*(calculatedDepthMicrometres/centres[2]-1),
   boundsInFileUnits:volume.bounds,physicalUnit:"UNKNOWN",hypothesis:"one file unit equals one micrometre",
   calibration:"UNKNOWN",centres,edges,depthToSectionRatio:centres[2]/sectionMicrometres};
}
function scaleControl(root,evidence){
 const inputs=[...root.querySelectorAll("input[type=number]")],source=root.querySelector("input[type=text]");
 const panel=document.createElement("fieldset");
 panel.id="atlasScale";
 const {specimen,stage,sizeMillimetres,sectionMicrometres,centres,edges,depthToSectionRatio}=evidence;
 const {publication,volumeChangePercentFromCentres}=evidence;
 const format=a=>a.map(v=>v.toFixed(4)).join(" × ");
 panel.innerHTML=`<legend>Carnegie specimen ${specimen} · stage ${stage}</legend>
 <p><a href="${evidence.catalog}" target="_blank" rel="noopener noreferrer">Historical specimen catalogue</a> · recorded size ${sizeMillimetres} millimetres · transverse sections ${sectionMicrometres} micrometres thick.</p>
 <p>Physical scale UNKNOWN. The file gives bounds without units. Assuming one file unit equals one micrometre gives these candidate cell dimensions in array order.</p>
 <p>Sample centres · ${format(centres)} micrometres<br>Outer faces · ${format(edges)} micrometres</p>
 <p>Under the centre assumption the depth interval is ${depthToSectionRatio.toFixed(3)} times the recorded section thickness. The sampling stride remains unknown.</p>
 <p><a href="${publication.url}" target="_blank" rel="noopener noreferrer">de Bakker · Table S1</a> reports ${publication.capturedSections} captured sections, matching the grid depth. Calculated spacing is ${publication.calculatedDepthMicrometres} micrometres. The methods describe a correction using photographs taken before fixation.</p>
 <p>Keeping the two in-plane centre estimates and substituting the published depth changes voxel volume by ${volumeChangePercentFromCentres.toFixed(2)}%. The mapping to this file is unverified.</p>
 <button type="button" data-use="publishedDepth">Test published depth with estimated plane</button>
 <button type="button" data-use="centres">Test centre assumption</button>
 <button type="button" data-use="edges">Test outer-face assumption</button>
 <button type="button" data-clear-scale>Restore manual spacing</button>
 <p role="status"></p>`;
 root.querySelector("details").append(panel);
 const status=panel.querySelector("[role=status]"),reset=panel.querySelector("[data-clear-scale]");
 reset.disabled=true;
 let saved=null,active=null;
 function change(mode){
   if(mode&&!active)saved=[...inputs,source].map(input=>input.value);
   const next=mode?[...evidence[mode],"Specimen "+specimen+" · hypothetical micrometre file units · "+(mode==="publishedDepth"?"estimated plane and Table S1 depth":mode)+" · unverified"]:saved;
   active=mode;
   [...inputs,source].forEach((input,i)=>{input.value=next[i];input.readOnly=!!mode});
   reset.disabled=!mode;
   status.textContent=mode?"Hypothetical scale active · "+(mode==="publishedDepth"?"published depth with estimated plane":mode)+". Applies to measurements and simulations.":"Manual values restored.";
   source.dispatchEvent(new Event("input",{bubbles:true}));
 }
 for(const button of panel.querySelectorAll("[data-use]"))button.onclick=()=>change(button.dataset.use);
 reset.onclick=()=>change(null);
 return ()=>({...evidence,activeAssumption:active});
}
const windowPanel=document.createElement("fieldset");
windowPanel.id="transportWindow";
windowPanel.innerHTML=`<legend>Spatial oxygen domain</legend>
 <label>Window edge in cells <select><option>16</option><option selected>32</option><option>48</option></select></label>
 <button type="button" data-capture>Use window at crosshairs</button>
 <button type="button" data-whole disabled>Restore full volume</button>
 <p role="status"></p>
 <p>Changing domain resets the spatial experiment. A captured window stays fixed when the cursor moves.
 Cut faces reflect oxygen. Results near cuts may depend strongly on the chosen window. Local indices start at zero.</p>`;
get("transport").before(windowPanel);
picker.onchange=async()=>{
 resetStations();
 if(get("sectionTrial")){
   const panel=get("sectionTrial");
   panel.ontoggle=null;
   panel.open=false;
   panel.replaceWith(panel.cloneNode(true));
 }
 const token=++revision,file=picker.files[0];
 viewer.hidden=true;
 const receipt=get("receipt");
 if(receipt){
   receipt.onclick=null;
   get("paletteControl").hidden=true;
   get("paletteToggle").checked=false;
   get("paletteToggle").onchange=null;
 }
 activeTransport?.dispose();
 activeTransport=null;
 windowPanel.querySelector("[data-capture]").onclick=windowPanel.querySelector("[data-whole]").onclick=null;
 get("transport").open=false;
 get("transport").ontoggle=null;
 get("transport").replaceChildren();
 get("network").open=false;
 get("network").ontoggle=null;
 get("network").replaceChildren();
 get("oxygen").open=false;
 get("oxygen").oninput=get("oxygen").ontoggle=null;
 get("oxygen").replaceChildren();
 get("surface").oninput=null;
 get("surface").replaceChildren();
 get("grey836")?.remove();
 get("labels9226")?.remove();
 main.replaceChildren();
 menu.replaceChildren();
 menu.onchange=null;
 get("status").textContent="Reading local stack…";
 try{
   if(!file||file.size>48+2*32*1024**2)throw Error();
   const buf=await file.arrayBuffer();
   if(token!==revision)return;
   const header=new DataView(buf);
   const am=header.getUint8(0)===35?decodeAmira(new Uint8Array(buf)):null;
   const dims=am?.dims??[4,8,12].map(i=>header.getUint32(i,true));
   const [x,y,z]=dims;
   if(!am&&(header.getUint32(0)!==0x4f455331||dims.some(n=>n<2||n>4096)||buf.byteLength!==48+2*x*y*z))throw Error();
   const digest=am?null:Array.from(new Uint8Array(buf,16,32),n=>n.toString(16).padStart(2,"0")).join("");
   const values=am?.values??new Uint16Array(x*y*z),counts=new Uint32Array(65536);
   if(am){for(let i=0;i<values.length;i++)counts[values[i]]++}
   else for(let i=0;i<values.length;i++)counts[values[i]=header.getUint16(48+2*i,true)]++;
   for(let i=0;i<counts.length;i++)if(counts[i]){
     if(menu.length>=2048)throw Error();
     menu.add(new Option(am?.names.has(i)?i+" · "+am.names.get(i):i,i));
   }
   if(menu.length>1&&menu.value==="0")menu.selectedIndex=1;
   const exterior=am?Array.from(am.names).filter(([id,name])=>name==="Exterior"&&id>0&&counts[id]).map(([id])=>id):[];
   if(am){
     const first=Array.from(menu.options).find(o=>+o.value&&!exterior.includes(+o.value));
     if(first)menu.value=first.value;
   }
   const pos=dims.map(n=>Math.floor(n/2)),stride=[1,x,x*y];
   const trial=get("sectionTrial")?mountSectionTrial(get("sectionTrial"),values,dims,menu,pos,draw,()=>measurement?.spacingMicrometresXYZ):null;
   let grey=null,greyMode="labels",greyStatus,greyTicket=0,reviewPair,reviewSection,depthReview,clearMap;
   // Cache the selected label only. Prefix counts include the current section.
   let profile=null;
   const sectionOutputs=[],sectionScenarios=[],sectionLayouts=[];
   let cursorScale=null;
   function compareSectionScales(axis,cells,through){
     if(!cursorScale)return null;
     const cases={};
     for(const mode of ["centres","edges","publishedDepth"]){
       const pitch=cursorScale[mode];
       if(!Array.isArray(pitch)||pitch.length!==3||!pitch.every(v=>Number.isFinite(v)&&v>0))return null;
       cases[mode]={
         squareMicrometres:cells*pitch[(axis+1)%3]*pitch[(axis+2)%3],
         throughCubicMicrometres:through*pitch[0]*pitch[1]*pitch[2]
       };
     }
     return {calibration:"UNKNOWN",specimen:cursorScale.specimen,cases};
   }
   function cursorSections(m){
     if(profile?.label!==m.label){
       const axes=dims.map(n=>new Float64Array(n));
       for(let i=0;i<values.length;i++)if(values[i]===m.label){
         axes[0][i%x]++;
         axes[1][Math.floor(i/x)%y]++;
         axes[2][Math.floor(i/(x*y))]++;
       }
       profile={label:m.label,axes:axes.map(bins=>{
         let peak=0;
         for(let i=1;i<bins.length;i++)if(bins[i]>bins[peak])peak=i;
         const cumulative=bins.slice();
         for(let i=1;i<bins.length;i++)cumulative[i]+=cumulative[i-1];
         return {bins,cumulative,peak};
       })};
     }
     const spacing=m.spacingMicrometresXYZ;
     return profile.axes.map(({bins,cumulative,peak},axis)=>{
       const index=pos[axis],cells=bins[index],through=cumulative[index];
       const area=spacing?cells*spacing[(axis+1)%3]*spacing[(axis+2)%3]:null;
       const volume=spacing?through*spacing[0]*spacing[1]*spacing[2]:null;
       const out=sectionOutputs[axis];
       sectionLayouts[axis](spacing);
       out.textContent=cells+" cells in section · "+through+" through this plane from index 0 · "+
         (spacing?area.toLocaleString("en-US",{maximumSignificantDigits:7})+" square micrometres · "+
           volume.toLocaleString("en-US",{maximumSignificantDigits:7})+" cubic micrometres through plane · "+m.calibration:
           "Physical area and volume UNKNOWN");
       const scenarios=compareSectionScales(axis,cells,through);
       const panel=sectionScenarios[axis];
       panel.hidden=!scenarios;
       if(scenarios){
         const format=v=>v.toLocaleString("en-US",{maximumSignificantDigits:6});
         for(const [mode,values] of Object.entries(scenarios.cases)){
           const row=panel.querySelector('[data-mode="'+mode+'"]');
           row.cells[1].textContent=format(values.squareMicrometres);
           row.cells[2].textContent=format(values.throughCubicMicrometres);
         }
       }
       return {axis:"XYZ"[axis],index,cells,throughInclusive:through,firstLargestIndex:peak,
         ...(scenarios?{scaleScenarios:scenarios}:{}),
         squareMicrometres:area,throughCubicMicrometres:volume};
     });
   }
   const planes=[[0,1,2],[0,2,1],[1,2,0]].map(([a,b,c])=>{
     const section=document.createElement("section");
     section.innerHTML="<label><span></span><input type=range min=0></label><canvas></canvas>";
     const out=document.createElement("p"),peak=document.createElement("button");
     out.style.overflowWrap="anywhere";
     out.dataset.sectionAxis="XYZ"[c];
     sectionOutputs[c]=out;
     peak.type="button";
     peak.textContent="Largest "+"XYZ"[a]+"XYZ"[b]+" section";
     peak.onclick=()=>{pos[c]=profile.axes[c].peak;draw()};
     const panel=document.createElement("details");
     panel.hidden=true;
     panel.style.overflowWrap="anywhere";
     panel.innerHTML=`<summary>Compare specimen spacing assumptions</summary>
       <p>Hypothetical section area in square micrometres and volume through this plane in cubic micrometres. Calibration UNKNOWN. These comparisons leave the active spacing unchanged.</p>
       <table style="width:100%;table-layout:fixed;font-variant-numeric:tabular-nums">
       <thead><tr><th>Spacing</th><th>Area</th><th>Volume</th></tr></thead><tbody>
       <tr data-mode="centres"><th scope="row">Sample centres</th><td></td><td></td></tr>
       <tr data-mode="edges"><th scope="row">Outer faces</th><td></td><td></td></tr>
       <tr data-mode="publishedDepth"><th scope="row">Published depth</th><td></td><td></td></tr>
       </tbody></table>
       <p>All assume one file unit equals one micrometre. Published depth keeps the in-plane centre spacing. See <a href="#atlasScale">specimen evidence</a>.</p>`;
     sectionScenarios[c]=panel;
     section.append(out,peak,panel);
     main.append(section);
     const slider=section.querySelector("input"),canvas=section.querySelector("canvas");
     const w=canvas.width=dims[a],h=canvas.height=dims[b],ctx=canvas.getContext("2d");
     const viewport=document.createElement("div"),extent=document.createElement("small");
     viewport.style.cssText="display:grid;place-items:center;grid-template-columns:minmax(0,1fr);background:#061520";
     const height=get("sections")?240:320;
     viewport.style.height=height+"px";
     canvas.replaceWith(viewport);
     viewport.append(canvas);
     viewport.after(extent);
     canvas.setAttribute("aria-label","XYZ"[a]+"XYZ"[b]+" section. Click to move the crosshairs.");
     let scaled=false;
     sectionLayouts[c]=spacing=>{
       scaled=!!spacing;
       const width=w*(spacing?.[a]??1),depth=h*(spacing?.[b]??1);
       const ratio=width/depth;
       canvas.style.objectFit=scaled?"fill":"contain";
       canvas.style.height=scaled?"auto":height+"px";
       canvas.style.aspectRatio=scaled?String(ratio):"auto";
       canvas.style.maxWidth=scaled?height*ratio+"px":"100%";
       const format=v=>v.toLocaleString("en-US",{maximumSignificantDigits:6});
       extent.textContent=scaled?"Conditional field · "+format(width)+" × "+format(depth)+" micrometres · fitted to panel":
         "Equal display steps · physical proportions UNKNOWN";
     };
     slider.max=dims[c]-1;
     slider.oninput=()=>{pos[c]=+slider.value;draw()};
     canvas.onclick=e=>{
       const box=canvas.getBoundingClientRect();
       const fit=Math.min(box.width/w,box.height/h);
       const sx=scaled?box.width/w:fit,sy=scaled?box.height/h:fit;
       if(!(sx>0&&sy>0))return;
       const u=Math.floor((e.clientX-box.left-box.width/2)/sx+w/2);
       const v=Math.floor((e.clientY-box.top-box.height/2)/sy+h/2);
       if(u>=0&&v>=0&&u<w&&v<h){pos[a]=u;pos[b]=v;draw()}
     };
     return (selected,context)=>{
       slider.value=pos[c];
       section.querySelector("span").textContent="XYZ"[a]+"XYZ"[b]+" · "+"XYZ"[c]+" = "+pos[c];
       const frame=ctx.createImageData(w,h),pixels=frame.data;
       for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
         const index=pos[c]*stride[c]+j*stride[b]+i*stride[a],value=values[index];
         if(grey&&greyMode!=="labels"){
           const shade=grey.samples[index];
           const edge=greyMode==="contours"&&(value===selected||value===context)&&
             ((i>0&&values[index-stride[a]]!==value)||(i+1<w&&values[index+stride[a]]!==value)||
              (j>0&&values[index-stride[b]]!==value)||(j+1<h&&values[index+stride[b]]!==value));
           const cross=greyMode==="contours"&&(i===pos[a]||j===pos[b])&&Math.abs(i-pos[a])+Math.abs(j-pos[b])>3;
           pixels[k]=edge?(value===selected?49:255):cross?255:shade;
           pixels[k+1]=edge?(value===selected?235:179):cross?90:shade;
           pixels[k+2]=edge?(value===selected?185:45):cross?135:shade;
           pixels[k+3]=255;
           continue;
         }
         const mark=i===pos[a]||j===pos[b],base=value?86:0;
         const amber=value===context;
         pixels[k]=mark||amber?255:value===selected?49:base;
         pixels[k+1]=mark&&amber?45:value===selected?210:amber?179:base;
         pixels[k+2]=value===selected?185:amber?81:base;
         pixels[k+3]=255;
       }
       ctx.putImageData(frame,0,0);
     };
   });
   let measurement;
   let transport;
   function domain(local){
     transport?.dispose();
     const width=+windowPanel.querySelector("select").value;
     const selection=local?transportWindow(values,dims,pos,width):null;
     const scope=selection?.scope,root=get("transport");
     windowPanel.querySelector("[data-whole]").disabled=!local;
     windowPanel.querySelector("p").textContent=local?
       "Fixed window "+scope.dimensionsXYZ.join(" × ")+" · source origin ("+scope.originXYZ.join(", ")+") · reflecting faces":
       "Full volume · "+dims.join(" × ")+(values.length>1000000?" · choose a window to run spatial oxygen":"");
     transport=activeTransport=transportPanel(root,selection?.patch??values,scope?.dimensionsXYZ??dims,exterior,scope,local?values:null);
     if(measurement)transport.bind(measurement);
   }
   domain(false);
   windowPanel.querySelector("[data-capture]").onclick=()=>domain(true);
   windowPanel.querySelector("[data-whole]").onclick=()=>domain(false);
   const network=networkPanel(get("network"),values,dims,counts,exterior);
   const oxygen=oxygenPanel(get("oxygen"),()=>depthReview,(spacing,r,seconds,rates,reservoir)=>depthPatch(values,dims,spacing,r,seconds,rates,reservoir),report=>trial?.bindOxygen(report));
   const updateSurface=surfacePanel(get("surface"),values,dims,m=>{
     if(get("atlasScale")&&get("surface").querySelector("input[type=text]").readOnly)
       m.calibration="HYPOTHETICAL_FILE_UNITS";
     if(JSON.stringify(measurement?.spacingMicrometresXYZ)!==JSON.stringify(m.spacingMicrometresXYZ)){trial?.invalidatePath();clearMap?.();}
     m.cursorSections=cursorSections(m);
     if(m.assembly){
       const axis="XYZ".indexOf(m.assembly.cutAxis),index=m.assembly.cutSlices-1;
       const selectedCells=profile.axes[axis].cumulative[index];
       const spacing=m.spacingMicrometresXYZ;
       const volume=spacing?selectedCells*spacing[0]*spacing[1]*spacing[2]:null;
       const hidden=m.label===0||m.assembly.hiddenExterior.includes(m.label);
       m.assembly.retained={lastIndex:index,lastDepthIndex:m.assembly.depthSlices-1,selectedCells,cubicMicrometres:volume,hiddenByFilter:hidden};
       get("retainedLabel").textContent=m.assembly.cutAxis+" indices 0 through "+index+" · Label "+m.label+
         " · "+selectedCells+" of "+m.voxels+" cells retained ("+(100*selectedCells/m.voxels).toFixed(1)+"%) · "+
         (volume===null?"Physical volume UNKNOWN":volume.toPrecision(6)+" cubic micrometres · "+m.calibration)+
         (hidden?" · Label hidden by display filter.":" · Includes cells behind other surfaces.");
     }else get("retainedLabel").textContent="";
     measurement=m;network.bind(m);transport.bind(m);
     const c=m.comparison;
     oxygen.bind(m.label&&c?.label&&!exterior.includes(m.label)&&!exterior.includes(c.label)&&m.spacingMicrometresXYZ?{
       selectionLabel:m.label,contextLabel:c.label,selectionVolume:m.cubicMicrometres,
       contextVolume:c.voxels*m.spacingMicrometresXYZ.reduce((a,b)=>a*b),
       sharedArea:c.sharedSquareMicrometres}:null,c?{spacing:m.spacingMicrometresXYZ,faces:c.sharedFacesXYZ}:null);
   },Array.from(menu.options,o=>+o.value),exterior,i=>{
     pos[0]=i%x;pos[1]=Math.floor(i/x)%y;pos[2]=Math.floor(i/(x*y));
   },{index:axis=>pos[axis],setIndex:(axis,index)=>{pos[axis]=index;draw()}});
   if(receipt){
     const hash=await crypto.subtle.digest("SHA-256",buf);
     if(token!==revision)return;
     const packedHash=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
     if(am)trial?.bindAtlas(packedHash);
     const evidence=am&&paletteEvidence(packedHash,am);
     const scaleEvidence=am&&atlasScale(packedHash,am);
     cursorScale=scaleEvidence;
     const scaleRead=scaleEvidence&&scaleControl(get("surface"),scaleEvidence);
     const toggle=get("paletteToggle");
     let vascularReview=null;
     if(scaleEvidence){
       const canImage=scaleEvidence.specimen===836;
       let labelsOnly=!canImage;
       const panel=document.createElement("fieldset");
       panel.id=canImage?"grey836":"labels9226";
       panel.innerHTML=`<legend>Specimen ${scaleEvidence.specimen} · stage ${scaleEvidence.stage} · contact review</legend>
        <p>Label-only review uses the reconstructed grid. Registration and tissue identity remain unknown. Choose a selection and context in the surface panel.</p>
        <details data-paths><summary>Candidate vascular contacts · full grid</summary>
          <p>Test shared-face paths from a candidate umbilical label through a restricted set of labels. Each path may start at a different cell. Neither blood flow nor maternal exchange can be inferred.</p>
          <button type="button" data-trace>Trace candidate contacts</button>
          <div data-routes></div>
        </details>
        <button type="button" data-label-only>Use labels without grayscale</button>
        <div data-image-controls>
        <p>Open the matching grayscale Amira file locally. Equal array indices are assumed. Registration and correspondence to the <a target="_blank" rel="noopener noreferrer" href="https://academic.oup.com/icb/article/59/1/29/5289538">renal study</a> remain unknown.</p>
        <label>Grayscale companion <input type="file" accept=".am"></label>
        <label>Section view <select disabled><option value="labels">Labels</option><option value="raw">Grayscale only</option><option value="contours">Grayscale with outlines</option></select></label>
        <button type="button" disabled>Unload grayscale</button></div>
        <div hidden data-review>
          <p data-depth></p>
          <div data-pick>
            <label>Across slices · face number <input type="number" min="1" step="1" data-face></label>
            <button type="button" data-jump>Inspect face</button>
            <button type="button" data-opposite-face>Show opposite side</button>
            <p data-side></p>
          </div>
          <button type="button" data-map-run>Map five contact samples</button>
          <section hidden data-contact-map>
            <h3>Local diffusion · sampled faces</h3>
            <p data-map-note></p>
            <canvas width="600" height="400" style="width:100%;height:auto;background:#081722" aria-label="Rotatable tissue pair with numbered sample positions"></canvas>
            <button type="button" data-spin>Rotate 30 degrees</button>
            <p>Projected through tissue. Pink marks a reversal, blue marks matching signs, and gold marks an unresolved direction. Unsampled tissue has no classification. Select a numbered result to inspect its face.</p>
            <div data-sites></div>
          </section>
          <p data-summary></p>
          <button type="button" data-back>Previous contact slice</button>
          <button type="button" data-forward>Next contact slice</button>
        </div>
        <p role="status">No grayscale loaded.</p>`;
       main.before(panel);
       const routes=panel.querySelector("[data-routes]");
       panel.querySelector("[data-trace]").onclick=()=>{
         routes.replaceChildren();vascularReview=null;
         const ids=canImage?[46,47,42,41,51]:[113,68,114,112,62];
         try{
           const paths=contactPaths(values,dims,ids);
           const candidates=ids.map(id=>({id,paletteMatch:!!evidence?.names.has(id)}));
           vascularReview={model:"restricted-grid-paths-1",candidates,source:ids[0],paths,
             indexOrder:"column first, then row, then depth",flow:"UNKNOWN",maternalExchange:"UNKNOWN"};
           const legend=document.createElement("p");
           legend.textContent="Candidate labels from local material order. An asterisk marks a unique palette match only. "+
             candidates.map(c=>c.id+(c.paletteMatch?"*":"")+" "+(am.ordered.get(c.id)||"unknown")).join(" · ");
           routes.append(legend);
           const alternatives=[];
           if(!canImage){
             const note=document.createElement("p");
             note.textContent="Additional candidate 63 ("+(am.ordered.get(63)||"unknown")+") has no unique palette match. Compare the original set plus 63 with two ordered hypotheses. Ordered routes must enter each listed label in sequence without returning. These are grid tests only.";
             routes.append(note);
             for(const [ordered,labels] of [[false,[...ids,63]],[true,[113,114,63,62]],[true,[113,68,63,62]]]){
               const route=contactPaths(values,dims,labels,ordered).find(r=>r.target===62);
               alternatives.push({...route,labels,ordered});
             }
             vascularReview.alternatives=alternatives;
           }
           const scaleNote=document.createElement("p");
           scaleNote.textContent="Hypothetical lengths along the same grid path in micrometres, using sample centres, outer faces and published depth respectively. These assumptions are independent of the surface controls. Sections measure connected label area in the depth slice at each label run midpoint. Removing or adding one layer of side neighbours tests boundary sensitivity. Lumen area is unknown.";
           routes.append(scaleNote);
           for(const route of [...paths,...alternatives]){
             const {target,status,steps,path,labels,ordered}=route;
             const geometry=route.geometry=routeGeometry(values,dims,path,scaleEvidence);
             const row=document.createElement("p");
             const title=labels?(ordered?"Ordered "+labels.join(" → "):"Original set plus 63 · 113 to 62"):ids[0]+" to "+target;
             row.textContent=title+" · "+(status==="CONNECTED"?steps===1?"direct face contact":steps+" face crossings":status==="NO_PATH"?"no path in this set":"missing label");
             routes.append(row);
             if(geometry){
               row.textContent+=" · "+Object.values(geometry.assumptions).map(a=>a.lengthMicrometres.toFixed(2)).join(" / ")+" micrometres";
               const detail=document.createElement("details");
               detail.innerHTML="<summary>Section areas · centre assumption, square micrometres</summary>";
               const explanation=document.createElement("p");
               explanation.textContent="For runs of five cells or more, three planes perpendicular to local path chords sample the label at quarter, middle and three-quarter positions. Areas use nearest cells. Percentages compare fine with coarse sampling. Clipped sections are unknown. Centroids are experimental, not verified vessel centres.";
               detail.append(explanation);
               for(const [j,section] of geometry.sections.entries()){
                 const item=document.createElement("p");
                 item.textContent="Label "+section.label+" · step "+section.step+" · depth "+section.cell[2]+
                   " · eroded / original / dilated: "+geometry.assumptions.centres.areasSquareMicrometres[j].map(v=>v.toFixed(1)).join(" / ")+
                   (section.cropped?" · touches grid edge":"");
                 if(section.stations.length)item.textContent+=" Perpendicular sections: "+section.stations.map(({plane})=>
                   plane?.areaChangePercent==null?"unknown":plane.fine.areaSquareMicrometres.toFixed(1)+" ("+plane.areaChangePercent.toFixed(1)+"%)").join(" / ")+".";
                 if(section.trace){
                   const trace=section.trace;
                   item.textContent+=" Longer chord area change: "+section.stations.map(s=>s.orientationChangePercent===null?"unknown":s.orientationChangePercent.toFixed(1)+"%").join(" / ")+
                     ". Experimental centroid trace: "+(trace.gaps?trace.gaps+" of "+(trace.nodes.length-1)+" links unavailable. Length unknown.":trace.lengthMicrometres.toFixed(1)+" micrometres within this label.");
                   if(trace.candidate){
                     const {trials,selectedWeight}=trace.comparison;
                     const before=trace.candidate.before;
                     const after=trials.find(t=>t.weight===selectedWeight)?.after??before;
                     item.textContent+=selectedWeight===null?" Original grid walk retained. No trial increased clearance without worsening total or peak turning.":" Experimental turn weight "+selectedWeight+" selected from 1, 2, 4 and 8.";
                     item.textContent+=" Separate grid path experiment. Mean capped clearance in micrometres "+before.meanClearanceMicrometres.toFixed(1)+" → "+after.meanClearanceMicrometres.toFixed(1)+". Turn penalty "+before.turnPenalty.toFixed(2)+" → "+after.turnPenalty.toFixed(2)+". Anatomical centreline unknown.";
                   }
                   if(trace.retried)item.textContent+=" Doubling the sampling width recovered "+trace.recovered+" of "+trace.retried+" previously clipped stations.";
                   if(trace.gaps){
                     const r=trace.rejected,{spans,unanchored,paddingCells}=trace.review;
                     item.textContent+=" Across "+spans.length+" spans with valid endpoints, face-connected paths in the same label were found in "+paddingCells.map((pad,i)=>spans.filter(s=>s.checks[i]==="connected").length+" with "+pad+" cells of padding").join(", ")+". "+unanchored+" missing links lack bounding endpoints. Local paths do not establish a centreline.";
                     if(spans.length){
                       const counts=trace.review.radii.map((radius,i)=>{
                         const tested=spans.filter(s=>s.patches.every(row=>row[i]!==null));
                         const flagged=tested.filter(s=>s.patches.some(row=>row[i]>=3));
                         const controls=trace.review.controls.filter(s=>s.patches.every(row=>row[i]!==null));
                         const positive=controls.filter(s=>s.patches.some(row=>row[i]>=3));
                         return radius+" cells — "+flagged.length+" of "+tested.length+" testable spans and "+positive.length+" of "+controls.length+" accepted control links";
                       });
                       item.textContent+=" Three or more separate patches on the cube surface at either endpoint, by radius in grid cells. "+counts.join(", ")+". Branch identity unknown.";
                     }
                     if(spans.some(s=>s.checks.includes("budget")))item.textContent+=" Some searches exceeded the cell limit.";
                     item.textContent+=" Rejected stations by cause — sampling frame "+r.frame+", grid boundary "+r.boundary+", both "+r.both+", undefined direction "+r.degenerate+", centroid outside label "+r.outside+". Links leaving the label between valid stations "+trace.crossings+". Adjacent links can share a rejected station.";
                   }
                 }
                 detail.append(item);
               }
               routes.append(detail);
               for(const section of geometry.sections)if(section.trace?.comparison){
                 routes.append(routeInspector(values,dims,scaleEvidence.centres,path,section,geometry.sections.map(s=>s.label),cell=>{
                   pos.splice(0,3,...cell);menu.value=String(section.label);draw();
                   main.scrollIntoView({block:"nearest"});
                 },(cells,k,...options)=>routeOxygen(values,dims,scaleEvidence,exterior,section.label,cells,k,...options),scaleEvidence.publishedDepth));
               }
             }
             for(let step=1;step<path.length;step++){
               const i=path[step],before=values[path[step-1]],after=values[i];
               if(before===after)continue;
               const button=document.createElement("button");
               button.dataset.transition="";button.type="button";button.textContent="Step "+step+" · inspect "+before+" to "+after;
               button.onclick=()=>{
                 pos.splice(0,3,i%x,Math.floor(i/x)%y,Math.floor(i/(x*y)));
                 menu.value=String(after);draw();
                 const context=get("contextLabel");
                 context.value=String(before);context.dispatchEvent(new Event("input",{bubbles:true}));draw();
                 main.scrollIntoView({block:"nearest"});
               };
               routes.append(button);
             }
           }
         }catch(error){routes.textContent="UNKNOWN · "+error.message}
       };
       const input=panel.querySelector("input"),mode=panel.querySelector("select"),clear=panel.querySelector("[data-image-controls] button");
       const review=panel.querySelector("[data-review]");
       const back=review.querySelector("[data-back]"),forward=review.querySelector("[data-forward]");
       const pick=review.querySelector("[data-pick]"),ordinal=pick.querySelector("[data-face]"),other=pick.querySelector("[data-opposite-face]");
       let key="",rows=[],contacts=[],shifts;
       const map=review.querySelector("[data-contact-map]"),run=review.querySelector("[data-map-run]");
       const duration=get("oxygen").querySelector("[data-duration]");
       let atlasMap=null;
       clearMap=()=>{atlasMap=null;map.hidden=true;map.querySelector("[data-sites]").replaceChildren()};
       duration.addEventListener("input",clearMap);
       run.onclick=()=>{
         clearMap();
         const spacing=measurement.spacingMicrometresXYZ,seconds=Number(duration.value);
         const note=map.querySelector("[data-map-note]");
         map.hidden=false;
         map.querySelector("canvas").hidden=map.querySelector("[data-spin]").hidden=true;
         if(!spacing||!depthReview||!contacts.length||depthReview.labels.some(id=>exterior.includes(id))){
           note.textContent="UNKNOWN · choose two interior labels with depth contacts and set spacing in the surface panel.";return;
         }
         const labels=depthReview.labels.slice(),samples=[];
         const numbers=new Set([1,...[1,2,3].map(i=>Math.max(1,Math.round(i*contacts.length/4))),contacts.length]);
         for(const number of numbers){
           const lowerIndex=contacts[number-1];
           const point=[lowerIndex%x,Math.floor(lowerIndex/x)%y,Math.floor(lowerIndex/(x*y))];
           let screen=null;
           try{screen=depthPatch(values,dims,spacing,{labels,face:{lowerIndex}},seconds).directionScreen}
           catch{ /* Missing margins or invalid numerical domain remain unknown. */ }
           samples.push({number,point,screen});
         }
         atlasMap={model:"depth-patch-6",signalFloor:1e-10,seconds,labels,spacingMicrometres:spacing,samples,humanRequirements:"UNKNOWN"};
         note.textContent="Synthetic · "+seconds+" seconds · "+samples.length+" of "+contacts.length+" contacts by array order. Change duration in Experimental oxygen balance. Markers show lower cells, including hidden ones.";
         const canvas=map.querySelector("canvas"),spin=map.querySelector("[data-spin]");
         canvas.hidden=spin.hidden=false;
         const sites=map.querySelector("[data-sites]");
         for(const [i,s] of samples.entries()){
           const button=document.createElement("button");
           button.type="button";
           button.textContent=(i+1)+" · Face "+s.number+" · "+(s.screen?s.screen.map(v=>v.direction+" "+explainDirection(v)).join(", "):"unknown");
           button.onclick=()=>{ordinal.value=s.number;jump(0)};
           sites.append(button);
         }
         let angle=0;
         function render(){
           const ctx=canvas.getContext("2d");
           ctx.clearRect(0,0,600,400);
           const frame=contactFrame(samples,spacing);
           drawAssembly(ctx,values,dims,spacing,labels[0],angle,dims[2],frame,labels[1]);
           drawContactPoints(ctx,samples,frame,spacing,angle);
         }
         spin.onclick=()=>{angle+=Math.PI/6;render()};
         render();
       };
       function jump(side){
         const i=contacts[ordinal.valueAsNumber-1];
         if(i===undefined){ordinal.reportValidity();return}
         pos.splice(0,3,i%x,Math.floor(i/x)%y,Math.floor(i/(x*y))+side);
         draw();
       }
       ordinal.required=true;
       ordinal.oninput=()=>draw();
       pick.querySelector("[data-jump]").onclick=()=>jump(0);
       reviewPair=(a,b)=>{
         review.hidden=true;
         reviewSection=null;depthReview=null;
         if((!grey&&!labelsOnly)||!a||!b||a===b){clearMap();return}
         if(key!==a+","+b){
           clearMap();key=a+","+b;
           rows=[];contacts=[];shifts=[0,0,0,0];ordinal.value="1";
           for(let z=0;z<dims[2];z++){
             let faces=0,first;
             const start=z*x*y,end=start+x*y;
             for(let i=start;i<end;i++){
               const current=values[i];
               if(current!==a&&current!==b)continue;
               if(z+1<dims[2]){
                 const target=current===a?b:a,next=i+x*y;
                 if(values[next]===target)contacts.push(i);
                 if(i%x>0&&values[next-1]===target)shifts[0]++;
                 if(i%x<x-1&&values[next+1]===target)shifts[1]++;
                 if(i>=start+x&&values[next-x]===target)shifts[2]++;
                 if(i+x<end&&values[next+x]===target)shifts[3]++;
               }
               if(current!==a)continue;
               const u=i%x;
               const count=(u>0&&values[i-1]===b)+(u<x-1&&values[i+1]===b)+
                 (i>=start+x&&values[i-x]===b)+(i+x<end&&values[i+x]===b);
               if(count){faces+=count;first??=[u,Math.floor((i-start)/x),z]}
             }
             if(faces)rows.push({z,faces,first});
           }
         }
         pick.hidden=!contacts.length;
         ordinal.max=contacts.length;
         const index=pos[0]+x*(pos[1]+y*pos[2]);
         const lower=contacts[ordinal.valueAsNumber-1];
         const side=lower===index?0:lower+x*y===index?1:null;
         other.disabled=side===null;
         other.onclick=side===null?null:()=>jump(1-side);
         const face=side===null?null:{number:ordinal.valueAsNumber,side,lowerIndex:lower,
           labels:[values[lower],values[lower+x*y]],intensities:grey?[grey.samples[lower],grey.samples[lower+x*y]]:null};
         depthReview={labels:[a,b],faces:contacts.length,get sampleMap(){return atlasMap??undefined},upperSampleOffsets:{left:shifts[0],right:shifts[1],up:shifts[2],down:shifts[3]},face};
         review.querySelector("[data-depth]").textContent=contacts.length+" faces connect adjacent depth slices. Sampling the higher slice one cell left, right, up or down gives "+
           shifts.join(", ")+" matches respectively. Hypothetical alignment sensitivity only.";
         pick.querySelector("[data-side]").textContent=face?"Face "+face.number+" at depth "+(pos[2]-side)+" to "+(pos[2]-side+1)+
           " · labels "+face.labels.join(" to ")+" · intensities "+(face.intensities?.join(" to ")??"unavailable")+" · viewing "+(side?"higher":"lower")+" slice.":"Choose a face to inspect both sides.";
         const here=rows.find(r=>r.z===pos[2]);
         reviewSection={labels:[a,b],depthIndex:pos[2],inPlaneFaces:here?.faces??0,matchingSlices:rows.length};
         review.hidden=false;
         review.querySelector("[data-summary]").textContent="Labels "+a+" and "+b+" touch within "+rows.length+
           " depth slices. Slice "+pos[2]+" has "+reviewSection.inPlaneFaces+" shared in-plane faces. Depth indices start at zero.";
         function bind(button,row){
           button.disabled=!row;
           button.onclick=row?()=>{pos.splice(0,3,...row.first);draw()}:null;
         }
         bind(back,rows.findLast(r=>r.z<pos[2]));
         bind(forward,rows.find(r=>r.z>pos[2]));
       };
       greyStatus=panel.querySelector("p[role]");
       const labelButton=panel.querySelector("[data-label-only]");
       if(!canImage){
         panel.querySelector("[data-image-controls]").remove();
         labelButton.remove();
         greyStatus.textContent="Labels only · grayscale alignment unknown.";
       }
       labelButton.onclick=()=>{input.value="";unload(true)};
       function unload(useLabels=false){
         labelsOnly=useLabels;
         clearMap();
         greyTicket++;grey=null;greyMode=mode.value="labels";
         mode.disabled=clear.disabled=true;greyStatus.textContent=labelsOnly?"Labels only · no image evidence.":"No grayscale loaded.";draw();
       }
       clear.onclick=()=>{input.value="";unload()};
       mode.onchange=()=>{greyMode=mode.value;draw()};
       input.onchange=async()=>{
         const chosen=input.files[0];
         unload();
         if(!chosen)return;
         const ticket=greyTicket;
         clear.disabled=false;
         greyStatus.textContent="Checking file and decoding…";
         try{
           const decoded=await readGrey836(chosen,am);
           if(ticket!==greyTicket||revision!==token)return;
           grey=decoded;mode.disabled=false;greyMode=mode.value="contours";draw();
         }catch(error){
           if(ticket!==greyTicket||revision!==token)return;
           greyStatus.textContent="UNKNOWN · "+error.message;
         }
       };
     }
     const volumeAudit=scaleRead&&evidence&&atlasVolumeComparison(scaleEvidence,evidence.names,counts);
     const comparison=document.createElement("section");
     if(volumeAudit){
       comparison.hidden=true;
       comparison.id="volumeAudit";
       const title=document.createElement("h3");
       title.textContent="Organ volume cross-check";
       const note=document.createElement("p");
       note.textContent="Same atlas, candidate matches only. Assume workbook values in cubic micrometres. Signed differences compare label volume with the workbook. The implied square pixel width assumes the file-centre depth. No scale is applied. Region checks use stomach volume ratios, so uniform volume scaling cancels. A layer uses six face neighbours, ignoring other tissue constraints. Locate up to three largest regions at the crosshairs.";
       comparison.append(title,note);
       for(const [key,group] of Object.entries(volumeAudit.compartments)){
         const block=document.createElement("section");
         block.dataset.compartments=key;
         const heading=document.createElement("strong");
         heading.textContent=key==="heart"?"Heart including lumen · "+group.cell:"Mesonephros plus duct · exploratory sum";
         block.append(heading);
         const summary=document.createElement("p");
         summary.textContent=group.status==="UNKNOWN"?"UNKNOWN · no unique match for every component.":
           "Compared with the workbook ratio to stomach, the combined count differs by "+
           group.differencePercent.toFixed(3)+"%. Differences below are grid cells minus expected cells.";
         block.append(summary);
         for(const part of group.parts){
           const line=document.createElement("div");
           line.textContent=part.cell+" · "+part.name.replaceAll("_"," ")+
             (group.status==="UNKNOWN"?" · "+part.status:" · "+(part.excessCells>0?"+":"")+part.excessCells.toFixed(1));
           block.append(line);
         }
         comparison.append(block);
       }
       for(const row of volumeAudit.rows){
         const line=document.createElement("p");
         const heading=document.createElement("strong");
         heading.textContent=row.name.replaceAll("_"," ")+" · "+row.cell;
         line.append(heading,document.createElement("br"));
         if(row.status==="UNKNOWN")line.append("UNKNOWN · no unique occupied match");
         else{
           const d=row.differencePercent;
           const percent=x=>Math.abs(x)<0.001?"within 0.001%":(x>0?"+":"")+x.toFixed(3)+"%";
           line.append("Label "+row.label+" · implied width "+row.impliedSquarePitchMicrometres.toPrecision(6)+
             " micrometres",document.createElement("br"),"Centres "+percent(d.centres)+" · faces "+percent(d.edges)+
             " · published depth "+percent(d.publishedDepth));
         }
         comparison.append(line);
         const anchor=volumeAudit.rows.find(r=>r.name==="Stomach");
         if(row.status!=="CONDITIONAL"||anchor?.status!=="CONDITIONAL"||row===anchor)continue;
         const inspect=document.createElement("button"),result=document.createElement("div");
         inspect.type="button";inspect.dataset.shape=row.label;
         inspect.textContent="Inspect "+row.name.replaceAll("_"," ")+" regions";
         result.dataset.shapeResult=row.label;
         comparison.append(inspect,result);
         inspect.onclick=()=>{
           if(row.shape)return;
           const a=auditLabelShape(values,dims,row,anchor);
           row.shape=a;
           inspect.hidden=true;
           result.textContent=a.components+" face-connected regions · "+row.voxels.toLocaleString()+" cells. Relative to the stomach candidate, the workbook ratio implies "+
             a.targetCellsAtReferenceRatio.toFixed(1)+" cells. Difference "+a.relativeDifferencePercent.toFixed(3)+"% overall and "+
             a.largestOnlyDifferencePercent.toFixed(3)+"% with only the largest region. One layer removed or added gives "+
             a.eroded.toLocaleString()+" to "+a.dilated.toLocaleString()+" cells. Target "+(a.oneLayerBracketsTarget?"inside":"outside")+
             " this range."+(a.clipped?" Touches a grid edge.":"");
           for(const part of a.largest){
             const jump=document.createElement("button");
             jump.type="button";jump.textContent="Locate "+part.cells.toLocaleString()+" cells";
             jump.onclick=()=>{
               menu.value=String(row.label);
               pos.splice(0,3,...part.indexXYZ);
               draw();main.scrollIntoView({block:"nearest"});
             };
             result.append(document.createElement("br"),jump);
           }
           const contacts=document.createElement("div");
           const faces=c=>c.facesXYZ.reduce((sum,n)=>sum+n,0);
           contacts.textContent="Shared faces by neighbouring label. Counts are grid faces, not physical areas. Select to inspect a boundary.";
           for(const c of a.contacts.slice().sort((a,b)=>faces(b)-faces(a))){
             const button=document.createElement("button");
             button.type="button";button.dataset.neighbour=c.label;
             button.textContent=(evidence.names.get(c.label)?.replaceAll("_"," ")||"Label "+c.label)+" · "+faces(c).toLocaleString();
             button.onclick=()=>{
               const assembly=get("assembly");
               if(assembly.checked){assembly.checked=false;assembly.dispatchEvent(new Event("input",{bubbles:true}))}
               menu.value=String(row.label);
               pos.splice(0,3,...c.insideXYZ);
               draw();
               const context=get("contextLabel");
               context.value=String(c.label);
               context.dispatchEvent(new Event("input",{bubbles:true}));
               draw();main.scrollIntoView({block:"nearest"});
             };
             contacts.append(document.createElement("br"),button);
           }
           result.append(contacts);
         };
       }
       get("atlasScale").append(comparison);
     }
     if(evidence){
       get("paletteControl").hidden=false;
       toggle.onchange=()=>{
         comparison.hidden=!toggle.checked;
         for(const option of menu.options){
           const name=evidence.names.get(+option.value);
           option.textContent=toggle.checked&&name?option.value+" · "+name+" (palette match)":option.value;
         }
       };
     }
     const testedScore=method=>{const s=spatialScore(values,dims,pos,method);return s<0?null:s};
     receipt.onclick=()=>{
       trial?.bindOxygen(oxygen.read());
       const report={format:"open-embryology-sim/voxel-boundary/1",packedFileSHA256:am?null:packedHash,
         ...(!grey&&depthReview?{labelReview:{contactSlice:reviewSection,depthReview,registration:"UNKNOWN",imageEvidence:"NONE"}}:{}),
         ...(grey?{imageReview:{greySHA256:grey.hash,mode:greyMode,indexXYZ:pos.slice(),
           byte:grey.samples[pos[0]+x*(pos[1]+y*pos[2])],contactSlice:reviewSection,depthReview,registration:"UNKNOWN",studySection:"UNKNOWN"}}:{}),
         inputSHA256:packedHash,inputFormat:am?"AmiraMesh 2.1 byte labels":"OES1",
         ...(vascularReview?{vascularReview}:{}),
         ...(scaleRead?{atlasScale:scaleRead()}:{}),
         ...(volumeAudit&&toggle.checked?{volumeAudit}:{}),
         paletteEvidence:evidence&&toggle.checked?{referenceSHA256:evidence.reference,
           candidate:evidence.names.get(measurement.label)??null,identity:"UNKNOWN"}:null,
         cursor:{indexXYZ:pos.slice(),label:values[pos[0]+x*(pos[1]+y*pos[2])],
           samplingDisagreement:testedScore("sample"),
           smoothingChange:testedScore("smooth")},
         materialAudit:am?.mapping??null,declaredName:am?.names.get(measurement.label)??null,
         reportedSourceSHA256:digest,dimensionsXYZ:dims,measurement,oxygenTrial:oxygen.read(),networkTrial:network.read(),transportTrial:transport.read(),
         method:"Exposed rectangular cell faces including cavities and stack edges",
         ...(trial?.read()?{sectionTrial:trial.read()}:{}),
         biologicalIdentity:"UNKNOWN",registration:"UNKNOWN"};
       const link=document.createElement("a");
       link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
       link.download="surface-"+packedHash.slice(0,12)+"-"+measurement.label+".json";
       link.click();
       setTimeout(()=>URL.revokeObjectURL(link.href),1000);
     };
   }
   function draw(){
     const n=+menu.value;
     get("count").value=counts[n]+" voxels · cursor label "+values[pos[0]+x*(pos[1]+y*pos[2])];
     const sample=spatialScore(values,dims,pos,"sample"),smooth=spatialScore(values,dims,pos,"smooth");
     get("cursorScore").textContent="Position ("+pos.join(", ")+") · Sampling "+
       (sample<0?"untested":sample+"/8 differ")+" · Smoothing "+(smooth<0?"untested":smooth?"changes label":"unchanged");
     if(grey)greyStatus.textContent="Matched fingerprint · cursor intensity "+grey.samples[pos[0]+x*(pos[1]+y*pos[2])]+
       " of 255 · uncalibrated. Outlines show selection in teal and context in amber.";
     trial?.update();
     updateSurface(n);
     measurement.cursorSections=cursorSections(measurement);
     reviewPair?.(n,measurement.comparison?.label);
     if(reviewPair)oxygen.refresh();
     planes.forEach(render=>render(n,measurement.comparison?.label));
   }
   get("contextLabel").onchange=draw;
   get("assembly").onchange=draw;
   menu.onchange=draw;
   draw();
   get("status").textContent=am?dims.join(" × ")+" samples · Amira labels · Spacing unknown."+(am.mapping.conflict?" Material conflict. Numeric labels only. Unmapped nonzero values: "+am.mapping.missing.join(", "):" Names from explicit identifiers, unverified.")+(am.ignoredProbability?" Probability channel ignored.":""):dims.join(" × ")+" samples · Source fingerprint reported by packer · "+digest;
   viewer.hidden=false;
 }catch{
   if(token===revision)get("status").textContent="Cannot read stack. Check format, dimensions and limit of 2048 labels.";
 }
};
