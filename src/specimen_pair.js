"use strict";
(()=>{
 const known=new Map([
  ["d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7","Carnegie stage 13 · specimen 836"],
  ["900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e","Carnegie stage 23 · specimen 9226"]
 ]);
 const field=id=>document.getElementById(id);
 const common=field("common"),angle=field("turnPair"),depth=field("depthPair");
 const sensitivity=sensitivityControl(field("pairSensitivity"));
 const mode=field("mappingMode");
 const multi=field("multiFit");
 let coverage,cachedFit,relations=[],savedHighlight=null;
 const neighbors=field("neighbors"),stress=field("stressPairs");
 let allPairs=[],revision=0;
 function showStress(){
   const row=neighbors.value===""?null:relations[+neighbors.value];
   field("stressReadout").textContent=row?.stress?.map((s,i)=>
     (i?"B":"A")+" · "+s.phases+"/8 offsets · "+(s.smoothed?"contact":"no contact")+" after smoothing").join("   /   ")||"";
 }
 stress.onclick=async()=>{
   const token=revision;
   stress.disabled=true;
   try{
     for(const {volume:v} of slots){
       field("stressSummary").textContent="Testing grid "+(v===slots[0].volume?"A":"B")+"…";
       await new Promise(resolve=>setTimeout(resolve,40));
       if(token!==revision)return;
       if(v.spacing)v.offsetShapes??=shapeOffsets(v.raw,v.dims,v.steps);
       v.stress??=boundaryStress(v.raw,v.dims,filtered=>{
         if(v.spacing)v.smoothShapes=gridShapes(filtered,v.dims,v.steps);
       });
     }
     for(const row of allPairs)row.stress=slots.map(({volume:v})=>v.stress(v.ids.get(row.a),v.ids.get(row.b)));
     const stable=relations.filter(r=>r.stress.every((s,i)=>r.counts[i]?s.phases===8&&s.smoothed:s.phases===0&&!s.smoothed));
     const retained=new Set(stable);
     relations.forEach((r,i)=>{
       if(!retained.has(r))neighbors.options[i+1].textContent+=" · sensitive";
     });
     const extra=allPairs.filter(r=>!r.counts.some(Boolean)&&r.stress.some(s=>s.phases||s.smoothed));
     field("stressSummary").textContent=(relations.length?stable.length+" of "+relations.length+
       " original pairs retained their contact pattern in all tests. ":"No original contacts. ")+
       extra.length+" additional pairs appeared only under perturbation.";
     for(const row of extra){
       neighbors.add(new Option(row.a+" / "+row.b+" · perturbation only",relations.length));
       relations.push(row);
     }
     field("pairOptions").hidden=!relations.length;
     updateCandidate();
     field("stressDetails").hidden=false;
     stress.hidden=true;
     showStress();
   }catch{
     if(token===revision)field("stressSummary").textContent="Sensitivity unavailable. Original counts retained.";
   }finally{if(token===revision)stress.disabled=false}
 };
 field("scanPairs").onclick=()=>{
   const names=Array.from(common.options,o=>o.value).slice(1);
   const rows=pairedInterfaces(slots.map(s=>s.volume),names);
   allPairs=rows;stress.hidden=false;
   relations=rows.filter(r=>r.counts.some(Boolean));
   const both=relations.filter(r=>r.counts.every(Boolean)).length;
   const first=relations.filter(r=>!r.counts[1]).length;
   field("pairSummary").textContent=rows.length+(rows.length===1?" pair · ":" pairs · ")+both+" touch in both · "+first+
     " in A only · "+(relations.length-both-first)+" in B only · "+(rows.length-relations.length)+" in neither.";
   neighbors.replaceChildren(new Option("Full volumes",""));
   relations.forEach(({a,b,counts},i)=>neighbors.add(new Option(a+" / "+b+" · A "+counts[0]+" · B "+counts[1],i)));
   field("pairOptions").hidden=!relations.length;
   field("scanPairs").hidden=true;
   updateCandidate();
 };
 function clearPair(restore=false){
   if(restore&&savedHighlight!==null)common.value=savedHighlight;
   savedHighlight=null;field("stressReadout").textContent="";
   neighbors.value="";
   field("showAll").hidden=true;
 }
 neighbors.onchange=()=>{
   if(neighbors.value!==""){
     savedHighlight??=common.value;
     common.value=relations[+neighbors.value].a;
     field("showAll").hidden=false;
   }else clearPair(true);
   showStress();
   paint();
 };
 field("showAll").onclick=()=>{clearPair(true);paint()};
 const anchors=[...document.querySelectorAll("#anchors select")];
 const slots=["A","B"].map(tag=>{
   const panel=document.createElement("section");
   panel.innerHTML=`<label>Specimen ${tag}<input type="file" accept=".am"></label>
   <h2>Awaiting file</h2><canvas width="600" height="400" aria-label="Specimen ${tag}"></canvas>
   <output></output><p></p><details><summary>Input fingerprint</summary><code></code></details>`;
   field("specimens").append(panel);
   const el=name=>panel.querySelector(name);
   const slot={el,revision:0,volume:null};
   el("input").onchange=async e=>{
     const token=++slot.revision,file=e.target.files[0];
     mode.value="numeric";
     slot.volume=null;
     el("h2").textContent="Reading local volume…";
     el("code").textContent=el("p").textContent="";
     refresh();
     try{
       if(!file||file.size>64*1024**2)throw Error();
       const buf=await file.arrayBuffer();
       const digest=await crypto.subtle.digest("SHA-256",buf);
       if(token!==slot.revision)return;
       const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
       const volume=decodeAmira(new Uint8Array(buf));
       const counts=new Uint32Array(256),data=volume.values;
       for(let i=0;i<data.length;i++)counts[data[i]]++;
       const evidence=paletteEvidence(hash,volume);
       const steps=volume.spacing||[1,1,1];
       slot.volume={...volume,palette:evidence?.names,raw:data,counts,steps,centers:centroids(data,volume.dims,steps,counts)};
       el("h2").textContent=known.get(hash)||"Stage unknown";
       el("code").textContent=hash;
       el("p").textContent=volume.dims.join(" × ")+(known.has(hash)?" · Catalog fingerprint match, origin unverified. ":" · Uncatalogued. ")+
         (volume.spacing?"Relative aspect assumes bounding box endpoints are sample centers.":"Equal sample edges assumed.")+
         (volume.ignoredProbability?" Probability channel ignored.":"");
       if(evidence)el("p").textContent+=" "+evidence.names.size+" unique palette matches. Same-source evidence only.";
       slot.description=el("p").textContent;
       mode.value="numeric";
       refresh();
     }catch{
       if(token!==slot.revision)return;
       slot.volume=null;
       el("h2").textContent="Cannot read volume";
       refresh();
     }
   };
   return slot;
 });
 mode.onchange=refresh;
 function refresh(){
   revision++;coverage=null;allPairs=[];stress.hidden=true;stress.disabled=false;
   field("stressSummary").textContent="";
   field("stressDetails").hidden=true;
   relations=[];
   neighbors.replaceChildren();
   clearPair();
   field("scanPairs").hidden=false;
   field("pairOptions").hidden=true;
   field("pairSummary").textContent="";
   multi.checked=false;cachedFit=undefined;drawInfluence(null);
   const conflicts=slots.filter(s=>s.volume?.mapping.conflict);
   field("mappingControl").hidden=!conflicts.length;
   mode.options[2].disabled=conflicts.some(s=>!s.volume.mapping.orderPossible);
   mode.options[3].disabled=!slots.every(s=>s.volume?.palette);
   if(mode.selectedOptions[0].disabled)mode.value="numeric";
   for(const {volume:v,el,description} of slots){
     if(!v)continue;
     const policy=v.mapping.conflict?mode.value:"declared";
     v.policy=policy;
     const names=policy==="numeric"?new Map():v[policy];
     v.ids=new Map();
     const hidden=new Set();
     for(const [id,name] of names)if(id&&v.counts[id]){
       if(name==="Exterior")hidden.add(id);
       else v.ids.set(name,v.ids.has(name)?null:id);
     }
     v.values=v.raw;
     if(hidden.size){
       v.values=v.raw.slice();
       for(let i=0;i<v.values.length;i++)if(hidden.has(v.values[i]))v.values[i]=0;
     }
     el("p").textContent=description+(v.mapping.conflict?
       " Material conflict. Unmapped nonzero values: "+v.mapping.missing.join(", ")+". "+mode.selectedOptions[0].textContent:"");
   }
   common.replaceChildren(new Option("No highlight",""));
   const [a,b]=slots.map(s=>s.volume);
   if(a&&b)for(const name of [...a.ids.keys()].sort()){
     if(a.ids.get(name)&&b.ids.get(name))common.add(new Option(name,name));
   }
   field("relations").hidden=common.options.length<3;
   for(const control of anchors){
     control.replaceChildren(new Option("Choose a label",""));
     for(const option of Array.from(common.options).slice(1))control.add(new Option(option.value,option.value));
   }
   paint();
 }
 multi.onchange=paint;
 field("clearAnchors").onclick=()=>{multi.checked=false;for(const control of anchors)control.value="";paint()};
 for(const control of anchors)control.onchange=paint;
 function drawInfluence(rows){
   const body=field("influenceRows");
   body.replaceChildren();
   for(const r of rows||[]){
     const row=body.insertRow(),head=document.createElement("th"),button=document.createElement("button");
     head.scope="row";
     button.textContent=r.name;
     button.onclick=()=>{clearPair();common.value=r.name;paint()};
     head.append(button);row.append(head);
     for(const key of ["original","originalBaseline","refit","baseline"]){
       const cell=row.insertCell();
       cell.textContent=r[key]?.toFixed(4)??"UNKNOWN";
     }
   }
 }
 const testCoverage=field("testCoverage"),coverageResult=field("coverageResult");
 testCoverage.onclick=()=>{
   coverage=heldOutCoverage(slots.map(s=>s.volume),Array.from(common.options,o=>o.value).slice(1),true);
   updateCandidate();
 };
 function showCoverage(name){
   const r=coverage?.get(name);
   coverageResult.replaceChildren();
   delete coverageResult.dataset.result;
   testCoverage.hidden=!!r;
   testCoverage.disabled=common.options.length<5||slots.some(s=>!s.volume?.spacing);
   if(!r){
     if(testCoverage.disabled&&name)coverageResult.textContent="Needs relative spacing and at least four shared names.";
     return;
   }
   coverageResult.dataset.result=JSON.stringify(r,(key,value)=>key==="destinations"?undefined:value);
   if(r.status!=="MEASURED"){
     coverageResult.textContent="Alignment unknown. Other centers did not determine a unique fit.";
     return;
   }
   coverageResult.textContent="Fitted to "+r.training+" other label centers. Outside cells count as misses. The comparison without rotation retains centering and scaling.";
   const tally=[0,0,0];
   let reversals=0;
   const reverses=(local,hits)=>{
     const all=[local,...local.alternatives];
     return all.some(r=>r.hits>hits)&&all.some(r=>r.hits<hits);
   };
   for(const item of coverage.values())if(item.status==="MEASURED"){
     for(const key of ["forward","reverse"]){
       tally[1+Math.sign(item.local[key].hits-item[key].hits)]++;
       if(reverses(item.local[key],item[key].hits))reversals++;
     }
   }
   const summary=document.createElement("p");
   summary.dataset.localCounts=tally.join(",");
   summary.dataset.reversals=reversals;
   summary.textContent="At one training radius, local correction raised coverage in "+tally[2]+
     ", lowered it in "+tally[0]+" and tied in "+tally[1]+" compared with rotation and uniform scale. "+
     reversals+" directions showed both gains and losses across the three radii.";
   coverageResult.append(" The affine fit also permits unequal scaling and shear. Each direction is fitted separately.");
   coverageResult.append(" The local correction uses nearby training centers. The radius is relative to the root mean square distance of the training centers from their mean.");
   for(const [direction,row,affine,local] of [["A → B",r.forward,r.affine.forward,r.local.forward],["B → A",r.reverse,r.affine.reverse,r.local.reverse]]){
     const line=document.createElement("p");
     line.textContent=direction+" · "+row.hits.toLocaleString()+" of "+row.total.toLocaleString()+
       " mapped cell centers land in the same named label ("+(100*row.hits/row.total).toFixed(2)+"%). "+
       row.outside.toLocaleString()+" outside the grid. Without rotation "+(100*row.unrotated/row.total).toFixed(2)+"%.";
     if(affine.status==="MEASURED"){
       const change=100*(affine.hits-row.hits)/row.total;
       line.append(document.createElement("br"),"Affine · "+affine.hits.toLocaleString()+" hits ("+
         (100*affine.hits/row.total).toFixed(2)+"%). "+affine.outside.toLocaleString()+
         " outside the grid. Change from rotation and uniform scale "+(change>0?"+":"")+change.toFixed(2)+" percentage points.");
     }else line.append(document.createElement("br"),"Affine unavailable · "+affine.reason+".");
     const delta=100*(local.hits-row.hits)/row.total;
     line.append(document.createElement("br"),"Local correction · "+local.hits.toLocaleString()+" hits ("+
       (100*local.hits/row.total).toFixed(2)+"%). "+local.outside.toLocaleString()+
       " outside the grid. Change from rotation and uniform scale "+(delta>0?"+":"")+delta.toFixed(2)+" percentage points.");
     for(const alternate of local.alternatives){
       line.append(document.createElement("br"),"Radius × "+alternate.radius+" · "+alternate.hits.toLocaleString()+
         " hits ("+(100*alternate.hits/row.total).toFixed(2)+"%). "+alternate.outside.toLocaleString()+" outside the grid.");
     }
     if(reverses(local,row.hits))line.append(document.createElement("br"),"Changing radius reverses the direction of the coverage change.");
     for(const [method,record] of [["Rotation",row],["Local correction",local]]){
       const zero=record.destinations[0];
       const other=row.total-record.hits-record.outside-zero;
       const detail=document.createElement("span");
       detail.dataset.misses=[record.outside,zero,other].join(",");
       detail.textContent=method+" misses · "+record.outside.toLocaleString()+" outside, "+
         zero.toLocaleString()+" at label zero, "+other.toLocaleString()+" at other nonzero labels.";
       line.append(document.createElement("br"),detail);
     }
     coverageResult.append(line);
   }
   coverageResult.append(summary);
   const measure=document.createElement("button"),details=document.createElement("div");
   measure.type="button";
   measure.id="measureSeparation";
   measure.textContent="Measure nearest label distances";
   details.setAttribute("aria-live","polite");
   coverageResult.append(measure,details);
   if(Math.max(r.forward.total,r.reverse.total)>100000){
     measure.disabled=true;
     details.textContent="Interactive distance measurement supports up to 100,000 samples per selected label in each grid.";
   }
   measure.onclick=()=>{
     measure.disabled=true;
     const pair=slots.map(s=>s.volume),names=Array.from(common.options,o=>o.value).slice(1);
     const samples=pair.map(v=>collect(v,[name]).get(name));
     details.textContent="Distances to the nearest matching sample center in target cell diagonals, including projections outside the grid. Each fit excludes the selected label.";
     for(const i of [0,1]){
       const stats=separation([pair[i],pair[1-i]],names,name,samples[i],samples[1-i]);
       if(!stats){details.append(" Distance unknown.");continue;}
       stats.forEach(([n,near,median,tail],j)=>{
         const line=document.createElement("p");
         line.dataset.separation=JSON.stringify([n,near,median,tail]);
         line.textContent=(i?"B → A":"A → B")+(j?" local correction":" rotation")+" · "+
           near.toLocaleString()+" of "+n.toLocaleString()+" within one diagonal · median "+
           median.toFixed(2)+" · 95th percentile "+tail.toFixed(2);
         details.append(line);
       });
     }
   };
 }
 function updateCandidate(){
   const name=common.value, panel=field("candidateEvidence");
   const comparison=field("shapeComparison"),ranges=[];
   comparison.textContent="";comparison.hidden=true;
   const sources=field("candidateSources"),contacts=field("candidateContacts");
   sources.replaceChildren();contacts.replaceChildren();
   field("candidateTitle").textContent=field("candidateSummary").textContent="";
   panel.hidden=!name||slots.some(s=>!s.volume?.ids.get(name));
   showCoverage(name);
   if(panel.hidden)return;
   field("candidateTitle").textContent=name+" · anatomical correspondence unknown";
   const policies={declared:"explicit identifier",ordered:"file order",palette:"unique palette match"};
   slots.forEach(({volume:v,el},i)=>{
     const id=v.ids.get(name),line=document.createElement("p");
     line.dataset.label=id;
     line.dataset.policy=v.policy;
     const evidence=v.palette?.get(id);
     line.textContent=(i?"B":"A")+" · "+el("h2").textContent+" · label "+id+" · "+v.counts[id]+
       " cells · "+policies[v.policy]+". "+(evidence===undefined?"No unique palette evidence.":
       evidence===name?"Unique palette supports this name within this source.":"Palette suggests a different name: "+evidence+".");
     if(!v.spacing){
       line.append(document.createElement("br"),"Shape unknown · missing or invalid spacing.");
     }else{
       v.shapes??=candidateShapes(v.raw,v.dims,v.steps,v.counts,v.centers);
       const ratios=v.shapes[id];
       if(ratios){
         line.dataset.ratios=JSON.stringify(ratios);
         const bars=document.createElement("span");
         bars.className="shapeBars";
         for(const [j,title] of ["Longest","Middle","Shortest"].entries()){
           const bar=document.createElement("span"),fill=document.createElement("i");
           fill.style.width=100*ratios[j]+"%";
           fill.setAttribute("aria-hidden","true");
           bar.append(title,fill,ratios[j].toFixed(4));
           bars.append(bar);
         }
         line.append(bars);
         if(v.offsetShapes&&v.smoothShapes){
           const range=shapeRange(ratios,v.offsetShapes.map(rows=>rows[id]),v.smoothShapes[id]);
           ranges[i]=range;
           line.dataset.range=JSON.stringify(range);
           if(range.status==="MEASURED"){
             const [middle,shortest]=range.bounds.map(pair=>pair.map(x=>x.toFixed(4)).join("–"));
             line.append("Tested ranges · middle "+middle+" · shortest "+shortest+".");
           }else line.append("Range unknown · "+range.available+" of 8 offsets measured. Smoothed shape "+
             (range.smoothed?"available.":"unavailable."));
         }
       }else line.append(document.createElement("br"),"Shape unknown.");
     }
     sources.append(line);
   });
   if(ranges.length){
     const [middle,shortest]=shapeOrder(...ranges);
     comparison.hidden=false;
     comparison.textContent="Middle ratio · "+middle+". Shortest ratio · "+shortest+
       ". Ranges include the original, eight offset grids at doubled spacing and one smoothing pass. They describe sensitivity to these tests only.";
   }
   if(!allPairs.length){
     field("candidateSummary").textContent=common.options.length<3?"No other shared names to compare.":
       "Choose Compare shared boundaries to inspect neighboring labels.";
     return;
   }
   const rows=allPairs.filter(r=>r.a===name||r.b===name);
   let both=0,onlyA=0,onlyB=0;
   for(const r of rows){
     const [a,b]=r.counts;
     if(a&&b)both++;else if(a)onlyA++;else if(b)onlyB++;
     if(!a&&!b&&!r.stress?.some(s=>s.phases||s.smoothed))continue;
     const neighbor=r.a===name?r.b:r.a;
     const line=document.createElement("p"),button=document.createElement("button");
     line.dataset.neighbor=neighbor;
     line.dataset.faces=r.counts.join(",");
     button.type="button";button.textContent=neighbor;
     button.onclick=()=>{
       savedHighlight??=common.value;
       neighbors.value=String(relations.indexOf(r));
       field("showAll").hidden=false;
       showStress();
       paint();
     };
     line.append(button,document.createTextNode(" · shared faces in A "+a+" and B "+b));
     if(r.stress){
       const stable=r.stress.every((s,i)=>r.counts[i]?s.phases===8&&s.smoothed:s.phases===0&&!s.smoothed);
       line.append(document.createTextNode(stable?" · unchanged across sampling tests":" · sensitive to sampling"));
     }
     contacts.append(line);
   }
   field("candidateSummary").textContent=rows.length+" other shared names · "+both+
     " touch in both · "+onlyA+" in A only · "+onlyB+" in B only · "+(rows.length-both-onlyA-onlyB)+
     " in neither. Choose a neighbor to inspect the pair.";
 }
 function paint(){
   updateCandidate();
   field("retain").value=depth.value+"%";
   const chosen=anchors.map(c=>c.value);
   const names=Array.from(common.options,o=>o.value).slice(1);
   const volumes=slots.map(s=>s.volume);
   const all=multi.checked;
   field("anchors").hidden=all;
   field("multiHelp").hidden=!all;
   if(all&&cachedFit===undefined){
     cachedFit=multiAlign(volumes,names);
     if(cachedFit)cachedFit.parity=handedness(volumes.map(v=>names.map(n=>v.centers[v.ids.get(n)])));
     drawInfluence(influenceStudy(volumes,names,cachedFit));
   }
   field("influencePanel").hidden=!all||!field("influenceRows").children.length;
   const result=all?cachedFit:alignVolumes(volumes,chosen,names);
   field("residualPanel").querySelector("summary").textContent=all?
     "Withheld centers · separation in training radii":"Unused label centers · separation in origin-to-axis distances";
   let status=chosen.every(Boolean)?"Alignment unavailable. Choose distinct, well-separated, noncollinear centers.":"Independent camera fitting.";
   if(all)status="Fit unavailable. Each training set needs at least three centers with a unique rotation.";
   field("residualPanel").hidden=!result?.residuals.length;
   field("residuals").replaceChildren();
   if(result){
     for(const {name,error,baseline} of [...result.residuals].sort((a,b)=>b.error-a.error)){
       const row=document.createElement("li");
       row.dataset.name=name;
       row.dataset.error=String(error);
       row.textContent=name+" · "+error.toFixed(4);
       if(all){
         row.dataset.baseline=String(baseline);
         row.textContent+=" · without rotation "+baseline.toFixed(4);
       }
       field("residuals").append(row);
     }
     const errors=result.residuals;
     const rms=Math.sqrt(errors.reduce((s,r)=>s+r.error**2,0)/errors.length);
     const focus=errors.find(r=>r.name===common.value);
     status="Experimental alignment · "+chosen.join(" / ")+" · "+
       (errors.length?"Root mean square separation of "+errors.length+(errors.length===1?" unused center is ":" unused centers is ")+rms.toFixed(4)+" origin-to-axis distances.":"No unused centers for comparison.")+
       (focus?" Highlighted center separation "+focus.error.toFixed(4)+".":"")+" Biological correspondence unknown.";
   }
   if(all&&result){
     const errors=result.residuals;
     const score=key=>Math.sqrt(errors.reduce((s,r)=>s+r[key]**2,0)/errors.length).toFixed(4);
     status="Leave-one-out root mean square separation for "+errors.length+" centers · "+
       score("error")+" training radii with rotation · "+score("baseline")+" without rotation. Biological correspondence unknown.";
   }
   if(all&&result){
     const diagnostic=result.parity;
     status+=diagnostic?" With reflection and rotation the held-out error is "+
       diagnostic.scores[1].toFixed(4)+" training radii. Reflection is diagnostic only. Anatomical handedness remains unknown.":
       " Reflection comparison unavailable. At least five centers and unique fits are required.";
   }
   field("alignment").textContent=(mode.value!=="numeric"?mode.selectedOptions[0].textContent+" · ":"")+status;
   for(const [index,{el,volume}] of slots.entries()){
     const ctx=el("canvas").getContext("2d");
     ctx.clearRect(0,0,600,400);
     el("output").value="";
     if(!volume)continue;
     const {dims,values,spacing,ids,counts}=volume;
     const id=ids.get(common.value);
     const pair=neighbors.value===""?null:relations[+neighbors.value];
     const partner=pair?ids.get(common.value===pair.a?pair.b:pair.a):null;
     const kept=Math.ceil(dims[2]*depth.value/100);
     const view=drawAssembly(ctx,values,dims,spacing||[1,1,1],id,angle.value*Math.PI/180,kept,result?.frames[index],partner,sensitivity.value,volume.raw);
     el("output").value=kept+(kept===1?" slice shown":" slices shown")+
       (id?" · Label "+id+" · "+counts[id]+" samples in full grid"+(view.hits.includes(id)?"":" · Hidden or missed at this resolution"):"");
     el("output").value+=view.summary;
     if(partner)el("output").value+=" · Amber label "+partner+(view.hits.includes(partner)?"":" hidden or missed");
   }
 }
 let frame;
 sensitivity.oninput=angle.oninput=depth.oninput=common.onchange=e=>{
   if(e.target===common)clearPair();
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(paint);
 };
 refresh();
})();
