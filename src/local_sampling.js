"use strict";
function labelProfiles(values,dims,label){
 const [x,y,z]=dims;
 if(dims.length!==3||dims.some(n=>!Number.isInteger(n)||n<1)||values.length!==x*y*z)
   throw RangeError("Invalid label dimensions");
 const profiles=dims.map(n=>new Uint32Array(n));
 for(let i=0;i<values.length;i++)if(values[i]===label){
   profiles[0][i%x]++;
   profiles[1][Math.floor(i/x)%y]++;
   profiles[2][Math.floor(i/(x*y))]++;
 }
 return profiles;
}
function sectionPlan(profile,k,start){
 const n=profile.length,total=profile.reduce((s,x)=>s+x,0);
 if(!Number.isInteger(k)||k<1||k>n||!Number.isInteger(start)||start<0||start>=n||!total)
   throw RangeError("Invalid section plan");
 const indices=Array.from({length:k},(_,i)=>(start+Math.floor(i*n/k))%n);
 const cells=indices.reduce((s,i)=>s+profile[i],0),estimate=cells*n/k;
 // All cyclic offsets have the same distribution as the n systematic phases.
 // Each cell contributes over k consecutive phases, starting at i*k modulo n.
 const buckets=new Float64Array(n);
 for(let i=0;i<n;i++)buckets[i*k%n]+=profile[i];
 let sum=0,misses=0,error=0,low=Infinity,high=0;
 for(let i=0;i<k;i++)sum+=buckets[(n-i)%n];
 for(let r=0;r<n;r++){
   if(!sum)misses++;
  else{low=Math.min(low,sum);high=Math.max(high,sum);}
   error+=Math.abs(n*sum-k*total);
   sum+=buckets[(r+1)%n]-buckets[(r+1-k+n)%n];
 }
 return {budget:k,start,indices,cells,total,estimate,positiveEstimates:[low*n/k,high*n/k],signedPercent:100*(estimate/total-1),
   misses,starts:n,meanAbsolutePercent:100*error/(n*k*total)};
}
function sampledOxygen(plan,base,solve){
 const unknown=reason=>({status:"UNKNOWN",reason,humanRequirements:"UNKNOWN"});
 if(!base||base.geometry.selectionLabel!==plan.label)return unknown("Open oxygen balance with matching labels and spacing.");
 if(!plan.cells)return unknown("No sampled plane contains the selection.");
 if(base.refinement!=="WITHIN_TOLERANCE")return unknown("Full-grid numerical refinement unresolved.");
 function run(estimate){
   const geometry={...base.geometry,selectionVolume:base.geometry.selectionVolume*(estimate/plan.total)};
   const t=solve(geometry,base.params);
   if(t.refinement!=="WITHIN_TOLERANCE")throw RangeError("Unresolved refinement");
   return {selectionVolume:geometry.selectionVolume,fine:t.fine,difference:t.difference,
     consumedChange:t.fine.consumed[0]-base.fine.consumed[0]};
 }
 try{
   return {status:"SYNTHETIC",model:"section-volume-only-1",humanRequirements:"UNKNOWN",
     fixed:["contextVolume","sharedArea","params"],amountUnit:base.amountUnit,volumeUnit:base.volumeUnit,
     selected:run(plan.estimate),volumeEndpoints:plan.positiveEstimates.map(run)};
 }catch{return unknown("Sampled numerical checks unresolved.")}
}
if(typeof module!=="undefined")module.exports={sectionPlan,labelProfiles,sampledOxygen};

