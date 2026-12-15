"use strict";
// Orthographic rays through pixel centres. The camera basis and scale
// match paintSurface. Horizontal runs are boxes one row and plane thick.
function obliqueFrame({dims,extent,tissues,yaw,tilt,keep,width=800,height=500,skip=true}){
 const [w,h,d]=dims;
 if(![w,h,d,width,height,keep].every(n=>Number.isInteger(n)&&n>0)||
    keep>d||w*h*d>2147483647||width*height>4000000||
    ![yaw,tilt,...extent].every(Number.isFinite)||extent.some(v=>v<=0))throw Error("Invalid camera");
 const offsets=new Uint32Array(h*keep+1);
 // Conservative horizontal bounds across each 16-row by 16-plane tile.
 const columns=Math.ceil(h/16),tiles=columns*Math.ceil(keep/16);
 const low=new Uint32Array(tiles).fill(w),high=new Uint32Array(tiles);
 function visit(add){
   for(const {runs,code} of tissues){
     if(!Number.isInteger(+code)||+code<1||+code>255)throw Error("Invalid label");
     for(let p=0;p<runs.used;p+=2){
       const block=runs.blocks[p>>>16],start=block[p%65536],n=block[p%65536+1];
       const row=Math.floor(start/w),x=start%w;
       if(row>=h*keep)break;
       if(!n||x+n>w)throw Error("Invalid row");
       add(row,x,n,+code);
     }
   }
 }
 visit(row=>offsets[row+1]++);
 for(let i=1;i<offsets.length;i++)offsets[i]+=offsets[i-1];
 const cursor=offsets.slice(),count=offsets[offsets.length-1];
 const left=new Uint32Array(count),right=new Uint32Array(count),labels=new Uint8Array(count);
 visit((row,x,n,code)=>{
   if(skip){
     const tile=((row%h)>>>4)+columns*(Math.floor(row/h)>>>4);
     low[tile]=Math.min(low[tile],x);high[tile]=Math.max(high[tile],x+n);
   }
   const j=cursor[row]++;left[j]=x;right[j]=x+n;labels[j]=code;
 });
 const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(tilt),v=Math.sin(tilt);
 const scale=.9*height/Math.hypot(...extent),pitch=extent.map((e,i)=>e/dims[i]);
 const dir=[-s*u,-v,-c*u].map((n,i)=>Math.abs(n)<1e-14?0:n/pitch[i]);
 const [dx,dy,dz]=dir,sy=Math.sign(dy),sz=Math.sign(dz);
 const hits=new Int32Array(width*height).fill(-1),codes=new Uint8Array(hits.length);
 const distance=new Float32Array(hits.length);
 const bounds=[w,h,keep],origin=[0,0,0];
 let visible=0;
 for(let py=0;py<height;py++)for(let px=0;px<width;px++){
   const a=(px+.5-width/2)/scale,b=(py+.5-height/2)/scale;
   origin[0]=w/2+(a*c-b*s*v)/pitch[0];
   origin[1]=h/2+b*u/pitch[1];
   origin[2]=d/2+(-a*s-b*c*v)/pitch[2];
   let enter=-Infinity,exit=Infinity;
   for(let k=0;k<3;k++){
     const o=origin[k],r=dir[k];
     if(!r){if(o<0||o>=bounds[k])exit=-Infinity;continue}
     const t0=-o/r,t1=(bounds[k]-o)/r;
     enter=Math.max(enter,Math.min(t0,t1));exit=Math.min(exit,Math.max(t0,t1));
   }
   if(!(exit>enter))continue;
   const [ox,oy,oz]=origin;
   let y=Math.min(h-1,Math.max(0,Math.floor(oy+dy*enter)));
   let z=Math.min(keep-1,Math.max(0,Math.floor(oz+dz*enter)));
   let checked=-1;
   while(y>=0&&y<h&&z>=0&&z<keep&&enter<exit){
     if(skip){
       const tile=(y>>>4)+columns*(z>>>4);
       if(tile!==checked){
         checked=tile;
         const edgeY=(y&~15)+(sy>0?16:0),edgeZ=(z&~15)+(sz>0?16:0);
         const outY=dy?(edgeY-oy)/dy:Infinity,outZ=dz?(edgeZ-oz)/dz:Infinity;
         const leave=Math.min(outY,outZ,exit);
         const x1=ox+dx*enter,x2=ox+dx*leave;
         if(!high[tile]||Math.max(x1,x2)<low[tile]-1e-7||Math.min(x1,x2)>high[tile]+1e-7){
           if(leave>=exit)break;
           // Recompute the other coordinate at the crossing, respecting
           // simultaneous row and plane changes in either direction.
           if(outY<=outZ)y=edgeY-(sy<0?1:0);
           else if(dy){
             const q=oy+dy*leave;
             y=dy>0?Math.floor(q):Math.ceil(q)-1;
           }
           if(outZ<=outY)z=edgeZ-(sz<0?1:0);
           else if(dz){
             const q=oz+dz*leave;
             z=dz>0?Math.floor(q):Math.ceil(q)-1;
           }
           enter=Math.max(enter,leave);
           continue;
         }
       }
     }
     const ty=dy?(y+(sy>0?1:0)-oy)/dy:Infinity;
     const tz=dz?(z+(sz>0?1:0)-oz)/dz:Infinity;
     const end=Math.min(ty,tz,exit),row=z*h+y;
     let best=end,chosen=-1;
     for(let j=offsets[row];j<offsets[row+1];j++){
       let t=enter;
       if(dx){
         const t0=(left[j]-ox)/dx,t1=(right[j]-ox)/dx;
         t=Math.max(enter,Math.min(t0,t1));
         if(t>=Math.max(t0,t1))continue;
       }else if(ox<left[j]||ox>=right[j])continue;
       if(t<best){best=t;chosen=j}
     }
     if(chosen>=0){
       const x0=ox+dx*best;
       const x=Math.max(left[chosen],Math.min(right[chosen]-1,dx<0?Math.ceil(x0)-1:Math.floor(x0)));
       const pixel=py*width+px;
       hits[pixel]=row*w+x;codes[pixel]=labels[chosen];distance[pixel]=best*scale;visible++;
       break;
     }
     if(ty<=tz)y+=sy;
     if(tz<=ty)z+=sz;
     enter=Math.max(enter,end);
   }
 }
 return {hits,codes,distance,visible,width,height};
}

