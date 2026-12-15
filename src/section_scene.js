"use strict";
// Use local transverse coordinates. Only the revealed faces are read.
function sectionFrame(t,values,dims,count){
 const {axis,start,size,lo,hi,label,evidence}=t;
 const [u,v]=[0,1,2].filter(i=>i!==axis);
 const picks=evidence.adaptive.slice(0,count);
 const visible=new Set([lo,hi,...picks.map(p=>p.plane)]);
 const stride=[1,dims[0],dims[0]*dims[1]];
 const cells=[];
 for(const z of visible){
   const base=(z-(t.depthOrigin??0))*stride[axis]+start[u]*stride[u]+start[v]*stride[v];
   for(let y=0;y<size[v];y++)for(let x=0;x<size[u];x++)
     if(values[base+x*stride[u]+y*stride[v]]===label)cells.push([x,y,z-lo]);
 }
 const last=picks.at(-1);
 return {cells,visible,status:last?.status??evidence.endpoints,transport:last?.transport??evidence.transport,
   latest:last?.plane,shape:[size[u],size[v],size[axis]],pitch:[u,v,axis].map(i=>t.spacingMicrometres[i])};
}
function bindSectionScene(find,t,values,dims,count=0){
 const panel=find("pathScene"),canvas=find("pathCanvas"),ctx=canvas.getContext("2d");
 const slider=find("pathStep"),angle=find("pathAngle"),units=find("pathUnits");
 panel.hidden=false;
 slider.max=t.evidence.adaptive.length;
 slider.value=count;
 slider.disabled=!t.evidence.adaptive.length;
 function draw(){
   const frame=sectionFrame(t,values,dims,+slider.value);
   const [w,h,d]=frame.shape;
   const [sx,sy,sz]=units.checked?frame.pitch:[1,1,1];
   const theta=Number(angle.value)*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
   const tilt=.44,lift=Math.sqrt(1-tilt*tilt);
   const span=Math.hypot(w*sx,h*sy);
   const scale=Math.min(810/span,510/(d*sz*lift+span*tilt));
   function project(x,y,z){
     x=(x-w/2)*sx;y=(y-h/2)*sy;z=(z-d/2)*sz;
     const depth=x*s+y*c;
     return [450+scale*(x*c-y*s),300+scale*(depth*tilt-z*lift),depth*lift+z*tilt];
   }
   function polygon(points,fill,stroke){
     ctx.beginPath();
     for(const [x,y] of points)ctx.lineTo(x,y);
     ctx.closePath();
     if(fill){ctx.fillStyle=fill;ctx.fill()}
     ctx.strokeStyle=stroke;ctx.stroke();
   }
   const gradient=ctx.createRadialGradient(450,300,10,450,300,540);
   gradient.addColorStop(0,"#153748");gradient.addColorStop(1,"#06131f");
   ctx.fillStyle=gradient;ctx.fillRect(0,0,900,600);
   for(let z=0;z<d;z++){
     const seen=frame.visible.has(z+t.lo);
     ctx.setLineDash(seen?[]:[6,8]);
     ctx.lineWidth=seen?2:1.4;
     polygon([[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>project(x,y,z+.5)),
       seen?"#68c6cc0a":null,seen?"#74d4d68c":"#97adb65e");
   }
   ctx.setLineDash([]);ctx.lineWidth=.75;
   const cubes=frame.cells.map(p=>[project(...p)[2],p]).sort((a,b)=>a[0]-b[0]);
   for(const [,[x,y,z]] of cubes){
     const pt=(i,j,k)=>project(x+i,y+j,z+k);
     const palette=z===0?["#d29048","#a66038","#ffd393"]:z===d-1?
       ["#647fd8","#4559a7","#b6c9ff"]:["#219c9d","#166f7c","#86f0d7"];
     const i=s>0?1:0,j=c>0?1:0;
     polygon([pt(i,0,0),pt(i,1,0),pt(i,1,1),pt(i,0,1)],palette[0],"#08273588");
     polygon([pt(0,j,0),pt(1,j,0),pt(1,j,1),pt(0,j,1)],palette[1],"#08273588");
     polygon([pt(0,0,1),pt(1,0,1),pt(1,1,1),pt(0,1,1)],palette[2],"#08273599");
   }
   const r=frame.transport,pct=x=>Number((100*x).toPrecision(4))+"%";
   const range=r.status==="UNKNOWN"?"UNKNOWN":pct(r.lower)+" to "+pct(r.upper);
   const summary=frame.visible.size+" of "+d+" planes visible · "+frame.cells.length+" labeled cells · "+
     frame.status+" · Tracer share "+range;
   find("pathSceneStatus").textContent=summary;
   find("pathPlanes").textContent="Observed planes along "+"XYZ"[t.axis]+" · "+[...frame.visible].sort((a,b)=>a-b).join(", ")+
     (frame.latest===undefined?"":" · Latest "+frame.latest);
   canvas.setAttribute("aria-label",summary);
 }
 slider.oninput=angle.oninput=units.onchange=draw;
 draw();
}
if(typeof module!=="undefined")module.exports={sectionFrame};
