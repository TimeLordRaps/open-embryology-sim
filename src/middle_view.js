"use strict";
(()=>{
 const el=k=>document.getElementById("middle"+k);
 const input=el("File"),status=el("Status"),ready=el("Ready"),label=el("Label");
 // The specimen catalogue, the workbook comparison and the published section counts and depths
 // (de Bakker thesis, Table S1) are not redistributed (licence not cleared): data/derived/.
 if(!derivedReady(el("Study"),{"table_s1.js":typeof tableS1==="undefined"?undefined:tableS1,"atlas_convention.js":typeof atlasConvention==="undefined"?undefined:atlasConvention,
   "guided_catalog.js":typeof guidedCatalog==="undefined"?undefined:guidedCatalog,"guided_middle.js":typeof guidedMiddle==="undefined"?undefined:guidedMiddle},"Middle-stage sampling study")){
   input.disabled=true;
   return;
 }
 const references=Object.fromEntries(["CS13-836","CS18-6524","CS23-9226"].map(k=>[k,{number:Number(k.split("-")[1]),...tableS1[k]}]));
 // Only called after a complete file fingerprint matched a catalog entry.
 function labelPayload(bytes){
   const marker="\n# Data section follows\n@1\n";
   const header=new TextDecoder("latin1").decode(bytes.subarray(0,262144));
   const split=header.indexOf(marker);
   const size=header.slice(0,split).match(/Lattice \{ byte Labels \} @1\(HxByteRLE,(\d+)\)(?:\nLattice \{ byte Probability \} @2\(HxByteRLE,(\d+)\))?\s*$/);
   if(split<0||!size)throw Error("Missing label frame");
   const start=split+marker.length,end=start+Number(size[1]);
   const tail=size[2]?end+4+Number(size[2]):end;
   if(bytes[end-1]!==0||bytes[end]!==10||tail+1!==bytes.length||bytes[tail-1]!==0||bytes[tail]!==10||
      (size[2]&&(bytes[end+1]!==64||bytes[end+2]!==50||bytes[end+3]!==10)))
     throw Error("Incomplete label frame");
   return bytes.subarray(start,end);
 }
 const controls=[label,el("Mode"),el("Phase"),el("Follow")];
 const exact=el("FaceNumber");
 const survey=middleSurveyView(el),tail=middleTailView(el),extension=extensionView(el),scan=envelopeView(el);
 let worker=null,generation=0;
 function reset(){
   generation++;
   survey.stop();tail.stop();extension.stop();scan.stop();
   worker?.terminate();worker=null;
   el("Face").onchange=el("Face").oninput=null;
   exact.disabled=true;
   exact.onchange=null;
   exact.value=1;
   el("Face").disabled=true;
   el("FaceReadout").textContent="";
   el("Interface").replaceChildren();
   el("Interface").oninput=null;
   el("Transfer").replaceChildren();
   el("Pool").oninput=el("Speed").oninput=el("Seconds").oninput=null;
   el("Pool").checked=false;
   ready.hidden=true;
   el("Contacts")?.remove();
   label.replaceChildren();
   for(const c of controls)c.oninput=null;
   for(const id of ["StackJump","StackEnabled"])el(id).onchange=null;
   el("StackTilt").oninput=el("Save").onclick=el("StackPage").onclick=null;
   el("StackJump").replaceChildren();
   el("StackCanvas").width=900;
   el("Readout").textContent=el("StackStatus").textContent=status.textContent="";
 }
 function scaleCases(data,g,reference){
   const header=new TextDecoder().decode(data.slice(0,262144)).split("# Data section follows")[0];
   const box=header.match(/BoundingBox ([\d. ]+)/)[1].trim().split(/\s+/).map(Number);
   const spans=g.dims.map((_,i)=>box[2*i+1]-box[2*i]);
   if(box.length!==6||!spans.every(x=>Number.isFinite(x)&&x>0))throw Error("Invalid bounds");
   const centres=spans.map((s,i)=>s/(g.dims[i]-1));
   return {centres,edges:spans.map((s,i)=>s/g.dims[i]),table:[...centres.slice(0,2),reference.depth]};
 }
 function mount({result,bytes,components},pitches,g,reference,catalog,hash){
   const pos=[0,0,0];
   let report;
   const show=mountPlaneStack(id=>el("S"+id.slice(1)),result,g.dims,pos,()=>show(report),
     (records,dims,code,axis,i)=>indexedMask(records[code],dims,axis,i));
   for(const [id,item] of Object.entries(g.entries))
     label.add(new Option(item.name.replaceAll("_"," ")+" / "+id,id));
   const labels=Object.keys(result).map(Number);
   const counts=labels.map(id=>result[id].profile.reduce((a,b)=>a+b,0));
   const edges=[];
   for(const [i,id] of labels.entries()){
     for(let j=i+1;j<labels.length;j++){
       const faces=result[id].faces[labels[j]],reverse=result[labels[j]].faces[id];
       if(!faces&&!reverse)continue;
       if(!faces||!reverse||faces.some((n,k)=>n!==reverse[k]))throw Error("Asymmetric contact");
       edges.push({i,j,faces});
     }
   }
   const chooser=el("Interface");
   const face=el("Face"),readout=el("FaceReadout");
   function resetFace(){
     face.max=chooser.disabled?1:components.locations[Number(chooser.value)].length;
     face.value=1;
     face.disabled=Number(face.max)<=1;
     exact.disabled=face.disabled;
     exact.max=face.max;
     exact.value=face.value;
   }
   let currentLabel=null;
   function setInterfaces(code){
     if(currentLabel===code)return;
     currentLabel=code;
     chooser.replaceChildren();
     const options=middleInterfaces(components,code);
     chooser.disabled=!options.length;
     if(!options.length)chooser.add(new Option("No candidate contact",""));
     for(const {index,neighbour,faces} of options){
       const {i,j}=components.edges[index];
       const name=g.entries[neighbour].name.replaceAll("_"," ");
       chooser.add(new Option(name+" · "+(i+1)+" / "+(j+1)+" · "+faces.toLocaleString("en-US")+
         (faces===1?" face":" faces"),String(index)));
     }
     resetFace();
   }
   const pooledGraph={labels,counts,edges};
   function exchange(){
     exact.value=face.value;
     const pooled=el("Pool").checked;
     const graph=pooled?pooledGraph:components;
     const {labels,counts,edges}=graph;
     const params={a:1,b:0,ka:0,kb:0,speed:+el("Speed").value,seconds:+el("Seconds").value};
     const output=el("Transfer");
     output.replaceChildren();
     const trace=report.tracer={calibration:"UNKNOWN",pooled,scope:pooled?
       "One mixed compartment per label, disconnected fragments combined. Other interfaces sealed.":
       "One mixed compartment per face-connected region. Only candidate interfaces exchange tracer.",
       labels,counts,edges,params,cases:{}};
     const title=document.createElement("p");
     title.textContent=labels.length+" compartments · "+params.speed+" micrometres per second for "+params.seconds+" seconds · "+edges.length+" shared interfaces. "+
       "Fraction of initial tracer outside label "+report.label+" at the indicated time";
     output.append(title);
     for(const [key,name] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"})){
       const line=document.createElement("p");
       try{
         const trial=networkTrial(graph,pitches[key],report.label,params,256);
         const {nodes,initial,residual}=trial.fine;
         const fraction=nodes.reduce((s,n)=>s+(n.label===report.label?0:n.remaining),0)/initial;
         trace.cases[key]={trial,fractionOutside:fraction};
         line.textContent=name+" · "+(fraction*100).toFixed(5)+"% · inventory residual "+
           (residual/initial).toExponential(2)+" of initial · step refinement "+
           (trial.refinement==="UNRESOLVED"?"unresolved":"within tolerance");
       }catch{
         trace.cases[key]={status:"UNKNOWN"};
         line.textContent=name+" · calculation unavailable";
       }
       output.append(line);
     }
     const index=chooser.disabled?null:Number(chooser.value);
     const ordinal=Number(face.value);
     const extract=width=>middleCrop(result,g.dims,components,report.label,width,index,ordinal);
     try{
       const crop=extract(7);
       trace.local=middleGradient(crop,report.label,pitches,params);
     }catch{
       trace.local={status:"UNKNOWN"};
     }
     if(trace.local.status==="SYNTHETIC"){
       try{
         const larger=extract(11);
         trace.local.windows=compareMiddleWindows(trace.local,middleGradient(larger,report.label,pitches,params));
       }catch{
         trace.local.windows=null;
       }
     }
     if(trace.local.status==="SYNTHETIC"){
       try{
         trace.local.adaptive=middleAdaptive(extract,
           g.dims,report.label,pitches,params);
       }catch{
         trace.local.adaptive={status:"UNKNOWN"};
       }
     }
     const active=trace.local.crop;
     readout.textContent=active?"Face "+ordinal+" of "+face.max+" · Column, row, depth "+active.centre.join(", ")+
       " · Neighbour one step lower along "+["column","row","depth"][active.axis]:"No active face";
     drawMiddleGradient(output,trace.local);
     survey.bind(components,index,report.label,pitches,params,g.dims,
       (width,n)=>middleCrop(result,g.dims,components,report.label,width,index,n),trace,
       n=>{face.value=n;exchange()});
     tail.bind(result,components,index,report.label,pitches,params,g.dims,trace,n=>{face.value=n;exchange()});
     extension.bind(result,components,index,report.label,pitches,params,g.dims,trace,n=>{face.value=n;exchange()});
     scan.bind(result,components,index,report.label,pitches,params,g.dims,trace,n=>{face.value=n;exchange()});
   }
   chooser.oninput=()=>{resetFace();exchange()};
   face.oninput=()=>{readout.textContent="Preview face "+face.value+" of "+face.max+" · Release to calculate"};
   exact.onchange=()=>{
     if(!exact.validity.valid){exact.value=face.value;return}
     face.value=exact.valueAsNumber;
     exchange();
   };
   face.onchange=exchange;
   el("Pool").oninput=el("Speed").oninput=el("Seconds").oninput=exchange;
   function update(){
     const code=Number(label.value),item=resolveGuidance(catalog,hash,g.dims,code);
     const plan=guidedSections(result[code].profile,item,el("Mode").value,+el("Phase").value,el("Follow").value);
     report={...plan,label:code,axis:"XYZ"[item.axis],dimensions:g.dims};
     setInterfaces(code);
     exchange();
     const cases={};
     for(const [name,pitchMicrometres] of Object.entries(pitches)){
       const unit=pitchMicrometres.reduce((a,b)=>a*b,1)/1e9;
       cases[name]={pitchMicrometres,fullCubicMillimetres:plan.total*unit,
         estimatedCubicMillimetres:plan.estimate*unit};
     }
     report.scale={calibration:"UNKNOWN",fileUnitAssumption:"micrometre",publishedSections:reference.sections,
       gridPlanes:g.dims[2],alignment:"UNKNOWN",source:"https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=41",cases};
     const candidate=g.entries[code].name;
     const source=atlasConvention.cases[g.specimen][candidate];
     const comparable=source?.code===plan.total&&plan.total>0&&Number.isFinite(source.volume)&&source.volume>0;
     const comparison=report.comparison={
       candidate,status:comparable?"CONDITIONAL":"UNKNOWN",identity:"UNKNOWN",independentCalibration:"UNKNOWN",
       samplingDifferencePercent:100*(plan.estimate-plan.total)/plan.total
     };
     if(comparable){
       Object.assign(comparison,{sheet:"Absolute volumes",cell:source.cell,workbookSHA256:atlasConvention.workbook,
         archiveSHA256:atlasConvention.archive,source:"https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip",
         publishedCubicMillimetres:source.volume/1e9});
       for(const c of Object.values(cases)){
         c.fullDifferencePercent=100*(c.fullCubicMillimetres/comparison.publishedCubicMillimetres-1);
       }
     }
     const boundary=result[code].boundary;
     report.boundary={...boundary,scope:"Full label, distinct cells per adjacent label, shared in-grid faces only"};
     pos[item.axis]=plan.indices[0];
     show(report);
     el("Readout").textContent="Axis "+report.axis+" / offset "+(plan.phaseThousandths/10).toFixed(1)+
       "% / planes "+plan.indices.join(", ")+". "+
       (plan.missedAll?"All sampled planes missed the label. ":plan.firstMiss?"Only the second pass detected the label. ":"")+
       "Weighted estimate "+plan.estimate+" versus "+plan.total+" full-grid cells. "+
       (plan.follow==="miss"?"Follow-up only checks presence. ":"")+
       plan.missedPositions+" of 1,000 offsets miss this candidate.";
     const summary=document.createElement("span");
     summary.style.display="block";summary.textContent="Calibration UNKNOWN. Assuming file units are micrometres. Table S1 lists "+
       reference.sections+" sections versus "+g.dims[2]+" reconstructed planes. Alignment UNKNOWN. "+
       "Full grid / sampled estimate in cubic millimetres";
     for(const [key,title] of Object.entries({centres:"Bounds at centres",edges:"Bounds at edges",table:"Centre spacing with published depth"})){
       const row=document.createElement("span"),c=cases[key];
       row.style.display="block";row.textContent=title+" — "+c.fullCubicMillimetres.toPrecision(5)+" / "+c.estimatedCubicMillimetres.toPrecision(5);
       summary.append(row);
     }
     const detail=document.createElement("span");
     detail.style.display="block";
     detail.textContent="Sampling difference from full grid "+comparison.samplingDifferencePercent.toFixed(3)+"%. "+
       (comparable?"Same atlas, Absolute volumes "+source.cell+" · "+comparison.publishedCubicMillimetres.toPrecision(6)+
         " cubic millimetres. Full grid difference from publication for centres, edges and published depth respectively "+
         Object.values(cases).map(c=>c.fullDifferencePercent.toFixed(3)+"%").join(", ")+
         ". Candidate identity and independent calibration UNKNOWN.":"Published comparison UNKNOWN.");
     const layer=document.createElement("span");
     layer.style.display="block";
     layer.textContent="One layer · "+boundary.exposed.toLocaleString("en-US")+" grid cells touch another label across a face. "+
       boundary.multiple.toLocaleString("en-US")+" touch multiple labels. Grid edges alone do not count.";
     const layers=result[code].layers;
     report.boundary.cumulativeLayers=layers;
     report.boundary.layerDefinition="Unique cells within one or two face steps of a different label. Directions overlap. Grid steps have no assumed physical length.";
     const steps=document.createElement("span");
     steps.style.display="block";
     const fmt=n=>Math.round(n).toLocaleString("en-US");
     steps.textContent="Within one / two face steps · All directions "+fmt(layers.all[0])+" / "+fmt(layers.all[1])+
       " · Within each image "+fmt(layers.inPlane[0])+" / "+fmt(layers.inPlane[1])+
       " · Along depth "+fmt(layers.throughPlane[0])+" / "+fmt(layers.throughPlane[1])+
       ". Counts overlap. Equal step counts can span different physical distances.";
     el("Readout").append(summary,detail,layer,steps);
     const distance=report.boundary.distance={
       calibration:"UNKNOWN",metric:"Inclusive centre-to-centre distance along shared faces to another label inside the grid",
       cutoffsMicrometres:[9,10,11],cases:{}
     };
     const panel=document.createElement("span");
     panel.style.display="block";
     panel.textContent="Conditional exposure · Grid cells within 9 / 10 / 11 micrometres of a differently labelled centre, following shared faces. Calibration UNKNOWN.";
     for(const [key,title] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"})){
       const pitch=pitches[key];
       const counts=distance.cutoffsMicrometres.map(limit=>middleDistance(result[code],pitch,limit));
       const volumes=counts.map(n=>n===null?null:(plan.total-n)*pitch[0]*pitch[1]*pitch[2]/1e9);
       distance.cases[key]={exposedGridCells:counts,retainedCubicMillimetres:volumes};
       const line=document.createElement("span");
       line.style.display="block";
       line.textContent=title+" · "+counts.map(n=>n===null?"UNKNOWN":fmt(n)).join(" / ");
       panel.append(line);
     }
     el("Readout").append(panel);
     el("Contacts")?.remove();
     const contact=report.boundary.contactArea={
       calibration:"UNKNOWN",scope:"In-grid faces between unequal labels, including label zero. Grid surface only.",
       normalOrder:["columns","rows","depth"],faces:result[code].faces,cases:{}
     };
     const details=document.createElement("details"),heading=document.createElement("summary");
     details.id="middleContacts";
     details.append(heading);
     const description=document.createElement("p");
     description.textContent="Grid faces shared with other labels, including zero. Outer grid edges excluded. Areas in square millimetres for centre bounds / edge bounds / published depth. Calibration UNKNOWN. Each shared face also appears from the other label.";
     details.append(description);
     for(const [key,[x,y,z]] of Object.entries(pitches)){
       const byLabel={};
       for(const [id,[a,b,c]] of Object.entries(contact.faces))
         byLabel[id]=(a*y*z+b*x*z+c*x*y)/1e6;
       contact.cases[key]={byLabelSquareMillimetres:byLabel,totalSquareMillimetres:Object.values(byLabel).reduce((s,v)=>s+v,0)};
     }
     const areaRows=Object.values(contact.cases);
     const format=v=>v.toPrecision(5);
     heading.textContent="Shared grid surface · "+areaRows.map(row=>format(row.totalSquareMillimetres)).join(" / ")+" square millimetres";
     for(const id of Object.keys(contact.faces).sort((a,b)=>areaRows[0].byLabelSquareMillimetres[b]-areaRows[0].byLabelSquareMillimetres[a])){
       const row=document.createElement("p");
       row.dataset.neighbour=id;
       row.textContent="Label "+id+" · "+areaRows.map(c=>format(c.byLabelSquareMillimetres[id])).join(" / ");
       details.append(row);
     }
     el("Readout").after(details);
     // The face-connected regions of this label come from the paired image stack
     // (src/mesentery_components.py); they are atlas results, built into data/derived/.
     if(g.specimen==="CS18-6524"&&comparable&&code===45&&candidate==="Surrounding_mesenchyme_and_mesentery"&&plan.total===source.code){
       const peers=Object.entries(atlasConvention.cases[g.specimen]).filter(([name])=>name!==candidate);
       const ratios=peers.map(([,r])=>r.volume/r.code).sort((a,b)=>a-b);
       if(ratios.length!==9||!ratios.every(x=>Number.isFinite(x)&&x>0))return;
       const implied=source.volume/ratios[4];
       const regions=derived("mesentery_components.js",typeof mesenteryComponents==="undefined"?undefined:mesenteryComponents)?.[g.specimen];
       const note=document.createElement("span");
       note.style.display="block";
       const parts=[];
       if(regions&&Number.isSafeInteger(regions.largest)&&Number.isSafeInteger(regions.components)){
         const largest=regions.largest;
         comparison.connectivity={imageSHA256:"bef8a40eeddfe7fd0cf19a19ff2eb2c30e9c4634d7514e295ee72d24c7d2b1e0",
           connectivity:"shared face",components:regions.components,largest,outsideLargest:plan.total-largest,
           referenceCells:peers.map(([,r])=>r.cell),medianCubicMicrometresPerGridCell:ratios[4],
           impliedGridCells:implied,remainingExcessGridCells:largest-implied,cause:"UNKNOWN"};
         parts.push("Disconnected regions · Only "+(plan.total-largest).toLocaleString("en-US")+
           " grid cells lie outside the largest face-connected region. That region alone exceeds the count implied by the other nine candidates’ median volume per grid cell by about "+
           Math.round(largest-implied).toLocaleString("en-US")+". Cause UNKNOWN.");
       }else derivedNotice(el("Readout"),["mesentery_components.js"],"Disconnected regions of this label");
       const residual=plan.total-boundary.exposed-implied;
       report.boundary.signedResidualGridCells=residual;
       parts.push("Separate test on the full label · Removing every exposed grid cell would leave "+
         Math.round(residual).toLocaleString("en-US")+" grid cells above the implied count.");
       note.textContent=parts.join(" ");
       const remaining=Object.fromEntries(Object.entries(layers).map(([key,counts])=>
         [key,counts.map(n=>plan.total-n-implied)]));
       report.boundary.signedResidualByLayer=remaining;
       const describe=n=>fmt(Math.abs(n))+(n>=0?" above":" below");
       note.textContent+=" Two-layer tests against the same reference · All directions "+describe(remaining.all[1])+
         ", within images "+describe(remaining.inPlane[1])+", along depth "+describe(remaining.throughPlane[1])+
         ". These hypothetical removals do not establish a segmentation error.";
       el("Readout").append(note);
     }
   }
   for(const c of controls)c.oninput=update;
   el("Save").onclick=()=>{
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
     link.download="specimen-"+reference.number+"-sections.json";link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),2000);
   };
   update();
   status.textContent="Matched specimen "+reference.number+". Indexed "+label.length+" candidate labels using "+
     bytes.toLocaleString("en-US")+" bytes of run storage.";
   ready.hidden=false;
 }
 el("Clear").onclick=()=>{input.value="";reset()};
 input.onchange=async()=>{
   reset();
   const ticket=generation,file=input.files[0];
   if(!file)return;
   function fail(){
     if(ticket!==generation)return;
     reset();status.textContent="Unavailable. Expected original Amira labels for specimen 836, 6524 or 9226 with matching fingerprint and complete runs.";
   }
   try{
     if(!file.size||file.size>256*1024*1024)return fail();
     status.textContent="Checking file identity…";
     const data=await file.arrayBuffer();
     const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
     if(ticket!==generation)return;
     const catalog=guidedMiddle.catalog[digest]?guidedMiddle:guidedCatalog;
     const g=catalog.catalog[digest],reference=references[g?.specimen];
     if(!g||!reference)return fail();
     const pitches=scaleCases(data,g,reference);
     const code=[slices,labelPayload,indexSections,middleComponents].map(f=>f.toString()).join("\n")+
       "\nonmessage=({data})=>{const out=indexSections(labelPayload(new Uint8Array(data.raw)),data.dims,data.entries,slices);"+
       "out.components=middleComponents(out.result,data.dims);postMessage(out,Object.values(out.result).flatMap(r=>r.blocks.map(b=>b.buffer)).concat(out.components.locations.map(a=>a.buffer)))}";
     const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
     try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     worker.onerror=fail;
     worker.onmessage=event=>{
       if(ticket!==generation)return;
       worker.terminate();worker=null;
       try{mount(event.data,pitches,g,reference,catalog,digest)}catch{fail()}
     };
     status.textContent="Indexing candidate sections locally…";
     worker.postMessage({raw:data,dims:g.dims,entries:g.entries},[data]);
   }catch{fail()}
 };
})();
