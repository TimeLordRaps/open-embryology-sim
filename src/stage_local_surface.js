"use strict";
const localBoundary=typeof module==="undefined"?boundary:require("./label_surface").boundary;

// One band spans the entire stored grid. Cache only the last requested code.
function specimenTrace(plane,code){
 const runs=plane.tissues.find(t=>Number(t.code)===code)?.runs;
 if(!runs||!code)throw Error("Missing source runs");
 const nodes=[],partition=typeof module==="undefined"?bandPieces:require("./stage_components").bandPieces;
 const {ids}=partition(runs,plane.section.dims,nodes,code,1);
 return {plane,code,runs,ids,nodes};
}

// Binary occupancy for one code only. Absence means another code or stored zero.
function localShape(planeInput,grid,code,radius=15,isolate=false,trace=null){
 const {section:{dims,extent},tissues}=planeInput;
 const runs=tissues.find(t=>Number(t.code)===code)?.runs;
 if(!runs||!code||!Number.isInteger(radius)||radius<0||radius>15||
    grid.length!==3||!grid.every((v,i)=>Number.isInteger(v)&&v>=0&&v<dims[i]))
   throw Error("Invalid local surface");
 const pitch=extent.map((e,i)=>e/dims[i]);
 if(!pitch.every(v=>Number.isFinite(v)&&v>0))throw Error("Invalid grid spacing");
 const low=grid.map(x=>Math.max(0,x-radius));
 const size=grid.map((x,i)=>Math.min(dims[i],x+radius+1)-low[i]);
 const [w,h,d]=size,data=new Uint8Array(w*h*d);
 const index=([x,y,z])=>x+dims[0]*(y+dims[1]*z);
 const at=p=>runs.blocks[p>>>16][p%65536];
 function first(n){
   let lo=0,hi=runs.used/2;
   while(lo<hi){
     const mid=Math.floor((lo+hi)/2),p=mid*2;
     if(at(p)+at(p+1)<=n)lo=mid+1;else hi=mid;
   }
   return lo*2;
 }
 for(let z=0;z<d;z++)for(let y=0;y<h;y++){
   const base=w*(y+h*z),start=index([low[0],low[1]+y,low[2]+z]);
   for(let p=first(start);p<runs.used&&at(p)<start+w;p+=2){
     data.fill(1,base+Math.max(0,at(p)-start),base+Math.min(w,at(p)+at(p+1)-start));
   }
 }
 const center=grid.map((v,i)=>v-low[i]);
 if(!data[center[0]+w*(center[1]+h*center[2])])throw Error("Missing selected cell");
 // Visit the cursor component first. Exclude edge and corner contacts.
 const queue=new Uint32Array(data.length),stride=[1,w,w*h];
 function flood(seed,mark){
   let head=0,tail=1;
   queue[0]=seed;data[seed]=mark;
   while(head<tail){
     const i=queue[head++];
     for(let axis=0;axis<3;axis++){
       const step=stride[axis],coord=Math.floor(i/step)%size[axis];
       if(coord>0&&data[i-step]===1){queue[tail++]=i-step;data[i-step]=mark}
       if(coord+1<size[axis]&&data[i+step]===1){queue[tail++]=i+step;data[i+step]=mark}
     }
   }
   return tail;
 }
 const connected=flood(center[0]+w*(center[1]+h*center[2]),2);
 let whole=null;
 function group(point){
   const n=index(point),p=first(n);
   if(p>=runs.used||at(p)>n)throw Error("Missing component run");
   return trace.ids[p/2];
 }
 if(trace){
   if(trace.plane!==planeInput||trace.runs!==runs||trace.code!==code)throw Error("Wrong specimen trace");
   const id=group(grid);
   whole={id,pieces:1,inside:connected,cells:trace.nodes[id].count,components:trace.nodes.length};
 }
 let pieces=1,total=connected;
 for(let i=0;i<data.length;i++)if(data[i]===1){
   const linked=whole&&group([low[0]+i%w,low[1]+Math.floor(i/w)%h,low[2]+Math.floor(i/(w*h))])===whole.id;
   const count=flood(i,linked?2:3);
   if(linked){whole.pieces++;whole.inside+=count}
   total+=count;pieces++;
 }
 if(whole&&whole.inside>whole.cells)throw Error("Impossible component size");
 if(!isolate)for(let i=0;i<data.length;i++)if(data[i]===3)data[i]=2;
 const {volume,faces}=localBoundary(data,size,2);
 if(volume!==(isolate?(whole?.inside??connected):total))throw Error("Inconsistent local volume");
 const counts=[0,0,0];
 for(const face of faces){
   const [point,a,sign]=face;
   let kind=0;
   if(point[a]+sign<0||point[a]+sign>=size[a]){
     const neighbour=point.map((v,i)=>v+low[i]);
     neighbour[a]+=sign;
     if(neighbour[a]<0||neighbour[a]>=dims[a])kind=2;
     else{
       const n=index(neighbour),p=first(n);
       if(p<runs.used&&at(p)<=n)kind=1;
     }
   }
   counts[kind]++;face.push(kind);
 }
 return {volume,faces,counts,pitch,size,center,pieces,total,connected,whole};
}

