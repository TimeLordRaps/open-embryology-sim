"use strict";
// Union overlapping horizontal runs on adjacent rows and sections within
// the same band. Runs are maximal, sorted and never cross a row boundary.
function bandPieces(r,[w,h,d],nodes=[],code=1,resolution=3,blocks=false){
 const size=r.used/2,plane=w*h;
 const start=i=>r.blocks[i>>>15][(i&32767)*2];
 const length=i=>r.blocks[i>>>15][(i&32767)*2+1];
 const side=blocks?Math.round(Math.cbrt(resolution)):1;
 const band=p=>blocks?Math.floor(side*(p%w)/w)+side*Math.floor(side*(Math.floor(p/w)%h)/h)+
   side*side*Math.floor(side*Math.floor(p/plane)/d):Math.floor(resolution*Math.floor(p/plane)/d);
 const parent=new Int32Array(size);
 const find=i=>{
   let root=i;
   while(parent[root]>=0)root=parent[root];
   while(i!==root){const j=parent[i];parent[i]=root;i=j}
   return root;
 };
 function join(a,b){
   a=find(a);b=find(b);
   if(a===b)return;
   if(parent[a]>parent[b])[a,b]=[b,a];
   parent[a]+=parent[b];parent[b]=a;
 }
 let total=0;
 for(let i=0;i<size;i++){parent[i]=-length(i);total+=length(i)}
 for(const stride of h===1?[plane]:[w,plane]){
   let j=0;
   for(let i=0;i<size;i++){
     const p=start(i),q=p-stride;
     if(q<0||(stride!==plane&&(p%plane<w||(blocks&&band(p)!==band(q))))||(stride===plane&&band(p)!==band(q)))continue;
     while(j<i&&start(j)+length(j)<=q)j++;
     for(let k=j;k<i&&start(k)<q+length(i);k++)join(i,k);
   }
 }
 const bands=Array.from({length:resolution},()=>({pieces:0,cells:0,largest:0}));
 const ids=new Uint32Array(size);
 const main=Array(resolution).fill(-1);
 for(let i=0;i<size;i++)if(parent[i]<0){
   const s=band(start(i)),b=bands[s];
   ids[i]=nodes.length;nodes.push({code,band:s,count:-parent[i],sumDepth:0});
   if(blocks){
     const node=nodes[ids[i]];
     node.block=[s%side,Math.floor(s/side)%side,Math.floor(s/(side*side))];
     node.first=start(i);node.sum=[0,0,0];
   }
   b.pieces++;b.cells-=parent[i];
   if(-parent[i]>b.largest){b.largest=-parent[i];main[s]=i}
 }
 // Match the exact rank sequence of the frozen stageCloud sampler.
 const flags=new Uint8Array(Math.min(total,6000));
 const sampleIds=new Uint32Array(flags.length);
 let done=0,k=0;
 for(let i=0;i<size;i++){
   ids[i]=ids[find(i)];done+=length(i);
   nodes[ids[i]].sumDepth+=length(i)*(Math.floor(start(i)/plane)+.5);
   if(blocks){
     const p=start(i),n=length(i),sum=nodes[ids[i]].sum;
     nodes[ids[i]].first=Math.min(nodes[ids[i]].first,p);
     sum[0]+=n*(p%w+n/2);sum[1]+=n*(Math.floor(p/w)%h+.5);
     sum[2]+=n*(Math.floor(p/plane)+.5);
   }
   while(k<flags.length&&Math.floor((k+.5)*total/flags.length)<done){
     sampleIds[k]=ids[i];flags[k++]=Number(find(i)!==main[band(start(i))]);
   }
 }
 return {bands,flags,ids,sampleIds};
}
if(typeof module!=="undefined")module.exports={bandPieces};
