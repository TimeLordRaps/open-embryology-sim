"use strict";
// Retrieve a single stored plane without allocating the full lattice.
function nativePlane(plane,z){
 const [w,h,d]=plane.section.dims,area=w*h,start=area*z,end=start+area;
 if(!Number.isInteger(z)||z<0||z>=d)throw Error("Invalid depth");
 const codes=new Uint8Array(area);
 for(const {code,runs} of plane.tissues){
   const at=i=>runs.blocks[i>>>16][i%65536];
   let lo=0,hi=runs.used/2;
   while(lo<hi){
     const mid=Math.floor((lo+hi)/2);
     if(at(2*mid)<start)lo=mid+1;else hi=mid;
   }
   for(let i=2*lo;i<runs.used&&at(i)<end;i+=2){
     const x=at(i)-start,n=at(i+1);
     if(!n||x%w+n>w||!Number.isInteger(+code)||+code<1||+code>255)throw Error("Invalid plane run");
     for(let j=x;j<x+n;j++){
       if(codes[j])throw Error("Overlapping source labels");
       codes[j]=code;
     }
   }
 }
 return codes;
}

// Traverse row runs from the near end of the retained slab. Each resolved
// ray points to the next unresolved pixel, skipping occluded intervals.
function nativeSurface(plane,limit,visible,fromEnd){
 const [w,h,d]=plane.section.dims,area=w*h;
 if(!Number.isInteger(limit)||limit<0||limit>=d)throw Error("Invalid surface depth");
 const codes=new Uint8Array(area),depths=new Int32Array(area).fill(-1);
 const next=new Uint32Array(area+1);
 for(let i=0;i<=area;i++)next[i]=i;
 function open(i){
   while(i!==next[i]){next[i]=next[next[i]];i=next[i]}
   return i;
 }
 const streams=[];
 for(const {code,runs} of plane.tissues){
   if(!visible.has(+code))continue;
   if(!Number.isInteger(+code)||+code<1||+code>255)throw Error("Invalid surface code");
   const at=i=>runs.blocks[i>>>16][i%65536];
   let lo=0,hi=runs.used/2;
   while(lo<hi){
     const mid=Math.floor((lo+hi)/2);
     if(at(2*mid)<area*(limit+1))lo=mid+1;else hi=mid;
   }
   if(lo)streams.push({at,code:+code,p:fromEnd?2*lo-2:0,end:2*lo});
 }
 for(let t=0;t<=limit;t++){
   const z=fromEnd?limit-t:t,base=z*area;
   for(const stream of streams){
     const {at,code,end}=stream;
     let p=stream.p;
     while(p>=0&&p<end){
       const start=at(p)-base;
       if(start<0||start>=area)break;
       const n=at(p+1);
       if(!n||start%w+n>w)throw Error("Invalid surface run");
       for(let j=open(start);j<start+n;j=next[j]){
         codes[j]=code;depths[j]=z;next[j]=open(j+1);
       }
       p+=fromEnd?-2:2;
     }
     stream.p=p;
   }
 }
 return {codes,depths};
}

function surfaceLight(depths,i,w,fromEnd){
 const z=depths[i],x=i%w;
 const delta=j=>depths[j]<0?0:Math.max(-4,Math.min(4,depths[j]-z));
 const dx=(x<w-1?delta(i+1):0)-(x?delta(i-1):0);
 const dy=(i+w<depths.length?delta(i+w):0)-(i>=w?delta(i-w):0);
 const dot=(1.6+(fromEnd?1:-1)*(.36*dx+.48*dy))/Math.hypot(dx,dy,2);
 return .34+.76*Math.max(0,dot);
}

