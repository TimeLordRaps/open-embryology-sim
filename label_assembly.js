"use strict";
// Orthographic grid traversal. Input points and directions are in sample coordinates.
function firstLabel(data,dims,limit,origin,dir,only=null,near=-Infinity,cutAxis=2){
 let enter=-Infinity,exit=Infinity,axis=0;
 for(let a=0;a<3;a++){
   const end=a===cutAxis?limit:dims[a];
   if(dir[a]===0){
     if(origin[a]<0||origin[a]>=end)return null;
     continue;
   }
   const lo=-origin[a]/dir[a],hi=(end-origin[a])/dir[a];
   if(Math.min(lo,hi)>enter){enter=Math.min(lo,hi);axis=a}
   exit=Math.min(exit,Math.max(lo,hi));
 }
 if(near>enter){enter=near;axis=1}
 if(enter>=exit||!Number.isFinite(enter))return null;
 const p=[],next=[],delta=[];
 for(let a=0;a<3;a++){
   const bound=a===cutAxis?limit:dims[a];
   p[a]=Math.max(0,Math.min(bound-1,Math.floor(origin[a]+dir[a]*enter)));
   delta[a]=dir[a]?1/Math.abs(dir[a]):Infinity;
   next[a]=dir[a]?(p[a]+(dir[a]>0?1:0)-origin[a])/dir[a]:Infinity;
 }
 while(enter<exit){
   const t=Math.min(...next);
   const id=data[p[0]+dims[0]*(p[1]+dims[1]*p[2])];
   if(id&&t>enter&&(!only||id===only[0]||id===only[1]))return {id,axis,p,depth:enter};
   if(t>=exit)return null;
   for(let a=0;a<3;a++)if(next[a]===t){
     p[a]+=Math.sign(dir[a]);
     if(p[a]<0||p[a]>=(a===cutAxis?limit:dims[a]))return null;
     next[a]+=delta[a];
     axis=a;
   }
   enter=t;
 }
 return null;
}
function assemblyColor(id,selected){
 if(id===selected)return [49,210,185];
 const hue=id*2.3999632297;
 return [0,2,4].map(offset=>Math.round(161+78*Math.cos(hue+offset)));
}
function contactFrame(samples,spacing){
 const axes=spacing.map((step,i)=>samples.map(s=>(s.point[i]+.5)*step));
 const origin=axes.map(a=>(Math.min(...a)+Math.max(...a))/2);
 const extent=Math.max(24*Math.max(...spacing),1.24*Math.hypot(...axes.map(a=>Math.max(...a)-Math.min(...a))));
 return {origin,extent,rotate:p=>p};
}
function drawContactPoints(ctx,samples,frame,spacing,angle){
 const c=Math.cos(angle),s=Math.sin(angle),u=Math.sin(.38),v=Math.cos(.38);
 ctx.save();ctx.font="bold 13px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
 for(const [i,sample] of samples.entries()){
   const [x,y,z]=sample.point.map((p,j)=>((p+.5)*spacing[j]-frame.origin[j])*384/frame.extent);
   const a=300+c*x-s*z,b=200+s*u*x+v*y+c*u*z;
   const has=result=>sample.screen?.some(v=>v.result===result);
   ctx.fillStyle=!sample.screen||has("UNKNOWN")?"#ffd45b":has("REVERSED")?"#ff81bb":"#75cbff";
   ctx.strokeStyle="#04141d";ctx.lineWidth=2;ctx.beginPath();ctx.arc(a,b,10,0,2*Math.PI);ctx.fill();ctx.stroke();
   ctx.fillStyle="#04141d";ctx.fillText(String(i+1),a,b);
 }
 ctx.restore();
}
function drawAssembly(ctx,data,dims,spacing,selected,angle,limit,frame=null,partner=null,method='',raw=data,palette=null,cutAxis=2){
 if(!Number.isInteger(cutAxis)||cutAxis<0||cutAxis>2)throw RangeError("Invalid cut axis");
 const c=Math.cos(angle),s=Math.sin(angle),u=Math.sin(.38),v=Math.cos(.38);
 const rotate=p=>frame?frame.rotate(p):p;
 const right=rotate([c,0,-s]),down=rotate([s*u,v,c*u]);
 const center=frame?frame.origin.map((n,i)=>n/spacing[i]):dims.map(n=>n/2);
 const only=partner?[selected,partner]:null;
 const ray=rotate([-s*v,u,-c*v]).map((q,i)=>Math.abs(q)<1e-12?0:q/spacing[i]);
 const extent=frame?.extent??Math.hypot(...dims.map((n,i)=>n*spacing[i]));
 const h=Math.min(400,Math.floor(Math.sqrt(24000000/dims.reduce((a,b)=>a+b))/2)*2);
 const w=h*1.5,step=extent/(h*.96);
 const layer=document.createElement("canvas");
 layer.width=w;layer.height=h;
 const out=layer.getContext("2d"),image=out.createImageData(w,h);
 let tested=0,affected=0,unknown=0;
 const colors=new Map(),hits=new Uint16Array(w*h),indices=new Uint32Array(w*h);
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const a=(x+.5-w/2)*step,b=(y+.5-h/2)*step;
   const origin=center.map((q,j)=>q+(a*right[j]+b*down[j])/spacing[j]);
   const hit=firstLabel(data,dims,limit,origin,ray,only,frame?.near,cutAxis);
   if(!hit)continue;
   const {id,axis}=hit;
   hits[i]=id;
   indices[i]=hit.p[0]+dims[0]*(hit.p[1]+dims[1]*hit.p[2]);
   if(!colors.has(id))colors.set(id,id===partner?[255,179,81]:assemblyColor(id,selected));
   let rgb=colors.get(id),light=[.73,1.1,.91][axis];
   if(palette){rgb=palette[id-1];light=1}
   if(method){
     const score=spatialScore(raw,dims,hit.p,method);
     if(score<0)unknown++;
     else{tested++;if(score)affected++}
     light=1;
     rgb=score<0?[139,145,154]:sensitivityColors[method==="smooth"?7*score:score];
   }
   for(let j=0;j<3;j++)image.data[i*4+j]=rgb[j]*light;
   image.data[i*4+3]=255;
 }
 out.putImageData(image,0,0);
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(layer,0,0,600,400);
 const summary=method?" · "+affected+" of "+tested+" tested surface rays changed in at least one trial · "+unknown+" untested":"";
 return {hits,w,h,summary,indices};
}
if(typeof module!=="undefined")module.exports={firstLabel,assemblyColor};
// Nearest block replication for each stride-two sampling origin. Only complete
// blocks support all eight choices. Always inspect the original uncut array.
function spatialScore(raw,[w,h,d],p,method){
 const [x,y,z]=p,plane=w*h,i=x+w*y+plane*z,id=raw[i];
 if(method==="smooth"){
   if(!x||!y||!z||x===w-1||y===h-1||z===d-1)return -1;
   const neighbors=[raw[i-1],raw[i+1],raw[i-w],raw[i+w],raw[i-plane],raw[i+plane]];
   for(let k=0;k<3;k++){
     const candidate=neighbors[k];
     if(candidate===id)continue;
     let n=0;
     for(const other of neighbors)if(candidate===other)n++;
     if(n>=4)return 1;
   }
   return 0;
 }
 const a=x&~1,b=y&~1,c=z&~1;
 if(a+1>=w||b+1>=h||c+1>=d)return -1;
 const base=a+w*b+plane*c;
 let score=0;
 for(let k=0;k<8;k++)if(raw[base+(k&1)+((k>>1)&1)*w+(k>>2)*plane]!==id)score++;
 return score;
}
const sensitivityColors=[[40,105,125],[54,150,161],[114,194,177],[210,222,155],
 [255,198,99],[250,133,78],[241,83,95],[255,67,167]];
