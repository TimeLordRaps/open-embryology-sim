"use strict";
// Squared Euclidean distance to the nearest set cell centre. Each pass
// constructs the lower envelope of parabolas along one grid axis.
function atlasSquared(mask,dims,invert=false){
 const n=mask.length,size=Math.max(...dims),d=new Int32Array(n);
 const costs=new Int32Array(size),sites=new Int32Array(size),edges=new Float64Array(size+1);
 for(let i=0;i<n;i++)d[i]=Boolean(mask[i])!==invert?0:1000000;
 let step=1;
 for(const length of dims){
   for(let base=0;base<n;base+=length*step)for(let j=base;j<base+step;j++){
     let k=0;
     sites[0]=0;edges[0]=-Infinity;edges[1]=Infinity;costs[0]=d[j];
     for(let q=1;q<length;q++){
       costs[q]=d[j+q*step];
       let s;
       while(true){
         const p=sites[k];
         s=(costs[q]-costs[p]+q*q-p*p)/(2*(q-p));
         if(s>edges[k])break;
         k--;
       }
       sites[++k]=q;edges[k]=s;edges[k+1]=Infinity;
     }
     k=0;
     for(let q=0;q<length;q++){
       while(edges[k+1]<q)k++;
       const p=sites[k];
       d[j+q*step]=costs[p]+(q-p)**2;
     }
   }
   step*=length;
 }
 return d;
}
function atlasTransition(a,b,code,dims=brainGrid().dims){
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==b.length||
    dims.length!==3||!dims.every(v=>Number.isInteger(v)&&v>0&&v<=256)||
    dims.reduce((s,x)=>s*x,1)!==a.length||!Number.isInteger(code)||code<0||code>9)
   throw RangeError("Invalid atlas transition");
 const mask=grid=>grid.map(x=>+(code?x===code:x!==0));
 const x=mask(a),y=mask(b);
 if(!x.includes(1)||!x.includes(0)||!y.includes(1)||!y.includes(0))return null;
 const signed=m=>{
   const out=atlasSquared(m,dims),inside=atlasSquared(m,dims,true);
   for(let i=0;i<m.length;i++)if(m[i])out[i]=-inside[i];
   return out;
 };
 const left=signed(x),right=signed(y);
 // Only cells with opposing endpoint signs can cross zero.
 const crossings=new Float64Array(x.length);
 for(let i=0;i<x.length;i++)if(x[i]!==y[i]){
   const l=Math.sqrt(Math.abs(left[i])),r=Math.sqrt(Math.abs(right[i]));
   crossings[i]=l/(l+r);
 }
 return (fraction,includeTies=false)=>{
   if(!Number.isFinite(fraction)||fraction<0||fraction>1)throw RangeError("Outside interval");
   const out=new Uint8Array(x.length);
   for(let i=0;i<x.length;i++){
     out[i]=x[i]===y[i]?x[i]:fraction===crossings[i]?+includeTies:
       +(x[i]?fraction<crossings[i]:fraction>crossings[i]);
   }
   return out;
 };
}
if(typeof module!=="undefined")module.exports={atlasTransition,atlasSquared};
