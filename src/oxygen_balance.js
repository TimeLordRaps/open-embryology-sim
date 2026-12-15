"use strict";
// Hypothetical closed two-region oxygen inventory. No biological parameters.
const oxygenControls=[
 ["a","Initial concentration in selection",1,10,"micromoles per litre"],
 ["b","Initial concentration in context",3,10,"micromoles per litre"],
 ["ka","Selection consumption coefficient",0.2,1,"per second"],
 ["kb","Context consumption coefficient",0.05,1,"per second"],
 ["speed","Exchange coefficient across shared faces",1,10,"micrometres per second"],
 ["seconds","Elapsed time",5,60,"seconds"]
];
function oxygenBalance(geometry,params,steps=128,trace=null){
 const {selectionVolume,contextVolume,sharedArea}=geometry;
 if(![selectionVolume,contextVolume,sharedArea].every(Number.isFinite)||
    selectionVolume<=0||contextVolume<=0||sharedArea<0||
    !Number.isInteger(steps)||steps<1||steps>65536)throw RangeError("Invalid geometry or step count");
 for(const [key,,,max] of oxygenControls)
   if(!Number.isFinite(params[key])||params[key]<0||params[key]>max)throw RangeError(key);
 const {a,b,ka,kb,speed,seconds}=params;
 // One micromole per litre times one cubic micrometre is 0.001 attomoles.
 const initial=[a*selectionVolume*.001,b*contextVolume*.001];
 const dt=seconds/steps;
 const lossA=-Math.expm1(-ka*dt/2),lossB=-Math.expm1(-kb*dt/2);
 const mix=-Math.expm1(-speed*sharedArea*(1/selectionVolume+1/contextVolume)*dt);
 const shareA=selectionVolume/(selectionVolume+contextVolume);
 const shareB=contextVolume/(selectionVolume+contextVolume);
 let x=initial[0],y=initial[1],usedA=0,usedB=0,net=0;
 function consume(){
   const dx=x*lossA,dy=y*lossB;
   usedA+=dx;usedB+=dy;x-=dx;y-=dy;
 }
 if(trace)trace.push([0,x,y,0,0]);
 for(let k=0;k<steps;k++){
   consume();
   const transfer=mix*(y*shareA-x*shareB);
   x+=transfer;y-=transfer;net+=transfer;
   consume();
   if(trace)trace.push([(k+1)*dt,x,y,usedA,usedB]);
 }
 const residual=x+y+usedA+usedB-initial[0]-initial[1];
 const limit=1e-10*(initial[0]+initial[1]);
 if(![x,y,usedA,usedB,net,residual,limit].every(Number.isFinite)||x<0||y<0||
    Math.max(Math.abs(residual),Math.abs(x+usedA-initial[0]-net),Math.abs(y+usedB-initial[1]+net))>limit)
   throw RangeError("Conservation check failed");
 return {steps,initial,remaining:[x,y],consumed:[usedA,usedB],netIntoSelection:net,residual};
}
function oxygenTrial(geometry,params){
 const trace=[],coarse=oxygenBalance(geometry,params,64),fine=oxygenBalance(geometry,params,128,trace);
 const difference=Math.max(...["remaining","consumed"].flatMap(key=>
   fine[key].map((v,i)=>Math.abs(v-coarse[key][i]))));
 const total=fine.initial[0]+fine.initial[1];
 return {model:"synthetic-closed-oxygen-1",humanRequirements:"UNKNOWN",geometry,params,
   amountUnit:"attomole",volumeUnit:"cubic micrometre",areaUnit:"square micrometre",
   parameterUnits:Object.fromEntries(oxygenControls.map(([key,,,,unit])=>[key,unit])),
   traceColumns:["seconds","remainingSelection","remainingContext","consumedSelection","consumedContext"],trace,coarse,fine,difference,refinement:difference<=total*1e-4?"WITHIN_TOLERANCE":"UNRESOLVED"};
}
if(typeof module!=="undefined")module.exports={oxygenBalance,oxygenTrial,oxygenControls};

