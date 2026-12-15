"use strict";
// Compare identical occupied grid locations under every leave-one-out refit.
function stageSensitivity(points,row,apply){
 if(!row.variants.length)return null;
 if(!points.length||points.length%3)throw Error("Missing sample triples");
 const shifts=[];
 let peak=-1,omit;
 for(let j=0;j<points.length;j+=3){
   const cell=points.subarray(j,j+3),base=apply(row.fit,cell);
   let max=0;
   for(const v of row.variants){
     const q=apply(v.fit,cell);
     const d=Math.hypot(q[0]-base[0],q[1]-base[1],q[2]-base[2]);
     if(!Number.isFinite(d))throw Error("Invalid refit");
     if(d>peak){peak=d;omit=v.omit}
     max=Math.max(max,d);
   }
   shifts.push(max);
 }
 const sorted=shifts.slice().sort((a,b)=>a-b);
 return {shifts,peak,omit,p95:sorted[Math.ceil(.95*sorted.length)-1]};
}
if(typeof module!=="undefined")module.exports={stageSensitivity};
