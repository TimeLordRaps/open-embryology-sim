"use strict";
const headAxes=["Biparietal diameter","Occipitofrontal diameter","Head circumference"];
function ellipseLength(width,length){
 // Midpoint quadrature of arc length over one quadrant, full diameters.
 const step=Math.PI/512;
 let sum=0;
 for(let i=0;i<256;i++){
   const t=(i+.5)*step;
   sum+=Math.hypot(width*Math.sin(t),length*Math.cos(t));
 }
 return 2*step*sum;
}
function headSolid(metric,value,medians,heightRatio){
 if(!headAxes.includes(metric)||!Array.isArray(medians)||medians.length!==3||
    ![...medians,value].every(x=>Number.isFinite(x)&&x>0&&x<=500)||
    !Number.isFinite(heightRatio)||heightRatio<.6||heightRatio>1.4)return null;
 let [width,length,circumference]=medians;
 const base=ellipseLength(width,length);
 if(metric===headAxes[0])width=value;
 else if(metric===headAxes[1])length=value;
 else{width*=value/base;length*=value/base}
 const height=width*heightRatio;
 if(![width,length,height].every(x=>x>0&&x<=160))return null;
 return {width,length,height,perimeter:ellipseLength(width,length),
   volume:Math.PI*width*length*height/6,referenceGap:base-circumference};
}
if(typeof module!=="undefined")module.exports={headSolid,ellipseLength};
function showHead(metric,week,sizes){
 const get=id=>document.getElementById(id);
 get("headLab").hidden=!headAxes.includes(metric);
 if(get("headLab").hidden)return;
 const medians=headAxes.map(name=>chartSize(serialChart[name],week,0));
 const ratio=+get("heightRatio").value/100;
 const solids=sizes.map(v=>headSolid(metric,v,medians,ratio));
 const shape=solids[+get("branch").value];
 const canvas=get("headView"),ctx=canvas.getContext("2d");
 ctx.clearRect(0,0,640,600);
 get("ratioLabel").value=ratio.toFixed(2);
 get("headWeek").textContent="Week "+week+" · "+metric.toLowerCase();
 get("headRule").textContent=metric===headAxes[2]?
   "Both diameters scale together to match the forecast perimeter, preserving the ratio of the two chart medians.":
   "The selected diameter follows the forecast. The other diameter stays at its chart median.";
 get("headValues").textContent="UNKNOWN · Selected geometry unavailable";
 get("headGap").textContent="";
 if(!shape)return;
 const {width,length,height,volume,perimeter,referenceGap}=shape;
 const buffers=showHead.buffers??=[ctx.createImageData(640,600),new Float32Array(640*600),new Int16Array(640*600)];
 const angle=+get("headAngle").value;
 // Three canvas pixels per millimetre, unchanged across visits and scenarios.
 renderRegions(ctx,...buffers,[{x:0,y:0,z:0,a:1.5*length,b:1.5*height,c:1.5*width,color:[109,201,189]}],0,angle,0,false);
 ctx.save();
 ctx.translate(320,300);
 // Equator projected along the same viewing direction as the ray renderer.
 const radians=angle*Math.PI/180;
 const radius=1.5*Math.hypot(length*Math.cos(radians),width*Math.sin(radians));
 ctx.fillStyle="#fff1b5";
 ctx.fillRect(-radius,-2,2*radius,4);
 ctx.fillRect(-75,254,150,4);
 ctx.font="23px system-ui";ctx.textAlign="center";
 ctx.fillText("50 millimetres",0,240);
 ctx.restore();
 get("headValues").textContent="Width "+width.toFixed(1)+" · Length "+length.toFixed(1)+" · Assumed height "+height.toFixed(1)+
   " · Equator "+perimeter.toFixed(1)+" (all in millimetres). Geometric volume "+(volume/1000).toFixed(1)+" cubic centimetres.";
 get("headGap").textContent="At this week the ellipse through the two chart median diameters differs from the chart median circumference by "+
   (referenceGap>=0?"+":"")+referenceGap.toFixed(2)+" millimetres.";
}