function offsetOxygen(base,grid,review){
 if(!grid||!review)return null;
 const g=base.geometry;
 if(review.labels[0]!==g.selectionLabel||review.labels[1]!==g.contextLabel)return null;
 const [x,y,z]=grid.spacing,[a,b,c]=grid.faces;
 if(c!==review.faces||![x,y,z].every(v=>Number.isFinite(v)&&v>0)||
   Math.abs(a*y*z+b*x*z+c*x*y-g.sharedArea)>1e-10*g.sharedArea)throw RangeError("Contact mismatch");
 const scenarios=["left","right","up","down"].map(direction=>{
   const faces=review.upperSampleOffsets[direction];
   if(!Number.isSafeInteger(faces)||faces<0)throw RangeError("Invalid offset");
   const sharedArea=a*y*z+b*x*z+faces*x*y;
   const trial=oxygenTrial({...g,sharedArea},base.params);
   const delta=t=>trial[t].netIntoSelection-base[t].netIntoSelection;
   const change=delta("fine"),stepChange=Math.abs(change-delta("coarse"));
   return {direction,faces,sharedArea,netChange:change,stepChange,
     fine:trial.fine,refinement:trial.refinement,
     resolved:base.refinement==="WITHIN_TOLERANCE"&&trial.refinement==="WITHIN_TOLERANCE"&&
       Math.abs(change)>Math.max(10*stepChange,1e-10*(base.fine.initial[0]+base.fine.initial[1]))};
 });
 return {model:"fixed-volume-contact-offset-1",grid,scenarios,humanRequirements:"UNKNOWN"};
}
function oxygenPanel(root,getReview=()=>null,patch=null,notify=()=>{}){
 root.innerHTML=`<summary>Experimental oxygen balance · synthetic only</summary>
 <p>Choose two nonzero labels in surface mode and enter spacing above. Each label is treated as a sealed, well-mixed region except for exchange across their shared faces. All settings are invented for numerical testing. Human oxygen requirements remain unknown.</p>
 <div></div>
 <figure hidden style="margin:12px 0;background:#102630;padding:12px;border-radius:12px">
 <figcaption>Oxygen remaining · teal selection / amber context · attomoles</figcaption>
 <svg viewBox="0 0 620 158" style="width:100%;display:block" role="img" aria-label="Remaining oxygen by time with separate scales for each region"></svg>
 </figure>
 <output aria-live="polite"></output><p hidden data-offsets></p><section hidden data-patch>
 <label>Local diffusion duration in seconds <select data-duration><option>0.25</option><option selected>1</option><option>4</option></select></label>
 <p></p><p data-reaction></p>
 <label>Fixed reservoir concentration in micromoles per litre
 <select data-local-reservoir><option value="off">Disconnected</option><option>0</option><option>1</option><option selected>3</option></select></label>
 <p data-exchange-result></p><div data-pool-comparison></div></section>`;
 const chart=root.querySelector("figure");
 function plot(trial){
   const svg=chart.querySelector("svg");
   svg.replaceChildren();
   function add(tag,attrs,text){
     const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
     for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
     if(text!==undefined)node.textContent=text;
     svg.append(node);
   }
   for(const [i,color] of ["#81e4da","#ffb351"].entries()){
     const top=6+i*68,peak=Math.max(...trial.trace.map(r=>r[i+1]));
     add("text",{x:0,y:top+14,fill:color},(i?"Context":"Selection"));
     add("text",{x:0,y:top+39,fill:color},"0–"+peak.toPrecision(4));
     add("path",{d:"M135 "+top+"v54h475",stroke:"#587783",fill:"none"});
     const points=trial.trace.map((r,k)=>[135+475*k/trial.fine.steps,top+54-54*r[i+1]/(peak||1)].join(","));
     add("polyline",{points:points.join(" "),stroke:color,fill:"none","stroke-width":2.5});
   }
   add("text",{x:135,y:154,fill:"#c9dfe3"},"0 seconds");
   add("text",{x:610,y:154,fill:"#c9dfe3","text-anchor":"end"},trial.params.seconds+" seconds");
   chart.hidden=!trial.params.seconds;
 }
 const out=root.querySelector("output"),inputs={};
 const offsets=root.querySelector("[data-offsets]"),group=root.querySelector("[data-patch]"),local=group.querySelector("p");
 let geometry=null,report=null,grid=null;
 for(const [key,title,value,max,unit] of oxygenControls){
   const label=document.createElement("label");
   label.innerHTML=title+" · 0–"+max+" "+unit+' <strong></strong><input type="range" min="0" step="0.01">';
   const input=inputs[key]=label.querySelector("input");
   input.max=max;input.value=value;
   root.querySelector("div").append(label);
 }
 function update(){calculate();notify(report)}
 function calculate(){
   group.querySelector("[data-pool-comparison]").replaceChildren();
   group.hidden=true;local.textContent="";group.querySelector("[data-exchange-result]").textContent="";group.querySelector("[data-reaction]").textContent="";
   report=null;chart.hidden=true;offsets.hidden=true;offsets.textContent="";
   const params={};
   for(const [key,input] of Object.entries(inputs)){
     params[key]=input.valueAsNumber;
     input.previousElementSibling.textContent=input.value;
   }
   if(!geometry){out.textContent="UNKNOWN · Choose two nonzero regions excluding declared exterior and enter spacing with its source.";return}
   try{report=oxygenTrial(geometry,params)}
   catch{out.textContent="UNKNOWN · Numerical checks failed.";return}
   plot(report);
   const {fine,difference,refinement}=report;
   const fmt=v=>v.toPrecision(5);
   try{
     const result=offsetOxygen(report,grid,getReview());
     if(result){
       report.depthSensitivity=result;
       offsets.hidden=false;
       offsets.textContent="Synthetic change in net oxygen into selection, in attomoles, for one-cell offsets of the higher slice. Volumes held fixed. "+
         result.scenarios.map(s=>s.direction+" "+fmt(s.netChange)+(s.resolved?"":" (numerically unresolved)")).join(" · ")+
         ". Screening compares 64 and 128 steps. Human requirements remain unknown.";
     }
   }catch{offsets.hidden=false;offsets.textContent="Offset sensitivity UNKNOWN · geometry or calculation check failed."}
   if(report.depthSensitivity&&patch&&getReview()?.face){
     group.hidden=false;
     try{
       const reservoir=group.querySelector("[data-local-reservoir]").value;
       const r=patch(grid.spacing,getReview(),Number(group.querySelector("[data-duration]").value),[params.ka,params.kb],
         reservoir==="off"?null:Number(reservoir));
       report.spatialPatch=r;
       const sink=r.reaction,open=sink.exchange;
       const comparison=group.querySelector("[data-pool-comparison]");
       if(sink.finitePools){
         const title=document.createElement("p");
         title.textContent="Finite supply comparison · each well-mixed pool starts at the selected concentration and occupies one quarter of the context volume. Replacement fluid enters at the starting concentration. Concentrations are in micromoles per litre and transfers in attomoles.";
         comparison.append(title);
         for(const q of sink.finitePools){
           const row=document.createElement("p");
           row.textContent=(q.turnoverPerSecond?"Flow of 0.25 pool volumes per second":"No external flow")+
             " · final pool "+fmt(q.poolConcentration)+" · lower cell "+fmt(q.concentration)+
             " · net to tissue "+fmt(q.netToTissue)+" · net external input "+fmt(q.flowIn-q.flowOut)+
             " · consumed "+fmt(q.consumed)+" · combined balance residual "+fmt(q.combinedResidual)+".";
           comparison.append(row);
         }
         const site=sink.contactPool;
         const summary=document.createElement("p");
         summary.dataset.contactPool="";
         summary.textContent="Connected contact experiment · only the "+site.poolCells+" context cells connected to the inspected face form the sealed pool. "+
           site.contactCells+" selection cells touch it across "+site.sharedFaces+" faces. Each touching cell exchanges once at 0.05 per second. "+
           "Only the selection consumes oxygen. Final concentrations in micromoles per litre: "+site.tissueSide+" selection cell "+
           fmt(site.concentration)+", pool "+fmt(site.poolConcentration)+". Net transfer to tissue "+fmt(site.netToTissue)+
           " attomoles. Connectivity ends at the window boundary. Tissue identity and blood flow remain unknown.";
         comparison.append(summary);
       }else if(open)comparison.textContent="Finite supply UNKNOWN · no context cells in this window.";
       group.querySelector("[data-exchange-result]").textContent=open?
         "Synthetic supply experiment · only context cells exchange with an unlimited reservoir at 0.05 per second. Lower cell: "+
         fmt(open.concentration)+" micromoles per litre (change from closed: "+fmt(open.changeFromClosed)+"). In attomoles, supplied "+
         fmt(open.supplied)+", returned "+fmt(open.returned)+", net "+fmt(open.net)+", consumed "+fmt(open.consumed)+
         ", remaining "+fmt(open.remaining)+". Balance residual "+fmt(open.residual)+". No vascular anatomy is assumed.":
         "Reservoir disconnected. Only the closed experiment is active.";
       group.querySelector("[data-reaction]").textContent="Synthetic diffusion with consumption · unshifted geometry only. Using the two consumption sliders at "+
         sink.ratesPerSecond.join(" and ")+" per second, the lower cell reaches "+fmt(sink.concentration)+
         " micromoles per litre ("+fmt(sink.changeFromDiffusion)+" versus diffusion alone). The window consumed "+
         fmt(sink.consumed)+" of "+fmt(sink.initial)+" attomoles. Probe change after doubling time steps: "+
         fmt(sink.concentrationStepChange)+" micromoles per litre. Human requirements unknown.";
       local.textContent="Separate synthetic diffusion test · 11 × 11 × 10 cells around the inspected face. Only the two labels conduct. Reflecting edges, no consumption. Fixed initial concentrations 1 and 3 micromoles per litre, diffusivity 10 square micrometres per second. Panel sliders do not apply. Lower cell at the selected time: "+
         fmt(r.scenarios[0].concentration)+" micromoles per litre. Changes when sampling the upper half one cell away: "+
         r.scenarios.slice(1).map(s=>s.direction+" "+fmt(s.change)+(Math.abs(s.change)<=10*s.stepChange?" (unresolved)":"")).join(" · ")+
         ". With identical starting concentrations on cells shared by all five configurations and zero elsewhere, the changes are "+
         r.scenarios.slice(1).map(s=>s.direction+" "+fmt(s.control.change)+(Math.abs(s.control.change)<=10*s.control.stepChange?" (unresolved)":"")).join(" · ")+
         ". Maximum probe difference in micromoles per litre across original scenarios when widening from 7 to 11 cells: "+
         fmt(r.windows.smallToCentral.probe)+". From 11 to 15: "+
         (r.windows.centralToLarge?fmt(r.windows.centralToLarge.probe):"UNKNOWN (near edge)")+". Comparing starting fields across the two larger windows and both time steps: "+
         r.directionScreen.map(s=>s.direction+" "+explainDirection(s)).join(" · ")+
         ". Fixed-field margin to the "+r.signalFloor+" micromoles per litre signal floor, using the smaller magnitude across both windows: "+
         r.directionScreen.map(s=>s.direction+" "+(s.floorMargin.fixed===null?"unknown":s.floorMargin.fixed.toExponential(3))).join(" · ")+
         ". Positive clears this check only. Margins use the browser estimate. Window agreement cannot establish physical accuracy.";
     }catch{local.textContent="Spatial sensitivity UNKNOWN · check patch bounds, spacing or numerical limits."}
   }
   out.textContent="Selection / context · attomoles. Initial "+fine.initial.map(fmt).join(" / ")+
     ". Consumed "+fine.consumed.map(fmt).join(" / ")+". Remaining "+fine.remaining.map(fmt).join(" / ")+
     ". Net into selection "+fmt(fine.netIntoSelection)+". Balance residual "+fmt(fine.residual)+
     ". Maximum change from 64 to 128 steps "+fmt(difference)+" · "+refinement+".";
 }
 root.oninput=update;
 root.ontoggle=()=>{if(root.open)update();else notify(null)};
 return {refresh:()=>{if(root.open)update()},bind:(g,meta)=>{geometry=g;grid=meta;report=null;if(root.open)update()},read:()=>root.open?report:null};
}
