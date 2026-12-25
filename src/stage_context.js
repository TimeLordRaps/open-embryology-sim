"use strict";
// Display-only samples. Fit parameters are supplied after landmark exclusion.
function stageContext(labels,target,choice,extent,centre,fit,apply){
 const cloud=[];
 let radius=0;
 if(choice){
   for(const [name,{points}] of Object.entries(labels)){
     if(name===target||(choice!=="*"&&choice!==name))continue;
     for(let j=0;j<points.length;j+=3){
       const x=points[j]*extent[0],y=points[j+1]*extent[1],z=points[j+2]*extent[2];
       radius=Math.max(radius,Math.hypot(x-centre[0],y-centre[1],z-centre[2]));
       cloud.push(apply(fit,[x,y,z]));
     }
   }
 }
 return {cloud,radius};
}
if(typeof module!=="undefined")module.exports={stageContext};