// Accumulate every selected run into bounded display blocks. Each block is
// included if any source cell belongs to this component. Keep exact edge widths.
function componentOverview(trace,id,grid,limit=64){
 const {plane,runs,ids,nodes}=trace,{dims,extent}=plane.section;
 if(!nodes[id]||!Number.isInteger(limit)||limit<1||limit>64)throw Error("Invalid overview");
 const [w,h]=dims,low=dims.slice(),high=[0,0,0];
 const at=p=>runs.blocks[p>>>16][p%65536];
 let cells=0,found=false;
 for(let i=0;i<ids.length;i++)if(ids[i]===id){
   const start=at(2*i),n=at(2*i+1),x=start%w,y=Math.floor(start/w)%h,z=Math.floor(start/(w*h));
   if(!n||x+n>w||z>=dims[2])throw Error("Invalid component run");
   low[0]=Math.min(low[0],x);low[1]=Math.min(low[1],y);low[2]=Math.min(low[2],z);
   high[0]=Math.max(high[0],x+n);high[1]=Math.max(high[1],y+1);high[2]=Math.max(high[2],z+1);
   cells+=n;
   if(grid[2]===z&&grid[1]===y&&grid[0]>=x&&grid[0]<x+n)found=true;
 }
 if(!found||cells!==nodes[id].count)throw Error("Component coverage disagreement");
 const span=high.map((v,i)=>v-low[i]),step=span.map(v=>Math.ceil(v/limit));
 const bins=span.map((v,i)=>Math.ceil(v/step[i]));
 const counts=new Uint32Array(bins[0]*bins[1]*bins[2]);
 for(let i=0;i<ids.length;i++)if(ids[i]===id){
   const start=at(2*i),x=start%w-low[0],end=x+at(2*i+1);
   const y=Math.floor((Math.floor(start/w)%h-low[1])/step[1]);
   const z=Math.floor((Math.floor(start/(w*h))-low[2])/step[2]);
   const base=bins[0]*(y+bins[1]*z);
   for(let j=Math.floor(x/step[0]);j*step[0]<end;j++)
     counts[base+j]+=Math.min(end,(j+1)*step[0])-Math.max(x,j*step[0]);
 }
 if(counts.reduce((a,b)=>a+b,0)!==cells)throw Error("Missing component samples");
 const {volume,faces}=localBoundary(Uint8Array.from(counts,n=>Number(n>0)),bins,1);
 if(!faces){
   if(limit<=16)throw Error("Overview too complex");
   return componentOverview(trace,id,grid,Math.floor(limit/2));
 }
 const pitch=step.map((n,i)=>n*extent[i]/dims[i]);
 shadeBlocks(faces,counts,bins,pitch,()=>3);
 return {faces,low,span,step,bins,counts,cells,blocks:volume,
   size:span.map((n,i)=>n/step[i]),pitch,
   center:grid.map((n,i)=>(n-low[i]+.5)/step[i]-.5)};
}

