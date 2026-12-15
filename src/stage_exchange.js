"use strict";
// Exact two well-mixed regions with closed outer boundaries.
// Relative length unit = cube root of the complete input box volume.
function stageExchange({counts,gridCells,area,boxVolume},time,coupling){
 if(counts.length!==2||counts.some(n=>!Number.isSafeInteger(n)||n<=0)||
    !Number.isSafeInteger(gridCells)||counts[0]+counts[1]>gridCells||
    ![area,boxVolume,time,coupling].every(Number.isFinite)||
    area<0||boxVolume<=0||time<0||coupling<0)throw RangeError("Invalid exchange inputs");
 const [a,b]=counts.map(n=>n/gridCells);
 const surface=area/Math.cbrt(boxVolume)**2;
 const rate=coupling*surface*(1/a+1/b);
 if(!Number.isFinite(rate)||!Number.isFinite(surface))throw RangeError("Invalid exchange rate");
 const fraction=-Math.expm1(-time*rate);
 const target=1-b/(a+b)*fraction,neighbour=a/(a+b)*fraction;
 const retained=target,transferred=b/(a+b)*fraction;
 const residual=Math.abs((a*target+b*neighbour-a)/a);
 if(residual>1e-12||![target,neighbour,residual].every(Number.isFinite))throw Error("Conservation failure");
 return {target,neighbour,retained,transferred,residual,rate};
}
if(typeof module!=="undefined")module.exports={stageExchange};

function specimenPair(model,a,b){
 const {dims,step,counts,surfaces}=model;
 const axes=surfaces[a]?.contacts[b];
 if(!axes||a===b||!a||!b||step.length!==3||step.some(x=>!Number.isFinite(x)||x<=0)||
    axes.length!==3||axes.some((n,i)=>!Number.isSafeInteger(n)||n<0||n!==surfaces[b]?.contacts[a]?.[i]))
   throw Error("Invalid contact");
 const area=axes.reduce((sum,n,k)=>sum+n*step[(k+1)%3]*step[(k+2)%3],0);
 const gridCells=dims.reduce((v,n)=>v*n,1),boxVolume=step.reduce((v,s)=>v*s,gridCells);
 if(!(area>0&&Number.isFinite(area)&&boxVolume>0&&Number.isFinite(boxVolume)))throw Error("Invalid geometry");
 return {counts:[counts[a],counts[b]],gridCells,boxVolume,area,faces:axes.reduce((x,y)=>x+y)};
}
if(typeof module!=="undefined")module.exports.specimenPair=specimenPair;
