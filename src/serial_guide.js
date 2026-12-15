"use strict";
// Screen-facing measurement symbols follow projected region centres.
// The reference diameter is a display convention in model units.
function guideGeometry(metric,shapes,angle,sizes,reference){
 const region={
  "Head circumference":"Head","Abdominal circumference":"Abdomen",
  "Biparietal diameter":"Head","Occipitofrontal diameter":"Head","Femur length":"Leg A"
 }[metric];
 const selected=shapes.findIndex(s=>s.name===region);
 if(selected<0||!Number.isFinite(angle)||!Number.isFinite(reference)||reference<=0||
    sizes.length!==3||sizes.some(v=>v!==null&&(!Number.isFinite(v)||v<=0)))throw RangeError("Invalid guide");
 const {x,y,z,a,b}=shapes[selected],r=angle*Math.PI/180;
 const circle=metric.endsWith("circumference");
 const span=2*(circle?Math.min(a,b):a);
 const unitsPerMillimetre=span*(circle?Math.PI:1)/reference;
 return {region,selected,circle,x:320+Math.cos(r)*x+Math.sin(r)*z,y:300+y,unitsPerMillimetre,
   widths:sizes.map(v=>v===null?null:v*unitsPerMillimetre/(circle?Math.PI:1))};
}
if(typeof module!=="undefined")module.exports={guideGeometry};
function drawGuide(metric,week,sizes,reference,source,simultaneous){
 const get=id=>document.getElementById(id),canvas=get("guide"),ctx=canvas.getContext("2d");
 const angle=+get("rotation").value,shapes=regions(.65);
 const guide=guideGeometry(metric,shapes,angle,sizes,reference);
 const {selected,circle,x,y,widths,region}=guide;
 const {width,height}=canvas;
 const buffers=drawGuide.buffers??=[ctx.createImageData(width,height),new Float32Array(width*height),new Int16Array(width*height)];
 renderRegions(ctx,...buffers,shapes,selected,angle,0,false);
 ctx.save();
 ctx.translate(x,y);
 for(const i of [0,2,1]){
   if(widths[i]===null)continue;
   const radius=widths[i]/2,offset=(i-1)*16;
   ctx.beginPath();
   if(circle)ctx.arc(0,0,radius,0,2*Math.PI);
   else{
     ctx.moveTo(-radius,offset);ctx.lineTo(radius,offset);
     for(const end of [-radius,radius]){
       ctx.moveTo(end,offset-6);ctx.lineTo(end,offset+6);
     }
   }
   ctx.setLineDash(i===1?[]:[7,5]);
   ctx.strokeStyle="#091c26";ctx.lineWidth=6;ctx.stroke();
   ctx.strokeStyle=i===1?"#fff5cb":"#ffab62";ctx.lineWidth=3;ctx.stroke();
 }
 ctx.restore();
 get("visit").value=week;
 get("regionTitle").textContent=metric+" · "+region;
 const label=sizes.map(v=>v===null?"UNKNOWN":v.toFixed(1));
 get("dimensions").textContent="Week "+week+" · Median "+label[1]+" millimetres · "+
   (simultaneous?"Six-visit band":"Pointwise 95% interval")+" · "+label[0]+" to "+label[2]+" millimetres";
 get("key").textContent="Solid ivory marks the median. Dashed amber marks the limits. "+
   (circle?"Each circle has the forecast perimeter on the local scale.":"The bars show lengths from lower to upper, top to bottom.")+
   " Guides face the viewer and remain visible through the body.";
 canvas.setAttribute("aria-label",metric+" guide over "+region+" at "+angle+" degrees");
 get("guideSource").href=source;
}
