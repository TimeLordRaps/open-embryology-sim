"use strict";
// Draw exposed, camera-facing cell walls in increasing camera depth.
function volumeFaces(ids,pitch,last,ca,sa,cb,sb){
 const view=[-sa*cb,sb,ca*cb],strides=[1,33,1089],faces=[];
 for(let j=0;j<(last+1)*1089;j++){
   if(!ids[j])continue;
   const xyz=[j%33,Math.floor(j/33)%33,Math.floor(j/1089)];
   const z=xyz.reduce((v,x,i)=>v+(x-16)*pitch[i]*view[i],0);
   for(let i=0;i<3;i++){
     if(Math.abs(view[i])<1e-9)continue;
     const sign=Math.sign(view[i]);
     if(xyz[i]!== (sign<0?0:i===2?last:32)&&ids[j+sign*strides[i]])continue;
     const pos=xyz.map(x=>x-16);
     pos[i]+=sign*.5;
     faces.push({j,i,pos,z:z+.5*Math.abs(view[i])*pitch[i]});
   }
 }
 return faces.sort((a,b)=>a.z-b.z);
}
function drawContactVolume(ctx,field,index,pitch,last,center,project,ca,sa,cb,sb){
 const frame=field.frames[index];
 ctx.save();ctx.lineWidth=.8;ctx.lineJoin="round";
 for(const {j,i,pos} of volumeFaces(field.volume,pitch,last,ca,sa,cb,sb)){
   const v=Math.min(1,frame.values[field.base+j]+frame.tail/2);
   const [a,b,u]=v<.5?[[37,55,102],[48,205,199],v*2]:[[48,205,199],[255,223,114],v*2-1];
   const shade=[.78,.89,1][i];
   ctx.fillStyle=ctx.strokeStyle="rgb("+a.map((n,k)=>Math.round((n+(b[k]-n)*u)*shade)).join(",")+")";
   ctx.beginPath();
   for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     const p=pos.map((n,k)=>n+center[k]);
     p[(i+1)%3]+=s*.5;p[(i+2)%3]+=t*.5;
     const [x,y]=project(...p);ctx.lineTo(x,y);
   }
   ctx.closePath();ctx.fill();ctx.stroke();
 }
 ctx.restore();
}
if(typeof module!=="undefined")module.exports={volumeFaces};
