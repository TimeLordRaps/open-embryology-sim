"use strict";
// Kyriakopoulou and colleagues, Table 2, average volumes in cubic centimetres.
// https://doi.org/10.1007/s00429-016-1342-6  Creative Commons Attribution 4.0.
// Selected rows transcribed. Sphere diameters and rendering are derived here.
const brainVolumes = {
 22:[43.26,2.51,10.19,1.57,26.90],
 26:[92.26,3.29,17.38,3.77,60.85],
 30:[153.31,3.99,29.63,7.38,84.43],
 34:[226.39,4.60,50.51,12.38,97.63],
 38:[311.52,5.14,86.12,18.78,100.45]
};
function brainReference(week,index){
 if(!Number.isInteger(week)||!Object.hasOwn(brainVolumes,week)||
    !Number.isInteger(index)||index<0||index>4)return null;
 const volume=brainVolumes[week][index];
 return {volume,diameter:Math.cbrt(6000*volume/Math.PI)};
}
if(typeof module!=="undefined")module.exports={brainReference};
function showBrainReference(forecastWeek){
 const get=id=>document.getElementById(id);
 const draw=()=>{
   const follow=get("referenceAge").value==="follow";
   const week=follow?forecastWeek:Number(get("referenceAge").value);
   const index=get("brainPart").selectedIndex;
   const ref=brainReference(week,index);
   const canvas=get("brainView"),ctx=canvas.getContext("2d");
   canvas.hidden=!ref;
   ctx.clearRect(0,0,640,360);
   get("brainAge").textContent="Reference week "+week+" · Forecast week "+forecastWeek;
   get("brainResult").textContent="UNKNOWN · No published row for this week in Table 2. Choose a listed reference week to inspect it separately.";
   if(!ref)return;
   const radius=1.5*ref.diameter;
   const buffers=showBrainReference.buffers??=[ctx.createImageData(640,360),new Float32Array(640*360),new Int16Array(640*360)];
   renderRegions(ctx,...buffers,[{x:0,y:-28,z:0,a:radius,b:radius,c:radius,color:[139,185,244]}],-1,0,0,false);
   ctx.fillStyle="#fff1b5";ctx.fillRect(245,300,150,4);
   ctx.font="23px system-ui";ctx.textAlign="center";ctx.fillText("50 millimetres",320,336);
   get("brainResult").textContent="Study average "+ref.volume.toFixed(2)+" cubic centimetres · Equal-volume sphere diameter "+ref.diameter.toFixed(2)+" millimetres.";
 };
 get("referenceAge").onchange=get("brainPart").onchange=draw;
 draw();
}
