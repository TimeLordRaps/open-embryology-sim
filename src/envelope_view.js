"use strict";
// Group by the higher cell's plane. A receiver may lie one plane lower.
// Retain one extra preceding plane beyond the walk radius.
function scanByDepth(job,observe,progress,cap=128*1024**2){
 const {dims,records,locations}=job,[w,h,d]=dims,area=w*h,padded=(w+2)*(h+2);
 const scan=typeof module==="undefined"?scanEnvelope:require("./envelope_scan").scanEnvelope;
 if(!Number.isSafeInteger(cap)||cap<1||cap>128*1024**2||
    !dims.every(x=>Number.isInteger(x)&&x>0)||area*d>2**31||!locations.length)
   throw RangeError("Invalid depth scan");
 if(padded*(d+2)<=cap)return scan(job,observe,progress);
 const steps=(typeof module==="undefined"?scanSteps:require("./envelope_scan").scanSteps)(job.pitches,job.params);
 const width=Math.floor(cap/padded)-(2*steps+3);
 if(width<1)throw RangeError("Plane exceeds depth scan budget");
 let prior=-1;
 for(const address of locations){
   const plane=Math.floor(address/(3*area));
   if(!Number.isSafeInteger(address)||address<0||plane>=d||plane<prior)
     throw Error("Expected contacts in depth order");
   prior=plane;
 }
 let result=null,start=0,peak=0,slabs=0;
 while(start<locations.length){
   const first=Math.floor(locations[start]/(3*area));
   const lo=Math.max(0,first-steps-1),hi=Math.min(d,first+width+steps);
   let end=start+1;
   while(end<locations.length&&locations[end]<3*area*(first+width))end++;
   const subset={};
   for(const [id,r] of Object.entries(records)){
     let left=0,right=r.used/2;
     while(left<right){
       const m=Math.floor((left+right)/2),j=2*m;
       if(r.blocks[j>>>16][j%65536]<lo*area)left=m+1;
       else right=m;
     }
     const blocks=[];
     let used=0;
     for(let j=left*2;j<r.used;j+=2){
       const b=r.blocks[j>>>16],p=b[j%65536];
       if(p>=hi*area)break;
       if(used%65536===0)blocks.push(new Uint32Array(Math.min(65536,r.used-j)));
       const block=blocks[blocks.length-1];
       block[used%65536]=p-lo*area;
       block[used%65536+1]=b[j%65536+1];
       used+=2;
     }
     subset[id]={blocks,used};
   }
   const local=new Float64Array(end-start);
   for(let i=start;i<end;i++)local[i-start]=locations[i]-3*lo*area;
   const part=scan({...job,dims:[w,h,hi-lo],locations:local,records:subset},
     observe&&((k,i,a,b)=>observe(k,start+i,a,b)),
     progress&&((k,i)=>progress(k,start+i,locations.length)));
   if(!result)result=part;
   else for(const [key,c] of Object.entries(part.cases)){
     const dest=result.cases[key];
     c.counts.forEach((n,i)=>dest.counts[i]+=n);
     for(const group of ["outside","ambiguous"])
       for(const item of c[group])dest[group].push({...item,face:item.face+start});
   }
   peak=Math.max(peak,padded*(hi-lo+2));slabs++;start=end;
 }
 result.faces=locations.length;
 result.depthScan={slabs,peakLabelBytes:peak,limitLabelBytes:cap,corePlanes:width,lowerHalo:steps+1,upperHalo:steps};
 return result;
}
if(typeof module!=="undefined")module.exports={scanByDepth};
function envelopeView(el){
 const button=el("Scan"),hint=el("ScanHint"),out=el("ScanResult");
 let key=null,trace=null,active=null,done=null,limit="";
 function refresh(){
   const missing=limit||(!trace?.survey?"Complete the interface survey first.":
     !trace.targeted?"Run the targeted search first.":
     trace.survey.stop==="SAMPLE_LIMIT"&&!trace.extension?"Run the coverage extension first.":"");
   hint.textContent=missing||"Checks the combined sampled range. Random check sites are excluded from range construction.";
   button.disabled=!!missing||!!done;
   button.textContent=active?"Cancel face check":"Check every interface face";
 }
 const observer=new MutationObserver(refresh);
 for(const id of ["SurveyResult","TailResult","Extended"])observer.observe(el(id),{childList:true});
 function cancel(){
   active?.terminate();active=null;out.replaceChildren();refresh();
 }
 function stop(){
   key=trace=done=null;limit="";button.onclick=null;cancel();
 }
 function bind(records,components,index,selected,pitches,params,dims,current,jump){
   const next=JSON.stringify([index,selected,params]);
   if(key!==next)stop();
   if(index===null)return;
   key=next;trace=current;
   if(done)trace.scan=done;
   const rate=Math.max(...Object.values(pitches).map(p=>2*p.reduce((s,h)=>s+1/h,0)));
   const max=Math.min(60,Math.floor(6/(rate*params.speed)));
   limit=(dims[0]+2)*(dims[1]+2)*Math.min(rate*params.speed*params.seconds>2?52:36,dims[2]+2)>128*1024**2?"Grid exceeds the local scan memory limit.":
     !params.speed||!params.seconds?"Choose positive speed and duration for the scan.":
     rate*params.speed*params.seconds>6?(max?"Reduce duration to "+max+(max===1?" second":" seconds")+" or less before surveying.":"Reduce exchange speed before surveying."):"";
   refresh();
   button.onclick=()=>{
     if(active){cancel();return}
     if(button.disabled)return;
     const fail=()=>{cancel();out.textContent="Face check unavailable. No result saved."};
     try{
       const bounds={};
       for(const [k,v] of Object.entries(trace.targeted.bounds)){
         let {low,high}=v;
         for(const sites of [trace.targeted.sites,trace.extension?.sites||[]]){
           for(const s of sites){low=Math.min(low,s.cases[k].low);high=Math.max(high,s.cases[k].high)}
         }
         bounds[k]={low,high};
       }
       const source=scanSteps.toString()+"\n"+scanEnvelope.toString()+"\n"+scanByDepth.toString()+"\nonmessage=e=>postMessage(scanByDepth(e.data,null,(key,i,n)=>postMessage({key,i,n})))";
       const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
       try{active=new Worker(url)}finally{URL.revokeObjectURL(url)}
       const worker=active;
       refresh();out.textContent="Preparing receiving cells…";
       worker.onerror=worker.onmessageerror=()=>{if(active===worker)fail()};
       worker.onmessage=({data})=>{
         if(active!==worker)return;
         if(data.key){out.textContent="Checking "+data.key+" · "+data.i+" of "+data.n+" faces";return}
         try{
           const title=document.createElement("p");
           title.textContent=data.faces.toLocaleString("en-US")+" faces per spacing · Synthetic receiving concentrations in micromoles per litre. Ambiguous intervals overlap a range boundary.";
           out.replaceChildren(title);
           for(const [k,name] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"})){
             const {outside,ambiguous}=data.cases[k];
             const section=document.createElement("section"),summary=document.createElement("p");
             summary.textContent=name+" · "+outside.length+" outside · "+ambiguous.length+" ambiguous";
             section.append(summary);
             for(const [label,rows] of [["Outside",outside],["Ambiguous",ambiguous]]){
               if(!rows.length)continue;
               const pick=document.createElement("input"),link=document.createElement("button");
               pick.type="number";pick.min=1;pick.max=rows.length;pick.value=1;pick.required=true;
               pick.setAttribute("aria-label",name+" "+label+" result number");
               const update=()=>{
                 const r=rows[pick.valueAsNumber-1];
                 link.disabled=!r;
                 link.textContent=r?"Face "+r.face+" · "+(Math.floor(r.low*1e8)/1e8).toFixed(8)+" to "+
                   (Math.ceil(r.high*1e8)/1e8).toFixed(8):"Choose a result";
               };
               pick.oninput=update;update();
               link.type="button";link.onclick=()=>jump(rows[pick.valueAsNumber-1].face);
               section.append(label+" result ",pick," of "+rows.length+" ",link);
             }
             out.append(section);
           }
           trace.scan=done={...data,edgeIndex:index};
           worker.terminate();active=null;refresh();
         }catch{fail()}
       };
       worker.postMessage({records,dims,locations:components.locations[index],selected,params,pitches,bounds});
     }catch{fail()}
   };
 }
 return {stop,bind};
}
