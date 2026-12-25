"use strict";
function solveExtension({graph,records,index,selected,dims,pitches,params,training}){
 const plan=extendCoverage(graph.locations[index],dims,pitches,training);
 const sites=[];
 for(const face of plan.faces){
   if(sites.length%64===0)postMessage({progress:sites.length,total:plan.faces.length});
   const get=w=>middleCrop(records,dims,graph,selected,w,index,face);
   const {cases}=middleAdaptive(get,dims,selected,pitches,params);
   const row={face,cases:{}};
   for(const [k,v] of Object.entries(cases)){
     const {low,high}=v.history.at(-1).intervals.find(t=>t.label!==selected);
     row.cases[k]={low,high,status:v.status};
   }
   sites.push(row);
 }
 return {plan,sites,edgeIndex:index,selected,pitches,params,unit:"micromoles per litre"};
}
function extensionView(el){
 const button=el("Extend"),out=el("Extended");
 let active=null,trace=null,key=null,done=null;
 function refresh(){
   button.disabled=trace?.survey?.stop!=="SAMPLE_LIMIT"||!!done;
   button.textContent=active?"Cancel extended survey":"Extend incomplete survey to 250 micrometres";
 }
 new MutationObserver(refresh).observe(el("SurveyResult"),{childList:true});
 function cancel(){
   active?.terminate();active=null;
   out.replaceChildren();refresh();
 }
 function stop(){trace=done=key=null;button.onclick=null;cancel()}
 function bind(records,components,index,selected,pitches,params,dims,current,jump){
   const next=JSON.stringify([index,selected,params]);
   if(key!==next)stop();
   key=next;trace=current;
   if(done)trace.extension=done;
   refresh();
   button.onclick=()=>{
     if(active){cancel();return}
     if(button.disabled)return;
     const base=trace.survey;
     const fail=()=>{cancel();out.textContent="Extension unavailable. Original survey retained."};
     try{
       const source=[middleCrop,middleContactRange,middleAdaptive,extendCoverage,solveExtension]
         .map(f=>f.toString()).join("\n")+"\nonmessage=e=>postMessage(solveExtension(e.data))";
       const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
       try{active=new Worker(url)}finally{URL.revokeObjectURL(url)}
       const worker=active;
       refresh();out.textContent="Finding uncovered face midpoints…";
       worker.onerror=()=>{if(active===worker)fail()};
       worker.onmessage=({data})=>{
         if(active!==worker)return;
         if(data.progress!==undefined){
           out.textContent="Calculated "+data.progress+" of "+data.total+" additional sites…";return;
         }
         try{
           const {plan,sites}=data;
           const title=document.createElement("p");
           title.textContent=(base.sites.length+sites.length)+" total sites · "+plan.remaining+
             " face midpoints still uncertified within 250 micrometres under maximum axis spacings. "+
             "Additional synthetic receiving intervals in micromoles per litre. Original random check unchanged.";
           out.replaceChildren(title);
           for(const [k,name] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"})){
             if(!sites.length)continue;
             const line=document.createElement("p");
             line.textContent=name+" · "+sites.filter(s=>s.cases[k].status!=="WITHIN_TARGET").length+" unresolved ";
             for(const [field,description] of [["low","Lowest lower bound"],["high","Highest upper bound"]]){
               const best=sites.reduce((a,b)=>(field==="low"?a.cases[k].low<b.cases[k].low:a.cases[k].high>b.cases[k].high)?a:b);
               const link=document.createElement("button"),v=best.cases[k][field];
               link.type="button";link.dataset.face=best.face;
               link.textContent=description+" · "+((field==="low"?Math.floor:Math.ceil)(1e6*v)/1e6).toFixed(6)+" · face "+best.face;
               link.onclick=()=>jump(best.face);line.append(link);
             }
             out.append(line);
           }
           trace.extension=done=data;
           worker.terminate();active=null;refresh();
         }catch{fail()}
       };
       const graph={labels:components.labels,edges:{[index]:components.edges[index]},locations:{[index]:components.locations[index]}};
       worker.postMessage({graph,records,index,selected,dims,pitches,params,training:base.sites.map(s=>s.face)});
     }catch{fail()}
   };
 }
 return {stop,bind};
}
