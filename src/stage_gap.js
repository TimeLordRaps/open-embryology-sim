"use strict";
// Replace a block without altering the original planes. The only non-identical
// depth transition inside the two surviving flanks is between those flanks.
function gapGeometry(grid,output,start,length,rule,left,right){
 const [w,h,d]=grid.dims,end=start+length;
 if(!Number.isInteger(start)||!Number.isInteger(length)||length<1||start<1||end>=d||
    !["left","right","nearest"].includes(rule)||left.length!==w*h||right.length!==w*h)
   throw Error("Invalid missing section range");
 const copies=rule==="left"?length:rule==="right"?0:Math.ceil(length/2);
 const seam=new Uint32Array(256),pairs=new Map();
 for(let i=0;i<left.length;i++){
   const a=left[i],b=right[i];
   if(a===b)continue;
   seam[a]++;seam[b]++;
   if(a&&b){
     const key=256*Math.min(a,b)+Math.max(a,b);
     pairs.set(key,(pairs.get(key)??0)+1);
   }
 }
 function revise(original,profile,bridge){
   const counts=original.slice();
   if(profile){
     if(profile.length!==d*3)throw Error("Incomplete profile");
     for(let k=0;k<2;k++)
       counts[k]+=copies*profile[3*(start-1)+k]+(length-copies)*profile[3*end+k];
     for(let z=start;z<end;z++)for(let k=0;k<3;k++)counts[k]-=profile[3*z+k];
     counts[2]-=profile[3*end+2];
   }
   counts[2]+=bridge;
   if(counts.some(n=>!Number.isSafeInteger(n)||n<0))throw Error("Invalid surface");
   return counts;
 }
 const ids=Object.keys(grid.entries).map(Number).sort((a,b)=>grid.entries[a].name<grid.entries[b].name?-1:1);
 const surfaces=ids.map(id=>{
   const totals=[0,1,2].map(k=>Object.values(output.faces[id]).reduce((s,f)=>s+f[k],0));
   return revise(totals,output.replacement.surfaces[id].profile,seam[id]);
 });
 const interfaces=[];
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
   const a=ids[i],b=ids[j],key=256*Math.min(a,b)+Math.max(a,b);
   const counts=output.faces[a][b],profile=output.samples[key]?.profile;
   if(Boolean(counts)!==Boolean(profile))throw Error("Missing interface");
   const f=revise(counts??[0,0,0],profile,pairs.get(key)??0);
   interfaces.push({i,j,a:grid.entries[a].name,b:grid.entries[b].name,f});
 }
 const lost=ids.filter((_,i)=>surfaces[i].every(n=>!n)).map(id=>grid.entries[id].name);
 function shares(pitch){
   if(lost.length)return null;
   const area=f=>f.reduce((s,n,k)=>s+n/pitch[k],0);
   const totals=surfaces.map(area);
   return interfaces.map(({i,j,a,b,f})=>({a,b,share:2*area(f)/(totals[i]+totals[j])}));
 }
 return {lost,shares,copies,interfaces};
}
if(typeof module!=="undefined")module.exports={gapGeometry};