function shadeBlocks(faces,counts,bins,pitch,kind){
 // Smooth only the lighting normals. Preserve every occupied block face.
 const normals=new Map();
 for(const face of faces){
   const [p]=face,key=p[0]+bins[0]*(p[1]+bins[1]*p[2]);
   if(!normals.has(key)){
     const normal=[0,0,0];
     for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
       const i=p[0]+x,j=p[1]+y,k=p[2]+z;
       if(i<0||i>=bins[0]||j<0||j>=bins[1]||k<0||k>=bins[2])continue;
       if(!counts[i+bins[0]*(j+bins[1]*k)])continue;
       normal[0]-=x/pitch[0];normal[1]-=y/pitch[1];normal[2]-=z/pitch[2];
     }
     const length=Math.hypot(...normal);
     normals.set(key,length?normal.map(n=>n/length):null);
   }
   face.push(kind(key),normals.get(key));
 }
}
function paintSurface(canvas,shape,yaw,tilt){
   if(!shape)return;
   canvas.width=800; // Start each orbit frame with a clean drawing state.
   const {pitch,faces,size,center}=shape,ctx=canvas.getContext("2d");
   const scale=450/Math.hypot(...size.map((n,i)=>n*pitch[i]));
   const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(tilt),v=Math.sin(tilt);
   const depth=[s*u,v,c*u],light=[.43,.78,.57];
   function project(p){
     const [x,y,z]=p.map((n,i)=>(Math.min(n,size[i])-size[i]/2)*pitch[i]*scale);
     return [400+x*c-z*s,250+y*u-(x*s+z*c)*v];
   }
   ctx.fillStyle="#071925";ctx.fillRect(0,0,800,500);
   const layers=faces.filter(([,a,sign])=>depth[a]*sign>1e-9).map(face=>
     [face[0].reduce((sum,n,i)=>sum+n*Math.sign(depth[i]),0),face]);
   layers.sort((a,b)=>a[0]-b[0]);
   ctx.lineWidth=.6;
   for(const [,[p,a,sign,kind,normal]] of layers){
     const b=(a+1)%3,d=(a+2)%3,q=p.slice();
     if(sign>0)q[a]++;
     const tint=shape.palette?.[kind]??[ [91,222,207],[253,178,85],[156,168,190],[141,192,255] ][kind];
     let shade=.48+.28*Math.abs(depth[a])+.24*light[a]*(a===1?-sign:sign);
     if(normal&&normal[a]*sign>=0){
       const [x,y,z]=normal,right=x*c-z*s,down=y*u-(x*s+z*c)*v;
       const front=(x*s+z*c)*u+y*v;
       shade=.26+.66*Math.max(0,.64*front-.48*right-.6*down)+.12*Math.abs(depth[a]);
     }
     ctx.strokeStyle=ctx.fillStyle="rgb("+tint.map(t=>Math.round(t*shade)).join(",")+")";
     ctx.beginPath();ctx.moveTo(...project(q));q[b]++;ctx.lineTo(...project(q));
     q[d]++;ctx.lineTo(...project(q));q[b]--;ctx.lineTo(...project(q));
     ctx.closePath();ctx.fill();ctx.stroke();
   }
   if(!center)return;
   ctx.beginPath();ctx.arc(...project(center.map(n=>n+.5)),8,0,2*Math.PI);
   ctx.lineWidth=5;ctx.strokeStyle="#071925";ctx.stroke();
   ctx.lineWidth=2;ctx.strokeStyle="white";ctx.stroke();
 }
