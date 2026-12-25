"use strict";
(()=>{
 const el=id=>document.getElementById(id),canvas=el("scene"),ctx=canvas.getContext("2d");
 // The specimen catalogue and spacing are derived from the de Bakker atlas and are not redistributed
 // (licence not cleared): they load from data/derived/ when built here (build_local_data.py).
 if(!derivedReady(el("files").closest("section"),{"guided_catalog.js":typeof guidedCatalog==="undefined"?undefined:guidedCatalog,"guided_middle.js":typeof guidedMiddle==="undefined"?undefined:guidedMiddle,
   "atlas_spacing.js":typeof atlasSpacing==="undefined"?undefined:atlasSpacing,"atlas_codes.js":typeof atlasCodes==="undefined"?undefined:atlasCodes,"thesis_volumes.js":typeof thesisVolumes==="undefined"?undefined:thesisVolumes,
   "table_s1.js":typeof tableS1==="undefined"?undefined:tableS1},"Atlas viewer catalogue")){
   el("files").disabled=el("clear").disabled=true;
   return;
 }
 const catalog={...guidedCatalog.catalog,...guidedMiddle.catalog};
 const names=["13 · 836","18 · 6524","23 · 9226"],colors=["#65e9d5","#ffbe72","#baacff"];
 const hashes=Object.keys(catalog).sort((a,b)=>catalog[a].specimen.localeCompare(catalog[b].specimen));
 const pretty=s=>s.replaceAll("_"," ");
 function filterFullGrid(){
   const target=el("target").value,all=el("allGridTissues").checked;
   for(const row of el("fullGridScores").tBodies[0].rows){
     row.hidden=!all&&row.dataset.tissue!==target;
   }
   el("fullGridScores").caption.textContent="Recorded full-grid errors for "+
     (all?"all ten tissues":pretty(target))+" across four spacing choices";
 }
 el("allGridTissues").onchange=filterFullGrid;
 const spans=[];
 let graphs,partitions,interfaces,faces,pairs,extras,labels,worker,revision=0,geometry;
 let report=null,reportVersion=0;
 function releaseReport(){
   reportVersion++;report=null;
   el("predictions").replaceChildren();el("shareHeading").textContent="";
   el("predictionControls").hidden=true;el("shareStatus").textContent="";
   el("shareFile").value="";
 }
 function updatePredictions(){
   el("predictions").replaceChildren();el("shareHeading").textContent="";
   if(!report||!geometry)return;
   for(const [i,hash] of hashes.entries()){
     const card=document.createElement("div");card.className="specimenCard";
     card.style.borderColor=colors[i];
     const result=specimenPrediction(report,catalog[hash],el("target").value,el("predictionModel").value,
        Number(el("ahead").value),el("trainingPairs").checked);
     if(result)el("shareHeading").textContent=result.heading.replace(" incl "," including ").replace(" excl "," excluding ");
     showSpecimenPrediction(card,result);
     el("predictions").append(card);
   }
 }
 el("unlink").onclick=releaseReport;
 el("shareFile").onchange=async()=>{
   const file=el("shareFile").files[0];
   releaseReport();
   const ticket=reportVersion;
   try{
     const data=await readStageReport(file);
     if(ticket!==reportVersion)return;
     report=data;updatePredictions();
     el("predictionControls").hidden=false;el("shareStatus").textContent="Report matched.";
   }catch{
     if(ticket!==reportVersion)return;
     releaseReport();el("shareStatus").textContent="Report unavailable or unrecognized.";
   }
 };
 for(const id of ["predictionModel","ahead","trainingPairs"])el(id).onchange=updatePredictions;
 function reset(){
   contactLens.clear();
   el("gapStudy").replaceChildren();el("contactStudy").replaceChildren();el("contactPlanes").replaceChildren();
   el("radial").replaceChildren();el("directional").replaceChildren();
   releaseReport();
   revision++;clearStudy();el("tracer").value="off";el("exchangeResults").replaceChildren();graphs=partitions=interfaces=faces=pairs=extras=null;el("faceNote").hidden=true;el("materials").replaceChildren();el("materialNote").hidden=true;el("context").replaceChildren();el("contextNote").hidden=true;el("shiftKey").hidden=true;
   worker?.terminate();worker=null;
   preferredUp="auto";clearAxis();el("showAxis").checked=false;el("showSlab").checked=false;
   el("slabPosition").value="0";el("slabWidth").value="0.2";
   labels=geometry=null;spans.length=0;el("scaleNote").textContent="";
   el("target").replaceChildren();el("stats").replaceChildren();
   el("view").hidden=true;el("notes").textContent="";
   ctx.clearRect(0,0,1100,690);
 }
 function fail(text){reset();el("status").textContent=text}
 function clearCuts(){
   el("contextCut").hidden=true;
   el("contextCut").onclick=null;
   el("contextSlices").replaceChildren();
   el("sectionCuts").replaceChildren();
   el("commonCut").onchange=null;
   el("overlapPanel").ontoggle=null;
   el("overlapPanel").hidden=true;
   el("cutOverlap").replaceChildren();
   el("cutLegend").hidden=true;
 }
 function clearAxis(){
   el("axisNote").hidden=true;
   el("axisNote").textContent="";
   el("showAxis").disabled=true;
   el("showSlab").disabled=true;
   el("slabControls").hidden=true;
   el("slabCounts").textContent="";
   el("fullSlabCounts").textContent="";
   el("sectionArea").textContent="";
   clearCuts();
   el("countSlab").onclick=null;
   el("sectionUp").replaceChildren();
   el("upNote").textContent="";
   el("guideCheck").replaceChildren();
   el("axisLandmark").disabled=true;
   el("axisLandmark").replaceChildren();
   el("axisLandmark").onchange=null;
 }
 let preferredUp="auto";
 el("sectionUp").onchange=()=>{preferredUp=el("sectionUp").value;draw()};
 el("showAxis").onchange=el("showSlab").onchange=draw;
 el("slabPosition").oninput=el("slabWidth").oninput=draw;
 function draw(){
   if(!geometry)return;
   const {rows,origin,scale}=geometry;
   const a=+el("orbit").value*Math.PI/180,b=+el("rise").value*Math.PI/180;
   const axis=el("showAxis").checked&&!el("showAxis").disabled?el("directional").querySelector("select")?.value:null;
   const ends=axis?rows.map((r,i)=>transformStage(r.selected?.fit??r.fit,geometry.scaled[i][axis].centre)):null;
   const note=el("axisNote");
   note.hidden=!axis;
   note.textContent=axis?pretty(geometry.target)+" toward "+pretty(axis)+
     ". Arrows join fitted centres in each visible stage. Profiles use the original grid before fitting. A nonlinear fit can change the direction. Rotate to separate overlapping markers.":"";
   let zoom=scale,cx=0,cy=0;
   if(ends)for(const p of ends)zoom=Math.min(zoom,282/Math.max(1e-12,Math.hypot(...p.map((v,k)=>v-origin[k]))));
   const project=p=>{
     const x=p[0]-origin[0],y=p[1]-origin[1],z=p[2]-origin[2];
     return [550+zoom*(-cx+x*Math.cos(a)+z*Math.sin(a)),345+zoom*(-cy+y*Math.cos(b)+(x*Math.sin(a)-z*Math.cos(a))*Math.sin(b))];
   };
   const line=(p,q)=>{ctx.beginPath();ctx.moveTo(...project(p));ctx.lineTo(...project(q));ctx.stroke()};
   const ring=(p,r)=>{ctx.beginPath();ctx.arc(...project(p),r,0,2*Math.PI);ctx.stroke()};
   ctx.clearRect(0,0,1100,690);
   if(el("focus").value==="grid"){
     ctx.strokeStyle="#54778a";ctx.lineWidth=1.5;
     for(const [p,q] of geometry.edges)line(p,q);
   }
   const visible=i=>el("layer").value==="all"||+el("layer").value===i;
   const slab=el("showSlab").checked&&!el("showSlab").disabled;
   el("slabControls").hidden=!slab;
   const position=+el("slabPosition").value,width=+el("slabWidth").value;
   const landmark=el("axisLandmark").value;
   if(slab&&geometry.guideAxis!==landmark){
     geometry.guideAxis=landmark;
     geometry.guides=sectionGuides(geometry.scaled,geometry.target,landmark);
     geometry.consensus=fitSectionGuides(geometry.guides);
     const check=checkSectionGuides(geometry.guides),report=el("guideCheck");
     report.replaceChildren();
     if(!check)report.textContent="Comparison unavailable with too few guides or an ambiguous rotation.";
     else for(const {i,j,single,multi,optional,reversed,unresolved} of check){
       const line=document.createElement("p");
       line.dataset.single=String(single);line.dataset.multi=String(multi);
       line.textContent=names[i].split(" ")[0]+" / "+names[j].split(" ")[0]+" · "+geometry.guides.length+
         " held-out directions · automatic single landmark "+single.toFixed(2)+"° · multiple landmarks "+multi.toFixed(2)+"°";
       line.dataset.parity=optional===null?"unknown":String(optional);
       line.append(" · reflection allowed "+(optional===null?"unknown ("+unresolved+" ambiguous fits)":optional.toFixed(2)+"° · opposite orientations in "+reversed+" of "+geometry.guides.length+" fits"));
       report.append(line);
     }
     const picker=el("sectionUp");
     picker.replaceChildren(new Option("Automatic shared landmark","auto"),
       ...geometry.guides.map(g=>new Option(pretty(g.key),g.key)),new Option("Local grid axes","local"));
     if(geometry.consensus)picker.add(new Option("Multiple landmarks · stage 13 reference","consensus"));
     if(![...picker.options].some(o=>o.value===preferredUp))preferredUp="auto";
     picker.value=preferredUp;
   }
   const guide=slab&&(preferredUp==="auto"?geometry.guides[0]:preferredUp==="consensus"?geometry.consensus:geometry.guides.find(g=>g.key===preferredUp));
   el("upNote").textContent=!slab?"":guide&&guide===geometry.consensus?
     "All "+geometry.guides.length+" projected directions contribute equally. Stage 13 defines the reference. Minimum directional agreement "+guide.strength.toFixed(3)+" on a zero to one scale.":guide?
     "Up points toward projected "+pretty(guide.key)+". Minimum projected fraction across three stages "+guide.score.toFixed(3)+".":
     (preferredUp==="auto"?"No well-separated shared landmark. ":"")+"Local grid axes can differ between specimens.";
   const sectionKey=slab?JSON.stringify([landmark,position,width,el("layer").value,preferredUp]):null;
   if(sectionKey!==geometry.sectionKey){
     geometry.sectionKey=sectionKey;
     const output=el("fullSlabCounts"),areas=el("sectionArea");
     areas.textContent="";
     clearCuts();
     output.textContent="";
     el("countSlab").onclick=slab?()=>{
       try{
         const results=[],cuts=[],cards=[];
         rows.forEach((r,i)=>{
           if(!visible(i))return;
           const name=geometry.target,stage=geometry.scaled[i];
           const orientation=guide&&guide===geometry.consensus?"Multiple landmarks":guide?"↑ "+pretty(guide.key):"Local grid";
           const card=cutCard("Stage "+names[i].split(" ")[0]+" · "+pretty(name)+" · "+orientation,colors[i],geometry.physical);
           const {inside:n,area,section}=measureSection(labels[i][name].runs,catalog[hashes[i]].dims,geometry.extents[i],
             stage[name],stage[landmark].centre,position,width,card.add,guide?guide.frames[i]:null);
           cards.push({card,area,section,index:i,stage:names[i].split(" ")[0]});
           cuts.push("Stage "+names[i].split(" ")[0]+" · "+area.toPrecision(7));
           results.push("Stage "+names[i].split(" ")[0]+" · "+n+" of "+stage[name].count);
         });
         const shared=el("commonCut");
         const commonSpan=sharedCutSpan(cards.map(({card,area})=>card.bounds(area)));
         function displayCuts(){
           const span=shared.checked?commonSpan:0;
           el("cutLegend").hidden=!span;
           const panel=el("overlapPanel"),output=el("cutOverlap");
           output.replaceChildren();
           panel.hidden=!span||!guide||cards.filter(({card,area})=>card.bounds(area)).length<2;
           panel.ontoggle=()=>{
             if(panel.hidden||!panel.open||output.childElementCount)return;
             try{compareCuts(output,cards,span,guide,geometry.guides)}
             catch{output.textContent="Section overlap unavailable."}
           };
           panel.ontoggle();
           el("sectionCuts").replaceChildren(...cards.map(({card,area})=>card.finish(area,span)));
         }
         displayCuts();
         shared.onchange=displayCuts;
         const contextButton=el("contextCut"),contextPanel=el("contextSlices");
         contextPanel.replaceChildren();
         contextButton.hidden=false;
         contextButton.onclick=()=>{
           try{
             const tissueNames=Object.keys(geometry.scaled[0]).sort();
             const planes=cards.map(({index:i,stage,card,area,section})=>{
               const original=geometry.scaled[i],target=geometry.target;
               const tissues=tissueNames.map(key=>{
                 if(key===target)return {key,card,area};
                 const other=cutCard(pretty(key),"white",geometry.physical);
                 const result=measureSection(labels[i][key].runs,catalog[hashes[i]].dims,geometry.extents[i],
                   original[target],original[landmark].centre,position,width,other.add,guide?guide.frames[i]:null,
                   original[key].count);
                 return {key,card:other,area:result.area};
               });
               for(const tissue of tissues){
                 tissue.code=Object.keys(catalog[hashes[i]].entries).find(code=>catalog[hashes[i]].entries[code].name===tissue.key);
                 tissue.runs=labels[i][tissue.key].runs;
               }
               return {stage,tissues,section};
             });
             async function showPlanes(index){
               const controls=document.createElement("div"),view=document.createElement("div");
               contextPanel.replaceChildren(controls,view);
               const choose=(label,value)=>{
                 const button=document.createElement("button");
                 button.type="button";button.textContent=label;
                 button.setAttribute("aria-pressed",String(index===value));
                 button.onclick=()=>showPlanes(value);
                 controls.append(button);
               };
               choose("Ten shared tissues",null);
               for(const {index:i,stage} of cards)choose("All codes · stage "+stage,i);
               if(index===null){
                 renderContextSlices(view,planes,geometry.target,geometry.physical);
                 return;
               }
               try{
                 const i=index,original=geometry.scaled[i],target=geometry.target;
                 const plane=planes[cards.findIndex(c=>c.index===i)];
                 const tissues=plane.tissues.slice();
                 const items=Object.entries(extras[i]);
                 let last=0,step=0;
                 for(const [code,item] of items){
                   if(performance.now()-last>12){
                     view.textContent="Measuring additional codes · "+step+" of "+items.length;
                     await new Promise(resolve=>setTimeout(resolve,16));
                     if(!view.isConnected)return;
                     last=performance.now();
                   }
                   step++;
                   if(!item.runs)throw Error("No run index");
                   const key="Code "+code+" · "+(item.candidate?"candidate "+pretty(item.candidate):"unresolved");
                   const card=cutCard(key,"white",geometry.physical,true);
                   const {area}=measureSection(item.runs,catalog[hashes[i]].dims,geometry.extents[i],
                     original[target],original[landmark].centre,position,width,card.add,guide?guide.frames[i]:null,item.count);
                   tissues.push({key,card,area,code,runs:item.runs,reason:item.reason});
                 }
                 renderContextSlices(view,[{...plane,tissues}],target,geometry.physical,true);
               }catch(error){
                 view.textContent="All-code section unavailable. Shared tissue sections remain available.";
                 view.dataset.failed=error.message;
               }
             }
             showPlanes(null);
             contextButton.hidden=true;
           }catch{contextPanel.textContent="Surrounding sections unavailable."}
         };
         output.textContent=results.join(" / ");
         areas.textContent="Central plane area in "+(geometry.physical?"assumed square millimetres":"relative square units")+" · "+cuts.join(" / ");
       }catch{clearCuts();areas.textContent="";output.textContent="Full-grid measurement unavailable."}
     }:null;
   }
   if(slab&&geometry.slabKey!==landmark){
     geometry.offsets=geometry.scaled.map(stage=>signedOffsets(stage,geometry.target,[landmark])[0]);
     geometry.slabKey=landmark;
   }
   el("slabCounts").textContent=slab?"Position "+position.toFixed(3)+" · thickness "+width.toFixed(2):"";
   const contacts=rows.flatMap((r,i)=>visible(i)&&r.interfaceCount!==null?
     ["Stage "+names[i].split(" ")[0]+" · "+r.interfaceCloud.length+" of "+r.interfaceCount+" faces"+(r.shapeText??"")]:[]);
   el("faceNote").hidden=!contacts.length;
   el("faceNote").textContent="Magenta dots sample shared face centres. White crosses mark transformed area-weighted centres, which can lie off the boundary. Coordinates and root mean square distance from the centre use the original grid before fitting. A single surrounding label takes priority over additional source labels. Counts describe grid contact only. "+contacts.join(" / ");
   if(el("focus").value==="close"){
     zoom=1;
     let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
     function visit(p){
       const [x,y]=project(p);
       left=Math.min(left,x);right=Math.max(right,x);
       top=Math.min(top,y);bottom=Math.max(bottom,y);
     }
     rows.forEach((row,i)=>{
       if(!visible(i))return;
       if(ends)visit(ends[i]);
       if(row.contactCentre)visit(row.contactCentre);if(row.marker)visit(row.marker);row.interfaceCloud.forEach(visit);row.extra.forEach(visit);row.context.forEach(visit);row.cloud.forEach(visit);visit(row.c);row.variants.forEach(v=>visit(v.point));
     });
     cx=(left+right)/2-550;cy=(top+bottom)/2-345;
     zoom=Math.min(1010/Math.max(1e-9,right-left),560/Math.max(1e-9,bottom-top));
   }
   const tracer=el("tracer").value!=="off",report=el("exchangeResults");
   report.replaceChildren();
   if(tracer){
     const time=Number(el("elapsed").value),coupling=Number(el("coupling").value);
     report.textContent="Model time "+time+" · coupling "+coupling;
     function paint(points,c){
       ctx.fillStyle="rgb("+Math.round(35+220*c)+","+Math.round(86+125*c)+","+Math.round(171-109*c)+")";
       for(const p of points){
         const [x,y]=project(p);
         ctx.fillRect(x-1.5,y-1.5,3,3);
       }
     }
     rows.forEach((r,i)=>{
       if(!visible(i))return;
       const line=document.createElement("p");
       report.append(line);
       line.textContent="Stage "+names[i]+" · ";
       if(r.network){
         const {volumes,edges,source,clouds,keys}=r.network;
         const mixing=el("internalMix").value;
         const internal=mixing==="linked"?coupling:Number(mixing);
         const s=r.network.resolved?pieceEvolution(r.network,time,coupling,internal):r.network.base?bandExchange(r.network,time,coupling,mixing==="linked"?coupling:Number(mixing),stageNetwork):
           stageNetwork(volumes,edges,source,time,coupling);
         line.dataset.balance=String(s.residual);
         const filled=Array.isArray(source)?source:[source];
         const transfer=s.mass.reduce((sum,m,j)=>sum+(filled.includes(j)?0:m),0);
         line.dataset.transfer=String(transfer);
         line.append((100*transfer).toFixed(4)+"% outside target · ");
         if(r.network.resolved){
           const rough=pieceSolve(r.network,time,coupling,internal,64);
           const gap=s.concentration.reduce((g,x,j)=>Math.max(g,Math.abs(x-rough.concentration[j])),0);
           line.dataset.gap=String(gap);
           line.dataset.solver=s.mode;
           if(r.network.parents){
             const parent=pieceEvolution(r.network.coarser,time,coupling,internal);
             const diff=spatialDifference(r.network.volumes,r.network.parents,s.concentration,parent.concentration);
             if(r.network.adaptive){
               const mixed=r.network.adaptive;
               const trial=pieceEvolution(mixed,time,coupling,internal);
               const change=spatialDifference(volumes,mixed.projection,s.concentration,trial.concentration);
               line.dataset.adaptiveGap=String(change.weighted);
               line.dataset.adaptiveBalance=String(trial.residual);
               line.dataset.adaptiveCount=String(mixed.codes.length);
               line.append("Selective refinement ("+trial.mode+"), "+mixed.codes.length+" of "+volumes.length+
                 " pieces, weighted difference from full refinement "+change.weighted.toPrecision(3)+
                 ", peak "+change.peak.toPrecision(3)+". ");
             }
             const regions=spatialLabels(r.network,r.network.parents,s.concentration,parent.concentration);
             const panel=document.createElement("details"),header=document.createElement("summary");
             header.textContent="Spatial change by tissue";
             panel.append(header);
             const percent=x=>x===null?"undefined":(100*x).toFixed(2)+"%";
             for(const region of regions){
               const item=document.createElement("p");
               item.dataset.region=String(region.code);
               item.dataset.volume=String(region.volume);
               item.dataset.share=String(region.share);
               const name=pretty(keys[region.index].split(" / block ")[0]);
               item.textContent=name+" | "+percent(region.volume)+" of volume, "+percent(region.share)+
                 " of squared change, local root mean square "+region.magnitude.toPrecision(3)+
                 (region.source?" (source)":". Pieces touching the source account for "+percent(region.contactVolume)+
                   " of this tissue's volume and "+percent(region.contactShare)+" of its squared change.");
               panel.append(item);
             }
             line.append(panel);
             line.dataset.spatialGap=String(diff.weighted);
             line.dataset.spatialMax=String(diff.peak);
             line.dataset.parentSolver=parent.mode;
             line.dataset.shift=String(diff.shift);line.dataset.spread=String(diff.spread);
             line.append("Compared with half as many blocks per axis ("+parent.mode+"), weighted difference "+diff.weighted.toPrecision(3)+", peak "+diff.peak.toPrecision(3)+", parent mean shift "+diff.shift.toPrecision(3)+", within-parent spread "+diff.spread.toPrecision(3)+" / ");
           }
           line.append(r.network.axial?"axial diffusion · ":"fixed exchange · ");
           const solver=s.mode==="series"?"uniformization series":s.mode==="chebyshev"?"Chebyshev series, degree "+s.degree:"128 split steps (series unavailable)";
           line.append(keys.length+" pieces · "+solver+" · maximum difference from 64 split steps "+gap.toPrecision(3)+" · ");
         }
         if(r.network.base){
           line.dataset.limit=String(s.outside);
           line.dataset.gap=String(s.maxGap);
           line.dataset.split=String(s.split);
           line.append("fast-mixing limit "+(100*s.outside).toFixed(4)+"% · maximum gap "+s.maxGap.toPrecision(4)+
             " · "+s.components+" connected band groups · ");
           const pooled=Object.values(labels[i]).flatMap(g=>g.pieces.bands).filter(b=>b.pieces>1);
           line.dataset.pooled=String(pooled.length);
           line.append(pooled.length+" bands pool disconnected pieces · ");
           const b=r.network.base;
           const coarse=stageNetwork(b.volumes,b.edges,b.source,time,coupling);
           line.append("whole-label comparison "+(100*(1-coarse.mass[b.source])).toFixed(4)+"% · ");
         }
         line.append(edges.length+" shared interfaces · relative balance error "+s.residual.toExponential(2));
         const order=keys.map((_,j)=>j).sort((a,b)=>s.concentration[a]-s.concentration[b]);
         for(const j of order)paint(clouds[j],s.concentration[j]);
         const detail=document.createElement("details"),title=document.createElement("summary");
         title.textContent="Concentrations and tracer shares";detail.append(title);
         for(const j of order.reverse()){
           const text=document.createElement("div");
           text.textContent=pretty(keys[j])+" · concentration "+s.concentration[j].toPrecision(5)+
             " · "+(100*s.mass[j]).toPrecision(5)+"% of tracer";
           detail.append(text);
         }
         line.append(detail);return;
       }
       if(!r.exchange){line.append("Choose one neighbour for this stage.");return;}
       const s=stageExchange(r.exchange,time,coupling);
       line.dataset.balance=String(s.residual);
       line.dataset.transfer=String(s.transferred);
       line.append("target concentration "+s.target.toPrecision(5)+" · "+r.exchange.name+" concentration "+
         s.neighbour.toPrecision(5)+" · tracer transferred "+(100*s.transferred).toPrecision(5)+
         "% · relative balance error "+s.residual.toExponential(2));
       paint(r.exchange.shared?r.context:r.extra,s.neighbour);
       paint(r.cloud,s.target);
     });
   }else{
   ctx.fillStyle="#b3bfcb";
   ctx.globalAlpha=el("context").value==="*" ? .18 : .4;
   rows.forEach((r,i)=>{
     if(!visible(i))return;
     for(const point of r.context){
       const [x,y]=project(point);
       ctx.fillRect(x-1,y-1,2,2);
     }
   });
   ctx.globalAlpha=1;
   ctx.fillStyle="#e79aaa";
   ctx.globalAlpha=el("materials").value==="*" ? .32 : .85;
   rows.forEach((r,i)=>{
     if(!visible(i))return;
     ctx.fillStyle=r.marker?colors[i]:"#e79aaa";
     for(const point of r.extra){
       const [x,y]=project(point);
       ctx.fillRect(x-1.5,y-1.5,3,3);
     }
   });
   ctx.globalAlpha=1;
   if(el("colour").value==="pieces"){
     for(const outside of [0,1])rows.forEach((r,i)=>{
       if(!visible(i))return;
       ctx.fillStyle=outside?"#ff8035":colors[i];
       ctx.globalAlpha=outside?1:.25;
       r.cloud.forEach((p,j)=>{
         if(r.pieces.flags[j]!==outside)return;
         const [x,y]=project(p);
         ctx.fillRect(x-2,y-2,4,4);
       });
     });
     ctx.globalAlpha=1;
   }else if(geometry.map){
     const pixels=[];
     rows.forEach((r,i)=>{
       if(visible(i)&&r.local)r.cloud.forEach((p,j)=>pixels.push([r.local.shifts[j],p]));
     });
     // Paint the largest displacement last, independent of specimen order.
     for(const [d,p] of pixels.sort((a,b)=>a[0]-b[0])){
       const [x,y]=project(p),t=geometry.peak?d/geometry.peak:0;
       ctx.fillStyle='rgb('+Math.round(38+217*t)+','+Math.round(109+119*t)+','+Math.round(176-106*t)+')';
       ctx.fillRect(x-2,y-2,4,4);
     }
   }else{
   ctx.globalCompositeOperation="lighter";
   rows.forEach((r,i)=>{
     if(!visible(i))return;
     ctx.fillStyle=colors[i];ctx.globalAlpha=.38;
     for(const p of r.cloud){
       const [x,y]=project(p);
       ctx.fillRect(x-1.4,y-1.4,2.8,2.8);
     }
   });
   ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
   }
   }
   rows.forEach((r,i)=>{
     if(!visible(i))return;
     if(slab){
       const indices=slabIndices(geometry.offsets[i],position,width);
       el("slabCounts").append(" · Stage "+names[i].split(" ")[0]+" · "+indices.length+" of "+r.cloud.length);
       ctx.save();
       ctx.fillStyle="#ffffff";
       for(const j of indices){
         const [x,y]=project(r.cloud[j]);
         ctx.fillRect(x-2,y-2,4,4);
       }
       ctx.restore();
     }
     ctx.fillStyle="#ff52cd";
     for(const p of r.interfaceCloud){
       const [x,y]=project(p);
       ctx.fillRect(x-2,y-2,4,4);
     }
     ctx.strokeStyle=colors[i];ctx.lineWidth=2;
     if(r.marker){
       const [x,y]=project(r.marker);
       ctx.strokeRect(x-9,y-9,18,18);
     }
     for(const v of r.variants){line(r.c,v.point);ring(v.point,6)}
     if(r.selected){
       ctx.setLineDash([5,4]);ring(r.c,16);ctx.setLineDash([]);
       ctx.lineWidth=3;line(r.c,r.selected.point);
     }
     ctx.lineWidth=5;ring(r.selected?.point??r.c,13);
     if(r.contactCentre){
       const [x,y]=project(r.contactCentre).map(Math.round);
       ctx.fillStyle="#071823";
       ctx.fillRect(x-12,y-4,25,9);ctx.fillRect(x-4,y-12,9,25);
       ctx.fillStyle="#ffffff";
       ctx.fillRect(x-10,y-1,21,3);ctx.fillRect(x-1,y-10,3,21);
     }
     if(ends){
       const from=r.selected?.point??r.c,to=ends[i];
       const [x,y]=project(from),[u,v]=project(to);
       const length=Math.hypot(u-x,v-y);
       ctx.save();
       ctx.strokeStyle=colors[i];ctx.fillStyle=colors[i];ctx.lineWidth=3;
       if(length>26){
         ctx.setLineDash([8,5]);line(from,to);ctx.setLineDash([]);
         ctx.translate(u,v);ctx.rotate(Math.atan2(v-y,u-x));
         ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-17,-8);ctx.lineTo(-17,8);ctx.closePath();
         ctx.strokeStyle="#071823";ctx.stroke();ctx.fill();
       }else{
         ring(to,5);
         note.append(" Stage "+names[i].split(" ")[0]+" centres overlap in this view.");
       }
       ctx.restore();
     }
     ctx.fillStyle=colors[i];ctx.font="bold 24px system-ui";ctx.fillText(names[i],25+365*i,36);
   });
 }
 function clearStudy(){
   el("runStudy").disabled=true;
   el("runStudy").onclick=null;
   el("studyResults").replaceChildren();
 }
 function compare(){
   const previousAxis=el("directional").querySelector("select")?.value;
   clearAxis();
   el("radial").replaceChildren();el("directional").replaceChildren();
   el("predictions").replaceChildren();el("shareHeading").textContent="";
   el("exchangeResults").replaceChildren();clearStudy();el("faceNote").hidden=true;
   if(!labels)return;
   el("pieceNote").hidden=el("colour").value!=="pieces";
   const map=el("colour").value==="shift",key=el("shiftKey");
   key.hidden=true;
   const material=el("materials").value,note=el("materialNote");
   const pair=material.startsWith("pair/")?pairs[Number(material.slice(5))]:null;
   note.hidden=true;
   el("contactPlanes").replaceChildren();
   el("contextNote").hidden=true;
   const target=el("target").value,ref=+el("frame").value;
   const method=el("method").value,match=el("sizeMatch").value==="match";
   el("regionalNote").hidden=method!=="regional";
   const model=el("spacing").value,unit=el("units").value;
   el("units").disabled=model==="cube";
   let rows,alternative,extents,scaled;
   try{
     extents=hashes.map((hash,i)=>{
       const g=catalog[hash];
       return stageExtent(g,spans[i],atlasSpacing.cases[g.specimen],model,unit);
     });
     scaled=labels.map((g,i)=>scaledStage(g,extents[i],target));
   }catch{
     geometry=null;ctx.clearRect(0,0,1100,690);el("stats").replaceChildren();
     el("notes").textContent="";el("scaleNote").textContent="Spacing unavailable. Check the input header and spacing records.";return;
   }
   el("scaleNote").textContent=model==="cube"?"Dimensionless distances. Each file axis spans zero to one.":
      (unit==="length"?"All distances in assumed millimetres. Header lengths are treated as micrometres. File units are unconfirmed.":
      "Dimensionless distances. Each box retains its assumed proportions and is rescaled to unit volume.")+
      (model==="table"?" Depth uses "+["CS13-836","CS18-6524","CS23-9226"].map(k=>tableS1[k].depth).join(", ").replace(/, (?=[^,]*$)/," and ")+
        " assumed micrometres by stage. Stage 18 has "+hashes.map(h=>catalog[h]).find(g=>g.specimen==="CS18-6524").dims[2]+
        " planes versus "+tableS1["CS18-6524"].sections+" listed sections.":"")+
      " Box widths use plane count times spacing.";

   if(match)el("scaleNote").textContent+=" Each moving specimen is uniformly resized to match the reference landmarks. Distances describe the reference frame after resizing. Size differences and growth cannot be read from this overlay.";
   try{rows=viewerComparison(scaled,target,ref,method,match)}
   catch{geometry=null;ctx.clearRect(0,0,1100,690);el("stats").replaceChildren();el("notes").textContent="Alignment unavailable for these landmarks.";return}
   try{alternative=viewerComparison(scaled,target,ref,method==="regional"?"rotation":(method==="pair"||method==="jointProper")?"joint":"pair",match)}
   catch{alternative=null}
   const context=el("context"),choice=context.value;
   context.replaceChildren(new Option("Target alone",""),new Option("All nine other labels","*"),
     ...Object.keys(labels[0]).sort().filter(k=>k!==target).map(k=>new Option(pretty(k),k)));
   if(choice!==target)context.value=choice;
   el("contextNote").hidden=!context.value;
   const omit=el("omit"),previous=omit.value;
   omit.replaceChildren(new Option("Keep all eligible",""),...rows[ref].keys.map(k=>new Option(pretty(k),k)));
   if(rows[ref].keys.includes(previous))omit.value=previous;
   const origin=rows[ref].c,edges=[];
   let radius=.001;
   const include=p=>{radius=Math.max(radius,Math.hypot(...p.map((x,j)=>x-origin[j])))};
   if(el("focus").value==="grid")for(let i=0;i<8;i++){
     const p=[i&1,(i>>1)&1,i>>2].map((v,j)=>v*extents[ref][j]);include(p);
     p.forEach((v,j)=>{if(!v){const q=p.slice();q[j]=extents[ref][j];edges.push([p,q])}});
   }
   el("stats").replaceChildren();
   rows.forEach((r,i)=>{
     const {points,count}=scaled[i][target];
     r.selected=r.variants.find(v=>v.omit===omit.value);
     r.cloud=[];
     for(let j=0;j<points.length;j+=3){
       const cell=points.subarray(j,j+3);
       const p=transformStage(r.selected?.fit??r.fit,cell);
       r.cloud.push(p);
     }
     // Bound all possible orientations by the same target-centred sphere.
     const backdrop=stageContext(labels[i],target,context.value,extents[i],scaled[i][target].centre,
       r.selected?.fit??r.fit,transformStage);
     const resolution=Number(el("resolution").value);
     const graph=graphs[i][resolution];
     r.context=backdrop.cloud;
     const [stage,code]=material.split("/");
     const pairedCode=pair?.[1].get(i);
     if(pairedCode){
       const point=extras[i][pairedCode].centre.map((x,k)=>x*extents[i][k]);
       r.marker=transformStage(r.selected?.fit??r.fit,point);
       include(r.marker);
     }
     const extra=stageContext(extras[i],"",pairedCode?pairedCode:material==="*"?"*":stage===String(i)?code:"",
       extents[i],scaled[i][target].centre,r.selected?.fit??r.fit,transformStage);
     r.extra=extra.cloud;
     const grid=catalog[hashes[i]];
     const codeOf=name=>Object.keys(grid.entries).find(k=>grid.entries[k].name===name);
     const source=codeOf(target);
     r.pieces=graph.pieces[source];
     const neighbour=codeOf(context.value)??pairedCode??(stage===String(i)?code:null);
     const surface=neighbour?interfaces[i][Math.min(source,neighbour)*256+Math.max(source,neighbour)]:null;
     if(neighbour){
       const other=grid.entries[neighbour]?.name;
       r.exchange={counts:[count,other?labels[i][other].count:extras[i][neighbour].count],
         gridCells:grid.dims.reduce((a,b)=>a*b,1),area:surface?faceArea(faces[i][source][neighbour],grid.dims,extents[i]):0,
         boxVolume:extents[i].reduce((a,b)=>a*b,1),shared:Boolean(other),name:other?pretty(other):"code "+neighbour};
     }
     r.interfaceCount=neighbour?surface?.count??0:null;
     r.interfaceCloud=[];
     let extent=Math.max(backdrop.radius,extra.radius);
     if(["network","slabs","resolved"].includes(el("tracer").value)){
       const keys=Object.keys(labels[i]),edges=[],volumes=[],clouds=[];
       const cells=grid.dims.reduce((a,b)=>a*b,1);
       const length=Math.cbrt(extents[i].reduce((a,b)=>a*b,1));
       keys.forEach((name,j)=>{
         volumes.push(labels[i][name].count/cells);
         for(let k=0;k<j;k++){
           const f=faces[i][codeOf(name)][codeOf(keys[k])];
           if(f)edges.push([k,j,faceArea(f,grid.dims,extents[i])/length**2]);
         }
         if(name===target){clouds.push(r.cloud);return;}
         const sample=stageContext(labels[i],target,name,extents[i],scaled[i][target].centre,
           r.selected?.fit??r.fit,transformStage);
         extent=Math.max(extent,sample.radius);
         clouds.push(sample.cloud);
       });
       r.network={keys,edges,volumes,clouds,source:keys.indexOf(target)};
       if(el("tracer").value==="resolved"){
         const base=r.network;
         const make=g=>{
           const net=pieceNetwork(g,grid,extents[i],base,target,faceArea);
           return el("distanceRule").value==="axial"?axialNetwork(net,g.nodes,grid.dims,extents[i]):net;
         };
         r.network=make(graph);
         if(graph.parents){
           r.network.coarser=make(graphs[i][resolution/8]);
           r.network.parents=graph.parents;
           if(el("adaptive").checked)r.network.adaptive=contactNetwork(graph,graphs[i][resolution/8],
             r.network.codes[r.network.source[0]],grid.dims,extents[i],faceArea,el("distanceRule").value==="axial");
         }
       }
       if(el("tracer").value==="slabs")r.network=sectionNetwork(partitions[i],grid,labels[i],extents[i],r.network,target,faceArea);
       r.context=clouds.filter(c=>c!==r.cloud).flat();
     }
     if(surface){
       const shape=interfaceShape(surface,faces[i][source][neighbour],grid.dims,extents[i]);
       r.contactCentre=transformStage(r.selected?.fit??r.fit,shape.centre);
       extent=Math.max(extent,Math.hypot(...shape.centre.map((x,k)=>x-scaled[i][target].centre[k])));
       r.shapeText=" · centre ("+shape.centre.map(x=>x.toPrecision(5)).join(", ")+
         ") · root mean square distance "+shape.radius.toPrecision(5)+
         (model!=="cube"&&unit==="length"?" assumed millimetres":" relative units");
       const p=surface.points;
       for(let j=0;j<p.length;j+=3){
         const cell=extents[i].map((length,k)=>length*p[j+k]);
         extent=Math.max(extent,Math.hypot(...cell.map((x,k)=>x-scaled[i][target].centre[k])));
         r.interfaceCloud.push(transformStage(r.selected?.fit??r.fit,cell));
       }
     }
     for(let j=0;j<points.length;j+=3){
       const c=scaled[i][target].centre;
       extent=Math.max(extent,Math.hypot(points[j]-c[0],points[j+1]-c[1],points[j+2]-c[2]));
     }
     const bound=(p,f)=>{radius=Math.max(radius,extent*(f.factor??1)*(1+(f.field?.bound??0))+Math.hypot(...p.map((x,j)=>x-origin[j])))};
     bound(r.c,r.fit);r.variants.forEach(v=>bound(v.point,v.fit));
     const card=document.createElement("article"),title=document.createElement("strong");
     card.style.borderColor=title.style.color=colors[i];
     title.textContent="Stage "+names[i];card.append(title);
     if(surface?.profile){
       const tissues=[source,neighbour].map(id=>{
         const name=grid.entries[id].name;
         return {code:Number(id),name:pretty(name),runs:labels[i][name].runs};
       });
       el("contactPlanes").append(contactSections(grid.dims,tissues,surface.profile,faces[i][source][neighbour],names[i],surface.bridges,
         ["edges","centres","table"].map(m=>{
           try{return stageExtent(grid,spans[i],atlasSpacing.cases[grid.specimen],m,"length")}
           catch{return null}
         })));
     }
     if(model!=="cube"){
       const size=document.createElement("p");
       size.textContent="Input grid box "+extents[i].map(x=>x.toFixed(3)).join(" × ")+(unit==="length"?" assumed millimetres":" relative units");
       card.append(size);
       const measure=stageVolume(grid,target,count,extents[i],model,unit);
       if(measure){
         const note=document.createElement("p"),b=measure.benchmark;
         note.dataset.originalVolume=String(measure.volume);
         note.textContent=pretty(target)+" label before alignment: "+measure.volume.toPrecision(5)+" assumed cubic millimetres from "+count.toLocaleString("en-US")+" cells.";
         if(b){
           note.dataset.kyotoRatio=String(b.ratio);
           const link=document.createElement("a");
           link.href="https://mhlw-grants.niph.go.jp/system/files/2011/112042/201113009A/201113009A0028.pdf#page=12";
           link.textContent="Kyoto Collection study";
           link.target="_blank";link.rel="noopener noreferrer";
           note.append(" ",link," reported a stage 23 mean of "+b.mean.toFixed(2)+" cubic millimetres (standard deviation "+b.deviation.toFixed(2)+"). This label is "+b.ratio.toFixed(2)+" times that mean. Units, specimen overlap and comparable tissue boundaries remain unconfirmed. No clinical inference.");
         }
         card.append(note);
       }
     }
     const proportions=liverProportion(grid,target,atlasVolumeRowsValue());
     if(proportions){
       const report=document.createElement("details"),heading=document.createElement("summary");
       report.dataset.liverProportion=String(proportions.relative);
       heading.textContent="Liver share of reported volume";
       const source=document.createElement("a");
       source.href="https://mhlw-grants.niph.go.jp/system/files/2011/112042/201113009A/201113009A0028.pdf#page=12";
       source.target="_blank";source.rel="noopener noreferrer";source.textContent="Kyoto study";
       report.append(heading,"Atlas specimen 9226: "+(100*proportions.atlas).toFixed(2)+
         "% of intra-embryonic volume (workbook cells T36 and D36). ",source,
         ": "+(100*proportions.kyoto).toFixed(2)+"% from mean liver volume divided by mean whole-embryo volume. "+
         "The atlas fraction is "+proportions.relative.toFixed(2)+" times that ratio of means. "+
         "Individual Kyoto fractions cannot be recovered from these means. Volume boundaries may differ. "+
         "These published figures stay fixed when grid spacing changes.");
       card.append(report);
     }
     if(match&&i!==ref){
       const factor=document.createElement("p");
       factor.textContent="Applied scale ×"+(r.selected?.fit??r.fit).factor.toFixed(4)+
         (r.selected?" · before omission ×"+r.fit.factor.toFixed(4):"");
       card.append(factor);
     }
     const peak=r.variants[0];
     if(r.selected){
       const selected=document.createElement("p");
       const error=Math.hypot(...r.selected.point.map((x,j)=>x-origin[j]));
       selected.textContent="Selected shift "+r.selected.move.toFixed(4)+" · centre error "+error.toFixed(4)+
         (r.selected.degrees!==undefined?" · rotation change "+r.selected.degrees.toFixed(2)+"°":r.selected.changed?" · axis orientation changed":" · orientation retained");
       card.append(selected);
     }
     card.append(count.toLocaleString("en-US")+" grid cells",document.createElement("br"),
       peak?"Original centre error "+r.error.toFixed(4):"Reference frame");
     if(peak)card.append(document.createElement("br"),"Largest shift "+peak.move.toFixed(4)+" when omitting "+pretty(peak.omit));
     if(peak&&method==="regional"){
       const field=(r.selected?.fit??r.fit).field;
       const detail=document.createElement("p");
       const min=Math.floor(100*(1-field.bound)+1e-10);
       detail.textContent="Local correction gain "+field.gain.toFixed(3)+" · separation retained at least "+min+"% after resizing.";
       card.append(detail);
     }
     if(peak&&(method==="rotation"||method==="regional")){
       const largest=Math.max(...r.variants.map(v=>v.degrees));
       card.append(document.createElement("br"),"Largest rotation change "+largest.toFixed(2)+"° across "+r.variants.length+" refits.");
     }else if(peak){
       const changed=r.variants.filter(v=>v.changed).length;
       card.append(document.createElement("br"),"Axis orientation changed in "+changed+" of "+r.variants.length+" refits.");
       if(peak.changed)card.append(" This includes the largest shift.");
     }
     if(peak){
       const comparison=document.createElement("p"),other=alternative?.[i];
       comparison.textContent=other?
         (method==="regional"?"Continuous rotation":(method==="pair"||method==="jointProper")?"Joint":"Pairwise")+" comparison · centre error "+other.error.toFixed(4)+
         " · largest shift "+other.variants[0].move.toFixed(4):
         "Other fit unavailable for these landmarks.";
       card.append(comparison);
     }
     if(map){
       r.local=stageSensitivity(points,r,transformStage);
       const detail=document.createElement("p");
       detail.textContent=r.local?"Sample shift · 95th percentile "+r.local.p95.toFixed(5)+
         " · maximum "+r.local.peak.toFixed(5)+" when omitting "+pretty(r.local.omit):
         "Fixed reference · no refits or coloured samples";
       card.append(detail);
     }
     const targetCode=source;
     const contacts=Object.entries(faces[i][targetCode]).map(([id,f])=>({
       id,f,area:faceArea(f,grid.dims,extents[i])
     })).sort((a,b)=>b.area-a.area);
     const panel=document.createElement("details"),heading=document.createElement("summary");
     panel.className="interfaces";
     const areaUnits=model!=="cube"&&unit==="length"?" assumed square millimetres":" relative square units";
     const total=contacts.reduce((s,c)=>s+c.area,0);
     heading.textContent="Grid surface · "+total.toPrecision(5)+areaUnits;
     panel.append(heading,"Original grid before alignment or resizing. Face counts follow the three file axes. Shared faces measure segmentation adjacency only. Field edges may truncate the structure.");
     for(const {id,f,area} of contacts){
       const line=document.createElement("p"),shared=grid.entries[id]?.name;
       const candidate=shared??extras[i][id]?.candidate;
       const label=id==="256"?"Field edge":id==="0"?"Stored zero":(candidate?pretty(candidate)+" · ":"")+"code "+id;
       line.textContent=label+" · "+f.join(" / ")+" faces · "+area.toPrecision(5)+areaUnits;
       line.dataset.faces=f.join(",");
       if(id!=="0"&&id!=="256"){
         const show=document.createElement("button");
         show.type="button";show.textContent="Show neighbour";
         show.onclick=()=>{
           el("layer").value=String(i);
           el("context").value=shared??"";
           el("materials").value=shared?"":i+"/"+id;
           compare();canvas.scrollIntoView({block:"center"});
         };
         line.append(document.createElement("br"),show);
       }
       panel.append(line);
     }
     card.append(panel);
     const pieces=document.createElement("details"),summary=document.createElement("summary");
     const outside=r.pieces.bands.reduce((s,b)=>s+b.cells-b.largest,0);
     summary.textContent="Outside largest pieces · "+outside.toLocaleString("en-US")+" grid cells";
     pieces.append(summary);
     r.pieces.bands.forEach((b,j)=>{
       if(graph.blocks&&!b.cells)return;
       pieces.append(document.createElement("br"),(graph.blocks?"Block ":"Band ")+(j+1)+" · "+b.pieces+" pieces · largest "+b.largest+" of "+b.cells+" cells");
     });
     card.append(pieces);
     el("stats").append(card);
   });
   el("notes").textContent="Current landmarks include "+rows[0].keys.filter(k=>k!==omit.value).map(pretty).join(", ")+".";
   const peak=Math.max(...rows.map(r=>r.local?.peak??0));
   if(map){
     key.textContent="Blue 0 → yellow "+peak.toFixed(5)+(model!=="cube"&&unit==="length"?" assumed millimetres":" relative units")+
       ". Each dot shows its largest three-dimensional displacement from the full fit across single omissions. Both moving stages share the scale. Larger shifts cover smaller ones. Selected omissions move the dots but keep their values. The fixed target shows its ring only. This measures alignment sensitivity, not tissue motion.";
     key.hidden=false;
   }
   if(material){
     note.hidden=false;
     note.textContent=el("materials").selectedOptions[0].textContent+". Rose dots show additional nonzero grid codes outside the ten shared labels. Up to 768 samples per code. Candidate names use unique colour matches between the source header and its paired image palette. Codes are specimen-specific. Anatomical identity and correspondence remain unverified. Dot density cannot establish volume. The stage filter applies. These points never enter the fit.";
   }
   if(pair){
     const units=model!=="cube"&&unit==="length"?" assumed millimetres":" relative units";
     const ranks=stageRanks(pair[1],extras,rows,extents,transformStage,omit.value);
     const gaps=centreGaps(rows).map(({i,j,distance})=>
       names[i].split(" ")[0]+" to "+names[j].split(" ")[0]+" · "+distance.toFixed(5)+units);
     note.textContent=el("materials").selectedOptions[0].textContent+
       ". Stage-coloured squares mark transformed full-grid centres. Centre separation across matched stages, including hidden layers · "+
       gaps.join(" / ")+". These candidates never enter the fit. Exact source names do not establish biological correspondence. Separation includes specimen differences and alignment error.";
     note.append(document.createElement("br"),"Rank compares the matching centre with all additional named centres in the destination. Lower is closer. Each refit omits one eligible landmark.");
     for(const {i,j,n,current,baseline,refits} of ranks){
       const entry=document.createElement("span");
       entry.dataset.current=String(current.first);
       entry.dataset.direction=i+"/"+j;
       entry.style.display="block";
       const wins=refits.filter(t=>t.first).length;
       entry.dataset.full=String(baseline.first);
       entry.dataset.wins=String(wins);
       entry.dataset.total=String(refits.length);
       entry.textContent=names[i].split(" ")[0]+" → "+names[j].split(" ")[0]+
         " · current rank "+current.rank+" of "+n+(current.tied?" (tied)":"")+
         " · closest alternative "+pretty(current.nearest)+
         " · uniquely closest in full fit "+(baseline.first?"yes":"no")+
         " and "+wins+" of "+refits.length+" refits";
       note.append(entry);
     }
   }
   geometry={rows,origin,edges,scale:282/radius,map,peak,scaled,target,extents,physical:model!=="cube"&&unit==="length"};updatePredictions();drawRadii(el("radial"),scaled,target);drawProjections(el("directional"),scaled,target);filterFullGrid();
   const axisSelect=el("directional").querySelector("select");
   if(axisSelect){
     el("showAxis").disabled=el("showSlab").disabled=false;
     if([...axisSelect.options].some(o=>o.value===previousAxis)){
       axisSelect.value=previousAxis;
       axisSelect.onchange();
     }
     const landmark=el("axisLandmark");
     landmark.disabled=false;
     landmark.replaceChildren(...[...axisSelect.options].map(o=>new Option(o.text,o.value)));
     landmark.value=axisSelect.value;
     landmark.onchange=()=>{
       axisSelect.value=landmark.value;
       axisSelect.dispatchEvent(new Event("change"));
     };
     axisSelect.addEventListener("change",()=>{landmark.value=axisSelect.value;draw()});
   }
   draw();
   const button=el("runStudy"),output=el("studyResults");
   button.disabled=false;
   button.onclick=()=>{
     output.replaceChildren();
     const records=new Map();
     for(const option of el("method").options){
       const line=document.createElement("p");
       try{
         const s=registrationStudy(scaled,target,match,pairs,extras,extents,option.value,records);
         line.dataset.score=JSON.stringify(s);
         line.textContent=option.textContent+" · full "+s.full.join(" / ")+" · stable "+s.stable.join(" / ")+
           " · stable in all frames "+s.robust+" of "+s.n;
       }catch{line.textContent=option.textContent+" · unavailable";}
       output.append(line);
     }
     if(!records.has("joint")||!records.has("jointProper"))return;
     const audit=jointMembership(records.get("joint"),records.get("jointProper"));
     const count=f=>audit.filter(f).length;
     const summary=document.createElement("strong");
     summary.id="membership";
     summary.textContent="Stable directions · both "+count(d=>d.left&&d.right)+
       " · unrestricted only "+count(d=>d.left&&!d.right)+" · rotations only "+count(d=>!d.left&&d.right)+
       " · neither "+count(d=>!d.left&&!d.right)+". Nearest status differs in at least one fit for "+count(d=>d.changed)+" directions.";
     const label=document.createElement("label"),pick=document.createElement("select");
     label.textContent="Inspect a direction in all layers. Differences open at the first differing fit.";
     pick.id="inspectDirection";
     for(const d of audit.sort((a,b)=>Number(b.changed)-Number(a.changed))){
       const [k,i,j]=d.id.split("/");
       const status=d.changed?(d.leftFirst?"unrestricted nearest":"rotation-only nearest"):(d.left?"both stable":"neither stable");
       pick.add(new Option(pretty(pairs[k][0])+" · "+names[i].split(" ")[0]+" → "+names[j].split(" ")[0]+" · "+status,d.id));
     }
     label.append(pick);output.append(summary,label);
     for(const method of ["joint","jointProper"]){
       const open=document.createElement("button");
       open.type="button";open.dataset.inspect=method;
       open.textContent=method==="joint"?"View unrestricted joint fit":"View joint rotations only";
       open.onclick=()=>{
         const d=audit.find(t=>t.id===pick.value),[k,i,j]=d.id.split("/");
         el("materials").value="pair/"+k;el("method").value=method;
         el("frame").value=String(d.ref);el("omit").value=d.omit;el("layer").value="all";
         // The study already spans both methods, all references and omissions.
         const retained=Array.from(output.children);
         compare();
         if(!button.disabled)output.replaceChildren(...retained);
         const item=Array.from(el("materialNote").children).find(x=>x.dataset.direction===i+"/"+j);
         if(item){item.style.borderLeft="4px solid #65e9d5";item.style.paddingLeft="10px";item.scrollIntoView({block:"center"});}
       };
       output.append(open);
     }
   };
 }
 function loadFile(files,i,ticket,seen,output){
   if(ticket!==revision)return;
   if(i===3){
     contactLens.mount(output,hashes,catalog);
     graphs=output.map(o=>o.graph);
     partitions=output.map(o=>o.parts);
     interfaces=output.map(o=>o.samples);
     faces=output.map(o=>o.faces);
     contactStudy(el("contactStudy"),hashes.map(hash=>catalog[hash]),faces,(a,b)=>{
       el("target").value=a;el("layer").value="all";el("materials").value="";
       el("tracer").value="off";el("showSlab").checked=false;
       if(!Array.from(el("context").options).some(o=>o.value===b))el("context").add(new Option(pretty(b),b));
       el("context").value=b;compare();canvas.scrollIntoView({block:"center"});
     },spans,output);
     gapViewer(el("gapStudy"),hashes.map(hash=>catalog[hash]),output,spans);
     labels=output.map(o=>o.labels);
     extras=output.map(o=>o.extra);
     const picker=el("materials");
     picker.add(new Option("Off",""));
     picker.add(new Option("All additional nonzero codes","*"));
     extras.forEach((items,j)=>{
       const group=document.createElement("optgroup");
       group.label="Stage "+names[j];
       for(const [code,item] of Object.entries(items))
         group.append(new Option("Stage "+names[j].split(" ")[0]+(item.candidate?" · candidate "+pretty(item.candidate):" · unresolved")+" · code "+code+" · "+item.count.toLocaleString("en-US")+" grid cells",j+"/"+code));
       picker.append(group);
     });
     pairs=stagePairs(extras);
     pairs.forEach(([name,group],index)=>{
       const stages=[...group.keys()].map(i=>names[i].split(" ")[0]).join(" / ");
       picker.add(new Option("Compare "+pretty(name)+" · stages "+stages,"pair/"+index));
     });
     const keys=Object.keys(labels[0]).sort();
     for(const name of keys)el("target").add(new Option(pretty(name),name));
     el("target").value="Stomach";el("view").hidden=false;
     el("status").textContent="Three file fingerprints matched. Ten shared candidates.";compare();return;
   }
   const file=files[i];
   el("status").textContent="Checking and indexing file "+(i+1)+" of 3…";
   const reject=()=>{if(ticket===revision)fail("Comparison unavailable. Choose one original label file for each of the three specimens.")};
   if(!file||file.size>38000000)return reject();
   file.arrayBuffer().then(async raw=>{
     const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw)),x=>x.toString(16).padStart(2,"0")).join("");
     if(ticket!==revision)return;
     if(!catalog[digest]||seen.has(digest))return reject();
     seen.add(digest);
     spans[hashes.indexOf(digest)]=stageSpans(raw);
     const header=raw.slice(0,262144);
     const script=[slices,indexSections,bandPieces,pieceGraph,blockGraph,nestedParents,stageMaterials,stageFaces].map(f=>f.toString()).join("\n")+
       "\nconst readCloud=(indexSections=>("+stageCloud.toString()+"))((...args)=>{const idx=indexSections(...args);runs=idx.result;graph=Object.fromEntries([3,6,12].map(n=>[n,pieceGraph(idx.result,args[1],bandPieces,n)]));for(const side of [3,6,12]){const g=graph[side**3]=blockGraph(idx.result,args[1],side);if(side>3)g.parents=nestedParents(graph[(side/2)**3],g);}return idx});let graph,runs;\nonmessage=e=>{const occupied=[],counter=stageFaces(e.data.g.dims,e.data.g.entries);postMessage({labels:readCloud(e.data.raw,e.data.g),graph,runs,extra:stageMaterials(e.data.raw,e.data.g,slices,occupied,counter.visit,true),faces:counter.result(),samples:counter.samples,replacement:counter.replacement,parts:counter.parts,occupied})}";
     const url=URL.createObjectURL(new Blob([script],{type:"text/javascript"}));
     try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
     worker.onerror=reject;
     worker.onmessage=e=>{
       if(ticket!==revision)return;
       worker.terminate();worker=null;
       try{
         for(const n of [3,6,12,27,216,1728])checkPartition(e.data.graph[n],catalog[digest],e.data.labels,e.data.faces,n);
       }catch{return reject()}
       for(const [code,info] of Object.entries(e.data.graph[3].pieces))
         e.data.labels[catalog[digest].entries[code].name].pieces=info;
       for(const [code,record] of Object.entries(e.data.runs))
         e.data.labels[catalog[digest].entries[code].name].runs=record;
       const candidates=stageNames(header,digest,paletteEvidence,e.data.occupied);
       for(const [code,item] of Object.entries(e.data.extra)){
         item.candidate=candidates.get(Number(code))??null;
         item.reason=item.candidate?"Unique colour match in both directions. Anatomical identity remains unverified.":
           paletteReason(digest,e.data.occupied,Number(code),derived("stage_palette_audit.js",typeof stagePaletteAudit==="undefined"?undefined:stagePaletteAudit));
       }
       output[hashes.indexOf(digest)]=e.data;
       loadFile(files,i+1,ticket,seen,output);
     };
     worker.postMessage({raw,g:catalog[digest]},[raw]);
   }).catch(reject);
 }
 el("files").onchange=()=>{
   reset();
   const files=Array.from(el("files").files);
   if(files.length!==3)return fail("Choose exactly three label files together.");
   loadFile(files,0,revision,new Set(),[]);
 };
 el("clear").onclick=()=>{el("files").value="";fail("Released local study.")};
 for(const id of ["orbit","rise","layer","elapsed","coupling","internalMix"])el(id).oninput=draw;
 for(const id of ["adaptive","distanceRule","resolution","tracer","materials","context","colour","target","frame","focus","method","omit","spacing","units","sizeMatch"])el(id).onchange=compare;
})();

