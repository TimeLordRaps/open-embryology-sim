"use strict";
function middleTailRun({records,graph,index,dims,pitches,selected,params,training}){
 const total=graph.locations[index].length,omit=new Set(training);
 for(let n=256;n<=total;n+=512)omit.add(n);
 const crop=(face,w)=>middleCrop(records,dims,graph,selected,w,index,face);
 const receiver=r=>r.intervals.find(x=>x.label!==selected);
 const search=middleTailSites(total,omit,face=>
   receiver(middleContactRange(crop(face,7),dims,selected,pitches.table,params)));
 for(const row of search.sites){
   const get=w=>crop(row.face,w);
   const {centre,axis,pair}=get(7);
   const {cases}=middleAdaptive(get,dims,selected,pitches,params);
   Object.assign(row,{centre,axis,pair,cases:{}});
   for(const [key,r] of Object.entries(cases)){
     const {low,high}=receiver(r.history.at(-1));
     row.cases[key]={low,high,status:r.status};
   }
 }
 return {...search,selected,edgeIndex:index,params,pitches,
   scope:"Synthetic targeted search in micromoles per litre. Up to 4096 traversal positions excluding geometric sites and the prior systematic panel. Screening endpoints use published depth. No prevalence estimate."};
}
function middleTailView(el){
 const button=el("Tail"),output=el("TailResult");
 let worker=null,key=null,current=null,done=null;
 function refresh(){button.disabled=!!worker||!!done||!current?.survey?.holdout.population}
 new MutationObserver(refresh).observe(el("SurveyResult"),{childList:true});
 function stop(){
   worker?.terminate();worker=key=current=done=null;
   output.replaceChildren();button.onclick=null;refresh();
 }
 function bind(records,components,index,selected,pitches,params,dims,trace,jump){
   const next=JSON.stringify([index,selected,params]);
   if(key!==next)stop();
   if(index===null)return;
   current=trace;key=next;
   if(done)trace.targeted=done;
   refresh();
   button.onclick=()=>{
     const survey=current.survey;
     if(!survey||worker||done)return;
     output.textContent="Screening local windows…";
     function fail(){
       worker?.terminate();worker=null;
       output.textContent="Targeted search unavailable. Retry or change the selection.";
       refresh();
     }
     try{
       const source=[middleContactRange,middleAdaptive,middleCrop,middleTailSites,middleTailRun]
         .map(f=>f.toString()).join("\n")+"\nonmessage=e=>postMessage(middleTailRun(e.data))";
       const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
       try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
       const active=worker;
       refresh();
       worker.onerror=()=>{if(worker===active)fail()};
       worker.onmessage=({data})=>{
         if(worker!==active)return;
         try{
           const bounds={};
           for(const k of Object.keys(pitches)){
             const values=survey.runs.map(run=>run.cases[k].history.at(-1).intervals.find(v=>v.label!==selected));
             bounds[k]={low:Math.min(...values.map(v=>v.low)),high:Math.max(...values.map(v=>v.high))};
           }
           const links=[];
           for(const row of data.sites){
             row.outside=Object.keys(bounds).filter(k=>row.cases[k].high<bounds[k].low||row.cases[k].low>bounds[k].high);
             const link=document.createElement("button"),r=row.cases.table;
             link.type="button";
             link.textContent="Face "+row.face+" · "+(Math.floor(r.low*1e5)/1e5).toFixed(5)+" to "+
               (Math.ceil(r.high*1e5)/1e5).toFixed(5)+" · outside "+row.outside.length+"/3"+
               (Object.values(row.cases).some(v=>v.status!=="WITHIN_TARGET")?" · unresolved":"");
             link.onclick=()=>jump(row.face);
             links.push(link);
           }
           const title=document.createElement("p");
           title.textContent=data.screened+" screened · "+links.length+" refined · "+
             data.sites.filter(r=>r.outside.length).length+" outside the geometric range under at least one spacing. "+
             "Published depth intervals in micromoles per litre. Targeted sites may overlap random checks. No frequency estimate.";
           output.replaceChildren(title,...links);
           current.targeted=done={...data,bounds};
           worker.terminate();worker=null;refresh();
         }catch{fail()}
       };
       const graph={labels:components.labels,edges:{[index]:components.edges[index]},locations:{[index]:components.locations[index]}};
       worker.postMessage({records,graph,index,dims,pitches,selected,params,training:survey.sites.map(s=>s.face)});
     }catch{fail()}
   };
 }
 return {stop,bind};
}
