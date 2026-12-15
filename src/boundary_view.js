"use strict";
function boundaryResult(group,cell,reference,layer){
 const scale=reference.count/reference.volume;
 const target=group.parts[cell].volume*scale;
 const parts=Object.values(group.parts);
 const total=parts.reduce((s,p)=>s+p.count,0);
 const combined=parts.reduce((s,p)=>s+p.volume,0)*scale;
 if(![scale,target,total,combined].every(n=>Number.isFinite(n)&&n>0)||!group.layers[layer])
   throw RangeError("Missing comparison data");
 function interval(offset){
   const first=group.layers.findIndex(r=>r[offset]<=target&&target<=r[offset+1]);
   return {min:group.layers[layer][offset],max:group.layers[layer][offset+1],first};
 }
 return {target,total,combined,open:interval(0),restricted:interval(2)};
}
function renderBoundary(id,valid){
 const el=k=>document.getElementById("boundary"+k);
 const panel=el("Panel");
 panel.hidden=true;
 if(!valid||id!=="CS23-9226"||typeof atlasBoundary==="undefined"||
   atlasBoundary.workbook!==atlasConvention.workbook||atlasBoundary.am!==atlasIdentity[id].am||
   atlasBoundary.tif!==atlasIdentity[id].tif)return;
 const rows=atlasExtension.cases[id];
 const refs={Q36:{name:"stomach",...atlasBoundary.reference}};
 for(const [cell,r] of Object.entries(rows))
   if(r.status==="eligible"&&!["Y36","AY36"].includes(cell))refs[cell]={name:r.name,count:r.code,volume:r.volume};
 for(const [cell,g] of Object.entries(atlasBoundary.groups)){
   const p=g.parts[cell];
   if(p.position!==rows[cell]?.position||p.volume!==rows[cell].volume||p.count!==rows[cell].code)return;
 }
 const choice=el("Ref"),last=choice.value;
 choice.replaceChildren(...Object.entries(refs).map(([k,r])=>new Option(r.name+" ("+k+")",k)));
 if(refs[last])choice.value=last;
 const fmt=n=>n.toLocaleString("en-US",{maximumFractionDigits:1});
 function draw(){
   const cell=el("Label").value,g=atlasBoundary.groups[cell],layer=+el("Depth").value;
   const result=boundaryResult(g,cell,refs[choice.value],layer);
   el("Level").textContent=layer;
   el("Count").textContent=fmt(g.parts[cell].count)+" cells observed · "+fmt(result.target)+" implied by the volume ratio";
   el("Components").textContent=g.components+" connected component"+(g.components===1?"":"s")+" · "+fmt(g.largest)+" cells in the largest.";
   const partner=cell==="Y36"?"respiratory tree":"myocardium and heart lumen";
   for(const [key,title,range] of [["Open","Any adjacent label",result.open],["Partner","Only "+partner,result.restricted]]){
     const fits=range.min<=result.target&&result.target<=range.max;
     el(key).textContent=title+" · "+fmt(range.min)+" to "+fmt(range.max)+" cells · Target "+(fits?"inside":"outside")+
       " · First layer count enclosing target "+(range.first<0?"above 12 or unreachable":range.first);
   }
   const output=el("Distance"), pitch=el("Pitch").value, budget=+el("Budget").value;
   output.textContent="Distance comparison unavailable";
   el("Scale").textContent="";
   if(typeof atlasDistance!=="undefined" && typeof atlasSpacing!=="undefined"){
     const d=atlasDistance, record=d.groups[cell], spacing=atlasSpacing.cases[id].pitches[pitch];
     const delta=result.target-g.parts[cell].count;
     if(d.tif===atlasBoundary.tif && record?.count===g.parts[cell].count && record.grow===(delta>0)
        && spacing?.every((v,i)=>v===d.pitches[pitch]?.[i]) && record.curves[pitch] && budget<=d.limit){
       el("Scale").textContent="Across, down and through sections (assumed micrometres): "+spacing.map(x=>x.toFixed(3)).join(" / ");
       output.replaceChildren("At "+budget+" assumed micrometres, "+(record.grow?"adding":"removing")+" grid cells");
       record.curves[pitch].forEach((curve,i)=>{
         const n=curve.filter(([x])=>x<=budget*d.unit).at(-1)?.[1]??0;
         const first=curve.find(([,count])=>count>=Math.abs(delta));
         const line=document.createElement("p");
         line.textContent=(i?"Only "+partner:"Any adjacent label")+" \u00b7 "+fmt(n)+" reachable \u00b7 "+
           (first?"First sufficient budget "+(first[0]/d.unit).toFixed(6)+" assumed micrometres":"Insufficient through "+d.limit+" assumed micrometres");
         output.append(line);
       });
     }
   }
   el("Total").textContent="Including "+partner+" gives "+fmt(result.total)+" cells against "+fmt(result.combined)+
     " implied by the combined volumes ("+((result.total/result.combined-1)*100).toFixed(2)+"% difference).";
 }
 el("Pitch").onchange=el("Budget").oninput=choice.onchange=el("Label").onchange=el("Depth").oninput=draw;
 panel.hidden=false;
 draw();
}
if(typeof module!=="undefined")module.exports={boundaryResult};
