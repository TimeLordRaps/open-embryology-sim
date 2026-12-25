"use strict";
// Numeric codes are local to a single verified source. Never pool them across stages.
function stageMaterials(raw,g,decode,occupied,observe,retain=false){
 const bytes=new Uint8Array(raw),[w,h,d]=g.dims;
 const header=new TextDecoder("latin1").decode(bytes.subarray(0,262144));
 const marker="\n# Data section follows\n@1\n",i=header.indexOf(marker);
 const n=Number(header.slice(0,i).match(/byte Labels \} @1\(HxByteRLE,(\d+)\)/)?.[1]);
 if(i<0||!n||!header.includes("define Lattice "+g.dims.join(" ")+"\n"))throw Error("Invalid grid");
 const start=i+marker.length,data=bytes.subarray(start,start+n);
 const counts=new Uint32Array(256),out={};
 function runs(visit,inspect){
   decode(data,w*h,d,(plane,z)=>{
     if(inspect)inspect(plane,z);
     for(let p=0;p<plane.length;){
       const begin=p,code=plane[p++];
       while(p<plane.length&&plane[p]===code)p++;
       visit(code,begin,p-begin,z);
     }
   });
 }
 const lengths=new Uint32Array(256);
 runs((code,p,len)=>{
   counts[code]+=len;
   if(retain&&code&&!Object.hasOwn(g.entries,code))
     lengths[code]+=Math.ceil((p%w+len)/w);
 },observe);
 const keep=retain&&lengths.reduce((a,b)=>a+b,0)<=16*1024*1024;
 if(occupied)counts.forEach((n,i)=>{if(n)occupied.push(i)});
 const seen=new Uint32Array(256),taken=new Uint32Array(256);
 counts.forEach((count,code)=>{
   if(count&&code&&!Object.hasOwn(g.entries,code))
     out[code]={count,centre:[0,0,0],points:new Float32Array(3*Math.min(768,count))};
 });
 runs((code,p,len,z)=>{
   const item=out[code];
   if(!item)return;
   if(keep&&!item.runs){
     const size=2*lengths[code];
     const blocks=Array.from({length:Math.ceil(size/65536)},(_,j)=>new Uint32Array(Math.min(65536,size-j*65536)));
     item.runs={blocks,used:0};
   }
   const {points,count}=item,limit=points.length/3;
   // A run can span several rows. Sum cell centres before sampling.
   for(let q=p;q<p+len;){
     const x=q%w,n=Math.min(w-x,p+len-q);
     if(keep){
       const r=item.runs,block=r.blocks[r.used>>>16];
       block[r.used++%65536]=q+z*w*h;
       block[r.used++%65536]=n;
     }
     item.centre[0]+=n*(x+n/2);
     item.centre[1]+=n*(Math.floor(q/w)+.5);
     item.centre[2]+=n*(z+.5);
     q+=n;
   }
   let k=taken[code];
   while(k<limit){
     const offset=Math.floor((k+.5)*count/limit)-seen[code];
     if(offset>=len)break;
     const q=p+offset;
     points[3*k]=(q%w+.5)/w;
     points[3*k+1]=(Math.floor(q/w)+.5)/h;
     points[3*k+2]=(z+.5)/d;
     k++;
   }
   seen[code]+=len;taken[code]=k;
 });
 for(const [code,item] of Object.entries(out))
   if((keep&&item.runs.used!==2*lengths[code])||seen[code]!==item.count||3*taken[code]!==item.points.length)throw Error("Incomplete material");
 for(const item of Object.values(out))
   item.centre=item.centre.map((v,k)=>v/item.count/g.dims[k]);
 return out;
}
if(typeof module!=="undefined")module.exports={stageMaterials};