function sensitivityControl(root){
 root.innerHTML=`<label>Surface sensitivity<select>
 <option value="">Original colors</option><option value="sample">Sampling disagreement</option>
 <option value="smooth">Smoothing changes</option></select></label>
 <div hidden><div style="display:flex" aria-hidden="true"></div><p></p></div>`;
 const select=root.querySelector("select"),legend=root.querySelector("div");
 function update(){
   const sample=select.value==="sample";
   legend.hidden=!select.value;
   const colors=sample?sensitivityColors:[sensitivityColors[0],sensitivityColors[7]];
   legend.firstElementChild.replaceChildren(...colors.map(rgb=>{
     const cell=document.createElement("span");
     cell.style.cssText="height:10px;flex:1;background:rgb("+rgb.join(",")+")";
     return cell;
   }));
   legend.querySelector("p").textContent=(sample?
     "Blue to pink · 0 to 7 of 8 samples differ from the visible label in its aligned two-by-two-by-two block.":
     "Blue unchanged · pink replaced by a four-of-six neighbor majority.")+
     " Gray marks untested edges. Full original grid, including background. These colors replace label colors and show sensitivity only.";
 }
 select.addEventListener("input",update);
 update();
 return select;
}
if(typeof module!=="undefined")module.exports.spatialScore=spatialScore;

