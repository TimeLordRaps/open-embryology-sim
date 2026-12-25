"use strict";
// Connected components use six face neighbours within the same nonzero code.
// The aggregate sums separate codes. It never joins two different labels.
function labelIslands(data,width=brainGrid().width,height=brainGrid().height){
 const stride=width*height,n=data.length;
 if(!(data instanceof Uint8Array)||!n||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||
    width<1||height<1||n%stride)throw RangeError("Invalid component grid");
 const ids=new Uint32Array(n),queue=new Uint32Array(n),codes=[0],sizes=[0];
 let end,id=0,code;
 function add(j){
   if(data[j]===code&&!ids[j]){ids[j]=id;queue[end++]=j}
 }
 for(let i=0;i<n;i++){
   if(!data[i]||ids[i])continue;
   code=data[i];codes.push(code);id++;end=0;add(i);
   for(let k=0;k<end;k++){
     const j=queue[k],x=j%width,r=j%stride;
     if(x)add(j-1);
     if(x<width-1)add(j+1);
     if(r>=width)add(j-width);
     if(r<stride-width)add(j+width);
     if(j>=stride)add(j-stride);
     if(j<n-stride)add(j+stride);
   }
   sizes.push(end);
 }
 return {ids,codes,sizes};
}
function islandChanges(original,sampled,result){
 if(sampled.length!==result.ids.length)throw RangeError("Different grids");
 const src=new Int32Array(original.codes.length),dst=new Int32Array(result.codes.length);
 for(let i=0;i<sampled.length;i++){
   const a=sampled[i],b=result.ids[i];
   if(original.codes[a]!==result.codes[b])throw Error("Label lineage mismatch");
   if(!a)continue;
   if(!src[a])src[a]=b;
   else if(src[a]!==b)src[a]=-1;
   if(!dst[b])dst[b]=a;
   else if(dst[b]!==a)dst[b]=-1;
 }
 const report=Array.from({length:10},()=>({before:0,after:0,lost:0,split:0,merged:0,lostCells:0}));
 for(let i=1;i<src.length;i++){
   const r=report[original.codes[i]];
   r.before++;
   if(!src[i]){r.lost++;r.lostCells+=original.sizes[i]}
   if(src[i]<0)r.split++;
 }
 for(let i=1;i<dst.length;i++){
   const r=report[result.codes[i]];
   r.after++;
   if(dst[i]<0)r.merged++;
 }
 for(const key of Object.keys(report[0]))for(let i=1;i<10;i++)report[0][key]+=report[i][key];
 return report;
}
function auditBrainSampling(source,target,warp,field){
 const original=labelIslands(source);
 const moved=warpBrainAtlas(source,target,original.ids);
 const primary=islandChanges(original,moved,labelIslands(warp));
 const local=field?islandChanges(original,sampleResidual(field.grid,moved),labelIslands(field.data)):null;
 return {primary,local};
}
if(typeof module!=="undefined")module.exports={labelIslands,islandChanges};
