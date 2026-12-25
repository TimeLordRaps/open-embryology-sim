"use strict";
// Each selected sample occupies one closed rectangular cell. Count each
// boundary face once, including internal cavities and cropped boundaries.
function boundary(data,dims,label){
 const [w,h,d]=dims,step=[1,w,w*h],counts=[0,0,0],faces=[];
 const contacts=new Map();
 let volume=0,cropped=0;
 for(let i=0;i<data.length;i++){
   if(data[i]!==label)continue;
   volume++;
   const p=[i%w,Math.floor(i/w)%h,Math.floor(i/(w*h))];
   for(let a=0;a<3;a++)for(let sign=-1;sign<=1;sign+=2){
     const next=p[a]+sign;
     if(next<0||next>=dims[a])cropped++;
     else{
       const neighbor=data[i+sign*step[a]];
       if(neighbor===label)continue;
       if(!contacts.has(neighbor))contacts.set(neighbor,[0,0,0]);
       contacts.get(neighbor)[a]++;
     }
     counts[a]++;
     if(faces.length<=120000)faces.push([p,a,sign]);
   }
 }
 return {volume,counts,cropped,contacts,faces:faces.length>120000?null:faces};
}
function measures(shape,[x,y,z]){
 if(![x,y,z].every(v=>Number.isFinite(v)&&v>=1e-6&&v<=1e6))throw RangeError("Invalid spacing");
 const [a,b,c]=shape.counts;
 return {volume:shape.volume*x*y*z,area:a*y*z+b*x*z+c*x*y};
}
if(typeof module!=="undefined")module.exports={boundary,measures};