function routeInspector(data,dims,spacing,path,section,neighbors,jump,simulate,publishedDepth=null){
 const {nodes,comparison}=section.trace;
 const seed=nodes.map(n=>{
   const i=path[n.step];
   return [i%dims[0],Math.floor(i/dims[0])%dims[1],Math.floor(i/(dims[0]*dims[1]))];
 });
 const fit=comparison.trials.find(t=>t.weight===comparison.selectedWeight);
 const active=fit?.cells??seed;
 const panel=document.createElement("details");
 panel.dataset.routeView=section.label;
 panel.innerHTML='<summary>Inspect in 3D · label '+section.label+'</summary>'+
   '<label>Along route <input type="range" min="0" max="'+(nodes.length-1)+'"></label>'+
   '<label>Rotation in degrees <input type="range" min="-180" max="180" value="30" step="5"></label>'+
   '<label>Context <select></select></label><label><input type="checkbox"> Focus on station</label>'+
   '<label>Surface opacity (%) <input data-opacity type="range" min="0" max="100" value="75"></label>'+
   '<label><input data-cut type="checkbox"> Cut tissue at current station</label>'+
   '<label><input data-depth type="checkbox" checked> Fade paths behind tissue</label>'+
   '<canvas width="600" height="400" style="width:100%;height:auto;background:#081722" aria-label="Projected grid paths and reconstructed label surfaces"></canvas>'+
   '<p>Teal surface · selected label. Amber · context label. Dashed white · original walk. '+(fit?'Pink · experimental path.':'Original retained.')+' Ring · current station. The ring stays visible. Cutting removes tissue in front of the station plane and preserves both paths. Depth overlap does not establish contact.</p>'+
   '<label><input data-oxygen-route type="checkbox"> Synthetic oxygen at route stations</label>'+
   '<label>Oxygen solver <select data-solver><option value="0">Scenario comparison</option><option value="16">Adaptive only · 16 cells per side</option><option value="32">Adaptive only · 32 cells per side</option><option value="16+">16 cells per side · extra layer</option><option value="32+">32 cells per side · extra layer</option><option value="-1">Source route · fine grid (8 batches)</option><option value="-2">Extended source route · fine grid (24 batches)</option><option value="overlap">16 cells · compare overlapping windows</option><option value="check">16 cells · extra layer + uniform check</option><option value="selective">16 cells · refine by discrepancy</option><optgroup label="16 cells · spacing-based layers · diffusivity"><option value="reach5">5 square micrometres per second</option><option value="reach">10 square micrometres per second</option><option value="reach20">20 square micrometres per second</option></optgroup></select></label><label hidden><input type="checkbox" data-pair-grids> Check branches on both grids (up to 24 solves)</label><label hidden><input type="checkbox" data-pair-depths> Include both depth assumptions (up to 48 solves total)</label><label hidden><input type="checkbox" data-extend-reach> Refine one more face layer</label><label hidden><input type="checkbox" data-route-depth> Use published depth for transport only</label><label hidden><input type="checkbox" data-space-check> Check uniform grid</label><label hidden><input type="checkbox" data-time-check> Check half time step</label><label hidden><input type="checkbox" data-branches> Compare boundary and loss</label>'+
   '<div data-series hidden><label>Elapsed time in seconds <input data-time type="range" min="0" max="16" value="16"></label>'+
   '<label><input data-spread type="checkbox"> Colour by difference between loss scenarios</label>'+
   '<svg viewBox="0 0 600 128" style="width:100%;background:#081722" role="img" aria-label="Synthetic oxygen at the ring over one second. Shaded range across three loss rates and white baseline."></svg>'+
   '<p>Ring concentration in micromoles per litre · white line for loss of 0.10 per second. Shading spans 0.05 to 0.15 per second. Scenario range only, no assigned probabilities.</p></div>'+
   '<label hidden>Window view <select data-window-view><option value="spread">Spread across crops</option><option value="joined">Joined concentration</option><option value="change">Largest change from a crop</option><option value="expanded">Expanded concentration</option><option value="padding">Change after expansion</option><option value="successive">Second expansion step</option><option value="resolution">Spatial resolution change</option><option value="fineRoute">Fine grid change · 4 to 8</option></select></label><div data-route-screen hidden><label>Route colours <select data-screen-effect><option value="">Concentration</option><option value="loss">Loss</option><option value="boundary">Boundary</option><option value="joint">Both changes</option><option value="interaction">Interaction</option></select></label>'+
   '<canvas data-screen-map width="900" height="248" style="display:block;width:100%;height:auto" role="img"></canvas><p data-screen-key></p></div>'+
   '<p data-oxygen-note style="white-space:pre-line" hidden></p><details data-effects hidden><summary>Separate loss, diffusion and depth effects</summary><p>At the ring in the larger window, change loss from 0.10 to 0.15 per second, diffusivity from 10 to 20 square micrometres per second, or depth spacing as shown. Fixed cell indices. Signed changes in micromoles per litre. Interactions show the additional change when factors vary together.</p><label><input type="checkbox" data-refine-route> Compare finer time steps</label><pre style="white-space:pre-wrap"></pre><label><input type="checkbox" data-spatial-route> Compare finer spatial grids</label><p data-grid-result hidden></p></details>'+
   '<output></output> <button type="button">Inspect station in slices</button>';
 const [station,rotation,focus]=panel.querySelectorAll("input");
 const oxygen=panel.querySelector("[data-oxygen-route]"),note=panel.querySelector("[data-oxygen-note]");
 const series=panel.querySelector("[data-series]"),time=panel.querySelector("[data-time]"),spread=panel.querySelector("[data-spread]");
 const opacity=panel.querySelector("[data-opacity]"),cut=panel.querySelector("[data-cut]"),depth=panel.querySelector("[data-depth]");
 const select=panel.querySelector("select"),ctx=panel.querySelector("canvas").getContext("2d");
 select.add(new Option("Selected label only",section.label));
 for(const id of new Set(neighbors))if(id!==section.label)select.add(new Option("Label "+id,id));
 const frame=contactFrame([...seed,...active].map(point=>({point})),spacing);
 // This panel owns immutable label data and spacing. Only the last surface is retained.
 let surfaceKey=null,surface=null,pending=null;
 function cancelStation(){
   if(pending)pending.cancel();
   pending=null;
   delete note.dataset.pending;
 }
 function render(){
   if(!panel.open){cancelStation();surfaceKey=surface=null;return}
   const k=station.valueAsNumber,p=active[k],angle=rotation.valueAsNumber*Math.PI/180;
   const view=focus.checked?contactFrame([{point:p}],spacing):frame;
   const c=Math.cos(angle),s=Math.sin(angle),u=Math.sin(.38),v=Math.cos(.38);
   function project(cell){
     const [x,y,z]=cell.map((n,j)=>((n+.5)*spacing[j]-view.origin[j])*384/view.extent);
     return [300+c*x-s*z,200+s*u*x+v*y+c*u*z];
   }
   ctx.clearRect(0,0,600,400);
   const direction=[-s*v,u,-c*v],ray=direction.map((q,j)=>Math.abs(q)<1e-12?0:q/spacing[j]);
   const distance=q=>direction.reduce((t,d,j)=>t+d*((q[j]+.5)*spacing[j]-view.origin[j]),0);
   const near=cut.checked?distance(p):-Infinity,alpha=opacity.valueAsNumber/100;
   ctx.save();ctx.globalAlpha=alpha;
   const key=JSON.stringify([angle,view.origin,view.extent,near,select.value]);
   if(surfaceKey!==key){
     surface=document.createElement("canvas");
     surface.width=600;surface.height=400;
     drawAssembly(surface.getContext("2d"),data,dims,spacing,section.label,angle,dims[2],{...view,near},Number(select.value));
     surfaceKey=key;
   }
   ctx.drawImage(surface,0,0);
   ctx.restore();
   const visibility=new Map();
   function hidden(q){
     if(!depth.checked)return false;
     if(!visibility.has(q)){
       const hit=firstLabel(data,dims,dims[2],q.map(n=>n+.5),ray,[section.label,Number(select.value)],near-distance(q));
       visibility.set(q,!!hit&&hit.depth< -1e-7);
     }
     return visibility.get(q);
   }
   ctx.save();ctx.lineJoin="round";
   function line(points,color,width,dash){
     ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width;
     let faded=null,length=0;
     for(let i=1;i<points.length;i++){
       const a=points[i-1],b=points[i],da=distance(a),db=distance(b);
       const t=(near-da)/(db-da);
       const split=t>0&&t<1?[a,a.map((n,j)=>n+t*(b[j]-n)),b]:[a,b];
       for(let j=1;j<split.length;j++){
         const start=split[j-1],end=split[j],x=project(start),y=project(end);
         const behind=hidden(start.map((n,k)=>(n+end[k])/2));
         if(behind!==faded){
           if(faded!==null)ctx.stroke();
           faded=behind;ctx.globalAlpha=faded?1-alpha:1;
           ctx.lineDashOffset=-length;ctx.beginPath();ctx.moveTo(...x);
         }
         ctx.lineTo(...y);length+=Math.hypot(y[0]-x[0],y[1]-x[1]);
       }
     }
     ctx.stroke();ctx.globalAlpha=1;
   }
   if(fit){line(active,"#081722",6,[]);line(active,"#ff70ac",4,[])}
   line(seed,"#081722",3,[5,5]);line(seed,"#ffffff",1.6,[5,5]);
   const screenPanel=panel.querySelector("[data-route-screen]");
   screenPanel.hidden=true;
   const colors={AGREES:"#61dbb7",GRID_DEPENDENT:"#f8bb58",DEPTH_DEPENDENT:"#78adff",
     BOTH_DEPENDENT:"#fa81b8",UNRESOLVED:"#77839b",UNKNOWN:"#c3a1f6"};
   function drawSamples(samples,showSpread,screen=null){
     samples.forEach((n,i)=>{
       if(n===null)return;
       const t=showSpread?n/0.1:(n-0.85)/0.15;
       ctx.globalAlpha=hidden(active[i])?1-alpha:1;
       ctx.fillStyle=screen?colors[screen[i]]:"hsl("+(260-205*t)+",95%,65%)";
       ctx.strokeStyle="#081722";ctx.lineWidth=1;ctx.beginPath();ctx.arc(...project(active[i]),3.5,0,2*Math.PI);ctx.fill();ctx.stroke();
     });
     ctx.globalAlpha=1;
   }
   const solver=panel.querySelector("[data-solver]"),mode=solver.value;
   const overlap=mode==="overlap";
   const windowView=panel.querySelector("[data-window-view]");
   windowView.closest("label").hidden=true;
   const reach=["reach","reach5","reach20"].includes(mode);
   const pairToggle=panel.querySelector("[data-pair-grids]");
   pairToggle.closest("label").hidden=!reach;
   const pairGrids=reach&&pairToggle.checked;
   const depthPairToggle=panel.querySelector("[data-pair-depths]");
   depthPairToggle.closest("label").hidden=!pairGrids||!publishedDepth;
   const pairDepths=!!(pairGrids&&publishedDepth&&depthPairToggle.checked);
   const extendToggle=panel.querySelector("[data-extend-reach]");
   extendToggle.closest("label").hidden=!reach;
   const extendReach=reach&&!pairGrids&&extendToggle.checked;
   const depthToggle=panel.querySelector("[data-route-depth]");
   depthToggle.closest("label").hidden=!reach||!publishedDepth;
   const usePublishedDepth=!!(reach&&publishedDepth&&depthToggle.checked);
   const branchToggle=panel.querySelector("[data-branches]");
   branchToggle.closest("label").hidden=!reach;
   const branches=pairGrids||(reach&&branchToggle.checked);
   const spaceToggle=panel.querySelector("[data-space-check]");
   spaceToggle.closest("label").hidden=!reach;
   const timeToggle=panel.querySelector("[data-time-check]");
   timeToggle.closest("label").hidden=!reach;
   const timeCheck=pairGrids||(reach&&timeToggle.checked);
   for(const control of [extendToggle,branchToggle,spaceToggle,timeToggle])
     control.closest("label").hidden=!reach||pairGrids;
   const diffusivity=mode==="reach5"?5:mode==="reach20"?20:10;
   const selective=mode==="selective",compareUniform=pairGrids||selective||mode==="check"||(reach&&spaceToggle.checked),extraLayer=(!reach&&compareUniform)||mode.endsWith("+"),widthOnly=(overlap||reach||compareUniform)?16:Number(extraLayer?mode.slice(0,-1):mode);
   const effects=panel.querySelector("[data-effects]");
   effects.hidden=series.hidden=note.hidden=!oxygen.checked;
   effects.hidden=!oxygen.checked||!!widthOnly;
   spread.closest("label").hidden=series.querySelector("p").hidden=!!widthOnly;
   series.querySelector("svg").style.display=widthOnly?"none":"";
   if(pending&&(!oxygen.checked||pending.k!==k||pending.mode!==mode||pending.pairDepths!==pairDepths||pending.pairGrids!==pairGrids||pending.extendReach!==extendReach||pending.usePublishedDepth!==usePublishedDepth||pending.branches!==branches||pending.timeCheck!==timeCheck||pending.compareUniform!==compareUniform))cancelStation();
   if(!oxygen.checked)delete section.trace.oxygen;
   else if(widthOnly){
     try{
       if(section.trace.oxygen?.station!==k||section.trace.oxygen.widthOnly!==widthOnly||!!section.trace.oxygen.extraLayer!==extraLayer||!!section.trace.oxygen.compareUniform!==compareUniform||!!section.trace.oxygen.selective!==selective||!!section.trace.oxygen.overlap!==overlap||!!section.trace.oxygen.pairDepths!==pairDepths||!!section.trace.oxygen.pairGrids!==pairGrids||!!section.trace.oxygen.extendReach!==extendReach||(section.trace.oxygen.depthAssumption==="publishedDepth")!==usePublishedDepth||!!section.trace.oxygen.branches!==branches||!!section.trace.oxygen.timeCheck!==timeCheck||!!section.trace.oxygen.reachLayers!==reach||(reach&&section.trace.oxygen.diffusivitySquareMicrometresPerSecond!==diffusivity)){
         delete section.trace.oxygen;
         note.textContent=widthOnly<0?"Computing source route · up to "+(widthOnly===-2?24:8)+" batches…":
           "Computing adaptive oxygen for step "+nodes[k].step+"…";
         if(!pending){
           const job=simulate(active,k,false,false,widthOnly,extraLayer,compareUniform,selective,reach,diffusivity,timeCheck,branches,usePublishedDepth,extendReach,pairGrids,pairDepths,overlap);
           pending=Object.assign(job,{k,mode,timeCheck,compareUniform,branches,usePublishedDepth,extendReach,pairGrids,pairDepths});
           note.dataset.pending="true";
           const current=()=>pending===job&&panel.isConnected&&panel.open&&oxygen.checked&&
             station.valueAsNumber===k&&solver.value===mode&&(!reach||(pairToggle.checked===pairGrids&&(!pairGrids||!publishedDepth||depthPairToggle.checked===pairDepths)&&
             (!publishedDepth||depthToggle.checked===usePublishedDepth)&&(pairGrids||
             (extendToggle.checked===extendReach&&branchToggle.checked===branches&&
              timeToggle.checked===timeCheck&&spaceToggle.checked===compareUniform))));
           job.result.then(result=>{
             if(!current()){if(pending===job)cancelStation();return}
             cancelStation();
             section.trace.oxygen=result;
             render();
           },error=>{
             if(!current()){if(pending===job)cancelStation();return}
             cancelStation();series.hidden=true;
             note.textContent="Adaptive oxygen unavailable · "+error.message;
           });
         }
       }else{
       const trial=section.trace.oxygen,index=time.valueAsNumber,frame=trial.frames[index];
       trial.display={index,seconds:frame.seconds,quantity:overlap?"window spread":diffusivity===10?"adaptive baseline":"adaptive diffusivity scenario"};
       time.setAttribute("aria-valuetext",frame.seconds+" seconds");
       const selector=screenPanel.querySelector("select");
       screenPanel.hidden=!frame.routeScreen;
       for(const option of selector.options)option.disabled=!!option.value&&!frame.routeScreen?.[option.value];
       if(frame.routeScreen&&selector.selectedOptions[0]?.disabled)selector.value="";
       const effect=frame.routeScreen&&selector.value;
       const screen=frame.routeScreen?.[effect];
       if(widthOnly===-1||widthOnly===-2){
         const {probe}=trial.stats;
         const [coarse,middle,finest]=probe.levels;
         trial.display.quantity="Source route · "+finest+" subdivisions per axis";
         drawSamples(frame.samples,false);
         screenPanel.hidden=true;
         note.textContent="Source route · "+probe.covered+" of "+probe.eligible+" positions in "+probe.batches.length+
           (probe.batches.length===1?" batch":" batches")+(probe.reason?" · "+probe.reason:"")+
           ". Unsampled positions are uncolored. Reflecting source boundaries."+
           "\nRing at "+frame.seconds+(frame.seconds===1?" second":" seconds")+" · "+coarse+", "+middle+" and "+finest+" subdivisions per axis · "+
           probe.values.map(series=>series[index].toPrecision(10)).join(" → ")+" micromoles per litre."+
           (probe.fallback?"\nEight subdivisions unavailable · "+probe.fallback.reason+". Showing four per axis.":"")+
           "\nViolet to yellow shows the finest concentration from 0.85 to 1 micromoles per litre. Synthetic transport with assumed scale. No physiological measurements.";
       }else{
       if(overlap){
         const comparison=trial.stats.overlap;
         windowView.closest("label").hidden=!frame.union;
         windowView.options[2].disabled=!comparison.union.matchedSteps;
         windowView.options[3].disabled=!frame.expanded;
         windowView.options[4].disabled=!comparison.expanded.matchedSteps;
         windowView.options[5].disabled=!frame.lastChange;
         windowView.options[6].disabled=!frame.union?.gridChange;
         windowView.options[7].disabled=frame.union?comparison.union.spatial.probe.status!=="SOLVED":true;
         if(!frame.union||windowView.selectedOptions[0].disabled)windowView.value="spread";
         trial.display.quantity=windowView.selectedOptions[0].textContent;
         if(windowView.value==="expanded")drawSamples(frame.expanded.samples,false);
         else if(windowView.value==="fineRoute"){
           const {slots,byLevel,peak}=comparison.union.spatial.probe;
           drawSamples(slots.map(j=>j===null?null:peak?
             0.1*Math.abs(byLevel[2][j][index]-byLevel[1][j][index])/peak:0),true);
         }
         else if(windowView.value==="resolution"){
           const scale=comparison.union.spatial.peak.value;
           drawSamples(frame.union.gridChange.map(v=>v===null?null:scale?0.1*v/scale:0),true);
         }
         else if(windowView.value==="successive"){
           const scale=comparison.sensitivity.peak;
           drawSamples(frame.lastChange.map(v=>v===null?null:scale?0.1*v/scale:0),true);
         }else if(windowView.value==="padding"){
           const scale=comparison.expanded.peak.value;
           drawSamples(frame.expanded.change.map(v=>v===null?null:scale?0.1*v/scale:0),true);
         }else if(windowView.value==="joined")drawSamples(frame.union.samples,false);
         else{
           const change=windowView.value==="change";
           const peak=(change?comparison.union:comparison).peak?.value;
           const differences=change?frame.union.maxCropChange:frame.windowSpread;
           drawSamples(differences.map(v=>v===null?null:peak?0.1*v/peak:0),true);
         }
       }else drawSamples(frame.samples,false,screen);
       const map=screenPanel.querySelector("canvas"),legend=screenPanel.querySelector("p");
       map.hidden=legend.hidden=!screen;
       map.style.display=screen?"block":"none";
       if(screen){
         trial.display.routeEffect=effect;
         const g=map.getContext("2d"),x0=74,y0=34,dx=805/screen.length,dy=11;
         g.fillStyle="#091925";g.fillRect(0,0,map.width,map.height);
         g.font="15px system-ui";g.fillStyle="#dbe9f4";
         g.fillText("Seconds by route position   /   "+selector.selectedOptions[0].textContent, x0,22);
         g.textAlign="right";g.fillText("Ring "+(k+1)+" of "+screen.length,878,22);
         trial.frames.forEach((row,i)=>{
           if(i%4===0){g.fillStyle="#c3d4e4";g.fillText(row.seconds.toFixed(2),65,y0+i*dy+10)}
           row.routeScreen[effect].forEach((status,j)=>{
             g.fillStyle=status===null?"#203344":colors[status];
             g.fillRect(x0+j*dx,y0+i*dy,Math.max(1,dx-1),dy-1);
           });
         });
         g.textAlign="left";g.strokeStyle="white";g.lineWidth=1.5;
         g.strokeRect(x0,y0+index*dy,805,dy);g.strokeRect(x0+k*dx,y0,dx,17*dy);
         const names={AGREES:"Consistent",GRID_DEPENDENT:"Grid",DEPTH_DEPENDENT:"Depth",BOTH_DEPENDENT:"Both",UNRESOLVED:"Unresolved",UNKNOWN:"Unknown"};
         const present=Object.keys(names).filter(s=>trial.frames.some(f=>f.routeScreen[effect].includes(s)));
         let left=x0;
         for(const s of present){
           const text=names[s]+" "+screen.filter(v=>v===s).length;
           g.fillStyle=colors[s];g.fillRect(left,231,10,10);g.fillStyle="#e0ebf4";g.fillText(text,left+15,242);
           left+=g.measureText(text).width+36;
         }
         const coverage=trial.stats.sensitivity.depthPair.routeCoverage;
         legend.textContent=coverage.inWindow+" of "+coverage.positions+" route positions in this window · "+
           coverage.uniqueCells+" distinct cells. Dark gaps are outside. White outlines mark the ring and selected time. Counts apply to that time.";
         map.setAttribute("aria-label",selector.selectedOptions[0].textContent+" across 17 times. "+legend.textContent+" "+
           present.map(s=>names[s]+" "+screen.filter(v=>v===s).length).join(", "));
       }
       note.textContent="Adaptive only · "+(reach?"spacing-based layers · "+trial.reachLayers+(extendReach?" requested including one extra · ":" requested · ")+trial.stats.steps+" time steps · diffusivity "+diffusivity+" square micrometres per second · ":trial.stats.refinement?.decision==="refined"?"selectively refined · ":extraLayer?"interface plus one layer · ":"interface · ")+trial.stats.activeCells+" active cells · "+frame.seconds+
         (frame.seconds===1?" second":" seconds")+" · "+frame.samples[k].toPrecision(8)+" micromoles per litre at ring. "+(screen?"Route colours show numerical agreement. ":"Violet to yellow · 0.85 to 1 micromoles per litre. ")+
         frame.samples.filter(v=>v!==null).length+" of "+active.length+" stations in window. Synthetic "+(diffusivity===10?"baseline":"diffusivity scenario")+", reflecting boundaries and assumed scale. No physiological measurements. ";
       if(reach)note.textContent+="\nTransport depth · "+trial.spacingMicrometres[2].toPrecision(6)+
         " micrometres · "+(usePublishedDepth?"published depth assumed · display retains sample-centre geometry":
         "sample-centre spacing assumed")+" · mapping unverified.\n";
       const check=frame.uniformComparison;
       note.textContent+=check?"Uniform grid comparison · ring difference "+
         Math.abs(frame.samples[k]-check.samples[k]).toExponential(3)+" · maximum "+
         check.maximum.toExponential(3)+" · root mean square "+check.rootMeanSquare.toExponential(3)+
         " micromoles per litre across "+check.count+" active source cells. Same solver and time steps.":"No uniform reference computed.";
       if(reach){
         const spatial=trial.stats.sensitivity.spatial;
         if(spatial.status==="UNKNOWN")note.textContent+=" Spatial sensitivity unknown · "+spatial.reason+".";
         if(spatial.status==="COMPARED")note.textContent+=" Spatial peak across 17 frames "+
           spatial.peak.toExponential(3)+" micromoles per litre at "+spatial.firstPeakSeconds+" seconds.";
         note.textContent+="\n";
         const temporal=trial.stats.timeCheck;
         if(!temporal)note.textContent+=" Time-step sensitivity unchecked.";
         else if(temporal.status==="UNKNOWN")note.textContent+=" Time-step sensitivity unknown · finer solve exceeds work budget.";
         else note.textContent+=" Half time step · "+temporal.fineSteps+" steps · ring change "+
           Math.abs(frame.samples[k]-frame.timeCheck.samples[k]).toExponential(3)+" · current maximum "+
           frame.timeCheck.maximum.toExponential(3)+" · peak across 17 frames "+temporal.peak.toExponential(3)+
           " micromoles per litre. Changes are not error bounds.";
       }
       if(branches){
         const info=trial.stats.branches;
         const labels={loss:"Loss",boundary:"Boundary",joint:"Both",interaction:"Interaction"};
         const status={NEAR_ZERO:"near zero",DIRECTION_UNRESOLVED:"direction unresolved",
           CHANGE_AS_LARGE:"change at least as large as effect",INCOMPLETE:"checks incomplete",
           SAME_DIRECTION:"same direction in both checks"};
         note.textContent+="\nRing changes in micromoles per litre · loss 0.10 to 0.15 per second · "+
           (info.added?"expand loss region by "+info.added+" face-adjacent cells.":"boundary unknown · "+info.reason+".");
         for(const [key,e] of Object.entries(frame.effects)){
           const tally=Object.entries(info.postStartCounts[key]).map(([reason,count])=>
             count+" "+status[reason]).join(", ");
           note.textContent+="\n"+labels[key]+"  "+(e.value>0?"+":"")+e.value.toExponential(3)+
             (e.largestChange===null?"":" · largest refinement change "+e.largestChange.toExponential(3))+
             " · "+status[e.status]+(pairGrids?".":". Across 16 frames after start · "+tally+".");
         }
         if(pairDepths){
           const report=trial.stats.sensitivity.depthPair;
           if(report.status==="UNKNOWN")note.textContent+="\nJoint comparison unknown · "+report.reason+".";
           else{
             const names={AGREES:"consistent direction",GRID_DEPENDENT:"grid-dependent",
               DEPTH_DEPENDENT:"depth-dependent",BOTH_DEPENDENT:"grid and depth dependent",
               UNKNOWN:"unknown",UNRESOLVED:"unresolved"};
             note.textContent+="\nTwo grids at depths "+trial.spacingMicrometres[2].toPrecision(6)+" and "+
               report.alternateSpacing[2].toPrecision(6)+" micrometres · shifts in micromoles per litre.";
             for(const [key,row] of Object.entries(frame.depthPair)){
               const summary=Object.entries(report.postStartCounts[key]).map(([s,n])=>n+" "+names[s]).join(", ");
               note.textContent+="\n"+labels[key]+" · "+names[row.status]+" now · largest depth shift "+
                 row.maximumDepthShift.toExponential(3)+" · 16 frames after start · "+summary+".";
             }
           }
         }else if(pairGrids){
           const pair=trial.stats.gridPair;
           if(pair.status==="UNKNOWN")note.textContent+="\nTwo-grid comparison unknown · "+pair.reason+".";
           else{
             const names={AGREES:"consistent direction",GRID_DEPENDENT:"grid-dependent",UNRESOLVED:"unresolved",UNKNOWN:"unknown"};
             note.textContent+="\nOriginal versus one more layer · "+pair.extraStats.activeCells+" cells on second grid.";
             for(const [key,row] of Object.entries(frame.gridPair)){
               const tally=Object.entries(pair.postStartCounts[key]).map(([s,n])=>n+" "+(s==="AGREES"?"consistent":names[s])).join(", ");
               note.textContent+="\n"+labels[key]+" · "+names[row.status]+" now · "+tally+" across 16 frames after start.";
             }
           }
         }
         note.textContent+="\nNumerical checks only. No branch probabilities or error bounds.";
       }
       if(overlap){
         const report=trial.stats.overlap,peak=report.peak;
         note.textContent="Reflecting windows · "+report.windows.length+" distinct crops · uniform subdivision · "+
           frame.seconds+(frame.seconds===1?" second":" seconds")+" · synthetic transport with assumed scale. ";
         const union=report.union,expanded=report.expanded;
         if(windowView.value==="expanded")
           note.textContent+="Expanded concentration at ring "+frame.expanded.samples[k].toPrecision(8)+" micromoles per litre.";
         else if(windowView.value==="fineRoute"){
           const {values,covered,slots,peak,eligible,batches,reason}=union.spatial.probe;
           note.textContent+="Fine grid change · 4 versus 8 subdivisions per axis. Continuous-time calculation at "+
             covered+" of "+slots.length+" route positions. Unsampled positions are uncolored."+
             "\nJoined grid · "+covered+" of "+eligible+" positions across "+batches.length+
             (batches.length===1?" batch":" batches")+(reason?" · "+reason:"")+"."+
             "\nRing change "+Math.abs(values[2][index]-values[1][index]).toExponential(3)+
             " micromoles per litre. Violet to yellow spans zero to "+peak.toExponential(3)+
             " micromoles per litre across sampled positions and times. Spatial convergence unknown.";
         }
         else if(windowView.value==="resolution"){
           const {peak,steps,probe}=union.spatial;
           note.textContent+="Spatial resolution at ring · 2 versus 4 subdivisions per axis, "+steps+" matched time steps."+
             "\nConcentration "+frame.union.coarseSamples[k].toPrecision(9)+" versus "+frame.union.samples[k].toPrecision(9)+
             " micromoles per litre. Absolute change "+frame.union.gridChange[k].toExponential(3)+" micromoles per litre."+
             "\nViolet to yellow spans zero to "+peak.value.toExponential(3)+" micromoles per litre across all frames. "+
             "Peak at position "+(peak.position+1)+" at "+peak.seconds+(peak.seconds===1?" second":" seconds")+". This difference does not bound error.";
           if(probe.status==="SOLVED"){
             const [a,b,c]=probe.values.map(series=>series[index]);
             note.textContent+="\nSelected ring · continuous-time calculation at 2, 4 and 8 subdivisions per axis. "+
               [a,b,c].map(v=>v.toPrecision(10)).join(" → ")+" micromoles per litre."+
               "\nAbsolute changes "+Math.abs(b-a).toExponential(3)+" then "+Math.abs(c-b).toExponential(3)+
               " micromoles per litre. Spatial convergence unknown.";
           }else note.textContent+="\nFiner ring calculation unavailable · "+probe.reason+".";
         }
         else if(windowView.value==="successive"){
           const {trend,counts,peak}=report.sensitivity;
           note.textContent+="Second expansion step at ring "+frame.lastChange[k].toExponential(3)+
             " micromoles per litre. Violet to yellow spans zero to "+peak.toExponential(3)+" micromoles per litre."+
             "\nRing peak changes for successive layers "+trend[k].firstPeak.toExponential(3)+" then "+
             trend[k].lastPeak.toExponential(3)+" micromoles per litre. Across shared positions "+counts.smaller+
             " smaller, "+counts.larger+" larger, "+counts.unresolved+" unresolved. This compares box sizes at four subdivisions per axis. Finer grids can change the result. Convergence unknown.";
         }
         else if(windowView.value==="padding")
           note.textContent+="Absolute change after expansion at ring "+frame.expanded.change[k].toExponential(3)+
             " micromoles per litre. Violet to yellow spans zero to "+expanded.peak.value.toExponential(3)+" micromoles per litre.";
         else if(windowView.value==="joined")
           note.textContent+="Joined concentration at ring "+frame.union.samples[k].toPrecision(8)+
             " micromoles per litre. Violet to yellow spans 0.85 to 1 micromoles per litre.";
         else if(windowView.value==="change")
           note.textContent+="Largest absolute crop change at ring "+frame.union.maxCropChange[k].toExponential(3)+
             " micromoles per litre. Violet to yellow spans zero to the trajectory peak "+union.peak.value.toExponential(3)+
             " at position "+(union.peak.position+1)+" after "+union.peak.seconds+" seconds.";
         else if(report.status==="UNKNOWN")note.textContent+="Window sensitivity unknown · "+report.reason+".";
         else note.textContent+=report.coverage.filter(n=>n>1).length+" of "+active.length+
           " route positions shared. Ring spread "+frame.windowSpread[k].toExponential(3)+
           " micromoles per litre. Peak "+peak.value.toExponential(3)+" at position "+(peak.position+1)+
           " after "+peak.seconds+" seconds. Violet to yellow spans zero to the trajectory peak. Only shared positions are colored.";
         if(frame.union)note.textContent+="\nJoined domain · "+union.dimensionsXYZ.join(" × ")+
           " source grid · "+union.sourceCells+" included cells · "+frame.union.amountAttomoles.toPrecision(7)+
           " attomoles remaining · final balance residual "+union.residualAttomoles.toExponential(2)+" attomoles."+
           (union.matchedSteps?"":" Crop changes unavailable · different time steps.");
         else note.textContent+=" Joined domain unavailable · "+union.reason+".";
         note.textContent+=frame.expanded?"\nExpanded domain · "+expanded.scope.dimensionsXYZ.join(" × ")+
           " · "+expanded.covered+" route positions ("+expanded.added+" added)."+(expanded.matchedSteps?"":" Different time steps."):
           " Expansion unavailable · "+expanded.reason+".";
         note.textContent+=" Reflecting outer boundary. No physiological measurements.";
       }
       }
       const audit=trial.stats.refinement;
       if(audit)note.textContent+=" Refinement · "+audit.decision+" · "+audit.flagged+
         " cells exceeded 0.00001 micromoles per litre over 17 frames. Numerical experiment only.";
       }
     }catch(error){
       delete section.trace.oxygen;series.hidden=true;
       note.textContent="Adaptive oxygen unavailable · "+error.message;
     }
   }
   else try{
     const refine=effects.querySelector("[data-refine-route]").checked;
     const spatial=effects.querySelector("[data-spatial-route]").checked;
     const gridNote=effects.querySelector("[data-grid-result]");
     gridNote.hidden=!spatial;
     if(section.trace.oxygen?.station!==k||section.trace.oxygen.widthOnly||section.trace.oxygen.refine!==refine||section.trace.oxygen.spatial!==spatial)
       section.trace.oxygen=simulate(active,k,refine,spatial);
     const trial=section.trace.oxygen,scenarios=trial.runs[1].scenarios;
     const frames=scenarios[1].frames;
     if(+time.max!==frames.length-1){time.max=frames.length-1;time.value=time.max}
     const index=time.valueAsNumber,frame=frames[index],base=frame.samples;
     trial.display={index,seconds:frame.seconds,quantity:spread.checked?"scenario range":"baseline"};
     time.setAttribute("aria-valuetext",frame.seconds+" seconds");
     if(spatial){
       const levels=trial.runs[0].gridStudy.levels;
       gridNote.textContent="Fixed 16-cell window · baseline ring volume at "+frame.seconds+" seconds. One, eight and 64 subcells per source cell give "+
         levels.map(l=>l.samples[index].toFixed(10)).join(" / ")+" micromoles per litre. At one second, root mean square changes across active source cells are "+
         levels.slice(1).map(l=>l.finalDifference.rootMeanSquare.toExponential(4)).join(" / ")+" micromoles per litre. Labels replicated. Continuum error unknown.";
       const check=levels.at(-1).timeCheck,delta=check.spatialChange;
       const share=delta.edgeFraction===null?"undefined":(100*delta.edgeFraction).toFixed(2)+"%";
       gridNote.textContent+=" With "+check.steps+" time steps, the last grid change is "+delta.rootMeanSquare.toExponential(4)+
         " micromoles per litre. Doubling time steps alone changes the finest grid by "+check.change.rootMeanSquare.toExponential(4)+
         " micromoles per litre. Cells sharing a face across different loss rates account for "+share+
         " of the squared grid change ("+delta.edgeCount+" of "+delta.count+" active cells).";
       const local=trial.runs[0].gridStudy.adaptive;
       gridNote.textContent+=" Interface refinement uses "+local.activeCells+" active cells versus "+local.uniformActiveCells+
         " on the uniform fine grid. At one second the root mean square difference is "+local.difference.rootMeanSquare.toExponential(4)+
         " micromoles per litre. Experimental comparison only.";
     }
     const comparisonData=trial.runs[1].contrasts;
     const levels=[comparisonData,...(comparisonData.refinements??[])];
     const depthText=i=>comparisonData.trials[i].spacingMicrometres[2].toPrecision(7);
     effects.querySelector("pre").textContent="Assumed depth "+depthText(0)+" → "+depthText(4)+" micrometres. Mapping unknown.\n"+
       "Time steps".padEnd(23)+levels.map(level=>String(level.steps).padStart(13)).join("")+"\n"+
       [["Loss","loss"],["Diffusion","diffusivity"],["Depth","depth"],["Loss × diffusion","lossDiffusivity"],
        ["Loss × depth","lossDepth"],["Diffusion × depth","diffusivityDepth"],["All three interaction","threeWay"]]
       .map(([name,key])=>name.padEnd(23)+levels.map(level=>level.effects[index][key].toExponential(4).padStart(13)).join("")).join("\n");
     const difference=Math.abs(base[k]-trial.runs[0].scenarios[1].frames[index].samples[k]);
     const lower=scenarios[2].frames[index].samples,upper=scenarios[0].frames[index].samples;
     const samples=spread.checked?base.map((v,i)=>v===null?null:upper[i]-lower[i]):base;
     const x=f=>64+510*f.seconds,y=f=>12+560*(1-f.samples[k]);
     const points=s=>s.frames.map(f=>x(f)+","+y(f));
     series.querySelector("svg").innerHTML=
       '<path stroke="#395565" d="M64 12H574 M64 96H574"/>'+
       '<polygon fill="#238c91" points="'+points(scenarios[0]).concat(points(scenarios[2]).reverse()).join(" ")+'"/>'+
       '<polyline fill="none" stroke="white" stroke-width="2" points="'+points(scenarios[1]).join(" ")+'"/>'+
       '<path stroke="#ffce69" d="M'+x(frame)+' 10v88"/><circle fill="#ffce69" cx="'+x(frame)+'" cy="'+y(frame)+'" r="4"/>'+
       '<g fill="#d9e8ef" font-size="14"><text x="16" y="18">1.00</text><text x="16" y="100">0.85</text><text x="64" y="119">0 seconds</text><text x="510" y="119">1 second</text></g>';
     const present=samples.filter(n=>n!==null),low=Math.min(...present),high=Math.max(...present);
     drawSamples(samples,spread.checked);
     note.textContent="Synthetic oxygen at "+frame.seconds+" seconds · "+base[k].toPrecision(7)+" micromoles per litre at ring. Scenario range "+lower[k].toPrecision(7)+" to "+upper[k].toPrecision(7)+". Absolute change between 16 and 32 cell windows "+difference.toExponential(2)+" micromoles per litre. Violet to yellow · "+(spread.checked?"scenario difference 0 to 0.10":"baseline 0.85 to 1")+" · local range "+low.toPrecision(7)+" to "+high.toPrecision(7)+" micromoles per litre · "+present.length+" of "+samples.length+" stations in larger window. Reflecting boundaries, assumed scale. No physiological measurements. Human requirements unknown.";
   }catch(error){
     delete section.trace.oxygen;
     effects.hidden=series.hidden=true;note.textContent="Synthetic oxygen unavailable · "+error.message;
   }
   ctx.setLineDash([]);ctx.beginPath();ctx.arc(...project(p),8,0,Math.PI*2);
   ctx.strokeStyle="#081722";ctx.lineWidth=5;ctx.stroke();
   ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.stroke();ctx.restore();
   panel.querySelector("output").textContent="Step "+nodes[k].step+" · cell "+p.join(", ")+" · "+(fit?"turn weight "+fit.weight:"original walk")+" · opacity "+opacity.value+"% · "+(cut.checked?"station cut":"full tissue")+" · anatomy unverified";
 }
 panel.ontoggle=render;
 panel.onchange=render;
 panel.querySelector("button").onclick=()=>jump(active[station.valueAsNumber]);
 return panel;
}
