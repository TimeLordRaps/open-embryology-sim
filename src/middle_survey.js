"use strict";
// Greedy spatial coverage of face midpoints. Start at the first indexed face.
// Use one spacing scenario throughout so all transport comparisons use the same sites.
function middleSpread(locations,[w,h,d],pitch,limit=9){
 if(![9,18].includes(limit))throw RangeError("Unsupported sample count");
 if(!locations.length||pitch.length!==3||!pitch.every(x=>Number.isFinite(x)&&x>0))
   throw RangeError("Missing contacts or spacing");
 const nearest=new Float64Array(locations.length).fill(Infinity);
 function point(address){
   const p=Math.floor(address/3),axis=address%3;
   return [p%w-(axis===0?0.5:0),Math.floor(p/w)%h-(axis===1?0.5:0),
     Math.floor(p/(w*h))-(axis===2?0.5:0)];
 }
 const sites=[];
 let next=0,radius=Infinity;
 while(sites.length<limit&&radius>0){
   const midpoint=point(locations[next]);
   sites.push({face:next+1,midpoint});
   const [x,y,z]=midpoint;
   radius=-1;
   for(let i=0;i<locations.length;i++){
     const address=locations[i],axis=address%3,p=Math.floor(address/3);
     const dx=(p%w-(axis===0?0.5:0)-x)*pitch[0];
     const dy=(Math.floor(p/w)%h-(axis===1?0.5:0)-y)*pitch[1];
     const dz=(Math.floor(p/(w*h))-(axis===2?0.5:0)-z)*pitch[2];
     nearest[i]=Math.min(nearest[i],dx*dx+dy*dy+dz*dz);
     if(nearest[i]>radius){radius=nearest[i];next=i}
   }
 }
 if(sites.length!==Math.min(limit,locations.length))throw Error("Repeated contact");
 return {sites,totalFaces:locations.length,coverRadiusMicrometres:Math.sqrt(radius),
   selection:"First indexed face, then farthest from the nearest sampled midpoint using centre bounds. Ties use traversal order."};
}

// Count each entire rectangular face by the distance of its midpoint.
// Distances are straight lines through space, not paths along tissue.
function middleCoverageTracker(locations,[w,h,d],pitch){
 if(!locations.length||pitch.length!==3||!pitch.every(x=>Number.isFinite(x)&&x>0))
   throw RangeError("Invalid coverage geometry");
 const [a,b,c]=pitch,areas=[b*c,a*c,a*b];
 const nearest=new Float64Array(locations.length).fill(Infinity);
 const totals=[0,0,0],near=[0,0,0];
 for(const address of locations)totals[address%3]++;
 const area=counts=>counts.reduce((v,n,i)=>v+n*areas[i],0);
 const total=area(totals);
 let samples=0;
 return ([x,y,z])=>{
   let radius=-1,next=-1;
   for(let i=0;i<locations.length;i++){
     const address=locations[i],axis=address%3,p=Math.floor(address/3);
     const dx=(p%w-(axis===0?0.5:0)-x)*a;
     const dy=(Math.floor(p/w)%h-(axis===1?0.5:0)-y)*b;
     const dz=(Math.floor(p/(w*h))-(axis===2?0.5:0)-z)*c;
     const squared=dx*dx+dy*dy+dz*dz;
     if(squared<nearest[i]){
       if(nearest[i]>250**2&&squared<=250**2)near[axis]++;
       nearest[i]=squared;
     }
     if(nearest[i]>radius){radius=nearest[i];next=i}
   }
   return {samples:++samples,coverRadiusMicrometres:Math.sqrt(radius),farthestFace:next+1,
     totalSquareMicrometres:total,within250SquareMicrometres:area(near),
     areaFractionWithin250:area(near)/total,uncoveredFaces:locations.length-near[0]-near[1]-near[2]};
 };
}

function middleCoverage(locations,dims,sites,pitch){
 if(!sites.length)throw RangeError("Missing samples");
 const advance=middleCoverageTracker(locations,dims,pitch);
 return sites.map(site=>advance(site.midpoint)).filter(t=>[3,9,18,sites.length].includes(t.samples));
}

