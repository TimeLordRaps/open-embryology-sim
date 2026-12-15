"use strict";
// Orthographic file coordinates, with the same rotation and pitch as the local camera.
function locatorProjection(dims,pitch,ca,sa,cb,sb){
 const [w,h]=dims;
 function rotate(x,y,z){
   x*=pitch[0];y*=pitch[1];z*=pitch[2];
   return [ca*x+sa*z,cb*y-sb*(-sa*x+ca*z)];
 }
 function cell(p){return rotate(p%w,Math.floor(p/w)%h,Math.floor(p/(w*h)))}
 function box(center){
   return Array.from({length:8},(_,j)=>rotate(...center.map((x,k)=>x+((j>>k)&1?16.5:-16.5))));
 }
 return {rotate,cell,box};
}
function drawLocator(canvas,mesh,dims,pitch,center,ca,sa,cb,sb){
 const {cell,box,rotate}=locatorProjection(dims,pitch,ca,sa,cb,sb);
 const corners=box(center),origin=rotate(...center),ctx=canvas.getContext("2d");
 const layers=[...mesh.context.map(a=>[a,"#85afd0",.13]),[mesh.source,"#55ccb9",.22],[mesh.receiver,"#c69aff",.22]];
 const points=layers.map(([a,color,alpha])=>{
   const step=Math.max(1,Math.ceil(a.length/38000)),data=[];
   for(let i=0;i<a.length;i+=step)data.push(cell(a[i]));
   return {data,color,alpha};
 });
 const bounds=[];
 for(let panel=0;panel<2;panel++){
   const visible=panel?points.slice(-2):points;
   let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
   function include([x,y]){
     left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   corners.forEach(include);
   for(const layer of visible)for(const p of layer.data)include(p);
   bounds.push({left,right,top,bottom});
   const scale=Math.min(422/(right-left),253/(bottom-top));
   const x0=230+panel*470-scale*(left+right)/2,y0=172-scale*(top+bottom)/2;
   ctx.fillStyle="#061824";ctx.fillRect(panel*470,0,460,320);
   ctx.font="21px system-ui";ctx.fillStyle="#d4edf9";
   ctx.fillText(panel?"Selected tissue pair":"Included atlas labels",panel*470+14,27);
   for(const {data,color,alpha} of visible){
     ctx.fillStyle=color;ctx.globalAlpha=alpha;
     for(const [x,y] of data)ctx.fillRect(x0+x*scale-1,y0+y*scale-1,2,2);
   }
   ctx.globalAlpha=1;
   ctx.beginPath();
   for(let j=0;j<8;j++)for(const bit of [1,2,4])if(!(j&bit)){
     const [x,y]=corners[j],[u,v]=corners[j|bit];
     ctx.moveTo(x0+x*scale,y0+y*scale);ctx.lineTo(x0+u*scale,y0+v*scale);
   }
   ctx.lineWidth=4;ctx.strokeStyle="#061824";ctx.stroke();
   ctx.lineWidth=1.8;ctx.strokeStyle="#ffbf58";ctx.stroke();
   ctx.beginPath();ctx.arc(x0+origin[0]*scale,y0+origin[1]*scale,3,0,2*Math.PI);
   ctx.fillStyle="white";ctx.fill();
 }
 return {bounds,points,origin};
}
// Interpolate screen transforms. Every fixed point travels continuously between fits.
function scaleCamera({bounds,origin},width,height,local,zoom){
 const stops=bounds.map(({left,right,top,bottom})=>{
   const scale=Math.min(.9*width/(right-left),.8*height/(bottom-top));
   return [scale,scale*(origin[0]-(left+right)/2),scale*(origin[1]-(top+bottom)/2)];
 });
 stops.push([local,0,0]);
 const k=zoom<50?0:1,t=(zoom-50*k)/50;
 const [scale,dx,dy]=stops[k].map((v,i)=>v*(1-t)+stops[k+1][i]*t);
 return {scale,x:width/2+dx,y:height/2+dy};
}
function drawContext(ctx,{points,origin},camera,zoom){
 ctx.save();
 for(const [i,{data,color,alpha}] of points.entries()){
   const fade=i<points.length-2?Math.max(0,1-zoom/50):Math.min(1,(100-zoom)/50);
   if(!fade)continue;
   ctx.fillStyle=color;ctx.globalAlpha=alpha*fade;
   for(const [x,y] of data){
     const u=camera.x+(x-origin[0])*camera.scale,v=camera.y+(y-origin[1])*camera.scale;
     if(u>=0&&v>=0&&u<ctx.canvas.width&&v<ctx.canvas.height)ctx.fillRect(u-1.5,v-1.5,3,3);
   }
 }
 ctx.restore();
}
if(typeof module!=="undefined")module.exports={locatorProjection,scaleCamera};