// The middle ray of each 3 by 3 group has the preview pixel's centre.
function rayCoverage({codes,width,height}){
 if(width%3||height%3||codes.length!==width*height)throw Error("Invalid fine grid");
 let centres=0,mixed=0;
 const extra=[];
 for(let y=0;y<height;y+=3)for(let x=0;x<width;x+=3){
   const start=y*width+x,centre=codes[start+width+1];
   let first=-1,different=false;
   for(let j=0;j<3;j++)for(let k=0;k<3;k++){
     const i=start+j*width+k;
     if(!codes[i])continue;
     if(first<0)first=i;
     else if(codes[i]!==codes[first])different=true;
   }
   if(centre)centres++;
   else if(first>=0)extra.push(first);
   if(different)mixed++;
 }
 return {centres,mixed,extra};
}

function obliqueControl(plane,index,canvas,inputs,palette,colours,depth,camera,restore){
 const host=document.createElement("div"),button=document.createElement("button");
 const status=document.createElement("div"),detail=document.createElement("div");
 button.type="button";button.textContent="Trace original grid at this angle";
 status.className="trace-status";status.setAttribute("aria-live","polite");
 const quality=document.createElement("select"),zoom=document.createElement("button"),sample=document.createElement("button");
 quality.setAttribute("aria-label","Trace resolution");
 quality.add(new Option("Standard · 800 × 500","1"));
 quality.add(new Option("Fine · 2400 × 1500","3"));
 zoom.type=sample.type="button";zoom.hidden=sample.hidden=true;
 sample.textContent="Inspect a missed centre";
 const auto=document.createElement("button");
 auto.type="button";auto.textContent="Auto trace after movement";
 auto.setAttribute("aria-pressed","false");
 let timer=null,automatic=false,changedAt=0;
 function setAutomatic(value){
   automatic=value;auto.setAttribute("aria-pressed",String(value));
   auto.textContent=value?"Stop automatic tracing":"Auto trace after movement";
 }
 host.append(quality,auto,button,zoom,sample,status,detail);
 let extra=[],position=0;
 function fit(){
   canvas.style.width="100%";canvas.style.maxWidth="800px";
   zoom.textContent="Actual trace pixels";
 }
 zoom.onclick=()=>{
   if(canvas.style.maxWidth==="none"){fit();return}
   canvas.style.maxWidth="none";canvas.style.width=frame.width+"px";zoom.textContent="Fit trace";
 };
 sample.onclick=()=>{if(extra.length)inspect(extra[position++%extra.length])};
 let worker=null,frame=null;
 function clear(){
   clearTimeout(timer);timer=null;
   delete status.dataset.elapsed;
   if(frame){canvas.width=800;canvas.height=500;fit()}
   quality.disabled=false;zoom.hidden=sample.hidden=true;extra=[];position=0;
   worker?.observer.disconnect();worker?.terminate();worker=null;frame=null;detail.replaceChildren();status.textContent="";
   button.textContent="Trace original grid at this angle";
 }
 function changed(){
   if(!automatic)return;
   changedAt=performance.now();
   status.textContent="Block preview · Waiting for movement to stop…";
   timer=setTimeout(()=>{
     timer=null;
     if(automatic&&host.isConnected&&host.closest("details")?.open)trace();
   },250);
 }
 auto.onclick=()=>{
   setAutomatic(!automatic);
   clear();restore();
 };
 function trace(){
   if(worker||frame){setAutomatic(false);clear();restore();return}
   clearTimeout(timer);timer=null;
   const started=automatic?changedAt:performance.now();
   const factor=Number(quality.value);quality.disabled=true;
   const source=obliqueFrame.toString()+
     "\nonmessage=e=>{const r=obliqueFrame(e.data);postMessage(r,[r.hits.buffer,r.codes.buffer,r.distance.buffer])}";
   const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
   const job=worker=new Worker(url);URL.revokeObjectURL(url);
   button.textContent="Cancel trace";status.textContent="Tracing source labels…";
   const observer=new MutationObserver(()=>{if(!host.isConnected&&worker===job)clear()});
   observer.observe(document.body,{childList:true,subtree:true});
   job.observer=observer;
   job.onerror=()=>{if(worker===job){clear();status.textContent="Source trace unavailable."}};
   job.onmessage=e=>{
     if(worker!==job)return;
     observer.disconnect();job.terminate();worker=null;frame=e.data;
     const {codes,hits,distance,width,height,visible}=frame;
     canvas.width=width;canvas.height=height;fit();
     zoom.hidden=factor===1;
     const ctx=canvas.getContext("2d"),image=ctx.createImageData(width,height);
     const lookup=new Map(plane.tissues.map((t,i)=>[+t.code,palette[i]]));
     for(let i=0;i<hits.length;i++){
       const colour=lookup.get(codes[i])??[7,25,37];
       let shade=1;
       if(codes[i]){
         const delta=j=>hits[j]<0?0:Math.max(-3,Math.min(3,distance[j]-distance[i]));
         const dx=(i%width<width-1?delta(i+1):0)-(i%width?delta(i-1):0);
         const dy=(i+width<hits.length?delta(i+width):0)-(i>=width?delta(i-width):0);
         shade=.34+.76*Math.max(0,(1.6+.36*dx+.48*dy)/Math.hypot(dx,dy,2));
       }
       for(let k=0;k<3;k++)image.data[4*i+k]=colour[k]*shade;
       image.data[4*i+3]=255;
     }
     ctx.putImageData(image,0,0);
     let evidence="";
     if(factor===3){
       const result=rayCoverage(frame);
       extra=result.extra;sample.hidden=!extra.length;
       evidence=result.centres+" standard centres hit · "+extra.length+" additional pixel groups with only off-centre hits · "+result.mixed+" groups with multiple visible codes. ";
     }
     const elapsed=Math.round(performance.now()-started);
     status.dataset.elapsed=String(elapsed);
     status.textContent=visible+" first hits · "+evidence+"One ray per trace pixel. Shading is illustrative. Click to inspect. "+
       (automatic?"Automatic refresh active.":"Changing the view restores the block preview.");
     button.textContent="Return to block preview";
   };
   job.postMessage({width:800*factor,height:500*factor,dims:plane.section.dims,extent:plane.section.extent,...camera(),keep:Math.min(plane.section.dims[2],index.step[2]*Number(depth.value)),
     tissues:plane.tissues.flatMap((t,i)=>inputs[i].checked?[{code:t.code,runs:t.runs}]:[])});
 }
 button.onclick=trace;
 quality.onchange=()=>{if(automatic){clear();changed()}};
 canvas.onclick=e=>{
   if(!frame)return;
   const box=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-box.left)*frame.width/box.width),y=Math.floor((e.clientY-box.top)*frame.height/box.height);
   detail.replaceChildren();
   if(x<0||x>=frame.width||y<0||y>=frame.height)return;
   inspect(y*frame.width+x);
 };
 function inspect(i){
   detail.replaceChildren();
   const n=frame.hits[i],code=frame.codes[i];
   if(n<0){detail.textContent="No visible hit.";return}
   const [w,h]=plane.section.dims,grid=[n%w,Math.floor(n/w)%h,Math.floor(n/(w*h))];
   const t=plane.tissues.find(t=>+t.code===code),cuts=document.createElement("div");
   detail.append("Grid ("+grid.join(", ")+") · "+(t.key.startsWith("Code ")?t.key:"Code "+code+" · "+t.key).replaceAll("_"," ")+(t.reason?" · "+t.reason:""),cuts);
   showSourceWindows(cuts,plane,grid,colours,code);
 };
 return {host,clear,changed};
}
if(typeof module!=="undefined")module.exports={obliqueFrame,rayCoverage};