function nativePanel(plane,index,palette,colours,inputs,depth,update){
 const make=tag=>document.createElement(tag);
 const panel=make("details"),summary=make("summary"),body=make("div");
 panel.className="native-section";summary.textContent="Inspect original depth planes";
 panel.append(summary,body);
 const [w,h,d]=plane.section.dims,step=index.step[2];
 const slider=make("input"),label=make("label"),note=make("div"),status=make("div"),readout=make("div");
 slider.type="range";slider.min=0;slider.max=d-1;slider.value=Math.floor(d/2);
 label.append("Source plane along file axis Z ",slider);
 note.textContent="One pixel per source sample before resizing. X increases right, Y down. Dark blue is stored zero. Grey marks hidden codes. The assembly includes the entire block layer containing this plane. Click a sample to open perpendicular cuts with all labels.";
 const mode=make("select"),light=make("input"),lighting=make("label");
 mode.setAttribute("aria-label","Source view");
 mode.add(new Option("Single plane","slice"));
 mode.add(new Option("First visible surface from Z = 0","front"));
 mode.add(new Option("First visible surface from selected Z","back"));
 light.type="checkbox";light.style.width="auto";light.checked=true;
 lighting.append(light," Shade by depth in grid units");
 const sliceNote=note.textContent;
 const canvas=make("canvas"),zoom=make("button"),wrap=make("div"),windows=make("div");
 canvas.width=w;canvas.height=h;canvas.className="native-image";
 canvas.style.cssText="width:100%;max-height:none;image-rendering:pixelated;cursor:crosshair";
 canvas.setAttribute("aria-label","Original grid section in file coordinates");
 wrap.style.cssText="overflow:auto;max-height:70vh";wrap.append(canvas);
 zoom.type="button";zoom.textContent="Actual pixels";
 zoom.onclick=()=>{
   const fit=canvas.style.width==="100%";
   canvas.style.width=fit?w+"px":"100%";zoom.textContent=fit?"Fit width":"Actual pixels";
 };
 const ctx=canvas.getContext("2d"),image=ctx.createImageData(w,h);
 const byCode=new Map(plane.tissues.map((t,i)=>[Number(t.code),i]));
 let codes=null,last=-1,point=null,depths=null;
 function inspect(){
   windows.replaceChildren();readout.textContent="";
   if(!point||!codes)return;
   const [x,y]=point,k=codes[y*w+x],i=byCode.get(k),t=plane.tissues[i];
   const hit=depths?depths[y*w+x]:last;
   if(hit<0){readout.textContent="No visible code on this ray.";return}
   readout.textContent="Grid ("+[x,y,hit].join(", ")+") · "+(k?
     (i<10?"Code "+k+" · ":"")+t.key.replaceAll("_"," ")+(inputs[i].checked?"":" · hidden")+(t.reason?" · "+t.reason:""):"Stored zero");
   showSourceWindows(windows,plane,[x,y,hit],colours,k);
 }
 canvas.onclick=e=>{
   const box=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-box.left)*w/box.width),y=Math.floor((e.clientY-box.top)*h/box.height);
   if(x>=0&&x<w&&y>=0&&y<h){point=[x,y];inspect()}
 };
 function refresh(){
   if(!panel.open)return;
   const layer=Number(depth.value);
   if(Math.floor(Number(slider.value)/step)+1!==layer)slider.value=Math.min(d-1,layer*step-1);
   const z=Number(slider.value);
   try{
     const projected=mode.value!=="slice",back=mode.value==="back";
     lighting.hidden=!projected;light.disabled=!projected;
     if(projected){
       const visible=new Set([...byCode].filter(([,i])=>inputs[i].checked).map(([code])=>code));
       ({codes,depths}=nativeSurface(plane,z,visible,back));
     }else{
       if(last!==z||!codes||depths)codes=nativePlane(plane,z);
       depths=null;
     }
     last=z;
     note.textContent=projected?"Each pixel shows the first selected nonzero code along file axis Z between zero and the slider, inclusive. Dark blue means no visible hit. Hidden codes are transparent. Click a hit for its original coordinates and unfiltered perpendicular cuts. Shading is illustrative.":sliceNote;
     canvas.setAttribute("aria-label",projected?mode.selectedOptions[0].text:"Original grid section in file coordinates");
     const lut=[[16,43,59]];
     for(const [code,i] of byCode)lut[code]=inputs[i].checked?palette[i]:[79,86,98];
     let visible=0,hidden=0;
     for(let i=0;i<codes.length;i++){
       const k=codes[i],rgb=lut[k],j=i*4;
       if(k){if(inputs[byCode.get(k)].checked)visible++;else hidden++}
       const factor=k&&depths&&light.checked?surfaceLight(depths,i,w,back):1;
       image.data[j]=rgb[0]*factor;image.data[j+1]=rgb[1]*factor;image.data[j+2]=rgb[2]*factor;image.data[j+3]=255;
     }
     ctx.putImageData(image,0,0);
     status.textContent=projected?"Z = 0 through "+z+" · "+visible+" visible hits · "+(codes.length-visible)+" empty rays":"Z = "+z+" · "+visible+" visible samples · "+hidden+" hidden · "+(codes.length-visible-hidden)+" stored zero";
     inspect();
   }catch{
     codes=null;ctx.clearRect(0,0,w,h);windows.replaceChildren();readout.textContent="";
     status.textContent="Source section unavailable.";
   }
 }
 mode.onchange=light.onchange=refresh;
 slider.oninput=()=>{
   const layer=Math.floor(Number(slider.value)/step)+1;
   if(layer===Number(depth.value))refresh();else{depth.value=layer;update()}
 };
 panel.ontoggle=()=>{
   if(!panel.open){body.replaceChildren();codes=null;depths=null;point=null;windows.replaceChildren();return}
   body.replaceChildren(mode,lighting,label,status,zoom,wrap,note,readout,windows);
   refresh();
 };
 return {panel,refresh};
}
if(typeof module!=="undefined")module.exports={nativePlane,nativeSurface,surfaceLight};
