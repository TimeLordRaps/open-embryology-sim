"use strict";
function lensGeometry({records,dims,index,source,total,flags}){
 const graph=middleComponents(records,dims),edge=graph.edges[index],locations=graph.locations[index];
 if(!edge||locations.length!==total)throw Error("Changed interface");
 const pair=[graph.labels[edge.i],graph.labels[edge.j]];
 if(!pair.includes(source))throw Error("Changed source");
 const receiver=pair.find(x=>x!==source);
 // Independently query original row spans on both sides of every replay marker.
 function contains(id,p){
   const r=records[id];
   let lo=0,hi=r.used/2;
   while(lo<hi){
     const mid=Math.floor((lo+hi)/2),j=2*mid,block=r.blocks[j>>>16],k=j%65536;
     if(p<block[k])hi=mid;
     else if(p>=block[k]+block[k+1])lo=mid+1;
     else return true;
   }
   return false;
 }
 const stride=[1,dims[0],dims[0]*dims[1]];
 for(const face of flags){
   if(!Number.isInteger(face)||face<1||face>total)throw Error("Invalid face number");
   const v=locations[face-1],axis=v%3,p=Math.floor(v/3),q=p-stride[axis];
   if(Math.floor(p/stride[axis])%dims[axis]===0||
      !(contains(source,p)&&contains(receiver,q)||contains(receiver,p)&&contains(source,q)))
     throw Error("Marker does not separate this pair");
 }
 function sample(id,limit=260000){
   const r=records[id];
   let count=0;
   for(let j=0;j<r.used;j+=2)count+=r.blocks[j>>>16][j%65536+1];
   const out=new Uint32Array(Math.min(count,limit));
   let offset=0,i=0;
   // One deterministic jittered sample per equal stratum of occupied cells.
   let seed=53;
   function next(){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const a=Math.floor(i*count/out.length),b=Math.floor((i+1)*count/out.length);
     return a+Math.floor(seed/4294967296*(b-a));
   }
   let at=next();
   for(let j=0;j<r.used;j+=2){
     const block=r.blocks[j>>>16],p=block[j%65536],n=block[j%65536+1];
     while(i<out.length&&at<offset+n){out[i++]=p+at-offset;at=next()}
     offset+=n;
   }
   return out;
 }
 const others=Object.keys(records).map(Number).filter(id=>!pair.includes(id));
 const context=others.map(id=>sample(id,Math.ceil(120000/others.length)));
 return {context,source:sample(source),receiver:sample(receiver),receiverId:receiver,locations};
}
const contactLens=(()=>{
 const el=k=>document.getElementById("lens"+k),canvas=el("Canvas"),ctx=canvas.getContext("2d");
 const W=canvas.width,H=canvas.height,depth=new Float32Array(W*H),kind=new Uint8Array(W*H);
 const image=ctx.createImageData(W,H),palette=[[0,0,0],[99,208,194],[192,160,241],[111,192,225]];
 let source=null,worker=null,mesh=null,row=null,g=null,selected=0,yaw=.55,tilt=.13,focus=false,drag=null,picks=[],frame=0;
 let field=null,overview=null;
 let history=null,historyHit=null;
 function forget(){
   el("Stages").replaceChildren();
   el("Mode").disabled=el("Focus").disabled=false;
   el("Locator").hidden=true;
   overview=null;field=null;el("Field").hidden=true;history=historyHit=null;el("History").hidden=true;el("Message").textContent="";
   el("Compute").disabled=true;
 }
 function plot(){
   if(!history)return;
   const index=+el("Time").value,r=history[index],c=el("Chart").getContext("2d");
   const ctx=el("Slices").getContext("2d"),frame=field.frames[index];
   ctx.fillStyle="#06141f";ctx.fillRect(0,0,660,230);
   ctx.font="16px system-ui";ctx.textAlign="center";
   for(let t=0;t<3;t++){
     const origin=220*t+11;
     for(let j=0;j<1089;j++){
       const k=t*1089+j;
       if(!field.mask[k])continue;
       const v=Math.min(1,frame.values[k]+frame.tail/2);
       const [a,b,u]=v<.5?[[37,55,102],[48,205,199],2*v]:[[48,205,199],[255,223,114],2*v-1];
       ctx.fillStyle="rgb("+a.map((n,i)=>Math.round(n+(b[i]-n)*u)).join(",")+")";
       ctx.fillRect(origin+j%33*6,4+Math.floor(j/33)*6,6,6);
     }
     ctx.strokeStyle="white";ctx.lineWidth=2;ctx.strokeRect(origin+95,99,8,8);
     ctx.fillStyle="#cee5ef";ctx.fillText(["Column × row","Row × depth","Depth × column"][t],origin+99,223);
   }
   el("FieldTitle").textContent="Synthetic concentration · "+r.seconds.toFixed(1)+" seconds · estimated upper limit on omitted weight "+frame.tail.toExponential(3);
   el("Field").hidden=false;
   const top=Math.max(.000001,...history.map(s=>s.high));
   c.fillStyle="#061824";c.fillRect(0,0,560,170);
   c.strokeStyle="#78ddce";c.lineWidth=4;c.beginPath();
   history.forEach((s,i)=>c.lineTo(10+10.8*i,132-118*(s.low+s.high)/(2*top)));c.stroke();
   c.fillStyle="#ffbc65";c.fillRect(9+10.8*index,4,3,130);
   c.fillStyle="#cee5ef";c.font="22px system-ui";c.fillText("0 seconds",8,161);c.fillText("5 seconds",443,161);
   el("Value").textContent=r.seconds.toFixed(1)+" seconds · "+(Math.floor(r.low*1e8)/1e8).toFixed(8)+" to "+(Math.ceil(r.high*1e8)/1e8).toFixed(8)+" micromoles per litre";
   el("Time").setAttribute("aria-valuetext",r.seconds+" seconds");
   el("Message").textContent="Vertical scale 0 to "+top.toPrecision(4)+" micromoles per litre. Interval midpoints every tenth of a second. Five-second endpoint overlaps replay. Numerical padding is approximate. Amber anatomy markers stay at five seconds.";
 }
 el("Time").oninput=()=>{plot();schedule()};
 el("Volume").onchange=schedule;
 el("Zoom").oninput=schedule;
 for(const [name,value] of [["Wide",0],["Pair",50],["Near",100]]){
   el(name).onclick=()=>{el("Zoom").value=value;schedule()};
 }
 el("Compute").onclick=()=>{
   if(!mesh||!historyHit)return;
   try{
     const input=source.output[source.hashes.indexOf(row.digest)];
     history=faceHistory(input.runs,g.dims,mesh.locations[historyHit.face-1],row.selected,row.pitches[el("Pitch").value],historyHit);
     field=contactField(input.runs,g.dims,mesh.locations[historyHit.face-1],row.selected,row.pitches[el("Pitch").value],history);
     el("History").hidden=false;el("Volume").checked=true;plot();schedule();
   }catch(e){el("Field").hidden=true;el("History").hidden=true;el("Message").textContent="History unavailable · "+e.message}
 };
 function clear(){
   forget();
   worker?.terminate();worker=null;source=mesh=row=g=drag=null;picks=[];
   cancelAnimationFrame(frame);frame=0;el("Case").replaceChildren();
   for(const k of ["Tag","Count","Info","Note","Proof","Source","Receiver"])el(k).textContent="";
   ctx.clearRect(0,0,W,H);
 }
 const pretty=s=>s.replaceAll("_"," ");
 function mount(output,hashes,catalog){
   clear();
   // The replay catalogue is derived from the de Bakker atlas: data/derived/ (build_local_data.py).
   if(!derivedReady(el(""),{"contact_replay.js":typeof contactReplay==="undefined"?undefined:contactReplay},"Tracer exception catalogue"))return;
   source={output,hashes,catalog};
   for(const [i,r] of contactReplay.entries()){
     const grid=catalog[r.digest];
     if(!grid||grid.specimen!==r.specimen)continue;
     el("Case").add(new Option(r.specimen.split("-")[1]+" · "+pretty(grid.entries[r.selected].name),i));
   }
   el("Case").value=contactReplay.findIndex(r=>r.selected===74);
   if(el("").open)load();
 }
 function load(expected){
   forget();
   worker?.terminate();worker=null;mesh=null;picks=[];drag=null;
   ctx.clearRect(0,0,W,H);
   if(!source||!el("").open)return;
   row=contactReplay[+el("Case").value];g=source.catalog[row.digest];
   const input=source.output[source.hashes.indexOf(row.digest)];
   selected=0;focus=false;el("Cut").value=100;
   for(const k of ["Tag","Count","Note","Proof","Source","Receiver"])el(k).textContent="";
   el("Info").textContent="Locating shared faces…";
   const script=middleComponents.toString()+"\n"+lensGeometry.toString()+"\nonmessage=e=>{const m=lensGeometry(e.data);postMessage(m,[m.source.buffer,m.receiver.buffer,m.locations.buffer,...m.context.map(a=>a.buffer)])}";
   const url=URL.createObjectURL(new Blob([script],{type:"text/javascript"}));
   try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
   const active=worker;
   active.onerror=()=>{if(active===worker){el("Info").textContent="Interface unavailable.";active.terminate();worker=null}};
   active.onmessage=e=>{
     if(active!==worker)return;
     active.terminate();worker=null;mesh=e.data;
     const names=[g.entries[row.selected].name,g.entries[mesh.receiverId].name].sort();
     if(Array.isArray(expected)&&names.some((v,i)=>v!==expected[i])){
       mesh=null;el("Info").textContent="Different tissue pair. Comparison unavailable.";return;
     }
     el("Source").textContent="Source · "+pretty(g.entries[row.selected].name);
     el("Receiver").textContent="Receiver · "+pretty(g.entries[mesh.receiverId].name);
     el("Proof").textContent="Recorded result · "+row.file+" · Secure Hash Algorithm 256-bit digest "+row.checksum+" · Original label file digest "+row.digest;
     render();
   };
   active.postMessage({records:input.runs,dims:g.dims,index:row.edgeIndex,source:row.selected,total:row.faces,flags:Object.values(row.cases).flatMap(c=>c.outside.map(h=>h.face))});
 }
 function render(){
   if(!mesh)return;
   const key=el("Pitch").value,mode=el("Mode").value,pitch=row.pitches[key],hits=row.cases[key].outside;
   const [w,h,d]=g.dims,A=w*h;
   function point(v,face){
     const p=face?Math.floor(v/3):v,xyz=[p%w,Math.floor(p/w)%h,Math.floor(p/A)];
     if(face)xyz[v%3]-=.5;
     return xyz;
   }
   const hit=hits[selected],where=point(mesh.locations[hit.face-1],true);
   if(historyHit!==hit){
     forget();historyHit=hit;el("Compute").disabled=false;
     stageStrip(el("Stages"),source,contactReplay,row,[g.entries[row.selected].name,g.entries[mesh.receiverId].name].sort(),key,
       (index,names)=>{el("Case").value=index;load(names)});
   }
   const volume=field&&el("Volume").checked;
   const layers=volume?[]:mode==="contact"?[[mesh.locations,3]]:mode==="source"?[[mesh.source,1]]:mode==="receiver"?[[mesh.receiver,2]]:[[mesh.source,1],[mesh.receiver,2]];
   const lo=[...where],hi=[...where];
   for(const [points,id] of layers)for(let i=0;i<points.length;i+=13){
     const pos=point(points[i],id===3);
     for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],pos[k]);hi[k]=Math.max(hi[k],pos[k])}
   }
   const center=volume?[...where]:focus?where:lo.map((v,i)=>(v+hi[i])/2);
   if(volume)center[field.axis]+=field.receiverOffset;
   const radius=volume?16.5*Math.hypot(...pitch):Math.max(1,Math.hypot(...lo.map((v,i)=>(hi[i]-v)*pitch[i]))/2);
   const elCut=Number(el("Cut").value);
   let scale=(focus&&!volume?2.9:1)*H*.47/radius,cut=lo[2]+(hi[2]-lo[2])*Number(el("Cut").value)/100;
   const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(tilt),sb=Math.sin(tilt);
   el("Mode").disabled=el("Focus").disabled=!!volume;
   el("Navigation").hidden=el("Locator").hidden=!volume;
   const zoom=+el("Zoom").value;
   let camera={x:W/2,y:H/2};
   if(volume){
     if(!overview||overview.yaw!==yaw||overview.tilt!==tilt){
       overview={yaw,tilt,...drawLocator(el("Map"),mesh,g.dims,pitch,center,ca,sa,cb,sb)};
     }
     el("Bounds").textContent="Receiver at "+center.join(", ")+" · full box "+pitch.map(v=>(33*v).toFixed(1)).join(" × ")+" micrometres under selected spacing.";
     // Keep the receiver centred. Fit all occupied cell corners, independent of cut and time.
     let mx=0,my=0;
     for(let j=0;j<field.volume.length;j++){
       if(!field.volume[j])continue;
       const x=(j%33-16)*pitch[0],y=(Math.floor(j/33)%33-16)*pitch[1],z=(Math.floor(j/1089)-16)*pitch[2];
       mx=Math.max(mx,Math.abs(ca*x+sa*z));
       my=Math.max(my,Math.abs(cb*y-sb*(-sa*x+ca*z)));
     }
     mx+=(Math.abs(ca)*pitch[0]+Math.abs(sa)*pitch[2])/2;
     my+=(Math.abs(cb)*pitch[1]+Math.abs(sb)*(Math.abs(sa)*pitch[0]+Math.abs(ca)*pitch[2]))/2;
     camera=scaleCamera(overview,W,H,Math.min(.45*W/mx,.40*H/my),zoom);
     scale=camera.scale;
     el("Span").textContent="View width · "+(W/scale).toFixed(1)+" micrometres";
     el("Zoom").setAttribute("aria-valuetext",el("Span").textContent);
   }
   function project(x,y,z){
     x=(x-center[0])*pitch[0];y=(y-center[1])*pitch[1];z=(z-center[2])*pitch[2];
     const back=-x*sa+z*ca;
     return [camera.x+scale*(ca*x+sa*z),camera.y+scale*(cb*y-sb*back),scale*(sb*y+cb*back)];
   }
   const last=Math.round(32*(elCut-1)/99);
   if(volume){
     ctx.clearRect(0,0,W,H);
     if(zoom<100)drawContext(ctx,overview,camera,zoom);
     drawContactVolume(ctx,field,+el("Time").value,pitch,last,center,project,ca,sa,cb,sb);
   }else{
   depth.fill(-Infinity);kind.fill(0);
   for(const [points,id] of layers){
     const step=Math.max(1,Math.ceil(points.length/(drag?45000:300000)));
     for(let i=0;i<points.length;i+=step){
       const xyz=point(points[i],id===3);
       if(elCut<100&&xyz[2]>cut)continue;
       const [u,v,z]=project(...xyz),x=Math.round(u),y=Math.round(v);
       if(x<2||x>=W-2||y<2||y>=H-2)continue;
       const j=y*W+x;
       for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){
         const q=a*a+b*b;if(q>5)continue;
         const k=j+a+b*W,t=z-q*.45;
         if(t>depth[k]){depth[k]=t;kind[k]=id}
       }
     }
   }
   const pixels=image.data;
   pixels.fill(0);
   for(let j=0;j<kind.length;j++){
     if(!kind[j])continue;
     const z=depth[j],shade=(k)=>Math.max(-4,Math.min(4,(depth[k]-z)||0));
     const nx=(shade(j-2)-shade(j+2))/4,ny=(shade(j-W*2)-shade(j+W*2))/4;
     const light=Math.max(0,(.84-.38*nx-.45*ny)/Math.sqrt(1+nx*nx+ny*ny));
     const s=Math.max(.2,.34+light*.69+z/(radius*scale)*.22);
     const rgb=palette[kind[j]];
     for(let k=0;k<3;k++)pixels[4*j+k]=s*rgb[k]+17*light**5;
     pixels[4*j+3]=255;
   }
   ctx.putImageData(image,0,0);
   }
   picks=[];
   for(const [i,item] of hits.entries()){
     const pos=point(mesh.locations[item.face-1],true);
     if(volume){
       if(i!==selected||pos[2]>center[2]+last-15.5)continue;
     }else if(elCut<100&&pos[2]>cut)continue;
     const [x,y]=project(...pos);
     if(x<0||x>W||y<0||y>H)continue;
     picks.push({x,y,i});
     ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle="#ffb441";ctx.fill();
   }
   const mark=picks.find(a=>a.i===selected);
   if(mark){
     ctx.beginPath();ctx.arc(mark.x,mark.y,13,0,Math.PI*2);ctx.strokeStyle="#061824";ctx.lineWidth=6;ctx.stroke();
     ctx.strokeStyle="white";ctx.lineWidth=3;ctx.stroke();
   }
   const bar=10**Math.floor(Math.log10(185/scale)),length=bar*(bar*scale<37?5:bar*scale<85?2:1);
   ctx.fillStyle="#e3f5ff";ctx.fillRect(28,H-32,length*scale,3);
   ctx.font="20px system-ui";ctx.fillText(length+" µm",28,H-43);
   el("Tag").textContent="Carnegie stage "+row.specimen.slice(2,4)+" · "+row.faces.toLocaleString("en-US")+" shared faces";
   if(volume)el("Tag").textContent=(zoom===100?"Local volume":zoom===0?"Atlas":zoom===50?"Tissue pair":"Linked view")+" · "+(+el("Time").value/10).toFixed(1)+" seconds · "+(last+1)+" of 33 planes";
   el("Count").textContent=(selected+1)+" of "+hits.length;
   const b=row.bounds[key],fmt=(v,f)=>(f(v*1e7)/1e7).toFixed(7);
   el("Info").textContent="Face "+hit.face+(mark?"":" · outside view")+"\nColumn, row, depth · "+where.join(", ")+"\n"+
    (hit.high<b.low?"Below":"Above")+" sampled range\n"+fmt(hit.low,Math.floor)+" to "+fmt(hit.high,Math.ceil)+"\nmicromoles per litre";
   el("Note").textContent=volume?"Local synthetic concentration across included labels. Colours use the scale below with shaded walls. White ring projects the selected interface through tissue. The volume overlays sampled context, including nearer tissue. Depth cuts affect only the volume. Uncheck the volume to return to the atlas.":"Atlas reconstruction · "+picks.length+" markers in view. Lengths in micrometres (µm) assume the selected spacing. Calibration unknown. Display samples are illustrative. Face positions use the full grid.";
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;render()})}
 el("").ontoggle=load;el("Case").onchange=load;
 el("Pitch").onchange=()=>{selected=0;schedule()};
 el("Mode").onchange=el("Cut").oninput=schedule;
 el("Reset").onclick=()=>{el("Zoom").value=100;focus=false;yaw=.55;tilt=.13;el("Cut").value=100;schedule()};
 el("Focus").onclick=()=>{focus=true;el("Cut").value=100;schedule()};
 for(const [id,step] of [["Back",-1],["Next",1]])el(id).onclick=()=>{
   if(!mesh)return;
   const n=row.cases[el("Pitch").value].outside.length;
   selected=(selected+step+n)%n;schedule();
 };
 canvas.onkeydown=e=>{
   if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
   e.preventDefault();yaw+=(e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0)*.12;
   tilt+=(e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0)*.12;schedule();
 };
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw,tilt,moved:false}};
 canvas.onpointermove=e=>{
   if(!drag)return;
   const x=e.clientX-drag.x,y=e.clientY-drag.y;
   if(Math.hypot(x,y)>3)drag.moved=true;
   if(drag.moved){yaw=drag.yaw+x*.009;tilt=drag.tilt+y*.009;schedule()}
 };
 canvas.onpointercancel=()=>{drag=null;schedule()};
 canvas.onpointerup=e=>{
   if(drag&&!drag.moved){
     const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width,y=(e.clientY-b.top)*H/b.height;
     let min=12*W/b.width;
     for(const a of picks){const dist=Math.hypot(a.x-x,a.y-y);if(dist<min){min=dist;selected=a.i}}
   }
   drag=null;schedule();
 };
 return {mount,clear};
})();
