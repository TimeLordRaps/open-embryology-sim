"use strict";
// Local file bounds are checked against the previously reproduced spacing scenarios.
function stageSpans(raw){
 const text=new TextDecoder("latin1").decode(new Uint8Array(raw,0,Math.min(raw.byteLength,262144)));
 const box=text.match(/^ +BoundingBox ([0-9eE.+ -]+),$/m)?.[1].trim().split(/ +/).map(Number);
 if(!box||box.length!==6||!text.includes('CoordType "uniform"'))return null;
 return [0,1,2].map(j=>box[2*j+1]-box[2*j]);
}
function stageExtent(grid,spans,meta,model,unit){
 if(model==="cube")return [1,1,1];
 if(!["edges","centres","table"].includes(model)||!["shape","length"].includes(unit)||
    spans?.length!==3||grid.dims.length!==3||grid.dims[2]!==meta?.planes)throw Error("Invalid dimensions");
 // Calculated section depth (de Bakker thesis, Table S1): data/derived/table_s1.js, not redistributed.
 const depth=model==="table"?stageDerived("table_s1.js",typeof tableS1==="undefined"?undefined:tableS1)?.[grid.specimen]?.depth:undefined;
 const extents=grid.dims.map((n,j)=>{
   const spacing=model==="table"&&j===2?depth:spans[j]/(model==="edges"?n:n-1);
   const expected=meta.pitches[model][j];
   if(!Number.isInteger(n)||n<2||!Number.isFinite(spans[j])||spans[j]<=0||
      !Number.isFinite(expected)||expected<=0||!Number.isFinite(spacing)||
      Math.abs(expected-spacing)>1e-10*expected)throw Error("Spacing disagreement");
   return n*spacing;
 });
 const divisor=unit==="shape"?Math.cbrt(extents[0]*extents[1]*extents[2]):1000;
 return extents.map(x=>x/divisor);
}
function scaledStage(labels,extent,target){
 const out={};
 for(const [name,r] of Object.entries(labels)){
   const centre=r.centre.map((x,j)=>x*extent[j]);
   const points=name===target?Float64Array.from(r.points,(x,i)=>x*extent[i%3]):undefined;
   out[name]={count:r.count,centre,points};
 }
 return out;
}
// Values from the de Bakker thesis supplement are not redistributed (licence not cleared): they are
// read from data/derived/ (build_local_data.py). Node: LocalDataMissing when absent; browser: null.
function stageDerived(name,value){
 return typeof module!=="undefined"&&typeof require==="function"?require("./derived").derived(name):derived(name,value);
}
// Kyoto Collection estimates, cited as single reported values with their source.
const stage23Reference=Object.freeze({kyotoLiver:77.40,kyotoDeviation:31.30,kyotoWhole:1458.40});
// Absolute volumes sheet, cell D36 (total intra-embryonic volume of specimen 9226). Retain workbook
// units within the ratio.
function liverProportion(grid,target,rows){
 if(grid.specimen!=="CS23-9226"||target!=="Liver"||grid.entries[55]?.name!==target)return null;
 const intra=stageDerived("thesis_volumes.js",typeof thesisVolumes==="undefined"?undefined:thesisVolumes)?.cells?.D36;
 if(!Number.isFinite(intra))return null;
 const matches=rows.filter(row=>row[0]==="T"&&row[1]==="Liver");
 const value=matches[0]?.[3],r=stage23Reference;
 if(matches.length!==1||!Number.isFinite(value)||value<=0||value>=intra)return null;
 const atlas=value/intra,kyoto=r.kyotoLiver/r.kyotoWhole;
 return {atlas,kyoto,relative:atlas/kyoto};
}
// Original labelled cells only. Never use the fitted display transform.
function stageVolume(grid,target,count,extent,model,unit){
 if(unit!=="length"||!["edges","centres","table"].includes(model))return null;
 const cells=grid.dims.reduce((a,b)=>a*b,1);
 if(!Number.isSafeInteger(count)||count<1||count>cells||extent.length!==3||
    !extent.every(x=>Number.isFinite(x)&&x>0))throw Error("Invalid volume inputs");
 const volume=extent.reduce((v,x,k)=>v*(x/grid.dims[k]),count);
 if(!Number.isFinite(volume)||volume<=0)throw Error("Invalid volume");
 // Kyoto Collection, Anatomical Record 295 (2012), Figure 7A and results.
 const benchmark=grid.specimen==="CS23-9226"&&target==="Liver"&&grid.entries[55]?.name===target?
   {mean:stage23Reference.kyotoLiver,deviation:stage23Reference.kyotoDeviation,ratio:volume/stage23Reference.kyotoLiver}:null;
 return {volume,benchmark};
}
if(typeof module!=="undefined")module.exports={stageSpans,stageExtent,scaledStage,stageVolume,stage23Reference,liverProportion};
