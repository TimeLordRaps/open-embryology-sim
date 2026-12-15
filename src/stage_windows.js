"use strict";
// Three perpendicular source-grid windows. Screen rows increase downwards.
function sourceWindows({section:{dims,extent},tissues},grid,radius=40){
 const side=2*radius+1;
 if(!Number.isInteger(radius)||radius<0||radius>128||grid.length!==3||
    !grid.every((v,i)=>Number.isInteger(v)&&v>=0&&v<dims[i]&&Number.isFinite(extent[i])&&extent[i]>0))
   throw Error("Invalid section window");
 const pitch=extent.map((e,i)=>e/dims[i]);
 return [[0,1,2],[0,2,1],[1,2,0]].map(([a,b,c])=>{
   const values=new Int16Array(side*side).fill(-1);
   const stride=[1,dims[0],dims[0]*dims[1]];
   const first=Math.max(0,grid[a]-radius),last=Math.min(dims[a]-1,grid[a]+radius);
   for(let y=Math.max(0,grid[b]-radius);y<=Math.min(dims[b]-1,grid[b]+radius);y++){
     const start=grid[c]*stride[c]+y*stride[b]+first*stride[a];
     const end=start+(last-first)*stride[a];
     const offset=(y-grid[b]+radius)*side+first-grid[a]+radius;
     values.fill(0,offset,offset+last-first+1);
     for(const {code,runs:{blocks,used}} of tissues){
       let lo=0,hi=used/2;
       while(lo<hi){
         const mid=Math.floor((lo+hi)/2),p=2*mid,r=blocks[p>>>16],i=p%65536;
         if(r[i]+r[i+1]<=start)lo=mid+1;else hi=mid;
       }
       for(let p=lo*2;p<used;p+=2){
         const r=blocks[p>>>16],i=p%65536;
         if(r[i]>end)break;
         const left=Math.max(0,Math.ceil((r[i]-start)/stride[a]));
         const right=Math.min(last-first,Math.floor((r[i]+r[i+1]-1-start)/stride[a]));
         for(let x=left;x<=right;x++){
           if(values[offset+x])throw Error("Overlapping window labels");
           values[offset+x]=Number(code);
         }
       }
     }
   }
   return {a,b,c,side,values,width:side*pitch[a],height:side*pitch[b]};
 });
}

// Invert the same rounded raster boundaries used when painting each cell.
function windowOffset(pixel,pitch,side){
 if(!Number.isFinite(pixel)||!(pitch>0))return null;
 for(let i=0;i<side;i++){
   const edge=i-side/2;
   if(pixel>=Math.round(edge*pitch)&&pixel<Math.round((edge+1)*pitch))
     return i-Math.floor(side/2);
 }
 return null;
}

function showSourceWindows(host,plane,origin,colours,expected){
 host.replaceChildren();
 const palette=new Map(plane.tissues.map((t,i)=>[Number(t.code),colours[i]]));
 palette.set(0,"#102b3b");palette.set(-1,"#03090f");
 const note=document.createElement("div"),cards=document.createElement("div");
 const reset=document.createElement("button"),status=document.createElement("div");
 status.setAttribute("aria-live","polite");status.className="volume-position";
 reset.type="button";reset.textContent="Return to marked cell";
 note.textContent="Explore 81 cells per side. Click a cut or use arrows to move in it. Page Up increases the fixed index and Page Down decreases it. Shift moves ten cells. Home returns to the original section marker. File axes increase right and down. Dark blue marks stored zero. Black marks cells outside the grid. Scale follows the selected spacing model.";
 cards.className="planes";
 const views=Array.from({length:3},()=>{
   const fig=document.createElement("figure"),title=document.createElement("figcaption"),canvas=document.createElement("canvas");
   canvas.width=canvas.height=486;canvas.tabIndex=0;
   canvas.style.maxHeight="none";canvas.style.cursor="crosshair";
   canvas.setAttribute("role","img");
   fig.append(title,canvas);cards.append(fig);
   return {title,canvas};
 });
 host.append(note,reset,status,cards);
 const surface=localSurfacePanel(host,plane);
 function move(grid){
   if(grid.some((v,i)=>v<0||v>=plane.section.dims[i]))return;
   try{draw(grid)}
   catch{host.textContent="Source windows unavailable. Grid consistency check failed."}
 }
 function draw(grid){
   const windows=sourceWindows(plane,grid);
   const span=Math.max(...windows.flatMap(w=>[w.width,w.height]));
   const code=windows[0].values[(windows[0].values.length-1)/2];
   const home=grid.every((x,i)=>x===origin[i]);
   if((home&&expected!==code)||!palette.has(code))throw Error("Section centre disagreement");
   const tissue=plane.tissues.find(t=>Number(t.code)===code);
   const label=tissue?(tissue.key.startsWith("Code ")?tissue.key:"Code "+code+" \u00b7 "+tissue.key):"Code 0 \u00b7 Stored zero";
   status.textContent="Volume centre ("+grid.join(", ")+") \u00b7 "+label.replaceAll("_"," ")+
     (home?" \u00b7 Original marker":" \u00b7 Offset ("+grid.map((x,i)=>x-origin[i]).join(", ")+") cells")+
     (tissue?.reason?" \u00b7 "+tissue.reason:"");
   surface(grid,code);
   reset.disabled=home;
   windows.forEach(({a,b,c,side,values,width,height},i)=>{
     if(values[(values.length-1)/2]!==code)throw Error("Section centre disagreement");
     const {title,canvas}=views[i];
     title.textContent="XYZ"[a]+" \u00d7 "+"XYZ"[b]+" \u00b7 "+"XYZ"[c]+" = "+grid[c];
     canvas.setAttribute("aria-label",title.textContent+" through code "+code);
     const ctx=canvas.getContext("2d"),dx=486*width/span/side,dy=486*height/span/side;
     ctx.setTransform(1,0,0,1,243,243);ctx.clearRect(-243,-243,486,486);
     values.forEach((v,j)=>{
       const x=j%side-side/2,y=Math.floor(j/side)-side/2;
       ctx.fillStyle=palette.get(v);
       ctx.fillRect(Math.round(x*dx),Math.round(y*dy),Math.round((x+1)*dx)-Math.round(x*dx),Math.round((y+1)*dy)-Math.round(y*dy));
     });
     ctx.beginPath();ctx.arc(0,0,12,0,2*Math.PI);
     ctx.strokeStyle="#071823";ctx.lineWidth=6;ctx.stroke();
     ctx.strokeStyle="white";ctx.lineWidth=2;ctx.stroke();
     canvas.onclick=e=>{
       const box=canvas.getBoundingClientRect();
       const x=windowOffset((e.clientX-box.left)*486/box.width-243,dx,side);
       const y=windowOffset((e.clientY-box.top)*486/box.height-243,dy,side);
       if(x===null||y===null)return;
       const next=grid.slice();next[a]+=x;next[b]+=y;move(next);
     };
     canvas.onkeydown=e=>{
       if(e.key==="Home"){e.preventDefault();move(origin);return}
       const step={ArrowRight:[a,1],ArrowLeft:[a,-1],ArrowDown:[b,1],ArrowUp:[b,-1],PageUp:[c,1],PageDown:[c,-1]}[e.key];
       if(!step)return;
       e.preventDefault();
       const next=grid.slice();next[step[0]]+=step[1]*(e.shiftKey?10:1);move(next);
     };
   });
 }
 reset.onclick=()=>move(origin);
 move(origin);
}
if(typeof module!=="undefined")module.exports={sourceWindows,windowOffset};
