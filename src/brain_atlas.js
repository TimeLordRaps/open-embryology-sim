"use strict";
(()=>{
 const pins={
  30:"b78dc1fb42e742cfd039faa17ae061954c7b77de1708831ccfa9b466f997ea71",
  34:"850cae1aae7a44a425468163baf20649e12cdf2fd97490104f913c46265725c1",
  38:"b8fd420ddaf721e6e1f6428caaafffad1362bb0f7b25b2a10637ccaf7ae81a00"
 };
 const base="https://raw.githubusercontent.com/Thea-Eddie-Amy/CHN-fetal-brain-atlas/6c5d0e34a84dd17addccc18f4533b7bceca6b44d/";
 const get=id=>document.getElementById(id),age=get("atlasAge"),part=get("atlasCode");
 const plane=get("atlasPlane"),angle=get("atlasYaw"),file=get("atlasFile");
 const status=get("atlasStatus"),surface=get("atlasSurface"),slice=get("atlasSlice");
 const colors=[[0,0,0],[101,163,201],[235,161,133],[122,207,189],[172,148,210],[245,198,99],
  [213,105,121],[99,181,221],[214,201,160],[157,208,113]];
 const names=["","Cerebrospinal fluid","Cortical gray matter","White matter","Unresolved","Ventricles","Cerebellum","Deep gray matter","Brainstem","Hippocampi and amygdala"];
 const groups=["","83","5–16 and 20–39","51–82","84 and 85","49 and 50","17 and 18","40–47 and 86–87","19","1–4"];
 // Statistics derived from the CHN fetal brain atlas (its repository has no licence or data-use
 // terms) are not redistributed: they load from data/derived/ when built on this computer
 // (build_local_data.py). Without them the panel shows a notice and stays inactive.
 if(!derivedReady(age.closest("details,section")||age.parentElement,{
   "brain_weeks.js":typeof brainWeeks==="undefined"?undefined:brainWeeks,
   "brain_centres.js":typeof brainCentres==="undefined"?undefined:brainCentres,
   "brain_overlap.js":typeof brainOverlap==="undefined"?undefined:brainOverlap,
   "brain_band_data.js":typeof tissueBands==="undefined"?undefined:tissueBands,
   "brain_bilateral_data.js":typeof bilateralBands==="undefined"?undefined:bilateralBands,
   "brain_contact_data.js":typeof contactHistory==="undefined"?undefined:contactHistory,
   "brain_exchange_data.js":typeof exchangeBands==="undefined"?undefined:exchangeBands,
   "brain_octants_data.js":typeof octantBands==="undefined"?undefined:octantBands,
   "brain_rotation_data.js":typeof rotationAtlas==="undefined"?undefined:rotationAtlas,
   "brain_sectors_data.js":typeof sectorAtlas==="undefined"?undefined:sectorAtlas,
   "brain_shape_data.js":typeof shapeAtlas==="undefined"?undefined:shapeAtlas,
   "brain_ventricles_data.js":typeof ventricleAtlas==="undefined"?undefined:ventricleAtlas,
   "brain_stationary.js":typeof stationaryAtlas==="undefined"?undefined:stationaryAtlas,
   "brain_volume_pair.js":typeof volumePair==="undefined"?undefined:volumePair,
   "chn_ages.js":typeof chnAges==="undefined"?undefined:chnAges,
   "chn_grid.js":typeof chnGrid==="undefined"?undefined:chnGrid},"Fetal brain atlas panel")){
   for(const control of [age,part,plane,angle,file])if(control)control.disabled=true;
   return;
 }
 // The template grid size, built locally (data/derived/chn_grid.js) for the panels that work from
 // the built statistics; every label map loaded later must have this grid in its own header.
 setBrainGrid(chnGrid.dims);
 // The section canvases and sliders are sized to the grid when a label map is read (readMap).
 const gridCanvases=["atlasSlice","bandSlice","missObserved","missForecast","timeSlice","brainDifference","orderSlice"];
 function sizeGrid(G){
   for(const id of gridCanvases){
     const c=get(id);
     if(c&&(c.width!==G.width||c.height!==G.height)){c.width=G.width;c.height=G.height}
   }
   const view=missFrame();
   for(const id of ["laterSurface","predictedSurface"]){
     const c=get(id);
     if(c&&!c.dataset.sized){c.width=view.width;c.height=view.height;c.dataset.sized="1"}
   }
   for(const slider of [plane,get("missSlice")]){
     if(!slider||slider.max===String(G.depth-1))continue;
     const first=!slider.dataset.sized;
     slider.max=String(G.depth-1);slider.dataset.sized="1";
     if(first)slider.value=String(Math.floor((G.depth-1)/2));
   }
 }
 // Cells in the grid: from the label map header once one has been read; before that, the total
 // that every pinned week in brain_weeks.js shares.
 function gridCells(){
   if(brainGridKnown())return brainGrid().size;
   const totals=Object.values(brainWeeks).map(r=>Array.isArray(r?.counts)?r.counts.reduce((s,n)=>s+n,0):NaN);
   return totals.length&&totals.every(t=>t===totals[0])?totals[0]:NaN;
 }
 for(let i=1;i<10;i++)part.add(new Option(i+" · "+names[i],i));
 const weeks=Object.keys(brainWeeks);
 age.replaceChildren();
 for(const week of weeks){
   const entry=brainWeeks[week];
   if(pins[week]&&pins[week]!==entry.pin)throw Error("Atlas fingerprint conflict");
   pins[week]=entry.pin;
   age.add(new Option(week,week));
   const button=document.createElement("button");
   button.type="button";button.append(document.createElement("i"),week);
   button.onclick=()=>{age.value=week;reset();load(null)};
   get("weeklyBars").append(button);
 }
 age.value="30";
 function weekly(){
   const code=+part.value;
   const volumes=weeks.map(w=>{
     const {counts,step}=brainWeeks[w];
     const cells=code?counts[code]:counts.slice(1).reduce((a,b)=>a+b,0);
     return cells*step**3/1000;
   });
   const max=Math.max(...volumes),index=weeks.indexOf(age.value);
   for(const [i,button] of Array.from(get("weeklyBars").children).entries()){
     button.firstChild.style.height=(80*volumes[i]/max)+"px";
     button.setAttribute("aria-pressed",String(i===index));
     button.title="Load week "+weeks[i]+" · "+volumes[i].toFixed(3)+" cubic centimetres";
     button.setAttribute("aria-label",button.title);
   }
   const diff=index?volumes[index]-volumes[index-1]:null;
   get("weeklyReadout").textContent="Stored atlas measurements · "+part.selectedOptions[0].textContent+
     " · Week "+age.value+" · "+volumes[index].toFixed(3)+" cubic centimetres"+
     (diff===null?"":" · Difference from week "+weeks[index-1]+" "+(diff>=0?"+":"")+diff.toFixed(3)+" cubic centimetres");
 }
 function evidence(code){
   const output=get("atlasEvidence");
   output.textContent="UNKNOWN · Companion evidence unavailable";
   const entry=brainOverlap[age.value]??brainWeeks[age.value];
   if(!entry||entry.pin!==pins[age.value])return;
   if(!code){
     output.textContent="All nonzero codes include disputed regions. Select a candidate to compare the tissue and regional maps.";
     return;
   }
   const row=entry.rows[code-1];
   if(!row||row[1]!==counts[code])return;
   const [shared,total,regional,top,n]=row;
   const match=shared===total&&shared===regional;
   const title=code===4?"CONFLICT · Dictionary background overlaps no regional background cells. Regional code 83 denotes cerebrospinal fluid.":
     (match?"Exact mask agreement":"Partial mask agreement")+" · Candidate "+names[code].toLowerCase()+".";
   output.textContent=title+" Regional codes "+groups[code]+". Shared cells "+shared+" of "+total+
     " in tissue code "+code+" and "+shared+" of "+regional+" in the regional group. Most frequent regional code "+top+" ("+n+" cells).";
 }
 let generation=0,data=null,counts,spacing;
 let variants={},constrained=null,held=null,comparison=null,warped=null,field=null,islands=null;
 let spatial=false,preview=null,joint=false,replay=false,deferred=null;
 let errorsBySlice=null;
 const missCanvases=[get("laterSurface"),get("predictedSurface")];
 function rotateMisses(){
   if(!errorsBySlice)return;
   const degrees=+get("missYaw").value;
   get("missDegrees").value=degrees;
   const renders=errorsBySlice.map(({mask},i)=>missSurface(mask,degrees,i?[255,102,161]:[255,177,46]));
   const crop=missCrop(renders);
   const labels=missCanvases.map((canvas,index)=>{
     const {misses}=errorsBySlice[index],{front,visible,frame}=renders[index];
     canvas.width=crop.width;canvas.height=crop.height;
     canvas.getContext("2d").putImageData(frame,-crop.x,-crop.y);
     canvas.dataset.origin=[crop.x,crop.y].join(",");
     canvas.onclick=e=>{
       const box=canvas.getBoundingClientRect();
       const x=Math.floor(canvas.width*(e.clientX-box.left)/box.width);
       const y=Math.floor(canvas.height*(e.clientY-box.top)/box.height);
       const u=x+crop.x,v=y+crop.y;
       const view=missFrame();
       if(u<0||u>=view.width||v<0||v>=view.height)return;
       const cell=front[v*view.width+u];
       if(cell>=0){
         get("missSlice").value=Math.floor(cell/brainGrid().plane);
         showMisses();
       }
     };
     return (index?"Pink ":"Amber ")+visible+" of "+misses;
   });
   get("surfaceHits").textContent="Visible missed cells · "+labels.join(" · ");
 }
 get("missYaw").oninput=rotateMisses;
 function clearMisses(){
   errorsBySlice=null;
   for(const canvas of missCanvases){
     canvas.onclick=null;
     canvas.getContext("2d").clearRect(0,0,canvas.width,canvas.height);
   }
   get("surfaceHits").textContent="";
   get("missViews").hidden=true;
   get("missStatus").textContent="";
 }
 function showMisses(){
   if(!errorsBySlice)return;
   const [later,predicted]=errorsBySlice,z=+get("missSlice").value;
   paintMisses(get("missObserved"),later.mask,z,[255,177,46]);
   paintMisses(get("missForecast"),predicted.mask,z,[255,102,161]);
   get("missCounts").textContent="Section "+z+" · Amber "+later.sections[z]+" of "+later.misses+
      " · Pink "+predicted.sections[z]+" of "+predicted.misses+" outside their respective radii.";
 }
 get("missSlice").oninput=showMisses;
 get("missLocal").onchange=clearMisses;
 get("missPeak").onclick=()=>{
   if(!errorsBySlice)return;
   const totals=errorsBySlice[0].sections.map((v,i)=>v+errorsBySlice[1].sections[i]);
   get("missSlice").value=totals.indexOf(Math.max(...totals));
   showMisses();
 };
 get("missRun").onclick=()=>{
   clearMisses();
   if(!held||!data)return;
   const w=Math.min(+held.week,+age.value),h=Math.abs(+held.week-age.value);
   const code=+part.value,local=get("missLocal").checked,forward=+held.week===w;
   const status=get("missStatus");
   if(![1,2,4].includes(h)||w<26+h){
     status.textContent="UNKNOWN · Use a 1, 2 or 4 week gap with at least one completed earlier forecast at that horizon.";
     return;
   }
   const report=boundaryReport(w,h,code,local,spacing);
   status.textContent="Weeks "+w+" → "+(w+h)+" · "+report;
   if(report.includes("UNKNOWN"))return;
   try{
     const result=forecastTissue(forward?held.data:data,i=>{
       if(i>w)throw Error("Future access");
       return (brainCentres[i]??brainWeeks[i]).centres;
     },w,h,local?spacing:null);
     const a=tissueEdges(forward?data:held.data,code),b=tissueEdges(result.data,code);
     const band=key=>boundaryCheck(i=>tissueBands[key][h][i][code][Number(local)],w,h);
     errorsBySlice=[boundaryMisses(a,b,band("records")),boundaryMisses(b,a,band("reverse"))];
     get("missViews").hidden=false;
     rotateMisses();
     get("missPeak").onclick();
   }catch{clearMisses();status.textContent="UNKNOWN · Forecast or boundary consistency check failed."}
 };
 function resetPreview(){
   clearMisses();
   preview=null;joint=false;replay=false;
   get("endpointReport").textContent="";
   get("contactContext").hidden=true;
   get("contactRows").replaceChildren();
   deferred=null;
   get("showDeferred").checked=false;
   get("retryReport").textContent=get("deferredSection").textContent="";
   get("replayReport").textContent="";
   get("jointVolumes").textContent="";
   get("timeLab").hidden=get("timePreview").hidden=true;
   get("timeVolume").textContent="";
   for(const id of ["timeView","timeSlice"]){
     const c=get(id);
     c.getContext("2d").clearRect(0,0,c.width,c.height);
   }
 }
 function clearComparison(){
   resetPreview();
   variants={};
   get("orderPanel").hidden=true;
   const order=get("orderSlice");
   order.getContext("2d").clearRect(0,0,order.width,order.height);
   get("orderStats").textContent=get("orderCounts").textContent="";
   constrained=null;
   get("constrainMasks").checked=false;
   get("boundaryReport").textContent="";
   get("constrainReport").textContent="";
   comparison=null;warped=null;field=null;islands=null;
   for(const id of ['islandStatus','islandWarp','islandLocal'])get(id).textContent='';
   get("fieldMasks").checked=false;
   get("guardReport").textContent="";
   get("fieldReport").textContent="";
   get("centreRows").replaceChildren();
   get("centreFilter").onchange=null;
   get("centreCount").textContent="";
   get("centreSummary").textContent=get("localSummary").textContent="";
   get("warpMasks").checked=false;
   get("warpReport").textContent="";
   get("alignmentReport").textContent="";
   get("centreMasks").checked=false;
   if(held)get("holdNote").textContent="Holding week "+held.week+". Load a different week to compare.";
   get("compareBrain").hidden=true;
   get("brainDelta").textContent=get("brainLegend").textContent="";
   const difference=get("brainDifference");
   difference.getContext("2d").clearRect(0,0,difference.width,difference.height);
 }
 get("holdAtlas").onclick=()=>{
   if(!data)return;
   held={data,week:age.value};
   clearComparison();
   get("releaseAtlas").disabled=false;
   get("holdNote").textContent="Holding week "+held.week+". Load a different week to compare.";
 };
 get("releaseAtlas").onclick=()=>{
   held=null;
   clearComparison();
   get("releaseAtlas").disabled=true;
   get("holdNote").textContent="Released. Hold a loaded map to compare weeks.";
 };
 get("orderPeak").onclick=()=>{
   if(comparison?.sensitivity){plane.value=comparison.sensitivity.peak;draw()}
 };
 get("boundaryOrder").onchange=()=>{
   constrained=null;
   if(comparison){comparison.safe=null;comparison.boundary=null}
   draw();
 };
 get("protectGroups").onchange=draw;
 const modes=["constrainMasks","centreMasks","warpMasks","fieldMasks"];
 for(const a of modes){
   get(a).onchange=()=>{
     if(get(a).checked)for(const b of modes)if(a!==b)get(b).checked=false;
     draw();
   };
 }
 get("largestDelta").onclick=()=>{
   if(comparison){plane.value=comparison.stats.plane;draw()}
 };
 function showCentres(){
   const a=brainCentres[held.week]??brainWeeks[held.week],b=brainCentres[age.value]??brainWeeks[age.value];
   const summary=get("centreSummary"),body=get("centreRows");
   body.replaceChildren();
   summary.textContent="UNKNOWN · Missing companion evidence";
   if(a?.pin!==pins[held.week]||b?.pin!==pins[age.value])return;
   const from=atlasMarginals(held.data),to=atlasMarginals(data);
   field=fitBrainResidual(a.centres,b.centres,from,to,spacing,warped);
   const rows=atlasCentreErrors(a.centres,b.centres,from,to,spacing);
   if(!rows.length)return;
   const mean=key=>(rows.reduce((s,r)=>s+r[key],0)/rows.length).toFixed(2);
   const worse=rows.filter(r=>r.after>r.before).length;
   summary.textContent=rows.length+" of 84 paired regions · Mean separation "+mean("before")+" millimetres before and "+
     mean("after")+" after warping · "+worse+" farther apart · Largest residual "+rows[0].after.toFixed(2)+" millimetres (region "+rows[0].code+").";
   const describe=key=>{
     if(rows.some(row=>!Number.isFinite(row[key])))return "UNKNOWN";
     const regressions=rows.filter(row=>row[key]>row.after).length;
     return mean(key)+" millimetres on average · "+regressions+" worse than the warp alone";
   };
   get("localSummary").textContent="Held out individually · "+describe("local")+". With a 10 millimetre exclusion radius · "+describe("buffered")+". With the source octant also withheld · "+describe("blocked")+".";
   for(const row of rows){
     const tr=body.insertRow();
     for(const value of [row.code,row.before.toFixed(2),row.after.toFixed(2),row.local?.toFixed(2)??"UNKNOWN",row.buffered?.toFixed(2)??"UNKNOWN",row.blocked?.toFixed(2)??"UNKNOWN"])tr.insertCell().textContent=value;
     const button=document.createElement("button");
     button.textContent=row.section;
     button.onclick=()=>{plane.value=row.section;draw();slice.scrollIntoView({block:"center"})};
     tr.insertCell().append(button);
   }
   const filter=get("centreFilter");
   filter.onchange=()=>{
     let count=0;
     rows.forEach((row,i)=>{
       const visible=filter.value==="all"||row[filter.value]>row.after;
       body.rows[i].hidden=!visible;
       if(visible)count++;
     });
     get("centreCount").textContent=count+" of "+rows.length+" regions shown. Filtering uses unrounded distances.";
   };
   filter.onchange();
 }
 function compare(code,z){
   if(!held||held.week===age.value)return;
   if(comparison?.code!==code){
     resetPreview();
     const gap=Math.abs(+held.week-Number(age.value));
     get("timeLab").hidden=false;
     get("makeSpatial").disabled=get("originalReplay").disabled=get("makeReplay").disabled=get("makeJoint").disabled=get("makeTime").disabled=gap>2;
     get("timeNote").textContent=gap>2?"Choose maps one or two weeks apart for interpolation.":
       part.selectedOptions[0].textContent+" · Weeks "+Math.min(+held.week,+age.value)+" to "+Math.max(+held.week,+age.value);
     const stats=compareBrainMasks(held.data,data,code,spacing);
     if(!stats){clearComparison();return}
     if(!warped){
       warped=warpBrainAtlas(held.data,data);showCentres();
       islands=auditBrainSampling(held.data,data,warped,field);
     }
     const describe=r=>r?r.before+" → "+r.after+" groups · "+r.lost+" lost ("+r.lostCells+" original cells) · "+
       r.split+" split · "+r.merged+" merged":"UNKNOWN";
     const one=islands.primary[code],two=islands.local?.[code];
     get("islandWarp").textContent="Three-axis warp · "+describe(one);
     get("islandLocal").textContent="Warp with local correction · "+describe(two);
     const changed=r=>r&&(r.lost||r.split||r.merged);
     get("islandStatus").textContent=changed(one)||changed(two)?
       "Connectivity changed in at least one trial. Treat the affected geometry as experimental.":
       two?"No lost, split or merged groups detected for this selection.":"UNKNOWN · Incomplete comparison.";
     const trial=warped&&compareBrainMasks(warped,data,code,spacing);
     const local=field&&compareBrainMasks(field.data,data,code,spacing);
     comparison={code,local,trial,original:stats,centred:centreBrainMasks(held.data,data,code,spacing,stats)};
   }
   const {original,centred}=comparison,control=get("centreMasks");
   control.disabled=!centred;
   if(!centred)control.checked=false;
   const trial=comparison.trial,warpControl=get("warpMasks");
   const protect=get("protectGroups").checked;
   const blocked=r=>protect&&(!r||r.lost>0||r.split>0||r.merged>0);
   warpControl.disabled=!trial||blocked(islands.primary[code]);
   if(warpControl.disabled)warpControl.checked=false;
   const useWarp=warpControl.checked;
   get("warpReport").textContent=trial?"Warped overlap "+trial.dice.toFixed(4)+
     " · Held volume change from resampling "+(original.change-trial.change).toFixed(3)+" cubic centimetres.":
     "UNKNOWN · No comparable warped selection.";
   const local=comparison.local,fieldControl=get("fieldMasks");
   fieldControl.disabled=!local||blocked(islands.local?.[code]);
   if(fieldControl.disabled)fieldControl.checked=false;
   const unavailable=[warpControl.disabled?"three-axis":null,fieldControl.disabled?"local":null].filter(Boolean);
   get("guardReport").textContent=!protect?"Experimental override · Connectivity protection off.":
     unavailable.length?"Unavailable for this selection · "+unavailable.join(" and ")+". See connectivity counts below.":"No group changes detected in either trial.";
   const useField=fieldControl.checked;
   get("fieldReport").textContent=local&&trial?"Fitted overlap "+local.dice.toFixed(4)+
     " · Local displacement slope bound "+(Math.ceil(field.bound*1000)/1000).toFixed(3)+
     " · Additional volume change "+(trial.change-local.change).toFixed(3)+" cubic centimetres.":"UNKNOWN · Local correction unavailable.";
   const choice=get("constrainMasks");
   choice.disabled=!field;
   if(choice.disabled)choice.checked=false;
   if(choice.checked){
     const order=get("boundaryOrder").value;
     if(order==="agreed"){
       variants.standard??=constrainBrainMap(held.data,field.data);
       variants.supported??=constrainBrainMap(held.data,field.data,brainGrid().width,brainGrid().height,true);
       variants.agreed??=agreedBrainEdits(held.data,variants.standard.data,variants.supported.data);
     }
     constrained=variants[order]??=constrainBrainMap(held.data,field.data,brainGrid().width,brainGrid().height,order==="supported");
     comparison.safe??=compareBrainMasks(constrained.data,data,code,spacing);
     if(!comparison.safe)choice.checked=false;
   }
   const limited=choice.checked;
   get("orderPanel").hidden=!(limited&&variants.standard&&variants.supported);
   if(!get("orderPanel").hidden){
     const a=variants.standard.data,b=variants.supported.data;
     const diff=comparison.sensitivity??=orderSensitivity(a,b,data,code);
     const total=diff.first+diff.second;
     get("orderStats").textContent=total+" of "+diff.union+" cells in the union differ between orders · "+
       (total*spacing**3/1000).toFixed(3)+" cubic centimetres. Section "+z+" contains "+diff.sections[z]+" differences.";
     get("orderCounts").textContent="Across all sections · Amber "+diff.first+" · Turquoise "+diff.second;
     get("orderPeak").disabled=!total;
     orderSlice(get("orderSlice"),a,b,data,code,z);
   }
   get("boundaryReport").textContent="";
   if(limited){
     comparison.boundary??=[held.data,constrained.data].map(grid=>brainBoundary(grid,data,code).score);
     const [before,after]=comparison.boundary.map(v=>v===null?"UNKNOWN":v.toFixed(4));
     get("boundaryReport").textContent="Boundary agreement within "+spacing.toFixed(3)+" millimetres · Original "+before+" · Constrained "+after;
   }
   get("constrainReport").textContent=limited?
     "Whole atlas · "+constrained.changed+" of "+constrained.requested+" proposed cell changes accepted. Selected overlap "+comparison.safe.dice.toFixed(4)+
     " · Held volume change "+(original.change-comparison.safe.change).toFixed(3)+" cubic centimetres.":"";
   const shifted=control.checked;
   comparison.stats=limited?comparison.safe:useField?local:useWarp?trial:shifted?centred.stats:original;
   const source=limited?constrained.data:useField?field.data:useWarp?warped:shifted?centred.shifted:held.data;
   get("alignmentReport").textContent="Original overlap "+original.dice.toFixed(4)+
     " · Centred "+(centred?centred.stats.dice.toFixed(4):"UNKNOWN (would clip)")+
     " · Size ceiling "+original.ceiling.toFixed(4);
   if(centred){
     get("alignmentReport").textContent+=" · Trial shift toward right, anterior and superior in grid steps ("+original.shift.join(", ")+").";
   }
   const {held:first,current,both,dice,distance,change}=comparison.stats;
   get("holdNote").textContent="Comparing "+part.selectedOptions[0].textContent+" · Held week "+held.week+" · Current week "+age.value;
   get("compareBrain").hidden=false;
   get("brainDelta").textContent="Week "+age.value+(limited?" minus constrained week ":useField?" minus locally warped week ":useWarp?" minus warped week ":" minus week ")+held.week+" · "+(change>=0?"+":"")+change.toFixed(3)+
     " cubic centimetres · Centre separation "+distance.toFixed(2)+" millimetres · Dice overlap "+dice.toFixed(4);
   get("brainLegend").textContent=(limited?"Constrained":useField?"Locally warped":useWarp?"Warped":shifted?"Centred":"Original")+" section "+z+". Whole mask counts · Amber week "+held.week+" only "+first+
     " · Blue week "+age.value+" only "+current+" · Ivory shared "+both;
   const G=brainGrid(),ctx=get("brainDifference").getContext("2d"),image=ctx.createImageData(G.width,G.height);
   const palette=[null,[255,170,82,255],[69,163,255,255],[251,249,221,255]];
   for(let i=0;i<G.plane;i++){
     const j=i+G.plane*z,a=source[j],b=data[j];
     const key=+(code?a===code:a!==0)+2*(code?b===code:b!==0);
     if(key)image.data.set(palette[key],4*(G.plane-1-i));
   }
   ctx.putImageData(image,0,0);
 }
 function clear(message){
   clearComparison();get("holdAtlas").disabled=true;
   scaleCache=null;drawScale(null);
   data=null;get("atlasLargest").disabled=true;
   for(const c of [surface,slice])c.getContext("2d").clearRect(0,0,c.width,c.height);
   status.textContent=message;
   get("atlasMeasure").textContent="";
   get("atlasEvidence").textContent="";
 }
 function reset(){
   weekly();
   generation++;
   file.value="";
   get("atlasSource").href=base+"Atlas_"+age.value+"w_tissue_labels.nii.gz";
   clear("Week "+age.value+" · No atlas loaded");
 }
 async function readMap(week,local){
     let bytes;
     if(local){
       if(local.size>130000)throw Error("Unexpected size");
       bytes=await local.arrayBuffer();
     }else{
       const response=await fetch(base+"Atlas_"+week+"w_tissue_labels.nii.gz",{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
       if(!response.ok)throw Error("Download failed");
       bytes=await response.arrayBuffer();
     }
     const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
     if(Array.from(digest,v=>v.toString(16).padStart(2,"0")).join("")!==pins[week])throw Error("File or week mismatch");
     const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();

     // The pinned files have identical dimensions and diagonal spatial transforms. The grid size is
     // read from this file's NIfTI-1 header (brain_grid.js); it is not written in the repository.
     const nifti=niftiGrid(raw);
     if(!nifti.little||nifti.datatype!==2||nifti.bitpix!==8||nifti.offset!==352)throw Error("Unexpected atlas format");
     if(brainGridKnown()&&brainGrid().dims.some((n,k)=>n!==nifti.dims[k]))throw Error("Atlas grid mismatch");
     const G=setBrainGrid(nifti.dims);
     sizeGrid(G);
     const header=new DataView(raw),axis=[280,300,320].map(i=>header.getFloat32(i,true));
     const src=new Uint8Array(raw,352),out=new Uint8Array(src.length);
     if(src.length!==G.size)throw Error("Atlas length mismatch");
     const counts=new Uint32Array(10);
     const spacing=Math.abs(axis[0]);
     for(let z=0,i=0;z<G.depth;z++)for(let y=0;y<G.height;y++)for(let x=0;x<G.width;x++,i++){
       const code=src[(axis[0]<0?G.width-1-x:x)+G.width*((axis[1]<0?G.height-1-y:y)+G.height*z)];
       out[i]=code;counts[code]++;
     }
     if(spacing!==brainWeeks[week].step||counts.some((n,i)=>n!==brainWeeks[week].counts[i]))
       throw Error("Atlas measurement mismatch");
     return {out,counts,spacing};
 }
 async function load(local){
   const token=++generation,week=age.value;
   clear("Checking week "+week+"…");
   try{
     const map=await readMap(week,local);
     if(token!==generation)return;
     const {out}=map;
     counts=map.counts;spacing=map.spacing;
     get("holdAtlas").disabled=false;data=out;get("atlasLargest").disabled=false;
     status.textContent="Atlas week "+week+" · File fingerprint matched · "+spacing.toFixed(3)+" millimetres per grid step";
     draw();
   }catch(error){
     if(token===generation)clear("UNKNOWN · "+error.message+". Try the matching local atlas file.");
   }
 }
 let scaleCache=null;
 function drawScale(source){
   const views=get("scaleViews"),report=get("scaleStatus"),week=+age.value,h=+get("scaleHorizon").value;
   views.hidden=true;
   get("scaleBand").textContent="";
   const bandCanvas=get("bandSlice"),caption=get("bandCaption");
   const directional=get("scaleAxis").checked;
   const exchange=directional&&get("scaleExchange").checked;
   get("exchangeControls").hidden=!directional;
   get("scaleLocal").disabled=directional;
   get("regionalBand").disabled=directional;
   get("sideControls").hidden=directional||+part.value!==5;
   bandCanvas.hidden=true;
   bandCanvas.getContext("2d").clearRect(0,0,bandCanvas.width,bandCanvas.height);
   caption.textContent="UNKNOWN · No supported historical radius.";
   if(!source||week<26||week+h>38){
     report.textContent="UNKNOWN · Load week 26 through 37 and choose a horizon ending by week 38.";
     return;
   }
   if(!get("scalePanel").open)return;
   try{
     const local=!directional&&get("scaleLocal").checked;
     if(!scaleCache||scaleCache.h!==h||scaleCache.local!==local||scaleCache.directional!==directional||scaleCache.exchange!==exchange){
       const readHistory=i=>{
         const entry=brainCentres[i]??brainWeeks[i];
         if(i>week||!entry?.companion||entry.pin!==pins[i])throw Error("Missing historical evidence");
         return entry.centres;
       };
       const result=exchange?forecastVentricularExchange(source,readHistory,week,h):
         forecastTissue(source,readHistory,week,h,local?spacing:null,directional);
       scaleCache={h,result,local,directional,exchange};
     }
     const {data:later,counts:next,factor}=scaleCache.result,code=+part.value;
     const volume=hist=>((code?hist[code]:source.length-hist[0])*spacing**3/1000).toFixed(2);
     paintVolume(get("scaleOriginal"),source,code);
     paintVolume(get("scaleLater"),later,code);
     const scaleText=directional?["Left–right","Posterior–anterior","Inferior–superior"]
       .map((label,i)=>label+" ×"+scaleCache.result.factors[i].toFixed(4)).join(" · "):"Linear scale ×"+factor.toFixed(4);
     report.textContent="Week "+week+" → "+(week+h)+" · "+scaleText+
       " · Selected volume "+volume(counts)+" → "+volume(next)+" cubic centimetres";
     if(exchange)report.textContent+=" · Ventricular exchanges on uniform scale ×"+factor.toFixed(4);
     if(local||exchange){
       const {changed,requested}=scaleCache.result;
       report.textContent+=" · "+changed+" of "+requested+" proposed cell changes accepted relative to uniform expansion.";
     }
     const model=directional?(exchange?"exchange":"axis"):local;
     const label=directional?(exchange?"Ventricular exchanges · ":"Separate axes · "):"";
     get("scaleBand").textContent=label+boundaryReport(week,h,code,model,spacing);
     const band=historicalSurfaceBand(week,h,code,model,spacing);
     const mode=!directional&&code===5?get("sideBand").value:"off";
     const sides=mode==="off"?null:bilateralRadii(week,h,local,spacing,mode==="shared");
     const regional=!directional&&(mode!=="off"||get("regionalBand").checked);
     const limits=mode!=="off"?sides?.limits:regional?octantRadii(week,h,code,local,spacing):null;
     if(band&&band.squared<=400&&(!regional||limits)){
       const centre=sides?sides.pair:regional?forecastCentre(later,code):null;
       const z=+plane.value,mask=surfaceBandSlice(later,code,z,band.squared,limits,centre);
       const ctx=bandCanvas.getContext("2d"),frame=ctx.createImageData(brainGrid().width,brainGrid().height);
       const palette=[null,[114,181,204,255],[255,176,67,255],[255,255,255,255]];
       for(let i=0;i<mask.length;i++)if(mask[i])frame.data.set(palette[mask[i]],4*(mask.length-1-i));
       ctx.putImageData(frame,0,0);
       bandCanvas.hidden=false;
       const mm=r=>(Math.sqrt(r)*spacing).toFixed(2);
       caption.textContent="Section "+z+" · "+(sides?
         "Left "+mm(limits[0])+" · Right "+mm(limits[1]):regional?
         "Eight regional radii "+mm(Math.min(...limits))+" – "+mm(Math.max(...limits)):"Radius "+mm(band.squared))+
         " millimetres · "+band.windows+" earlier windows."+(mask.some(Boolean)?"":" No intersection here.");
     }
     views.hidden=false;
   }catch{report.textContent="UNKNOWN · Could not establish forecast geometry from the selected map and historical evidence."}
 }
 get("scaleExchange").onchange=get("scaleAxis").onchange=get("sideBand").onchange=get("regionalBand").onchange=get("scalePanel").ontoggle=get("scaleLocal").onchange=get("scaleHorizon").onchange=()=>drawScale(data);
 function draw(){
   if(!data)return;
   const selected=+part.value,z=+plane.value;
   evidence(selected);compare(selected,z);
   const G=brainGrid(),ctx=slice.getContext("2d"),image=ctx.createImageData(G.width,G.height);
   let area=0;
   for(let i=0;i<G.plane;i++){
     const code=data[i+G.plane*z];
     if(!code||(selected&&code!==selected))continue;
     const k=4*(G.width-1-i%G.width+G.width*(G.height-1-Math.floor(i/G.width)));
     image.data.set(colors[code],k);image.data[k+3]=255;area++;
   }
   ctx.putImageData(image,0,0);
   const count=selected?counts[selected]:data.length-counts[0];
   get("atlasMeasure").textContent=count+" labelled cells · "+(count*spacing**3/1000).toFixed(3)+
     " cubic centimetres · Section "+z+" · "+(area*spacing**2).toFixed(2)+" square millimetres";
   paintVolume(surface,data,selected);
   drawScale(data);
   if(preview)drawTime();
 }
 function paintVolume(surface,data,selected,single=false){
   const view=surface.getContext("2d"),frame=view.createImageData(240,190);
   const depth=new Int16Array(240*190).fill(-200),codes=new Uint8Array(depth.length);
   const r=+angle.value*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
   // Orthographic rays from anterior at zero degrees, superior up, through the grid read from the
   // label map header (centred in the 240 x 190 view; rays long enough to cross the whole plane).
   const G=brainGrid(),cx=(G.width-1)/2,cy=(G.height-1)/2,reach=Math.ceil(Math.hypot(cx,cy))+2;
   const bottom=Math.floor((190-G.depth)/2)+G.depth-1;
   const top=getCut();
   for(let u=0;u<240;u++)for(let d=reach;d>=-reach;d--){
     const x=Math.round(cx-(u-120)*c+d*s),y=Math.round(cy+(u-120)*s+d*c);
     if(x<0||x>=G.width||y<0||y>=G.height)continue;
     for(let h=top;h>=0;h--){
       const k=u+240*(bottom-h);
       if(depth[k]!==-200)continue;
       const code=data[x+G.width*(y+G.height*h)];
       if(code&&(!selected||selected===code)){depth[k]=d;codes[k]=code}
     }
   }
   for(let k=0;k<depth.length;k++){
     if(!codes[k])continue;
     const dx=depth[k-1]-depth[k+1],dy=depth[k-240]-depth[k+240];
     const shade=.50+.56*Math.max(0,(2-dx*.45-dy*.6)/Math.hypot(2,dx,dy));
     for(let j=0;j<3;j++)frame.data[4*k+j]=colors[single?3:codes[k]][j]*shade;
     frame.data[4*k+3]=255;
   }
   view.putImageData(frame,0,0);
 }
 function drawTime(){
   if(!preview)return;
   const slider=get("timeStep"),week=Number(slider.value);
   const fraction=(week-Number(slider.min))/(Number(slider.max)-Number(slider.min));
   if(joint){
     const steps=Math.round((slider.max-slider.min)*20);
     const result=preview(Math.round(fraction*steps),steps,get("timeTies").checked);
     const G=brainGrid(),ctx=get("timeSlice").getContext("2d"),frame=ctx.createImageData(G.width,G.height);
     const start=G.plane*Number(plane.value);
     for(let i=0;i<G.plane;i++){
       if((spatial&&get("markSpatial").checked&&result.difference[start+i])||(replay&&get("showDeferred").checked&&deferred.mask[start+i])){
         frame.data.set([255,176,35,255],4*(G.plane-1-i));
         continue;
       }
       const code=result.data[start+i];
       if(!code)continue;
       const k=4*(G.plane-1-i);
       frame.data.set(colors[code],k);frame.data[k+3]=255;
     }
     ctx.putImageData(frame,0,0);
     paintVolume(get("timeView"),result.data,0);
     get("timeAge").value=week.toFixed(2);
     get("timeVolume").textContent=result.endpoint?"Original atlas endpoint":
       "Joint interpolation · "+result.changed+" of "+result.requested+" proposed changes accepted · "+result.tied+" tied cells";
     if(spatial)get("timeVolume").textContent="Spatial replay · Midpoint "+result.third+" of "+result.proposals+" proposed third labels accepted · "+
       result.midpointJump+" cells deferred to midpoint · "+result.endJump+" deferred to end · "+result.saved+" fewer deferred changes across both transitions · "+result.difference.subarray(start,start+G.plane).reduce((a,b)=>a+b,0)+" differences on this section";
     if(replay){
       get("timeVolume").textContent=result.endpoint?"Original atlas endpoint":
         "Ordered replay · "+result.accepted+" of "+result.changed+" checked edits applied";
       const {retries,recovered,reasons}=result.recovery;
       if(retries&&!result.endpoint){
         const tick=Math.round(fraction*steps);
         const baseline=Math.round(tick/(steps-1)*(result.changed-recovered));
         get("timeVolume").textContent+=" · "+(result.accepted-baseline)+" cells differ from the original schedule at this time";
       }
       get("retryReport").textContent=!retries?"Original schedule · Additional sweeps disabled.":retries+" additional sweeps accepted "+recovered+" previously deferred changes. "+
         (reasons?"First failing check per remaining cell · Fixed edge "+reasons.fixed+" · Departing label "+reasons.departing+
          " · Arriving label "+reasons.arriving+" · Combined mask "+reasons.union+" · Contact pairs "+reasons.contact+".":
          "Retry limit reached. Final rejection counts by cause remain unknown.");
       get("deferredSection").textContent="Section "+plane.value+" · "+deferred.sections[+plane.value]+" deferred cells. The overlay refers to the final step at every slider position.";
       get("peakDeferred").disabled=!result.remaining;
       get("replayReport").textContent="Final step · "+result.remaining+" of "+result.requested+
         " differing cells deferred to the published endpoint · "+(result.remaining*spacing**3/1000).toFixed(3)+
         " cubic centimetres of grid cells. This counts relabelled cells regardless of the direction of change.";
     }
     get("jointVolumes").textContent="Cubic centimetres by code · Candidate identities · "+Array.from(result.counts).slice(1).map((n,i)=>
       (i+1)+" "+names[i+1]+" "+(n*spacing**3/1000).toFixed(3)).join(" · ");
     return;
   }
   const low=preview(fraction),high=preview(fraction,true);
   const mask=get("timeTies").checked?high:low;
   const G=brainGrid(),ctx=get("timeSlice").getContext("2d"),image=ctx.createImageData(G.width,G.height);
   let cells=0,ties=0;
   for(let i=0;i<mask.length;i++){cells+=low[i];ties+=high[i]-low[i]}
   const start=G.plane*Number(plane.value);
   for(let i=0;i<G.plane;i++){
     const j=i+start;
     if(high[j])image.data.set(low[j]?[99,211,179,255]:[255,178,87,255],4*(G.plane-1-i));
   }
   ctx.putImageData(image,0,0);
   paintVolume(get("timeView"),mask,0,true);
   get("timeAge").value=week.toFixed(2);
   const volume=n=>(n*spacing**3/1000).toFixed(3);
   get("timeVolume").textContent=(fraction===0||fraction===1?"Atlas endpoint":"Interpolated")+" · "+
     volume(cells+(get("timeTies").checked?ties:0))+" cubic centimetres · "+ties+" tied cells · "+
     volume(cells)+" excluding ties and "+volume(cells+ties)+" including ties.";
 }
 get("checkEndpoints").onclick=()=>{
   if(!held||!data||!comparison)return;
   const forward=+held.week<+age.value;
   const r=endpointAudit(forward?held.data:data,forward?data:held.data);
   const groups=[];
   r.before.groups.forEach((n,i)=>{
     if(n!==r.after.groups[i])groups.push((i?"code "+i:"combined tissue")+" "+n+" → "+r.after.groups[i]);
   });
   const pairs=list=>list.map(k=>Math.floor(k/10)+"–"+k%10).join(", ")||"none";
   get("endpointReport").textContent=(r.minimum?
     "Endpoint conflict · At least "+r.minimum+" grid cells must still differ from the later map while the original checks hold. This lower bound does not explain every deferred edit.":
     "Reachability UNKNOWN · Matching counts and contacts cannot establish a valid path.")+
     " Earlier to later · Changed group counts · "+(groups.join(", ")||"none")+
     ". New contact pairs · "+pairs(r.gained)+". Lost pairs · "+pairs(r.lost)+
     ". Code 0 denotes background in pairs. Fixed edge changes · "+r.fixed+
     ". Disjoint new contacts excluding fixed changes · "+r.disjoint+".";
   const start=Math.min(+held.week,+age.value),end=Math.max(+held.week,+age.value);
   const changed=[...r.gained,...r.lost],body=get("contactRows");
   body.replaceChildren();
   get("contactContext").hidden=true;
   if(!changed.length)return;
   if(typeof contactHistory==="undefined"||contactHistory.pins.length!==16||
      contactHistory.pins.some((pin,i)=>pin!==pins[23+i])||
      changed.some(c=>!contactHistory.rows[c])){
     get("endpointReport").textContent+=" Contact history UNKNOWN · Missing or incompatible reference.";
     return;
   }
   for(const c of changed){
     const {counts,nearby,adjusted,local}=contactHistory.rows[c];
     for(let week=Math.max(23,start-1);week<=Math.min(38,end+1);week++){
       const i=week-23,n=counts[i],row=body.insertRow();
       function support(series,index=0){
         if(n===0)return "—";
         if(week===38)return "UNKNOWN";
         const matched=counts[i+1]===0?0:series?.[i]?.[index];
         return Number.isInteger(matched)&&matched>=0&&matched<=n?matched+" / "+n:"UNKNOWN";
       }
       const valid=[i,i+1].every(j=>{
         const ref=brainCentres[j+23]??brainWeeks[j+23];
         return ref?.pin===pins[j+23]&&ref?.companion&&ref.companion===contactHistory.companions?.[j];
       });
       const hits=valid?support(local):n?"UNKNOWN":"—";
       const changedFaces=valid&&support(adjusted)!=="UNKNOWN"&&hits!=="UNKNOWN"?support(local,1):n?"UNKNOWN":"—";
       for(const value of [pairs([c]),week,n,support(nearby),support(adjusted),hits,changedFaces])row.insertCell().textContent=value;
     }
   }
   get("contactContext").hidden=false;
 };
 get("markSpatial").onchange=drawTime;
 get("makeSpatial").onclick=()=>buildTime(true,false,false,true);
 get("originalReplay").onclick=()=>buildTime(true,true,false);
 get("makeReplay").onclick=()=>buildTime(true,true);
 get("makeJoint").onclick=()=>buildTime(true);
 get("makeTime").onclick=()=>buildTime(false);
 function buildTime(all,ordered=false,settle=true,midpoint=false){
   if(!held||!data||!comparison||Math.abs(+held.week-Number(age.value))>2)return;
   const step=get("timeStep"),forward=+held.week<+age.value;
   step.min=Math.min(+held.week,+age.value);step.max=Math.max(+held.week,+age.value);
   step.value=(Number(step.min)+Number(step.max))/2;
   get("timeTies").checked=false;
   joint=all;replay=ordered;spatial=midpoint;
   step.disabled=false;
   get("spatialInfo").hidden=!spatial;
   get("markSpatial").checked=false;
   get("timeTies").parentElement.hidden=ordered||spatial;
   get("independentInfo").hidden=ordered||spatial;
   get("replayInfo").hidden=!ordered;
   deferred=null;
   get("showDeferred").checked=false;
   get("retryReport").textContent=get("deferredSection").textContent="";
   get("replayReport").textContent="";
   get("timeNote").textContent=(all?"All nine nonzero codes":part.selectedOptions[0].textContent)+" · Weeks "+step.min+" to "+step.max;
   get("singleInfo").hidden=all;
   get("jointInfo").hidden=!all;
   get("tieText").textContent=all?" Prefer later label on ties":" Include tied cells";
   const first=forward?held.data:data,last=forward?data:held.data;
   preview=spatial?spatialReplay(first,last):ordered?atlasReplay(first,last,brainGrid().width,brainGrid().height,settle):all?jointAtlasTime(first,last):atlasTransition(first,last,+part.value);
   if(replay&&preview){
     const G=brainGrid(),mask=preview(39,40).data,sections=new Uint32Array(G.depth);
     for(let i=0;i<mask.length;i++){
       mask[i]=+(mask[i]!==last[i]);
       sections[Math.floor(i/G.plane)]+=mask[i];
     }
     deferred={mask,sections};
   }
   get("timePreview").hidden=!preview;
   if(!preview)get("timeNote").textContent="UNKNOWN · Missing boundary";
   drawTime();
 };
 get("peakDeferred").onclick=()=>{
   if(!deferred)return;
   plane.value=deferred.sections.indexOf(Math.max(...deferred.sections));
   get("showDeferred").checked=true;
   draw();
 };
 get("showDeferred").onchange=drawTime;
 get("timeStep").oninput=get("timeTies").onchange=drawTime;
 function getCut(){return get("atlasClip").checked?+plane.value:brainGrid().depth-1}
 get("atlasLargest").onclick=()=>{
   if(!data)return;
   const G=brainGrid(),selected=+part.value,areas=new Uint32Array(G.depth);
   for(let i=0;i<data.length;i++){
     if(selected?data[i]===selected:data[i]!==0)areas[Math.floor(i/G.plane)]++;
   }
   plane.value=areas.indexOf(Math.max(...areas));
   draw();
 };

 let request=0;
 const rankStatus=get("rankStatus");
 for(let c=1;c<=9;c++)if(c!==4)get("rankCode").add(new Option(names[c],c));
 function compareOrigins(h,m,filter){
   const body=get("distanceRows"),summary=get("distanceSummary"),results=[];
   body.replaceChildren();
   summary.textContent="UNKNOWN · Incomplete distance evidence";
   try{
     const codes=filter?[filter]:[1,2,3,5,6,7,8,9];
     for(let i=23;i<=38;i++){
       if(tissueBands.pins[i-23]!==pins[i]||brainWeeks[i].step!==brainWeeks[26].step)return;
       if(i>=26&&stationaryAtlas.pins[i-26]!==pins[i])return;
       if(i<38&&tissueBands.companions[i-23]!== (brainCentres[i]??brainWeeks[i]).companion)return;
     }
     function measure(hist){
       if(!Array.isArray(hist)||!hist.at(-1)||!hist.every(n=>Number.isSafeInteger(n)&&n>=0))
         throw Error("Invalid distance counts");
       const count=hist.reduce((a,b)=>a+b,0);
       return {count,coverage:hist.slice(0,5).reduce((a,b)=>a+b,0)/count,
         distance:brainWeeks[26].step*hist.reduce((s,n,j)=>s+n*Math.sqrt(j),0)/count};
     }
     for(let w=26;w+h<=38;w++){
       let coverage=0,distance=0,baseline=0;
       for(const c of codes){
         const pair=[tissueBands.records,tissueBands.reverse].map(t=>measure(t[h][w][c][m]));
         const base=stationaryAtlas.records[h][w][c].map(measure);
         if(base.length!==2||pair[0].count!==base[0].count)return;
         coverage+=Math.min(pair[0].coverage,pair[1].coverage)/codes.length;
         distance+=(pair[0].distance+pair[1].distance)/(2*codes.length);
         baseline+=(base[0].distance+base[1].distance)/(2*codes.length);
       }
       results.push({w,coverage,distance,baseline});
     }
   }catch{return}
   const worst=key=>results.reduce((a,b)=>key(b)>key(a)?b:a).w;
   summary.textContent="Lowest fixed coverage starts at week "+worst(r=>-r.coverage)+
     ". Largest mean forecast distance starts at week "+worst(r=>r.distance)+
     ". Largest unchanged distance starts at week "+worst(r=>r.baseline)+".";
   for(const r of results){
     const tr=body.insertRow();
     for(const value of [r.w+" → "+(r.w+h),(100*r.coverage).toFixed(1)+"%",r.distance.toFixed(3),
                        r.baseline.toFixed(3),(r.baseline-r.distance).toFixed(3)])tr.insertCell().textContent=value;
   }
 }
 function compareShapes(h,filter){
   const body=get("shapeRows"),summary=get("shapeSummary");
   get("sectorRows").replaceChildren();
   body.replaceChildren();
   summary.textContent="UNKNOWN · Missing or inconsistent shape evidence.";
   const codes=filter?[filter]:[1,2,3,5,6,7,8,9],results=[];
   try{
     for(let w=26;w<=38;w++)
       if(shapeAtlas.pins[w-26]!==pins[w]||stationaryAtlas.pins[w-26]!==pins[w])return;
     for(let w=26;w+h<=38;w++){
       const row={w,shift:0,original:0,centred:0,matched:0};
       for(const c of codes){
         const d=shapeAtlas.records[h][w][c],early=brainWeeks[w],late=brainWeeks[w+h];
         const factor=Math.cbrt(late.counts[c]/early.counts[c]);
         if(!Number.isFinite(d.factor)||Math.abs(d.factor-factor)>1e-10||early.step!==late.step)return;
         for(const key of ["shift","centred","matched"]){
           if(!Number.isFinite(d[key])||d[key]<0)return;
           row[key]+=d[key]/codes.length;
         }
         const hist=stationaryAtlas.records[h][w][c];
         if(hist.length!==2)return;
         for(const bins of hist){
           if(!bins.at(-1)||!bins.every(x=>Number.isSafeInteger(x)&&x>=0))return;
           const sum=bins.reduce((a,b)=>a+b,0);
           row.original+=early.step*bins.reduce((a,n,i)=>a+n*Math.sqrt(i),0)/(2*sum*codes.length);
         }
       }
       const atlas=(typeof rotationAtlas==="undefined"?null:rotationAtlas);
       const fit=atlas?.records?.[h]?.[w];
       if(fit&&[w,w+h].every(i=>{
         const ref=brainCentres[i]??brainWeeks[i];
         return ref?.pin===pins[i]&&atlas.pins?.[i-26]===pins[i]&&ref.companion&&ref.companion===atlas.companions?.[i-26];
       })){
         const gaps=codes.map(c=>fit.distances?.[c]);
         if(Number.isFinite(fit.angle)&&fit.angle>=0&&fit.angle<=180&&gaps.every(x=>Number.isFinite(x)&&x>=0)){
           row.angle=fit.angle;
           row.rotated=gaps.reduce((a,b)=>a+b,0)/codes.length;
         }
       }
       if(row.rotated!==undefined&&typeof sectorAtlas!=="undefined"){
         const local=sectorAtlas?.records?.[h]?.[w];
         if(local&&[w,w+h].every(i=>sectorAtlas.pins?.[i-26]===pins[i]&&
            sectorAtlas.companions?.[i-26]===atlas.companions[i-26])&&
            JSON.stringify(local.rotation)===JSON.stringify(fit.rotation)&&
            codes.every(c=>local.distances?.[c]===fit.distances[c]))row.sectors=local.sectors;
       }
       results.push(row);
     }
   }catch{return}
   const peak=key=>results.reduce((a,b)=>b[key]>a[key]?b:a).w;
   summary.textContent="Largest original gap starts at week "+peak("original")+
     ". After matching centre and volume, the largest gap starts at week "+peak("matched")+".";
   for(const r of results){
     const tr=body.insertRow();
     tr.insertCell().textContent=r.w+" → "+(r.w+h);
     for(const key of ["shift","original","centred","matched"])tr.insertCell().textContent=r[key].toFixed(3);
     for(const key of ["angle","rotated"])tr.insertCell().textContent=r[key]?.toFixed(3)??"UNKNOWN";
     const line=get("sectorRows").insertRow();
     line.insertCell().textContent=tr.cells[0].textContent;
     for(let i=0;i<8;i++){
       const cell=line.insertCell(), parts=codes.map(c=>r.sectors?.[c]?.[i]);
       cell.textContent="UNKNOWN";
       if(!parts.every(p=>Array.isArray(p)&&Number.isSafeInteger(p[0])&&p[0]>0&&Number.isFinite(p[1])&&p[1]>=0))continue;
       const mean=parts.reduce((sum,p)=>sum+p[1],0)/parts.length;
       cell.textContent=mean.toFixed(3);
       cell.tabIndex=0;
       cell.title=parts.reduce((sum,p)=>sum+p[0],0)+" later boundary samples across "+parts.length+" tissue(s)";
       cell.style.backgroundColor="rgba(235,142,64,"+Math.min(.55,mean*.275)+")";
     }
   }
 }
 const trialCode=get("trialCode"),trialGap=get("trialGap");
 for(const c of [1,2,3,5,6,7,8,9])trialCode.add(new Option(names[c],c));
 trialCode.value="5";
 function volumeTrial(){
   const code=+trialCode.value,h=+trialGap.value,body=get("trialRows");
   body.replaceChildren();
   const readVolume=(w,c)=>{
     const r=brainWeeks[w],v=r?.counts?.[c];
     if(!r?.pin||r.pin!==pins[w]||!Number.isSafeInteger(v)||v<=0||!Number.isFinite(r.step)||r.step<=0||
        r.counts.length!==10||!r.counts.every(n=>Number.isSafeInteger(n)&&n>=0)||
        r.counts.reduce((s,n)=>s+n,0)!==gridCells())return null;
     return v*r.step**3/1000;
   };
   const read=w=>readVolume(w,code);
   const comparison=get("rangeComparison");
   comparison.replaceChildren();
   const pooled=[[],[]];
   let incomplete=false;
   for(const c of [1,2,3,5,6,7,8,9]){
     const source=w=>readVolume(w,c);
     const line=comparison.insertRow();
     line.insertCell().textContent=names[c];
     const stats=[[],[]];
     let missing=false;
     // The fourth resolved forecast at horizon h becomes available at week 30+h.
     for(let w=30+h;w+h<=38;w++){
       const result=volumeEnsemble(source,w,h);
       const observed=source(w+h),base=source(w);
       if(!result?.range||!result.scaled||!observed||!base){missing=true;break}
       [result.range,result.scaled].forEach((bounds,i)=>stats[i].push(volumeIntervalScore(bounds,observed,base)));
     }
     if(missing)incomplete=true;
     else stats.forEach((samples,i)=>pooled[i].push(...samples));
     for(const samples of stats){
       if(missing||!samples.length){
         for(let i=0;i<3;i++)line.insertCell().textContent="UNKNOWN";
         continue;
       }
       const hits=samples.filter(s=>s.hit).length;
       const coverage=line.insertCell();
       coverage.textContent=hits+" / "+samples.length;
       coverage.style.background="linear-gradient(to right,rgba(46,192,169,.24) "+100*hits/samples.length+"%,transparent 0)";
       for(const key of ["width","score"])
         line.insertCell().textContent=(samples.reduce((s,p)=>s+p[key],0)/samples.length).toFixed(2);
     }
   }
   const total=get("rangeTotals");
   total.replaceChildren();
   total.insertCell().textContent="All tissues";
   for(const samples of pooled){
     if(incomplete||!samples.length){
       for(let i=0;i<3;i++)total.insertCell().textContent="UNKNOWN";
       continue;
     }
     total.insertCell().textContent=samples.filter(s=>s.hit).length+" / "+samples.length;
     for(const key of ["width","score"])
       total.insertCell().textContent=(samples.reduce((s,p)=>s+p[key],0)/samples.length).toFixed(2);
   }
   const decisions=get("decisionRows"),learned=[];
   decisions.replaceChildren();
   const blends=get("blendRows");
   blends.replaceChildren();
   let equalError=0,weightedError=0,paired=0,inside=0,ranges=0;
   const errors=[0,0,0];
   let complete=0;
   for(let w=27;w+h<=38;w++){
     const predicted=volumeHindcast(read,w,h);
     const omitted=w>=35?volumeHindcast(read,w,h,true):null;
     const blend=volumeEnsemble(read,w,h);
     const equal=predicted?predicted.reduce((a,b)=>a+b,0)/3:null;
     const actual=read(w+h);
     if(w>=30+h){
       const row=decisions.insertRow(),choice=blend?.choice;
       row.insertCell().textContent=w+" → "+(w+h);
       if(!choice){
         for(let i=0;i<6;i++)row.insertCell().textContent="UNKNOWN";
       }else{
         const bounds=blend[choice.method];
         const results=actual===null?null:[blend.range,blend.scaled,bounds].map(b=>volumeIntervalScore(b,actual,read(w)));
         if(choice.count&&results)learned.push(results);
         const method=!choice.count?"Absolute (fallback)":choice.method==="scaled"?"Proportional":"Absolute";
         const averages=choice.totals.map(v=>choice.count?(v/choice.count).toFixed(2):"—");
         for(const v of [choice.count,...averages,method,bounds.map(v=>v.toFixed(3)).join(" – "),
             results?results[2].score.toFixed(2):"UNKNOWN"])row.insertCell().textContent=v;
       }
     }
     const detail=blends.insertRow();
     let hit="UNKNOWN";
     if(blend&&actual!==null){
       paired++;
       equalError+=Math.abs(equal-actual);
       weightedError+=Math.abs(blend.estimate-actual);
       if(blend.range){
         ranges++;
         const covered=actual>=blend.range[0]&&actual<=blend.range[1];
         inside+=Number(covered);
         hit=covered?"Yes":"No";
       }
     }
     for(const value of [w+" → "+(w+h),blend?.previous,blend?.weights.map(x=>(100*x).toFixed(1)).join(" / "),
         equal?.toFixed(3),blend?.estimate.toFixed(3),blend?.range?.map(x=>x.toFixed(3)).join(" – "),hit])
       detail.insertCell().textContent=value??"UNKNOWN";
     const line=body.insertRow();
     line.insertCell().textContent=w+" → "+(w+h);
     for(const v of [actual,predicted?.[0],predicted?.[1],predicted?.[2],omitted?.[1],omitted?.[2]])
       line.insertCell().textContent=v?.toFixed(3)??"UNKNOWN";
     if(w<35)line.cells[5].textContent=line.cells[6].textContent="—";
     if(predicted&&actual!==null){
       complete++;
       predicted.forEach((v,i)=>errors[i]+=Math.abs(v-actual));
     }
   }
   const expected=Math.max(0,9-3*h);
   get("decisionSummary").textContent=!expected?"UNKNOWN · No earlier scored ranges at this lead time.":
     learned.length!==expected?"UNKNOWN · Missing evidence for matched scoring.":
     expected+" decisions with earlier scores · Mean score · "+["Absolute","Proportional","Selected"].map((label,i)=>
       label+" "+(learned.reduce((s,r)=>s+r[i].score,0)/expected).toFixed(2)).join(" · ");
   get("blendSummary").textContent=paired===body.rows.length?
     "Mean absolute error · Equal "+(equalError/paired).toFixed(3)+" · Weighted "+(weightedError/paired).toFixed(3)+
     " · Inside range "+(ranges?inside+" of "+ranges:"UNKNOWN"):"UNKNOWN · Incomplete history or outcomes";
   const score=complete===body.rows.length?errors.map((v,i)=>
     ["Last value","Least squares","Median slope"][i]+" "+(v/complete).toFixed(3)).join(" · "):"UNKNOWN";
   get("trialSummary").textContent=complete+" of "+body.rows.length+" scored · Mean absolute error · "+score;
 }
 get("volumeTrial").ontoggle=()=>{if(get("volumeTrial").open)volumeTrial()};
 trialCode.onchange=trialGap.onchange=volumeTrial;
 function pairedVolumes(){
   const body=get("volumePairRows");
   body.replaceChildren();
   const rows={};
   for(let w=26;w<=38;w++){
     const r=typeof volumePair==="undefined"?null:volumePair?.[w],ref=brainWeeks[w];
     const evidence=(brainOverlap[w]??ref),overlap=evidence?.rows?.[4];
     const centres=brainCentres[w]??ref;
     if(!r||!Array.isArray(r.regional)||r.regional.length!==2||!overlap||
        r.pin!==pins[w]||ref?.pin!==r.pin||centres?.pin!==r.pin||evidence.pin!==r.pin||
        !r.companion||r.companion!==centres.companion||r.step!==ref.step||!(r.step>0)||
        ![r.tissue,r.total,...r.regional].every(n=>Number.isSafeInteger(n)&&n>0)||
        r.total!==ref.counts.slice(1).reduce((a,b)=>a+b,0)||r.tissue!==ref.counts[5]||
        r.shared!==overlap[0]||r.tissue!==overlap[1]||r.regional[0]+r.regional[1]!==overlap[2])continue;
     const points=centres.centres;
     const oriented=Number.isFinite(points?.[49]?.[0])&&Number.isFinite(points?.[50]?.[0])&&
       points[49][0]<67&&points[50][0]>67;
     rows[w]={...r,combined:overlap[2],left:oriented?r.regional[0]:null,right:oriented?r.regional[1]:null};
   }
   // Supplementary table 6 at the pinned atlas revision, central ages in weeks (data/derived/chn_ages.js).
   const ages=chnAges.centralAgesWeeks;
   const adjusted=get("agePairRows");
   adjusted.replaceChildren();
   const sides=get("lateralRows");
   sides.replaceChildren();
   for(const [i,age] of ages.entries()){
     const w=i+26,line=adjusted.insertRow();
     line.insertCell().textContent=w;
     line.insertCell().textContent=age.toFixed(2);
     const lateral=sides.insertRow();
     lateral.insertCell().textContent=w;
     for(const key of ["tissue","combined","left","right"]){
       const cell=(key==="left"||key==="right"?lateral:line).insertCell();
       if(i===0||i===ages.length-1){cell.textContent="—";continue}
       cell.textContent="UNKNOWN";
       if(![w-1,w,w+1].every(j=>rows[j]?.[key]>0)||!(ages[i-1]<age&&age<ages[i+1]))continue;
       const fraction=(age-ages[i-1])/(ages[i+1]-ages[i-1]);
       const share=j=>rows[j][key]/rows[j].total;
       const baseline=(1-fraction)*share(w-1)+fraction*share(w+1);
       const delta=100*(share(w)/baseline-1);
       cell.textContent=(delta>0?"+":"")+delta.toFixed(2)+"%";
     }
     const r=rows[w];
     lateral.insertCell().textContent=r?(r.combined*r.step**3/1000).toFixed(3):"UNKNOWN";
     const ref=typeof brainReference==="function"?brainReference(w,1):null;
     lateral.insertCell().textContent=![26,30,34,38].includes(w)?"—":
       Number.isFinite(ref?.volume)&&ref.volume>0?ref.volume.toFixed(2):"UNKNOWN";
   }
   for(let w=26;w<=38;w++){
     const line=body.insertRow(),r=rows[w];
     line.insertCell().textContent=w;
     if(!r){
       for(let i=0;i<8;i++)line.insertCell().textContent="UNKNOWN";
       continue;
     }
     for(const count of [r.tissue,...r.regional,r.combined,r.shared,r.total])
       line.insertCell().textContent=(count*r.step**3/1000).toFixed(3);
     for(const key of ["tissue","combined"]){
       const cell=line.insertCell(),share=i=>rows[i][key]/rows[i].total;
       if(w===26||w===38)cell.textContent="—";
       else if(!rows[w-1]||!rows[w+1])cell.textContent="UNKNOWN";
       else{
         const delta=100*(2*share(w)/(share(w-1)+share(w+1))-1);
         cell.textContent=(delta>0?"+":"")+delta.toFixed(2)+"%";
       }
     }
   }
 }
 function ventricularSensitivity(){
   const body=get("ventricleRows");
   body.replaceChildren();
   const atlas=typeof ventricleAtlas==="undefined"?null:ventricleAtlas;
   const rotations=typeof rotationAtlas==="undefined"?null:rotationAtlas;
   const fragments=get("fragmentRows");
   fragments.replaceChildren();
   const plausible=p=>p&&[p.total,p.kept,p.parts].every(n=>Number.isSafeInteger(n)&&n>0)&&
     (p.parts===1?p.total===p.kept:p.total-p.kept>=p.parts-1&&p.total-p.kept<=(p.parts-1)*(p.kept-1));
   let prior=null,previousMain=null;
   for(let w=26;w<38;w++){
     const line=body.insertRow(),row=atlas?.records?.[w],d=row?.gaps;
     line.insertCell().textContent=w+" → "+(w+1);
     const valid=Array.isArray(d)&&d.length===17&&Array.from(d).every(v=>Number.isFinite(v)&&v>=0)&&
       [w,w+1].every(i=>{
         const ref=brainCentres[i]??brainWeeks[i];
         return row.step===brainWeeks[i].step&&ref?.pin===pins[i]&&atlas.pins?.[i-26]===pins[i]&&
           ref.companion&&atlas.companions?.[i-26]===ref.companion;
       })&&Array.isArray(row.rotation)&&JSON.stringify(row.rotation)===JSON.stringify(rotations?.records?.[1]?.[w]?.rotation);
     const detail=fragments.insertRow(),regions=row?.regions,source=row?.origin;
     detail.insertCell().textContent=w+" → "+(w+1);
     if(valid&&plausible(source)&&source.total===brainWeeks[w].counts[5]&&
        Array.isArray(regions)&&regions.length===17&&Array.from(regions).every(p=>plausible(p)&&Number.isFinite(p.gap)&&p.gap>=0)&&
        regions[0].total===brainWeeks[w+1].counts[5]){
       const target=regions[0],main=regions.slice(3).map(p=>p.gap);
       const peak=Math.max(...main.map((v,i)=>Math.abs(v-d[i+3])));
       const rises=previousMain?main.filter((v,i)=>v>previousMain[i]).length+" / 14":w===26?"—":"UNKNOWN";
       const removed=p=>p.total-p.kept;
       for(const value of [source.parts+" → "+target.parts,removed(source)+" → "+removed(target),target.gap.toFixed(4),peak.toFixed(4),rises])
         detail.insertCell().textContent=value;
       previousMain=main;
     }else{
       for(let i=0;i<5;i++)detail.insertCell().textContent="UNKNOWN";
       previousMain=null;
     }
     if(!valid){
       for(let i=0;i<5;i++)line.insertCell().textContent="UNKNOWN";
       prior=null;
       continue;
     }
     const shifted=d.slice(3);
     const count=prior?shifted.filter((v,i)=>v>prior[i]).length+" / 14":w===26?"—":"UNKNOWN";
     const range=Math.min(...shifted).toFixed(3)+" – "+Math.max(...shifted).toFixed(3);
     for(const value of [d[0].toFixed(3),range,count,d[1].toFixed(3),d[2].toFixed(3)])
       line.insertCell().textContent=value;
     prior=shifted;
   }
 }
 function rankCases(){
   request++;
   const h=+get("rankGap").value,m=+get("rankModel").value,filter=+get("rankCode").value;
   compareOrigins(h,m,filter);
   pairedVolumes();
   ventricularSensitivity();
   compareShapes(h,filter);
   const rows=[],body=get("rankRows");
   body.replaceChildren();
   let missing=0;
   for(let w=26+h;w+h<=38;w++)for(let c=1;c<=9;c++){
     if(c===4||(filter&&filter!==c))continue;
     const step=brainWeeks[w].step;
     if(boundaryReport(w,h,c,!!m,step).includes("UNKNOWN")){missing++;continue}
     const metrics=["records","reverse"].map(key=>{
       const {squared,hits,samples}=boundaryCheck(i=>tissueBands[key][h][i][c][m],w,h);
       return {ratio:hits/samples,radius:Math.sqrt(squared)*step};
     });
     rows.push({w,c,metrics,score:Math.min(...metrics.map(v=>v.ratio))});
   }
   rows.sort((a,b)=>a.score-b.score);
   rankStatus.textContent=rows.length+" comparisons · "+rows.filter(r=>r.score<.9).length+
     " below 90% in at least one direction · "+missing+" UNKNOWN";
   if(rows.length){
     const origins=new Map();
     for(const {w,score} of rows){
       const group=origins.get(w)??[];
       group.push(score);
       origins.set(w,group);
     }
     const complete=[...origins].filter(([,scores])=>scores.length===(filter?1:8))
       .map(([w,scores])=>({w,mean:scores.reduce((a,b)=>a+b,0)/scores.length}))
       .sort((a,b)=>a.mean-b.mean);
     if(complete.length)rankStatus.textContent+=" · Lowest mean of weaker directions across complete starting weeks · Week "+
       complete[0].w+" ("+(complete[0].mean*100).toFixed(1)+"%).";
   }
   for(const {w,c,metrics} of rows){
     const tr=body.insertRow();
     tr.insertCell().textContent=w+" → "+(w+h);
     tr.insertCell().textContent=names[c];
     for(const v of metrics)tr.insertCell().textContent=(100*v.ratio).toFixed(1)+"% at "+v.radius.toFixed(2)+" millimetres";
     const button=document.createElement("button");
     button.textContent="Load pair";
     button.type="button";
     tr.insertCell().append(button);
     button.onclick=async()=>{
       const id=++request,token=generation,previous=held,selected=part.value;
       rankStatus.textContent="Checking both maps…";
       try{
         const [earlier,later]=await Promise.all([readMap(w),readMap(w+h)]);
         if(id!==request)return;
         if(token!==generation||previous!==held||selected!==part.value){
           rankStatus.textContent="Selection changed. Pair loading cancelled.";
           return;
         }
         age.value=w+h;part.value=c;
         held={week:String(w),data:earlier.out};
         reset();
         get("releaseAtlas").disabled=false;
         data=later.out;counts=later.counts;spacing=later.spacing;
         get("holdAtlas").disabled=get("atlasLargest").disabled=false;
         status.textContent="Atlas week "+age.value+" · Both file fingerprints matched";
         draw();
         get("missLocal").checked=!!m;
         get("missRun").click();
         rankStatus.textContent="Loaded weeks "+w+" and "+age.value+" · "+names[c];
         get("missStatus").scrollIntoView({block:"center"});
       }catch(error){
         if(id===request)rankStatus.textContent="UNKNOWN · "+error.message;
       }
     };
   }
 }
 for(const id of ["rankGap","rankModel","rankCode"])get(id).onchange=rankCases;
 get("rankPanel").ontoggle=()=>{if(get("rankPanel").open)rankCases();else request++};
 age.onchange=reset;
 get("atlasLoad").onclick=()=>load(null);
 file.onchange=()=>{if(file.files.length)load(file.files[0])};
 part.oninput=()=>{weekly();draw()};
 for(const control of [plane,angle,get("atlasClip")])control.oninput=draw;
 reset();
})();