function middleAdaptiveSurvey(locations,dims,pitches,budget=128){
 if(!Number.isInteger(budget)||budget<1||budget>128)throw RangeError("Invalid sample budget");
 const keys=["centres","edges","table"],[w,h]=dims;
 const trackers=keys.map(k=>middleCoverageTracker(locations,dims,pitches[k]));
 const coverage=Object.fromEntries(keys.map(k=>[k,[]]));
 const sites=[];
 let next=1;
 while(sites.length<budget){
   const address=locations[next-1],axis=address%3,p=Math.floor(address/3);
   const midpoint=[p%w,Math.floor(p/w)%h,Math.floor(p/(w*h))];
   midpoint[axis]-=0.5;
   sites.push({face:next,midpoint});
   const rows=trackers.map(step=>step(midpoint));
   const worst=rows.reduce((a,b)=>a.coverRadiusMicrometres>=b.coverRadiusMicrometres?a:b);
   const covered=rows.every(row=>row.uncoveredFaces===0);
   const done=covered||sites.length===budget;
   if(done||[3,9,18,36,72].includes(sites.length))
     keys.forEach((k,i)=>coverage[k].push(rows[i]));
   if(done)return {sites,coverage,totalFaces:locations.length,coverRadiusMicrometres:rows[0].coverRadiusMicrometres,
     budget,targetMicrometres:250,stop:covered?"GEOMETRIC_TARGET_MET":"SAMPLE_LIMIT",
     selection:"First indexed face, then farthest midpoint under centre bounds through site 18. Thereafter use the largest remaining gap across all three spacings. Stop when all scenarios cover every midpoint or the sample limit is reached."};
   next=(sites.length<18?rows[0]:worst).farthestFace;
 }
}

function middleSpreadRange(rows,selected){
 if(!rows.length)throw Error("Missing samples");
 let unresolved=0;
 const intervals=rows.map(row=>{
   const last=row.history.at(-1);
   const other=last.intervals.filter(r=>r.label!==selected);
   if(other.length!==1||!last.intervals.some(r=>r.label===selected))throw Error("Wrong label");
   if(row.status!=="WITHIN_TARGET")unresolved++;
   return other[0];
 });
 if(new Set(intervals.map(r=>r.label)).size!==1)throw Error("Different receiving labels");
 const lows=intervals.map(r=>r.low),highs=intervals.map(r=>r.high);
 // Range of possible max-minus-min values. A single site always has zero spread.
 return {label:intervals[0].label,unresolved,
   low:Math.max(0,Math.max(...lows)-Math.min(...highs)),
   high:Math.max(0,...highs.flatMap((hi,i)=>lows.map((lo,j)=>i===j?0:hi-lo)))};
}

