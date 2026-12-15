"use strict";
// Uniformize the concentration generator. Each jump is a convex combination.
// For long runs cap work and explicitly identify the splitting approximation.
// Reversible exchange makes P = I + Q / peak similar to a symmetric
// matrix with spectrum in [-1,1]. Approximate exp(duration*(P-I)) in
// Chebyshev polynomials. Backward Bessel ratios avoid exponent overflow.
function pieceChebyshev(v,source,links,rate,duration,degree){
 const n=v.length,weights=new Float64Array(degree+1);
 let ratio=0;
 for(let k=degree+32;k>=1;k--){
   ratio=1/(2*k/duration+ratio);
   if(k<=degree)weights[k]=ratio;
 }
 weights[0]=1;
 for(let k=1;k<=degree;k++)weights[k]*=weights[k-1];
 const norm=2*weights.reduce((s,x)=>s+x,0)-1;
 let prev=new Float64Array(n),cur=new Float64Array(n),next=new Float64Array(n);
 const sum=new Float64Array(n);
 for(const i of source){cur[i]=1;sum[i]=1/norm}
 for(let k=1;k<=degree;k++){
   const factor=k===1?1:2;
   for(let i=0;i<n;i++)next[i]=factor*cur[i]-prev[i];
   for(const [i,j,a,b] of links){
     const change=(cur[j]-cur[i])*factor/rate;
     next[i]+=a*change;next[j]-=b*change;
   }
   for(let i=0;i<n;i++)sum[i]+=2*weights[k]/norm*next[i];
   [prev,cur,next]=[cur,next,prev];
 }
 if(sum.some(x=>!Number.isFinite(x)||x< -1e-11||x>1+1e-11))return null;
 const concentration=Array.from(sum,x=>Math.max(0,Math.min(1,x)));
 const initial=source.reduce((s,i)=>s+v[i],0);
 const mass=v.map((x,i)=>x*concentration[i]/initial);
 const residual=Math.abs(mass.reduce((a,b)=>a+b,0)-1);
 if(!Number.isFinite(residual)||residual>1e-10)return null;
 return {mode:"chebyshev",degree,residual,mass,concentration};
}
function pieceEvolution(net,time,external,internal){
 const {source,volumes:v,codes,edges}=net,n=v.length;
 if(![time,external,internal].every(x=>Number.isFinite(x)&&x>=0)||
    !source.length||new Set(source).size!==source.length||codes.length!==n||
    source.some(i=>!Number.isInteger(i)||i<0||i>=n)||!v.every(x=>Number.isFinite(x)&&x>0))
   throw RangeError("Invalid graph");
 const exit=new Float64Array(n);
 const links=edges.map(([i,j,a])=>{
   if(![i,j].every(k=>Number.isInteger(k)&&k>=0&&k<n)||i===j||!Number.isFinite(a)||a<=0)
     throw RangeError("Invalid interface");
   const g=a*(codes[i]===codes[j]?internal:external);
   exit[i]+=g/v[i];exit[j]+=g/v[j];
   return [i,j,g/v[i],g/v[j]];
 });
 const rate=exit.reduce((a,b)=>Math.max(a,b),0),duration=rate*time;
 if(!Number.isFinite(duration))throw RangeError("Invalid duration");
 const chunks=Math.max(1,Math.ceil(duration/16));
 if(chunks>512||chunks*(n+edges.length)*64>50000000){
   const degree=Math.ceil(12*Math.sqrt(duration)+64);
   if(duration>0&&degree<=8192&&degree*(n+edges.length)<=50000000){
     const result=pieceChebyshev(v,source,links,rate,duration,degree);
     if(result)return result;
   }
   const split=typeof module==="undefined"?pieceSolve:require("./stage_piece_graph").pieceSolve;
   return {...split(net,time,external,internal,128),mode:"split"};
 }
 const h=duration/chunks;
 let c=new Float64Array(n);
 for(const i of source)c[i]=1;
 if(duration>0){
   for(const link of links){link[2]/=rate;link[3]/=rate}
   for(let i=0;i<n;i++)exit[i]=1-exit[i]/rate;
   let next=new Float64Array(n),sum=new Float64Array(n);
   for(let t=0;t<chunks;t++){
     let weight=Math.exp(-h);
     for(let i=0;i<n;i++)sum[i]=weight*c[i];
     for(let k=1;k<=64;k++){
       for(let i=0;i<n;i++)next[i]=exit[i]*c[i];
       for(const [i,j,a,b] of links){next[i]+=a*c[j];next[j]+=b*c[i]}
       weight*=h/k;
       for(let i=0;i<n;i++)sum[i]+=weight*next[i];
       [c,next]=[next,c];
     }
     [c,sum]=[sum,c];
   }
 }
 const initial=source.reduce((s,i)=>s+v[i],0);
 const mass=v.map((x,i)=>x*c[i]/initial);
 const residual=Math.abs(mass.reduce((a,b)=>a+b,0)-1);
 if(!Number.isFinite(residual)||residual>1e-10||c.some(x=>x<0||x>1+1e-10))throw Error("Transition balance failure");
 return {mode:"series",chunks,residual,mass,concentration:Array.from(c)};
}
if(typeof module!=="undefined")module.exports={pieceEvolution};