function gapViewer(root,grids,outputs,spans){
 const make=t=>document.createElement(t),panel=make("details"),title=make("summary");
 title.textContent="Reconstruct consecutive missing sections";
 const controls=make("div"),results=make("div"),preview=make("div"),caption=make("div"),legend=make("div");
 controls.style.cssText="display:flex;gap:1rem;flex-wrap:wrap;align-items:end";
 function field(name,options){
   const label=make("label"),input=make(options?"select":"input");
   label.append(name,make("br"),input);controls.append(label);
   if(options)for(const [value,text] of options)input.add(new Option(text,value));
   else{input.type="number";input.style.width="6em"}
   return input;
 }
 const stage=field("Stage",[[0,13],[1,18],[2,23]]),first=field("First missing plane");
 const length=field("Planes",[2,4,8,16,32].map(n=>[n,n]));
 const rule=field("Copy from",[["nearest","Nearest flank"],["left","Earlier flank"],["right","Later flank"]]);
 stage.value="2";first.value="122";length.value="32";first.min=2;
 const slider=make("input");slider.type="range";slider.style.width="100%";slider.setAttribute("aria-label","Inspect missing plane");
 preview.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px";
 const panels=["Original","Reconstruction","Changed candidate labels"].map(name=>{
   const box=make("div"),canvas=make("canvas");
   canvas.setAttribute("aria-label",name);canvas.style.imageRendering="pixelated";
   box.append(name,canvas);preview.append(box);return canvas;
 });
 const colors=["#52e4da","#be9afb","#ef9877","#ffe29e","#97d867","#77adff","#ed7fae","#c7d6e5","#b9a677","#45a2aa"];
 const palette=colors.map(hex=>parseInt(hex.slice(1),16));
 const volume=make("div");
 function run(){
   volume.replaceChildren();
   const i=+stage.value,g=grids[i],n=+length.value,z=Number(first.value)-1;
   const [w,h,d]=g.dims;
   first.max=d-n;
   preview.hidden=true;preview.style.display="none";slider.disabled=true;slider.oninput=null;
   caption.replaceChildren();legend.replaceChildren();results.replaceChildren();
   if(!Number.isInteger(z)||z<1||z+n>=d){results.textContent="Choose a first plane from 2 through "+first.max+".";return}
   try{
     const tissues=Object.entries(g.entries).map(([code,{name}])=>({code:+code,name,runs:outputs[i].labels[name].runs}));
     const plane={section:{dims:g.dims},tissues},read=k=>nativePlane(plane,k);
     const left=read(z-1),right=read(z+n);
     const experiment=gapGeometry(g,outputs[i],z,n,rule.value,left,right);
     const colorsById=new Uint32Array(256);
     tissues.forEach(({code,name},j)=>{
       colorsById[code]=palette[j];
       const item=make("span");item.style.color=colors[j];item.textContent="● "+name.replaceAll("_"," ")+"  ";legend.append(item);
     });
     results.append(i===2?"Only the scoring target changes. ":"Only the forecast input changes. ",
       "Trend error minus persistence error in percentage points. Positive favors persistence. Original → reconstructed.");
     if(experiment.lost.length)results.append(" UNKNOWN · missing candidates "+experiment.lost.join(", "));
     else for(const [model,label] of [["equal","Equal faces"],["edges","Header edges"],["centres","Header centres"],["table","Table depth"]]){
       const line=make("div");results.append(line);
       try{
         const pitches=grids.map((grid,j)=>model==="equal"?[1,1,1]:stageExtent(grid,spans[j],atlasSpacing.cases[grid.specimen],model,"length").map((x,k)=>x/grid.dims[k]));
         const rows=grids.map((grid,j)=>contactShares(grid.entries,outputs[j].faces,pitches[j]));
         const gap=()=>{
           const s=contactScore(contactPrediction(rows[0],rows[1]),rows[2]);
           return 100*(s.trend-s.persistence);
         };
         const base=gap();rows[i]=experiment.shares(pitches[i]);
         const changed=gap();
         line.dataset.gapModel=model;line.dataset.gap=changed;
         line.textContent=label+" · "+base.toFixed(7)+" → "+changed.toFixed(7)+(base*changed<0?" · Winner changes":"");
       }catch{line.textContent=label+" · unavailable"}
     }
     slider.min=z+1;slider.max=z+n;slider.value=z+Math.ceil(n/2);slider.disabled=false;
     function paint(){
       const k=+slider.value-1,early=k<z+experiment.copies;
       const original=read(k),copy=early?left:right;
       let changed=0;
       const images=panels.map(canvas=>{
         canvas.width=w;canvas.height=h;return canvas.getContext("2d").createImageData(w,h);
       });
       for(let j=0;j<original.length;j++){
         const diff=original[j]!==copy[j];if(diff)changed++;
         for(let m=0;m<3;m++){
           const c=m===2?(diff?0xffba59:0x081825):colorsById[m?copy[j]:original[j]]||0x081825;
           const bytes=images[m].data;
           bytes[4*j]=c>>16;bytes[4*j+1]=(c>>8)&255;bytes[4*j+2]=c&255;bytes[4*j+3]=255;
         }
       }
       panels.forEach((canvas,j)=>canvas.getContext("2d").putImageData(images[j],0,0));
       caption.textContent="Plane "+(k+1)+" copied from "+(early?z:z+n+1)+" · "+changed.toLocaleString("en-US")+" changed grid cells in gold. Other labels hidden. Original pixel spacing.";
       preview.hidden=false;preview.style.display="grid";
     }
     slider.oninput=paint;paint();
     try{
       const pitch=stageExtent(g,spans[i],atlasSpacing.cases[g.specimen],"centres","length").map((x,k)=>x/g.dims[k]);
       volume.append(gapVolume(read,z,n,experiment.copies,left,right,g,tissues,colorsById,pitch,outputs[i],experiment));
     }catch{volume.textContent="Volume unavailable · spacing check failed."}
   }catch{results.textContent="Reconstruction unavailable. Check grid and label coverage."}
 }
 controls.onchange=run;
 panel.ontoggle=()=>{if(panel.open)run()};
 panel.append(title,"Retrospective stress test. The default reproduces the narrow stage 23 reversal. The source grids and main scene stay unchanged.",controls,results,slider,caption,preview,legend,volume);
 root.replaceChildren(panel);
}