function localSurfacePanel(host,plane){
 const panel=document.createElement("details"),title=document.createElement("summary");
 title.textContent="Explore the local three-dimensional surface";
 const stats=document.createElement("div"),legend=document.createElement("div");
 legend.textContent="Each piece joins cells of this code across shared faces within 15 cells per axis of the cursor. Separate pieces may reconnect outside the window. Teal marks a change of code, amber a cut through the same code and grey the file edge. The ring projects the cursor through the surface. Drag to orbit or use the arrow keys. Home resets the camera.";
 const canvas=document.createElement("canvas");
 canvas.width=800;canvas.height=500;canvas.tabIndex=0;
 canvas.style.cssText="max-width:800px;max-height:none;margin:auto;touch-action:none;cursor:grab";
 canvas.setAttribute("aria-label","Local cell surface. Arrow keys rotate the view.");
 const toggle=document.createElement("input"),label=document.createElement("label"),summary=document.createElement("div");
 toggle.type="checkbox";toggle.style.width="auto";toggle.onchange=refresh;
 label.append(toggle," Isolate the piece under the cursor");
 summary.className="piece-summary";summary.setAttribute("aria-live","polite");
 const follow=document.createElement("input"),option=document.createElement("label"),report=document.createElement("div");
 follow.type="checkbox";follow.style.width="auto";follow.onchange=refresh;
 option.append(follow," Follow connections through the full specimen grid");
 report.className="specimen-trace";report.setAttribute("aria-live","polite");
 const overview=document.createElement("input"),control=document.createElement("label"),coverage=document.createElement("div");
 overview.type="checkbox";overview.style.width="auto";overview.onchange=refresh;
 control.append(overview," Show whole component");
 coverage.className="component-coverage";coverage.setAttribute("aria-live","polite");
 let trace=null,cache=null;
 panel.append(title,stats,label,option,control,summary,report,coverage,canvas,legend);host.append(panel);
 let grid,code,shape,yaw=.62,tilt=-.4;
 function paint(){paintSurface(canvas,shape,yaw,tilt)}
 function refresh(){
   shape=null;canvas.hidden=true;canvas.style.display="none";stats.textContent="";
   summary.textContent="";report.textContent="";toggle.disabled=!code;
   follow.disabled=!toggle.checked||!code;
   if(trace?.code!==code||!panel.open||follow.disabled||!follow.checked)trace=null;
   overview.disabled=!follow.checked||follow.disabled;
   coverage.textContent="";
   if(!trace)cache=null;
   if(!panel.open)return;
   if(!code){stats.textContent="Stored zero. Move to a nonzero code to reconstruct its surface.";return}
   try{
     if(!follow.disabled&&follow.checked)trace??=specimenTrace(plane,code);
     shape=localShape(plane,grid,code,15,toggle.checked,trace);
     if(shape.whole){
       const {pieces,inside,cells,components}=shape.whole;
       report.textContent=pieces+" of "+shape.pieces+" local pieces connect to the cursor through the stored grid. The window contains "+inside+" connected cells. The full cursor component contains "+cells+" cells. This code has "+components+" components across the grid. Connections beyond the file are unknown.";
     }
     summary.textContent=shape.pieces+(shape.pieces===1?" local piece":" local pieces")+" · Cursor piece contains "+shape.connected+" of "+shape.total+" matching cells · "+(trace?"Full-grid paths enabled":toggle.checked?"Showing cursor piece":"Showing all pieces");
     const [changed,cut,edge]=shape.counts;
     stats.textContent="Code "+code+" within this window · "+shape.volume+" cells · "+changed+" code-change faces · "+cut+" cut faces · "+edge+" file-edge faces";
     if(!overview.disabled&&overview.checked){
       const id=shape.whole.id;
       if(cache?.id!==id)cache={id,model:componentOverview(trace,id,grid)};
       const model=cache.model;
       shape={...model,center:grid.map((n,i)=>(n-model.low[i]+.5)/model.step[i]-.5)};
       coverage.textContent="Whole component · "+model.cells+" source cells · "+model.blocks+" occupied blocks · up to "+model.step.join(" × ")+" cells per block. Blue shows every block containing a selected cell. Small gaps may disappear and thin regions may appear thicker. Face counts above describe the local window only.";
     }
     canvas.setAttribute("aria-label",(shape.blocks?"Whole component overview":"Local cell surface")+". Arrow keys rotate the view.");
     paint();canvas.hidden=false;canvas.style.display="block";
   }catch{shape=null;canvas.hidden=true;canvas.style.display="none";stats.textContent="Local surface unavailable."}
 }
 function rotate(x,y){yaw+=x;tilt=Math.max(-1.55,Math.min(1.55,tilt+y));paint()}
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))rotate(e.movementX*.012,e.movementY*.012)};
 canvas.onkeydown=e=>{
   if(e.key==="Home"){e.preventDefault();yaw=.62;tilt=-.4;paint();return}
   const delta={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key];
   if(delta){e.preventDefault();rotate(...delta)}
 };
 panel.ontoggle=refresh;
 return (point,k)=>{grid=point;code=k;refresh()};
}
if(typeof module!=="undefined")module.exports={localShape,specimenTrace,componentOverview,shadeBlocks};
