// Arbitrary coordinates, y increases downward. Positive z faces the viewer.
function regions(t){
 if(!Number.isFinite(t)||t<0||t>1)throw RangeError("shape");
 const result=[],scale=.72+.28*t;
 function add(name,x,y,z,a,b,c,color=[236,154,123]){
   result.push({name,x:x*scale,y:y*scale,z:z*scale,a:a*scale,b:b*scale,c:c*scale,color,
     volume:4*Math.PI*a*b*c*scale**3/3});
 }
 add("Head",-36,-120,0,102,94,91);
 add("Face",-92,-78,0,50,52,59);
 add("Neck",53,-71,0,62,68,58);
 add("Thorax",68,-5,0,73,86,71);
 add("Abdomen",60,76,0,78,92,76);
 add("Pelvis",10-22*t,139,0,64,54,59);
 add("Heart proxy",6,-16,0,37,41,35,[204,67,80]);
 for(const side of [-1,1]){
   const tag=side===1?" A":" B";
   add("Eye"+tag,-95,-109,side*65,18,20,14,[74,53,63]);
   add("Arm"+tag,30-18*t,3,side*69,31+19*t,25,25);
   add("Hand"+tag,-2-34*t,15,side*74,20,20,16);
   add("Leg"+tag,-15-35*t,114,side*47,38+13*t,30,27);
   add("Foot"+tag,-47-48*t,97,side*47,19,25,17);
 }
 return result;
}
// A rotated ellipsoid has parabolic section area along the viewing axis.
function sectionGeometry(shape,rotation,cut,follow=false){
 const {x,z,a,b,c,volume}=shape;
 const radians=rotation*Math.PI/180,S=Math.sin(radians),C=Math.cos(radians);
 const centre=C*z-S*x,radius=Math.hypot(S*a,C*c);
 const plane=follow?centre:250-5*cut;
 const t=Math.max(-1,Math.min(1,(plane-centre)/radius));
 return {plane,area:Math.PI*a*b*c*(1-t*t)/radius,
   retained:volume*(1+t)**2*(2-t)/4};
}
if(typeof module!=="undefined")module.exports={regions,sectionGeometry};
function renderRegions(ctx,frame,depth,hits,shapes,selected,rotation,section,isolate,plane=250-5*section){
   const {width:w,height:h}=frame;
   const r=rotation*Math.PI/180,C=Math.cos(r),S=Math.sin(r);
   depth.fill(-Infinity);hits.fill(-1);frame.data.fill(0);
   shapes.forEach(({x,y,z,a,b,c,color},i)=>{
     if(isolate&&i!==selected)return;
     const X=w/2+C*x+S*z,Y=h/2+y,Z=C*z-S*x;
     // Solve the rotated ellipsoid quadratic along each orthographic ray.
     const A=S*S/(a*a)+C*C/(c*c),R=Math.hypot(C*a,S*c);
     for(let u=Math.ceil(X-R);u<=X+R;u++){
       const dx=u-X,B=dx*C*S*(1/(c*c)-1/(a*a));
       for(let v=Math.ceil(Y-b);v<=Y+b;v++){
         const dy=v-Y,D=A*(1-dx*dx/(R*R)-dy*dy/(b*b));
         if(D<0)continue;
         const half=Math.sqrt(D)/A,mid=Z-B/A;
         if(mid-half>plane)continue;
         const front=mid+half,d=Math.min(front,plane),k=v*w+u;
         // A selected cut face wins ties even when an earlier shape covers it.
         if(d<=depth[k]&&!(i===selected&&front>plane))continue;
         depth[k]=d;hits[k]=i;
         const nx=(C*dx-S*(d-Z))/(a*a),ny=dy/(b*b),nz=(S*dx+C*(d-Z))/(c*c);
         const N=Math.hypot(nx,ny,nz),f=(C*nz-S*nx)/N;
         const light=(-.45*(C*nx+S*nz)-.6*ny)/N+.66*f;
         const shade=front>plane?.65:.29+.71*Math.max(0,light)+.35*(1-f)**3;
         const rgb=i===selected?[102,225,208]:color;
         for(let j=0;j<3;j++)frame.data[4*k+j]=rgb[j]*shade;
         frame.data[4*k+3]=255;
       }
     }
   });
   ctx.putImageData(frame,0,0);
}
if(typeof document!=="undefined"&&document.getElementById("model")){
 const canvas=document.querySelector("canvas"),ctx=canvas.getContext("2d");
 const [part,solo,angle,cut,time,phase,readout,play,reset]=
 "part solo angle cut time phase readout play reset".split(" ").map(id=>document.getElementById(id));
 const {width:w,height:h}=canvas,frame=ctx.createImageData(w,h);
 const follow=document.getElementById("followSection"),measure=document.getElementById("sectionMeasure");
 const depth=new Float64Array(w*h),hits=new Int16Array(w*h);
 regions(0).forEach(({name},i)=>part.add(new Option(name,i)));
 function draw(){
   const shapes=regions(time.value/100),selected=Number(part.value);
   phase.value=time.value+"%";
   readout.value=shapes[selected].volume.toFixed(1)+" cubic model units";
   const section=sectionGeometry(shapes[selected],+angle.value,+cut.value,follow.checked);
   cut.disabled=follow.checked;
   if(follow.checked)cut.value=50-section.plane/5;
   measure.textContent="Section area "+section.area.toFixed(1)+" square model units · "+
     section.retained.toFixed(1)+" cubic model units retained ("+
     (100*section.retained/shapes[selected].volume).toFixed(1)+"%)";
   renderRegions(ctx,frame,depth,hits,shapes,selected,+angle.value,+cut.value,solo.checked,section.plane);
 }
 for(const field of [angle,part,solo,time,cut,follow])field.oninput=draw;
 let start,timer;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,+angle.value]};
 canvas.onpointermove=e=>{
   if(!start)return;
   angle.value=((start[2]+e.clientX-start[0]+540)%360+360)%360-180;
   draw();
 };
 canvas.onpointercancel=()=>start=null;
 canvas.onpointerup=e=>{
   if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<4){
     const box=canvas.getBoundingClientRect();
     const i=hits[Math.floor(e.offsetY*h/box.height)*w+Math.floor(e.offsetX*w/box.width)];
     if(i>=0){part.value=i;draw()}
   }
   start=null;
 };
 function stop(){clearInterval(timer);timer=null;play.textContent="Play"}
 function switchSource(local,pair=false){
   stop();
   document.getElementById("model").hidden=local||pair;
   document.getElementById("pair").hidden=!pair;
   document.getElementById("compare").setAttribute("aria-pressed",String(pair));
   document.getElementById("local").hidden=!local;
   document.getElementById("illustrate").setAttribute("aria-pressed",String(!local&&!pair));
   document.getElementById("reconstruct").setAttribute("aria-pressed",String(local));
 }
 document.getElementById("illustrate").onclick=()=>switchSource(false);
 document.getElementById("reconstruct").onclick=()=>switchSource(true);
 document.getElementById("compare").onclick=()=>switchSource(false,true);
 play.onclick=()=>{
   if(timer)return stop();
   if(+time.value===100)time.value=0;
   play.textContent="Pause";
   timer=setInterval(()=>{time.stepUp();draw();if(+time.value===100)stop()},90);
 };
 reset.onclick=()=>{stop();angle.value=cut.value=part.value=0;solo.checked=follow.checked=false;time.value=65;draw()};
 draw();
}
