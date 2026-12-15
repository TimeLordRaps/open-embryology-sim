"use strict";
// All labels share one lattice. A bit per label preserves co-occupancy
// without assigning the entire display block to the largest contributor.
function assemblyIndex(plane,limit=80){
 const {dims,extent}=plane.section,[w,h,d]=dims;
 const tissues=plane.tissues;
 if(!Number.isInteger(limit)||limit<1||limit>80||!tissues.length||tissues.length>255||
    new Set(tissues.map(t=>Number(t.code))).size!==tissues.length||
    !dims.every(n=>Number.isInteger(n)&&n>0)||!extent.every(n=>Number.isFinite(n)&&n>0))
   throw Error("Invalid assembly grid");
 const step=dims.map(n=>Math.ceil(n/limit)),bins=dims.map((n,i)=>Math.ceil(n/step[i]));
 const words=Math.ceil(tissues.length/32),masks=new Uint32Array(bins[0]*bins[1]*bins[2]*words);
 const totals=tissues.map(({code,runs},i)=>{
   if(!Number.isInteger(+code)||+code<1||+code>255||!runs?.used||runs.used%2)throw Error("Missing tissue");
   let cells=0,end=0;
   for(let j=0;j<runs.used;j+=2){
     const block=runs.blocks[j>>>16],start=block[j%65536],length=block[j%65536+1];
     const x=start%w,y=Math.floor(start/w)%h,z=Math.floor(start/(w*h));
     if(!length||start<end||x+length>w||z>=d)throw Error("Invalid tissue run");
     cells+=length;end=start+length;
     const base=bins[0]*(Math.floor(y/step[1])+bins[1]*Math.floor(z/step[2]));
     for(let k=Math.floor(x/step[0]);k*step[0]<x+length;k++)masks[(base+k)*words+(i>>>5)]|=1<<(i%32);
   }
   return cells;
 });
 return {step,bins,masks,words,totals,size:dims.map((n,i)=>n/step[i]),pitch:extent.map((n,i)=>n*step[i]/dims[i])};
}

function assemblyShape(index,visible,depth){
 const {bins,masks,size,pitch}=index;
 if(!Number.isInteger(depth)||depth<1||depth>bins[2])throw Error("Invalid cut");
 const {words,totals}=index,collision=Math.max(10,totals.length);
 const enabled=typeof visible==="number"?[visible]:visible;
 if(enabled.length!==words)throw Error("Incomplete visibility mask");
 const stop=depth*bins[0]*bins[1],active=new Uint16Array(masks.length/words);
 let mixed=0;
 for(let i=0;i<stop;i++){
   for(let word=0;word<words;word++){
     const bits=masks[i*words+word]&enabled[word];
     if(!bits)continue;
     if(active[i]||(bits&(bits-1))){active[i]=collision+1;mixed++;break}
     active[i]=word*32+32-Math.clz32(bits);
   }
 }
 const node=typeof module!=="undefined";
 const extract=node?require("./label_surface").boundary:boundary;
 const shade=node?require("./stage_local_surface").shadeBlocks:shadeBlocks;
 const {faces,volume}=extract(Uint8Array.from(active,n=>Number(n>0)),bins,1);
 if(!faces)throw Error("Assembly too complex");
 shade(faces,active,bins,pitch,k=>active[k]-1);
 return {faces,size,pitch,mixed,volume};
}