function mountSectionTrial(panel,values,dims,menu,pos,draw,spacing){
 const find=id=>panel.querySelector("#"+id);
 const axis=find("sampleAxis"),budget=find("sampleBudget"),start=find("sampleStart");
 const chart=find("samplePlot"),output=find("sampleStats");
 let atlasHash=null;
 const follow=find("guideFollow");
 follow.value="none";
 const mode=find("guideMode"),phase=find("guidePhase");
 mode.value="cyclic";
 const showStack=mountPlaneStack(find,values,dims,pos,draw);
 let cached,profiles,report,base=null;
 const enabled=find("contactEnabled"),pairs=find("contactPairs"),contact=find("contactResult");
 let previousKey,observation;
 function compareContact(){
   delete report.contact;
   pairs.disabled=!enabled.checked;
   contact.textContent="";
   if(!enabled.checked)return;
   if(!base||base.geometry.selectionLabel!==report.label){
     report.contact={status:"UNKNOWN",reason:"Open oxygen balance with matching labels and spacing."};
     contact.textContent="UNKNOWN · "+report.contact.reason;
     return;
   }
   const a=Number(axis.value),other=base.geometry.contextLabel;
   const key=[a,report.label,other,report.start,report.budget,pairs.checked].join("/");
   if(previousKey!==key){
     observation=observeContact(values,dims,a,report.indices,report.label,other,pairs.checked);
     previousKey=key;
   }
   const t=report.contact=contactTrial(observation,spacing(),base,oxygenTrial);
   const fmt=x=>x.toPrecision(5);
   contact.textContent=observation.planes.length+" distinct planes · "+observation.pairs+
     " adjacent pairs · shared faces by axis "+observation.faces.join(" / ")+". "+
     (t.status==="UNKNOWN"?"UNKNOWN · "+t.reason:
      "Estimated contact "+fmt(t.geometry.sharedArea)+" versus full "+fmt(base.geometry.sharedArea)+
      " square micrometres. Selection consumed "+fmt(t.fine.consumed[0])+" attomoles. Change from full grid "+
      fmt(t.consumedChange)+" attomoles. Net transfer change "+fmt(t.transferChange)+" attomoles.");
 }
 enabled.onchange=pairs.onchange=()=>{if(report)compareContact()};
 function compare(){
   if(!panel.open||!report||report.method!=="cyclic-sections-v1")return;
   compareContact();
   const result=report.oxygen=sampledOxygen(report,base,oxygenTrial);
   const target=find("sampleOxygen");
   if(result.status==="UNKNOWN"){target.textContent="UNKNOWN · "+result.reason;return}
   const fmt=v=>v.toPrecision(5);
   target.textContent="Selection oxygen consumed in attomoles · full "+fmt(base.fine.consumed[0])+
     " · sampled "+fmt(result.selected.fine.consumed[0])+" · change "+fmt(result.selected.consumedChange)+
     ". At the smallest and largest nonzero volume estimates across starts, consumption is "+
     result.volumeEndpoints.map(x=>fmt(x.fine.consumed[0])).join(" and ")+" attomoles respectively.";
 }
 const pathResult=find("pathResult");
 find("pathRun").onclick=()=>{
   if(!report||!panel.open||report.method!=="cyclic-sections-v1")return;
   invalidatePath();
   const t=report.path=sectionPath(values,dims,pos,report.label,+axis.value,report.indices,spacing(),diffuseField);
   if(t.status==="UNKNOWN"){pathResult.textContent="UNKNOWN · "+t.reason;return}
   bindSectionScene(find,t,values,dims);
   const show=r=>(r.connected?"connected":"disconnected")+" · "+
     (r.refinement==="UNRESOLVED"?"time refinement unresolved":(r.fine.fraction*100).toPrecision(4)+"%");
   const e=t.evidence;
   const range=r=>r.status==="UNKNOWN"?"UNKNOWN ("+r.reason+")":r.status==="ZERO"?"zero":
     (r.lower*100).toPrecision(4)+"% to "+(r.upper*100).toPrecision(4)+"%";
   const peak=e.transport.staticMaximum;
   const peakText=!peak?"":peak.method==="ENUMERATED"?
     "Tested all "+peak.evaluated+" fixed fillings. The relaxed upper estimate was "+(100*e.transport.relaxedUpper).toPrecision(4)+"%. ":
     "Checking diffusion in both directions and applying symmetry and distance limits changed the upper estimate from "+
     (100*e.transport.relaxedUpper).toPrecision(4)+"% to "+(100*peak.upper).toPrecision(4)+"%. "+
     "Filling all hidden cells with the label gives at least "+(100*peak.lower).toPrecision(4)+"% in this numerical model. Other fillings may transfer more or less. ";
   const history=e.adaptive.map(x=>"after plane "+x.plane+" "+range(x.transport));
   const replay=e.oneMore.map(x=>x.plane+" "+x.status).join(", ");
   pathResult.textContent="From end planes alone the clipped path is "+e.endpoints+". "+
     (replay?"Revealing one actual plane at a time gives "+replay+". ":"")+
     (e.adaptive.length?"Cumulative replay from the smaller labeled face: "+e.adaptive.map(x=>x.plane+" "+x.status).join(", ")+". ":"")+
     "Numerical range for the share on the upper plane after one second, starting from end planes alone: "+
     [range(e.transport),...history].join(" · ")+". Hidden neighbors may reflect or pass each jump. This can overestimate the maximum. "+
     peakText+"Planes "+t.lo+" to "+t.hi+". Full grid "+show(t.reference)+
     ". Lower tie "+show(t.lowerTie)+". Upper tie "+show(t.upperTie)+". Signed distance (grid units, zero included) "+show(t.shape)+".";
 };
 function invalidatePath(){
   find("pathScene").hidden=true;
   find("pathStep").oninput=find("pathAngle").oninput=find("pathUnits").onchange=null;
   if(report)delete report.path;
   pathResult.textContent="";
 }
 function update(){
   invalidatePath();
   report=null;
   if(!panel.open)showStack(null);
   if(!panel.open)return;
   const label=Number(menu.value);
   const catalog=atlasHash?derived("guided_catalog.js",typeof guidedCatalog==="undefined"?undefined:guidedCatalog):null;
   const item=catalog?resolveGuidance(catalog,atlasHash,dims,label):null;
   if(!item)mode.value="cyclic";
   const guided=!!item&&mode.value!=="cyclic";
   find("guidePanel").hidden=!item;
   find("guideSettings").hidden=!guided;
   find("cyclicSettings").hidden=find("cyclicExperiments").hidden=guided;
   const a=guided?item.axis:Number(axis.value);
   if(cached!==label){
     profiles=labelProfiles(values,dims,label);
     cached=label;
   }
   const profile=profiles[a],n=profile.length;
   if(!guided){budget.max=n;start.max=n-1}
   const plan=guided?guidedSections(profile,item,mode.value,+phase.value,follow.value):sectionPlan(profile,+budget.value,+start.value);
   if(guided)find("guideInfo").textContent="Specimen "+item.specimen.split("-")[1]+" / "+item.name.replaceAll("_"," ")+
     " candidate / "+item.landmarks+" reference landmarks / axis "+"XYZ"[a]+" / offset "+(+phase.value/10).toFixed(1)+"%. "+
     "Planes "+plan.indices.join(", ")+". Region widths "+plan.widths.join(", ")+" grid steps.";
   if(guided){
     const t=plan.audit;
     const policy=plan.follow==="miss"?"Extra planes check presence only. The first four determine volume.":
       plan.follow==="always"?"Each plane represents half its region width.":"Each plane represents its region width.";
     find("guideAudit").textContent=policy+" Across 1,000 positions, "+t.originalMisses+
       " miss with four planes and "+t.pairedMisses+" miss with both passes. This plan averages "+
       t.meanPlanes.toFixed(2)+" planes. Mean absolute volume error is "+t.originalMeanAbsolutePercent.toFixed(2)+
       "% with four and "+t.pairedMeanAbsolutePercent.toFixed(2)+"% with eight. Mean signed error for either estimate is "+
       t.meanSignedPercent.toFixed(2)+"%.";
   }
   report={method:"cyclic-sections-v1",label,axis:"XYZ"[a],...plan};
   compare();
   showStack(report);
   const ctx=chart.getContext("2d"),w=chart.width,h=chart.height;
   const peak=profile.reduce((x,y)=>Math.max(x,y),0);
   ctx.fillStyle="#071722";ctx.fillRect(0,0,w,h);
   ctx.fillStyle="#417381";
   profile.forEach((v,i)=>ctx.fillRect(w*i/n,h,Math.max(1,w/n),-v*(h-8)/peak));
   for(const i of plan.indices){
     ctx.fillStyle=profile[i]?"#81e4da":"#ffba72";
     ctx.fillRect(w*i/n,h,Math.max(2,w/n),-Math.max(6,profile[i]*(h-8)/peak));
   }
   ctx.fillStyle="white";ctx.fillRect((pos[a]+.5)*w/n-1,0,2,h);
   output.textContent=guided?"Label "+label+" / weighted estimate "+plan.estimate+" versus "+plan.total+
     " full-grid cells ("+plan.signedPercent.toFixed(2)+"%). Sampled counts "+plan.counts.join(", ")+".":"Label "+label+" · "+plan.budget+" of "+n+" planes · start "+plan.start+
     ". Estimated "+plan.estimate.toFixed(1)+" versus "+plan.total+" full-grid cells ("+
     (plan.signedPercent>0?"+":"")+plan.signedPercent.toFixed(2)+"%). Across all starts, "+
     plan.misses+" of "+n+" miss this label. Mean absolute error "+plan.meanAbsolutePercent.toFixed(2)+"%.";
   if(guided){
     const message=plan.missedAll?(plan.budget===4?"All four":"All eight")+" planes missed a label present in the full grid. ":
       plan.firstMiss?"The second pass found the label. "+(plan.follow==="miss"?"The first estimate remains zero. ":""):"";
     output.textContent=message+
       output.textContent+" "+plan.missedPositions+" of 1,000 slider positions miss it entirely.";
   }
   find("sampleNext").textContent="Visit next sampled plane · cursor "+pos[a];
 }
 mode.onchange=()=>{if(mode.value!=="cyclic")find("stackEnabled").checked=true;update()};
 follow.onchange=phase.oninput=update;
 axis.onchange=()=>{start.value=0;update()};
 budget.oninput=start.oninput=panel.ontoggle=update;
 find("sampleNext").onclick=()=>{
   if(!report)return;
   const a="XYZ".indexOf(report.axis);
   const sorted=[...report.indices].sort((x,y)=>x-y);
   pos[a]=sorted.find(i=>i>pos[a])??sorted[0];
   draw();
 };
 return {update,invalidatePath,bindAtlas:hash=>{atlasHash=hash;update()},bindOxygen:value=>{base=value;compare()},read:()=>panel.open?report:null};
}