function surfacePanel(root,data,dims,record=()=>{},labels=[],exterior=[],locate=()=>{},cursor=null){
 root.innerHTML=`<section><h2>Selected surface</h2>
 <canvas width="600" height="400" aria-label="Rotated boundary of selected voxels"></canvas>
 <label>Orbit in degrees <input type="range" min="-180" max="180" value="32"></label>
 <div><label><input id="assembly" type="checkbox" style="width:auto"> Assemble all nonzero labels</label>
 <div id="surfaceSensitivity" hidden></div><output id="surfaceStats"></output>
 <label id="exteriorControl" hidden><input id="omitExterior" type="checkbox" style="width:auto" checked> Hide declared Exterior labels ${exterior.join(", ")}</label>
 <label id="axisControl" hidden>Cut perpendicular to array axis
 <select id="cutAxis"><option value="2">Z · depth</option><option value="1">Y · rows</option><option value="0">X · columns</option></select></label>
 <label id="sliceControl" hidden>Keep first <output id="sliceCount"></output> slices
 <input id="depthLimit" type="range" min="1" max="${dims[2]}" value="${dims[2]}"></label>
 <div id="cutInspector" hidden>
 <label><input id="linkDepth" type="checkbox" style="width:auto"> Link cut to the selected axis crosshair, including its slice</label>
 <p id="retainedLabel" aria-live="polite"></p></div></div>
 <label>Context label (amber overlay) <select id="contextLabel"></select></label>
 <p id="contact"></p>
 <p id="faces"></p>
 <details><summary>Optional spacing from a documented source</summary>
 <p>Enter uniform cell dimensions in micrometres along the array axes. This changes surface and section proportions and measurements. Each section fits its own panel. Cursor positions remain in sample coordinates.</p>
 ${["X","Y","Z"].map(a=>'<label>'+a+' <input type="number" min="0.000001" max="1000000" step="any" required></label>').join(" ")}
 <label>Spacing source <input type="text" maxlength="160" required></label></details>
 <p id="units"></p></section>`;
 const canvas=root.querySelector("canvas"),ctx=canvas.getContext("2d");
 const angle=root.querySelector("[type=range]"),source=root.querySelector("[type=text]");
 const fields=[...root.querySelectorAll("[type=number]")];
 const context=root.querySelector("#contextLabel");
 const layer=document.createElement("canvas");
 layer.width=600;layer.height=400;
 const overlay=layer.getContext("2d");
 const sensitivity=sensitivityControl(root.querySelector("#surfaceSensitivity"));
 const assembly=root.querySelector("#assembly"),limit=root.querySelector("#depthLimit");
 const omit=root.querySelector("#omitExterior"),link=root.querySelector("#linkDepth");
 const axisMenu=root.querySelector("#cutAxis"),limits=Array.from(dims);
 const linked=()=>Boolean(cursor&&assembly.checked&&link.checked);
 let shape,last,other,projection,masked;
 canvas.onclick=e=>{
   if(!projection)return;
   const {hits,w,h}=projection;
   const scale=Math.min(canvas.clientWidth/w,canvas.clientHeight/h);
   const x=Math.floor((e.offsetX-canvas.clientWidth/2)/scale+w/2);
   const y=Math.floor((e.offsetY-canvas.clientHeight/2)/scale+h/2);
   if(x<0||x>=w||y<0||y>=h||!hits[y*w+x])return;
   const menu=document.getElementById("label");
   locate(projection.indices[y*w+x]);
   menu.value=hits[y*w+x];
   menu.dispatchEvent(new Event("change"));
 };
 assembly.oninput=()=>{context.value="";other=null;};
 context.oninput=()=>{
   other=context.value===""?null:boundary(data,dims,+context.value);
 };
 function paint(){
   const assembled=assembly.checked;
   root.querySelector("#surfaceSensitivity").hidden=!assembled;
   root.querySelector("#surfaceStats").textContent="";
   const hide=assembled&&omit.checked&&exterior.length>0;
   root.querySelector("#exteriorControl").hidden=!assembled||!exterior.length;
   context.disabled=assembled;
   context.parentElement.hidden=assembled;
   root.querySelector("h2").textContent=assembled?"Volume assembly":"Selected surface";
   root.querySelector("#sliceControl").hidden=!assembled;
   root.querySelector("#cutInspector").hidden=!assembled||!cursor;
   const axis=Number(axisMenu.value);
   root.querySelector("#axisControl").hidden=!assembled;
   limit.max=dims[axis];
   if(linked())limit.value=cursor.index(axis)+1;
   limits[axis]=+limit.value;
   root.querySelector("#sliceCount").value=limit.value;
   canvas.style.cursor=assembled?"crosshair":"auto";
   projection=null;
   const valid=source.value.trim()&&fields.every(f=>f.checkValidity());
   const spacing=valid?fields.map(f=>f.valueAsNumber):[1,1,1];
   const m=measures(shape,spacing);
   const shared=shape.contacts.get(+context.value)||[0,0,0];
   const area=valid?measures({counts:shared,volume:0},spacing).area:null;
   const preview=!!shape.faces&&(!other||!!other.faces&&other.faces.length+shape.faces.length<=120000);
   const comparison=other?{label:+context.value,voxels:other.volume,sharedFacesXYZ:shared,
     sharedSquareMicrometres:area}:null;
   root.querySelector("#contact").textContent=other?
     "Teal selection · amber context in the same grid. Overlay ignores occlusion. "+
     shared.reduce((a,b)=>a+b)+" shared faces · "+(valid?area.toPrecision(6)+" square micrometres":"contact area UNKNOWN")+
     ". Edge and corner touches excluded.":"Choose another label to inspect shared faces.";
   if(assembled)root.querySelector("#contact").textContent=
     "Click a visible region to select its label and position all three section crosshairs. Zero is transparent. "+
     (last===0||hide&&exterior.includes(last)?"Selected label is hidden. ":(sensitivity.value?"":"Teal highlights the selection. "))+
     "Colors may repeat. Surface and full volume totals use the uncut label.";
   record({assembly:assembled?{cutAxis:"XYZ"[axis],cutSlices:+limit.value,linkedCut:linked(),
     linkedDepth:axis===2&&linked(),sensitivity:sensitivity.value||null,depthSlices:axis===2?+limit.value:dims[2],orbitDegrees:+angle.value,zeroTransparent:true,hiddenExterior:hide?exterior:[]}:null,comparison,label:last,voxels:shape.volume,exposedFacesXYZ:shape.counts,stackEdgeFaces:shape.cropped,
     previewAvailable:assembled||preview,calibration:valid?"USER_SUPPLIED_UNVERIFIED":"UNKNOWN",
     spacingMicrometresXYZ:valid?spacing:null,spacingSource:valid?source.value.trim():null,
     cubicMicrometres:valid?m.volume:null,squareMicrometres:valid?m.area:null});
   root.querySelector("#units").textContent=valid?
     "User-supplied spacing · "+source.value.trim()+" · "+m.volume.toPrecision(6)+" cubic micrometres · "+m.area.toPrecision(6)+" square micrometres. Calibration unverified.":
     "Equal sample edges assumed. Physical volume and area UNKNOWN.";
   root.querySelector("#faces").textContent=shape.counts.reduce((a,b)=>a+b)+" exposed faces, including cavity walls and "+shape.cropped+" stack-edge faces. Stair-step surface estimate.";
   ctx.clearRect(0,0,600,400);
   if(assembled){
     if(hide&&!masked){
       masked=data.slice();
       const skip=new Set(exterior);
       for(let i=0;i<masked.length;i++)if(skip.has(masked[i]))masked[i]=0;
     }
     projection=drawAssembly(ctx,hide?masked:data,dims,spacing,last,+angle.value*Math.PI/180,+limit.value,null,null,sensitivity.value,data,null,axis);
     root.querySelector("#surfaceStats").textContent=projection.summary.replace(/^ · /,"");
     return;
   }
   if(!preview){
     root.querySelector("#faces").textContent+=" Preview omitted above 120,000 combined faces. Counts include every face.";
     return;
   }
   const t=+angle.value*Math.PI/180,c=Math.cos(t),s=Math.sin(t),u=Math.sin(.38),v=Math.cos(.38);
   const right=[c,0,-s],down=[s*u,v,c*u],toward=[s*v,-u,c*v];
   const low=dims.slice(),high=[0,0,0];
   const layers=other?[shape,other]:[shape];
   for(const item of layers)for(const [p] of item.faces)for(let i=0;i<3;i++){
     low[i]=Math.min(low[i],p[i]);
     high[i]=Math.max(high[i],p[i]+1);
   }
   const scale=380/Math.hypot(...high.map((n,i)=>(n-low[i])*spacing[i]));
   render(shape,ctx,["#348d96","#a1f1d7","#50c6b9"]);
   if(other){
     overlay.clearRect(0,0,600,400);
     render(other,overlay,["#e8852b","#ffe2a6","#ffb351"]);
     ctx.save();ctx.globalAlpha=.48;ctx.drawImage(layer,0,0);ctx.restore();
   }
   function render(item,ctx,palette){
   const visible=[];
   for(const [p,a,sign] of item.faces){
     if(toward[a]*sign<1e-9)continue;
     const q=p.map((n,i)=>(n+.5+(i===a?sign*.5:0)-(low[i]+high[i])/2)*spacing[i]);
     const dot=vector=>vector.reduce((sum,b,i)=>sum+b*q[i],0);
     visible.push([dot(toward),300+scale*dot(right),200+scale*dot(down),a]);
   }
   visible.sort((a,b)=>a[0]-b[0]);
   ctx.lineWidth=.65;
   for(const [,x,y,a] of visible){
     const b=(a+1)%3,k=(a+2)%3;
     ctx.fillStyle=ctx.strokeStyle=palette[a];
     ctx.beginPath();
     for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
       const dx=i*scale*spacing[b]/2,dy=j*scale*spacing[k]/2;
       ctx.lineTo(x+right[b]*dx+right[k]*dy,y+down[b]*dx+down[k]*dy);
     }
     ctx.closePath();ctx.fill();ctx.stroke();
   }
   }
 }
 root.oninput=e=>{
   const axis=Number(axisMenu.value);
   if(e.target===axisMenu){
     limit.max=dims[axis];
     limit.value=limits[axis];
   }
   if(linked()&&e.target===limit){
     cursor.setIndex(axis,Number(limit.value)-1);
     return;
   }
   paint();
 };
 return n=>{
   if(n===last){
     if(linked()&&Number(root.querySelector("#sliceCount").value)!==cursor.index(Number(axisMenu.value))+1)paint();
     return;
   }
   last=n;
   shape=boundary(data,dims,n);
   other=null;
   context.replaceChildren(new Option("None",""));
   for(const id of labels)if(id!==n)context.add(new Option(String(id),id));
   paint();
 };
}