function contactSections(dims,tissues,profile,totals,stage,bridges,models){
 const [w,h,d]=dims,make=tag=>document.createElement(tag);
 const panel=make("details"),title=make("summary"),slider=make("input"),view=make("canvas"),note=make("p");
 panel.className="contactSections";
 const sums=[0,0,0],sizes=[];
 for(let z=0;z<d;z++){
   let n=0;
   for(let k=0;k<3;k++){
     const v=profile[3*z+k];sums[k]+=v;n+=v;
   }
   sizes.push(n);
 }
 if(profile.length!==3*d||sums.some((n,k)=>n!==totals[k])){
   panel.textContent="Section profile unavailable · total mismatch";return panel;
 }
 const peak=sizes.indexOf(Math.max(...sizes));
 title.textContent="Stage "+stage+" · Inspect contact · "+sizes.filter(Boolean).length+" of "+d+" planes";
 slider.type="range";slider.min=1;slider.max=d;slider.value=peak+1;
 slider.setAttribute("aria-label","Contact plane at stage "+stage);
 slider.style.width="100%";
 const readout=make("div"),key=make("div");
 const svg=tag=>document.createElementNS("http://www.w3.org/2000/svg",tag);
 const chart=svg("svg"),cursor=svg("line");
 chart.setAttribute("viewBox","0 0 "+d+" 100");
 chart.setAttribute("preserveAspectRatio","none");
 chart.setAttribute("aria-label","Shared faces by plane, scaled to this specimen’s maximum");
 chart.style.cssText="display:block;width:100%;height:96px;background:#071823;cursor:crosshair";
 for(const cross of [false,true]){
   const path=svg("path");
   path.setAttribute("fill",cross?"#ffb739":"#44caba");
   path.setAttribute("d",sizes.map((n,z)=>{
     const top=100*(1-(cross?profile[3*z+2]:n)/sizes[peak]);
     return "M"+z+" "+top+"H"+(z+1)+"V100H"+z+"Z";
   }).join(""));
   chart.append(path);
 }
 cursor.setAttribute("y2","100");cursor.setAttribute("stroke","white");
 cursor.setAttribute("vector-effect","non-scaling-stroke");chart.append(cursor);
 key.textContent="Faces by plane · teal within, gold to previous · peak "+sizes[peak]+". Select a plane on the chart or slider.";
 const stress=make("div"),pick=make("select"),explain=make("div");
 pick.setAttribute("aria-label","Inspect largest missing section change at stage "+stage);
 pick.style.maxWidth="100%";
 pick.add(new Option("Inspect largest change…",""));
 const modelNames=["Header edges","Header centres","Table depth"];
 const scenarios=models.map((extent,j)=>{
   if(!extent)return null;
   const test=sectionSensitivity(profile,bridges,totals,dims,extent);
   if(test.worst)pick.add(new Option(modelNames[j]+" · plane "+(test.worst.z+1),String(j)));
   return test;
 });
 pick.onchange=()=>{
   if(pick.value==="")return;
   slider.value=scenarios[+pick.value].worst.z+1;
   pick.value="";paint();
 };
 explain.textContent="Missing section test · Change in total pair area if this plane were replaced by a copy of the previous or next plane. Grid spacing stays fixed. The image remains original.";
 const areas=models.map(extent=>extent&&faceArea(totals,dims,extent));
 chart.onclick=e=>{
   const box=chart.getBoundingClientRect();
   slider.value=1+Math.floor(d*(e.clientX-box.left)/box.width);paint();
 };
 const jump=make("button");
 jump.type="button";jump.textContent="Most shared faces";
 const [a,b]=tissues.map(t=>t.code),plane={section:{dims},tissues};
 view.style.display="none";view.width=w;view.height=h;view.style.imageRendering="pixelated";
 function paint(){
   const z=Number(slider.value)-1;
   view.hidden=true;view.style.display="none";
   readout.replaceChildren();delete readout.dataset.fractions;stress.replaceChildren();delete stress.dataset.changes;
   cursor.setAttribute("x1",z+.5);cursor.setAttribute("x2",z+.5);
   try{
     const now=nativePlane(plane,z),before=z?nativePlane(plane,z-1):null;
     const {counts,marks}=contactPlane(now,before,w,a,b);
     if(counts.some((n,k)=>n!==profile[3*z+k]))throw Error("Plane mismatch");
     const ctx=view.getContext("2d"),img=ctx.createImageData(w,h);
     const palette=[[9,24,36,255],[51,187,183,255],[177,137,245,255],[255,255,255,255],[255,183,57,255],[255,99,110,255]];
     for(let j=0;j<now.length;j++)
       img.data.set(palette[marks[j]?2+marks[j]:now[j]===a?1:now[j]===b?2:0],4*j);
     ctx.putImageData(img,0,0);
     note.textContent="Plane "+(z+1)+" of "+d+" · "+counts[0]+" horizontal, "+counts[1]+" vertical, "+counts[2]+" to preceding plane";
     const fractions=models.map((extent,j)=>extent&&faceArea(counts,dims,extent)/areas[j]);
     const neighbours=[z-1,z,z+1].map(j=>sizes[j]??"—");
     readout.dataset.fractions=JSON.stringify(fractions);
     readout.textContent="Previous / selected / next faces · "+neighbours.join(" / ")+
       ". Selected share of total pair area · "+fractions.map((f,k)=>["header edges","header centres","table depth"][k]+" "+(f===null?"unavailable":(100*f).toPrecision(4)+"%")).join(" · ")+".";
     const effects=scenarios.map(test=>test?.changes[z]??null);
     stress.dataset.changes=JSON.stringify(effects);
     if(!z||z===d-1)stress.textContent="Two neighbors required. Select an interior plane.";
     else effects.forEach((pair,j)=>{
       const line=make("div");
       line.textContent=modelNames[j]+" · "+(pair?pair.map(x=>(x>0?"+":"")+(100*x).toPrecision(4)+"%").join(" / "):"unavailable");
       stress.append(line);
     });
     view.setAttribute("aria-label",note.textContent);
     view.hidden=false;view.style.display="block";
   }catch{note.textContent="Contact section unavailable · label recount failed"}
 }
 panel.ontoggle=()=>{if(panel.open)paint()};
 slider.oninput=paint;jump.onclick=()=>{slider.value=peak+1;paint()};
 panel.append(title,key,chart,slider,jump,note,readout,view,"Teal · "+tissues[0].name+" / Violet · "+tissues[1].name+
   ". White marks in-plane contact, gold contact with the preceding plane, coral both. Only the higher-index cell is marked. Other labels hidden. Original grid pixels, no physical scaling.");
 panel.append(explain,stress,pick);
 return panel;
}