function middleSurveyView(el){
 let worker=null,key=null,completed=null,currentTrace=null;
 const button=el("Survey"),output=el("SurveyResult");
 function stop(){
   worker?.terminate();worker=null;
   completed=null;key=null;currentTrace=null;
   output.replaceChildren();button.onclick=null;button.disabled=true;
 }
 function bind(graph,index,selected,pitches,params,dims,getCrop,trace,jump){
   const next=JSON.stringify([index,selected,params]);
   if(next!==key)stop();
   if(index===null)return;
   key=next;currentTrace=trace;
   if(completed)trace.survey=completed;
   button.disabled=!!worker||!!completed;
   button.onclick=()=>{
     const scope=key;
     button.disabled=true;output.textContent="Comparing contact locations…";
     function fail(){
       stop();output.textContent="Comparison unavailable. Change the selection to retry.";
     }
     try{
       let spread,holdoutFaces,queue;
       const results=[];
       const source=[middleContactRange,middleAdaptive,middleCoverageTracker,middleAdaptiveSurvey].map(f=>f.toString()).join("\n")+
         "\nonmessage=({data:d})=>postMessage(d.locations?middleAdaptiveSurvey(d.locations,d.dims,d.pitches):d.samples.map(c=>middleAdaptive(w=>c[(w-7)/4],d.dims,d.selected,d.pitches,d.params)))";
       const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
       try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
       const active=worker;
       worker.onerror=()=>{if(worker===active)fail()};
       worker.onmessage=event=>{
         if(worker!==active)return;
         try{
           if(!spread){
             spread=event.data;
             holdoutFaces=middleHoldoutFaces(spread.totalFaces,spread.sites);
             queue=spread.sites.map(site=>site.face).concat(holdoutFaces);
           }else results.push(...event.data);
           // Bound temporary crop storage. Never inspect results to decide sample size.
           if(results.length<queue.length){
             output.textContent="Fixed survey · "+spread.sites.length+" geometric sites and "+holdoutFaces.length+
               " check sites. Calculated "+results.length+" of "+queue.length+"…";
             const samples=queue.slice(results.length,results.length+16).map(face=>
               [7,11,15,19].map(width=>getCrop(width,face)));
             worker.postMessage({samples,dims,selected,pitches,params});
             return;
           }
         }catch{fail();return}
         worker.terminate();worker=null;
         if(key!==scope)return;
         try{
           const runs=results.slice(0,spread.sites.length),{coverage}=spread,ranges={};
           const holdout=middleHoldoutCheck(spread.totalFaces,selected,runs,holdoutFaces,results.slice(runs.length));
           output.replaceChildren();
           const title=document.createElement("p");
           title.textContent=(spread.stop==="GEOMETRIC_TARGET_MET"?"All face midpoints within 250 micrometres under all three spacings. ":"Sample limit reached with gaps remaining. ")+runs.length+" of "+spread.totalFaces.toLocaleString("en-US")+" faces sampled. Maximum distance to the nearest sampled midpoint under centre bounds · "+
             spread.coverRadiusMicrometres.toFixed(2)+" micrometres. Synthetic receiving-side spread among these sites only, in micromoles per litre.";
           output.append(title);
           for(const [id,name] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"})){
             const r=ranges[id]=middleSpreadRange(runs.map(run=>run.cases[id]),selected);
             const row=document.createElement("p");
             row.textContent=name+" · "+(Math.floor(r.low*1e6)/1e6).toFixed(6)+" to "+
               (Math.ceil(r.high*1e6)/1e6).toFixed(6)+" · "+r.unresolved+" unresolved sites";
             output.append(row);
           }
           const note=document.createElement("p");
           note.textContent="Coverage counts a face’s area when its midpoint lies within 250 micrometres of a sample in straight-line distance. This geometric threshold does not establish biological representativeness.";
           output.append(note);
           for(const [id,title] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"})){
             const group=document.createElement("details"),heading=document.createElement("summary");
             const stages=coverage[id];
             heading.textContent=title+" · "+(100*stages.at(-1).areaFractionWithin250).toFixed(2)+"% of area within range · "+stages.at(-1).uncoveredFaces.toLocaleString("en-US")+" uncovered faces";
             group.append(heading);
             for(const stage of stages){
               stage.spread=middleSpreadRange(runs.slice(0,stage.samples).map(run=>run.cases[id]),selected);
               const row=document.createElement("p");
               row.textContent=stage.samples+" sites · "+(100*stage.areaFractionWithin250).toFixed(2)+
                 "% covered · maximum distance "+stage.coverRadiusMicrometres.toFixed(2)+
                 " micrometres · spread "+(Math.floor(stage.spread.low*1e6)/1e6).toFixed(6)+" to "+
                 (Math.ceil(stage.spread.high*1e6)/1e6).toFixed(6)+" micromoles per litre · "+
                 stage.spread.unresolved+" unresolved";
               group.append(row);
             }
             output.append(group);
           }
           const audit=document.createElement("p");
           audit.dataset.check="holdout";
           const n=holdout.faces.length,N=holdout.population;
           audit.textContent=!N?"All faces sampled. No separate check available.":
             "Separate check · "+n+" of "+N.toLocaleString("en-US")+" remaining faces. Across the three spacing assumptions, "+
             holdout.definite.length+" fell outside the original concentration ranges and "+
             (holdout.possible.length-holdout.definite.length)+" were ambiguous. "+
             (n===N?"All remaining faces checked. Possible exceptions · "+holdout.upper:
             "For this random draw, the one-sided 95% upper limit is "+holdout.upper.toLocaleString("en-US")+
             " remaining faces ("+(Math.ceil(10000*holdout.upper/N)/100).toFixed(2)+"%).")+
             " Ambiguous results count toward the limit. Whole-interface extremes remain unknown.";
           if(N)audit.textContent+=holdout.targetStatus==="WITHIN_TARGET"?
             " This check meets the 1% exception target.":" This check does not establish the 1% exception target.";
           output.append(audit);
           for(const site of spread.sites){
             const link=document.createElement("button");
             link.type="button";link.textContent="Face "+site.face;
             link.onclick=()=>jump(site.face);output.append(link);
           }
           completed={...spread,holdout,edgeIndex:index,selected,params,ranges,runs,coverage,
             scope:"Receiving-side maximum minus minimum at sampled sites only. Uncalibrated synthetic tracer."};
           currentTrace.survey=completed;
         }catch{fail()}
       };
       worker.postMessage({dims,pitches,locations:graph.locations[index]});
     }catch{fail()}
   };
 }
 return {stop,bind};
}
if(typeof module!=="undefined")module.exports={middleAdaptiveSurvey,middleSpread,middleSpreadRange,middleCoverage};