function assemblyPanel(plane,colours){
 const make=tag=>document.createElement(tag);
 const panel=make("details"),title=make("summary"),body=make("div");
 panel.className="assembly";title.textContent="Assemble specimen tissues · Stage "+plane.stage;
 panel.append(title,body);
 let trace;
 panel.ontoggle=()=>{
   trace?.clear();trace=null;
   if(!panel.open){body.replaceChildren();return}
   try{
     const index=assemblyIndex(plane),canvas=make("canvas"),legend=make("div"),status=make("div"),note=make("div");
     const swatch=make("canvas").getContext("2d",{willReadFrequently:true});
     const palette=colours.map(c=>{
       swatch.fillStyle=c;swatch.fillRect(0,0,1,1);
       return Array.from(swatch.getImageData(0,0,1,1).data.slice(0,3));
     });
     palette[Math.max(10,plane.tissues.length)]=[255,255,255];
     canvas.height=500;canvas.width=800;canvas.tabIndex=0;
     canvas.setAttribute("aria-label","Tissue assembly. Drag or use arrow keys to rotate. Home resets the view.");
     canvas.style.cssText="max-width:800px;max-height:none;margin:auto;touch-action:none;cursor:grab";
     legend.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:6px;max-height:240px;overflow:auto;padding:6px";
     status.className="assembly-status";status.setAttribute("aria-live","polite");
     const depth=make("input"),cut=make("label"),all=make("button");
     depth.type="range";depth.min=1;depth.max=depth.value=index.bins[2];
     depth.value=index.bins[2];cut.append("Keep depth layers from the start of file axis Z ",depth);
     const shared=make("button"),none=make("button"),filter=make("input"),selection=make("div");
     all.type=shared.type=none.type="button";
     all.textContent="All nonzero codes";shared.textContent="Ten shared candidates";none.textContent="Clear selection";
     filter.type="search";filter.placeholder="Find a code or name";filter.setAttribute("aria-label","Filter tissue list");
     selection.className="assembly-selection";
     note.textContent="Starts with ten shared candidates. Additional codes are specimen-specific. Search filters the list only. Presets reset depth. Up to "+index.step.join(" × ")+" source cells per display block. White marks blocks containing multiple visible codes. Coarse blocks can hide gaps or create apparent contact. Names and orientation remain unverified. Drag or use arrows to orbit. Home resets the camera.";
     let yaw=.62,tilt=-.4,model;
     const paint=()=>{trace?.clear();paintSurface(canvas,model,yaw,tilt);if(model)trace?.changed()};
     function update(){
       const mask=new Uint32Array(index.words);
       let count=0;
       inputs.forEach((input,i)=>{if(input.checked){mask[i>>>5]|=1<<(i%32);count++}});
       trace?.clear();native.refresh();
       selection.textContent=count+" of "+inputs.length+" codes selected";
       try{
         model=assemblyShape(index,mask,Number(depth.value));model.palette=palette;
         status.textContent=model.volume+" occupied blocks · "+model.mixed+" mixed · "+depth.value+" of "+depth.max+" layers";
         paint();
       }catch{model=null;canvas.width=800;status.textContent="Assembly unavailable for this selection."}
     }
     const inputs=plane.tissues.map((t,i)=>{
       const input=make("input"),label=make("label");
       input.type="checkbox";input.checked=i<10;input.style.width="auto";input.onchange=update;
       label.style.borderLeft="8px solid "+colours[i];label.dataset.code=t.code;label.dataset.cells=index.totals[i];
       label.append(input," "+(i<10?"Code "+t.code+" · ":"")+t.key.replaceAll("_"," "));legend.append(label);return input;
     });
     const native=nativePanel(plane,index,palette,colours,inputs,depth,update);
     trace=obliqueControl(plane,index,canvas,inputs,palette,colours,depth,()=>({yaw,tilt}),paint);
     depth.oninput=update;
     filter.oninput=()=>{
       const term=filter.value.trim().toLowerCase();
       for(const input of inputs){
         const label=input.parentElement;
         label.style.display=label.textContent.toLowerCase().includes(term)?"":"none";
       }
     };
     function preset(n){
       inputs.forEach((input,i)=>input.checked=i<n);
       filter.value="";filter.oninput();legend.scrollTop=0;depth.value=depth.max;update();
     }
     all.onclick=()=>preset(inputs.length);shared.onclick=()=>preset(10);none.onclick=()=>preset(0);
     function rotate(x,y){yaw+=x;tilt=Math.max(-1.55,Math.min(1.55,tilt+y));paint()}
     canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
     canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))rotate(e.movementX*.012,e.movementY*.012)};
     canvas.onkeydown=e=>{
       if(e.key==="Home"){e.preventDefault();yaw=.62;tilt=-.4;paint();return}
       const delta={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key];
       if(delta){e.preventDefault();rotate(...delta)}
     };
     const viewport=make("div");viewport.style.cssText="overflow:auto;max-height:75vh";viewport.append(canvas);
     body.replaceChildren(shared,all,none,selection,filter,legend,viewport,trace.host,cut,status,native.panel,note);update();
   }catch{body.textContent="Tissue assembly unavailable."}
 };
 return panel;
}
if(typeof module!=="undefined")module.exports={assemblyIndex,assemblyShape};
