"use strict";
function projectCentre(p,yaw,pitch){
 const [x,y,z]=p,side=x*Math.cos(yaw)-y*Math.sin(yaw),depth=x*Math.sin(yaw)+y*Math.cos(yaw);
 return [side,depth*Math.sin(pitch)-z*Math.cos(pitch),depth*Math.cos(pitch)+z*Math.sin(pitch)];
}
function centreViewer(){
 const get=id=>document.getElementById(id),canvas=get("centreCloud"),ctx=canvas.getContext("2d");
 const region=get("cloudCode"),yaw=get("cloudYaw"),pitch=get("cloudPitch");
 let points=[],radius=null,scale=1,visible=[];
 function draw(){
   if(!points.length)return;
   const selected=+region.value;
   const project=p=>projectCentre(p,+yaw.value*Math.PI/180,+pitch.value*Math.PI/180);
   const screen=p=>{
     const [x,y,z]=project(p);
     return [360+x*scale,250+y*scale,z];
   };
   const bg=ctx.createRadialGradient(360,250,10,360,250,400);
   bg.addColorStop(0,"#163944");bg.addColorStop(1,"#06141e");
   ctx.fillStyle=bg;ctx.fillRect(0,0,720,500);
   function line(a,b,color,width=1){
     ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
     ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
   }
   function ring(p,r,color,fill=false){
     ctx.beginPath();ctx.arc(p[0],p[1],r,0,2*Math.PI);
     if(fill){ctx.fillStyle=color;ctx.fill()}
     else{ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.stroke()}
   }
   for(let i=-30;i<=30;i+=10){
     line(screen([i,-30,0]),screen([i,30,0]),"#36596770");
     line(screen([-30,i,0]),screen([30,i,0]),"#36596770");
   }
   visible=points.map(p=>({...p,a:screen(p.pred),b:screen(p.obs)}))
      .sort((u,v)=>Number(u.code===selected)-Number(v.code===selected)||u.a[2]-v.a[2]);
   for(const p of visible){
     const active=p.code===selected;
     ctx.globalAlpha=active?1:0.6+0.25*p.a[2]*scale/215;
     if(active){
       ring(p.a,17,"#ffffff28",true);
       if(radius!==null){
         ctx.setLineDash([4,3]);ring(p.a,radius*scale,"#ffffff");ctx.setLineDash([]);
       }
     }
     line(p.a,p.b,active?"#fff":"#b7d2dc",active?2:1);
     ring(p.a,active?5:3,"#63f5cd",true);
     ring(p.b,active?7:4,"#ffb65f");
     if(active){
       ctx.fillStyle="#fff";ctx.font="bold 17px system-ui";
       ctx.fillText("Region "+p.code,p.a[0]+21,p.a[1]-12);
       get("cloudReadout").textContent="Region "+p.code+" · Three-dimensional error "+p.error.toFixed(2)+
         " millimetres · "+(radius===null?"Historical radius UNKNOWN":
         (p.error<=radius?"Inside":"Outside")+" the historical 90% radius of "+radius.toFixed(2)+" millimetres");
     }
   }
   ctx.globalAlpha=1;ctx.fillStyle="#cce1e7";ctx.font="16px system-ui";
   line([24,461],[24+10*scale,461],"#cce1e7",2);ctx.fillText("10 millimetres",24,484);
   ctx.fillText("84 regional centres",24,30);
 }
 canvas.onclick=e=>{
   const box=canvas.getBoundingClientRect();
   let best=Infinity,code;
   for(const p of visible){
     const d=Math.hypot(p.a[0]-720*(e.clientX-box.left)/box.width,p.a[1]-500*(e.clientY-box.top)/box.height);
     if(d<best){best=d;code=p.code}
   }
   if(code){region.value=code;draw()}
 };
 yaw.oninput=pitch.oninput=region.onchange=draw;
 get("cloudWorst").onclick=()=>{if(points.length){region.value=points[0].code;draw()}};
 return (forecast,target,model,step,limit)=>{
   get("cloudPanel").hidden=true;
   points=[];visible=[];region.replaceChildren();ctx.clearRect(0,0,720,500);
   get("cloudReadout").textContent="";
   if(!forecast||forecast.some(r=>!r[model]))return;
   radius=limit??null;
   const centre=brainGrid().dims.map(n=>(n-1)/2);  // grid centre (brain_grid.js)
   const relative=p=>p.map((v,i)=>(v-centre[i])*step);
   points=forecast.map(row=>{
     const pred=relative(row[model]),obs=relative(target[row.code]);
     const error=step*Math.hypot(...row[model].map((v,k)=>v-target[row.code][k]));
     return {pred,obs,code:row.code,error};
   }).sort((a,b)=>b.error-a.error);
   scale=215/(Math.max(30,...points.flatMap(p=>[Math.hypot(...p.pred),Math.hypot(...p.obs)]))+(radius??0));
   for(const p of points)region.add(new Option("Region "+p.code,p.code));
   get("cloudPanel").hidden=false;
   draw();
 };
}
