"use strict";
// Decode directly into row spans. No full grid or signed 32-bit positions.
function sampleIntermediate(raw,grid){
 const {dims:[w,h,d],offset,size,counts}=grid,area=w*h;
 if(![w,h,d].every(x=>Number.isInteger(x)&&x>0&&x<=4096)||area*d>2**32||offset+size+1+(grid.trailing??0)!==raw.byteLength)throw Error("Invalid extent");
 const stream=new Uint8Array(raw,offset,size),seen=counts.map(()=>0),used=counts.map(()=>0);
 const points=counts.map((n,id)=>new Uint32Array(id?Math.min(n,9000):0));

 const sums=counts.map(()=>[0,0,0]);
 const moments=counts.map(()=>new Float64Array(6));
 const stride=grid.dims.map(n=>Math.ceil(n/192)),dims=grid.dims.map((n,k)=>Math.floor(n/stride[k]));
 const origin=grid.dims.map((n,k)=>Math.floor((n-1-(dims[k]-1)*stride[k])/2));
 const values=new Uint8Array(dims[0]*dims[1]*dims[2]);
 const lattice={dims,stride,origin,values,owners:new Uint32Array(values.length)};
 const surface=(typeof module!=="undefined"?require("./sequence_surface").boundaryRows:boundaryRows)(grid.dims,counts,12000,1500000,grid.names,points,lattice);
 let sample=0;
 function rank(j){
   const a=j%dims[0],b=Math.floor(j/dims[0])%dims[1],c=Math.floor(j/(dims[0]*dims[1]));
   return origin[0]+a*stride[0]+w*(origin[1]+b*stride[1])+area*(origin[2]+c*stride[2]);
 }
 let next=rank(0);
 let pos=0,i=0;
 function span(id,n){
   if(id>=counts.length||pos+n>area*d||seen[id]+n>counts[id])throw Error("Invalid span");
   while(sample<values.length&&next<pos+n){values[sample++]=id;next=rank(sample)}
   surface.push(id,n);
   if(!id){pos+=n;seen[id]+=n;return}
   while(n){
     const x=pos%w,length=Math.min(w-x,n),s=sums[id],a=points[id];
     // Merge a uniform horizontal run with the preceding cells of this label.
     const cx=x+(length-1)/2,cy=Math.floor(pos/w)%h,cz=Math.floor(pos/area);
     const m=moments[id],n0=seen[id],factor=n0*length/(n0+length);
     const dx=cx-s[0]/(n0||1),dy=cy-s[1]/(n0||1),dz=cz-s[2]/(n0||1);
     m[0]+=length*(length*length-1)/12+factor*dx*dx;
     m[1]+=factor*dy*dy;m[2]+=factor*dz*dz;
     m[3]+=factor*dx*dy;m[4]+=factor*dx*dz;m[5]+=factor*dy*dz;
     s[0]+=length*cx;s[1]+=length*cy;s[2]+=length*cz;
     while(used[id]<a.length){
       const rank=Math.floor((used[id]+.5)*counts[id]/a.length);
       if(rank>=seen[id]+length)break;
       a[used[id]++]=pos+rank-seen[id];
     }
     seen[id]+=length;pos+=length;n-=length;
   }
 }
 while(i<size-1){
   const flag=stream[i++],n=flag&127;
   if(!n||i+((flag&128)?n:1)>size-1)throw Error("Invalid run");
   if(flag&128){for(let j=0;j<n;j++)span(stream[i++],1)}
   else span(stream[i++],n);
 }
 if(stream[i]!==0||pos!==area*d||seen.some((n,k)=>n!==counts[k]||used[k]!==points[k].length))throw Error("Incomplete stream");
 if(sample!==values.length)throw Error("Incomplete lattice");
 return {points,sums,moments,surfaces:surface.result(),lattice};
}
if(typeof module!=="undefined")module.exports={sampleIntermediate};
