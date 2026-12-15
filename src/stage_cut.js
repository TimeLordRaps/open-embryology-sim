"use strict";
function sectionOrientation(normal,up){
 const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
 const unit=v=>{
   const length=Math.hypot(...v);
   if(v.length!==3||!Number.isFinite(length)||length===0)return null;
   return v.map(x=>x/length);
 };
 const n=unit(normal),guide=unit(up);
 if(!n||!guide)return null;
 const right=cross(guide,n),score=Math.hypot(...right);
 if(score<0.1)return null;
 const u=unit(right);
 return {u,v:cross(n,u),score};
}
function sectionGuides(stages,target,axis){
 const options=[];
 for(const key of Object.keys(stages[0]).sort()){
   if(key===target||key===axis)continue;
   const frames=stages.map(stage=>{
     const vector=name=>stage[name].centre.map((x,j)=>x-stage[target].centre[j]);
     return sectionOrientation(vector(axis),vector(key));
   });
   if(frames.every(Boolean))options.push({key,frames,score:Math.min(...frames.map(f=>f.score))});
 }
 return options.sort((a,b)=>b.score-a.score);
}
// Angles increase from the upward basis toward the rightward basis.
function guideAngle(frame,guide){
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 return Math.atan2(dot(frame.u,guide.v),dot(frame.v,guide.v));
}
function fitSectionGuides(guides){
 if(guides.length<2)return null;
 const base=guides[0].frames,frames=[base[0]];
 let strength=1;
 for(let j=1;j<base.length;j++){
   let x=0,y=0;
   for(const g of guides){
     const angle=guideAngle(base[j],g.frames[j])-guideAngle(base[0],g.frames[0]);
     x+=Math.cos(angle);y+=Math.sin(angle);
   }
   const length=Math.hypot(x,y);
   if(!Number.isFinite(length)||length<=1e-10*guides.length)return null;
   strength=Math.min(strength,length/guides.length);
   const {u,v}=base[j],c=x/length,s=y/length;
   frames.push({u:u.map((a,k)=>c*a-s*v[k]),v:v.map((b,k)=>s*u[k]+c*b)});
 }
 return {key:"consensus",frames,strength};
}
// Diagnostic only. The display always retains the original handedness.
function diagnosticParity(train){
 const base=train[0].frames;
 return base.map((frame,j)=>{
   if(j===0)return {sign:1,shift:0};
   const fits=[1,-1].map(sign=>{
     let x=0,y=0;
     for(const g of train){
       const angle=guideAngle(base[0],g.frames[0])-sign*guideAngle(frame,g.frames[j]);
       x+=Math.cos(angle);y+=Math.sin(angle);
     }
     return {sign,shift:Math.atan2(y,x),score:Math.hypot(x,y)/train.length};
   });
   if(Math.abs(fits[0].score-fits[1].score)<=1e-10)return null;
   return fits[0].score>fits[1].score?fits[0]:fits[1];
 });
}
function checkSectionGuides(guides){
 if(guides.length<3)return null;
 const pairs=[[0,1],[0,2],[1,2]].map(([i,j])=>({i,j,single:0,multi:0,optional:0,reversed:0,unresolved:0}));
 for(const held of guides){
   const train=guides.filter(g=>g!==held);
   const fit=fitSectionGuides(train);
   if(!fit)return null;
   const parity=diagnosticParity(train);
   for(const p of pairs){
     if(parity[p.i]&&parity[p.j]){
       const angle=k=>parity[k].sign*guideAngle(train[0].frames[k],held.frames[k])+parity[k].shift;
       const d=angle(p.i)-angle(p.j);
       if(p.optional!==null)p.optional+=Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))*180/Math.PI/guides.length;
       if(parity[p.i].sign!==parity[p.j].sign)p.reversed++;
     }else{
       p.unresolved++;
       p.optional=null;
     }
     for(const [key,model] of [["single",train[0]],["multi",fit]]){
       const angle=k=>guideAngle(model.frames[k],held.frames[k]);
       const d=angle(p.i)-angle(p.j);
       p[key]+=Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))*180/Math.PI/guides.length;
     }
   }
 }
 return pairs;
}
// Clip the free coordinates of a box against the two remaining faces.
function sectionBasis(normal,frame){
 const abs=normal.map(Math.abs),k=abs.indexOf(Math.max(...abs)),i=(k+1)%3,j=(k+2)%3;
 const u=[0,0,0],v=[0,0,0];
 const length=Math.hypot(normal[k],normal[i]);
 u[i]=normal[k]/length;u[k]=-normal[i]/length;
 for(let m=0;m<3;m++)v[m]=normal[(m+1)%3]*u[(m+2)%3]-normal[(m+2)%3]*u[(m+1)%3];
 if(frame){
   for(let m=0;m<3;m++){u[m]=frame.u[m];v[m]=frame.v[m]}
 }
 return {u,v,i,j,k,abs};
}
function sectionFrame(normal,plane,frame){
 const {u,v,i,j,k,abs}=sectionBasis(normal,frame);
 function clip(poly,limit,side){
   const out=[];
   let a=poly.at(-1);
   for(const b of poly){
     const start=side*(a[2]-limit),end=side*(b[2]-limit);
     if((start<0)!==(end<0)){
       const t=start/(start-end);
       out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),limit]);
     }
     if(end>=0)out.push(b);
     a=b;
   }
   return out;
 }
 return (lo,hi)=>{
   const poly=[[lo[i],lo[j]],[hi[i],lo[j]],[hi[i],hi[j]],[lo[i],hi[j]]]
     .map(([x,y])=>[x,y,(plane-normal[i]*x-normal[j]*y)/normal[k]]);
   // Face ownership for axis-aligned cuts is resolved by measureSection.
   const cut=abs[i]===0&&abs[j]===0?poly:clip(clip(poly,lo[k],1),hi[k],-1);
   return cut.map(([x,y,z])=>[x*u[i]+y*u[j]+z*u[k],x*v[i]+y*v[j]+z*v[k]]);
 };
}
function sharedCutSpan(boxes){
 let radius=0;
 for(const box of boxes){
   if(!box)continue;
   if(box.length!==4||!box.every(Number.isFinite)||box[0]>=box[1]||box[2]>=box[3])
     throw Error("Invalid section bounds");
   radius=Math.max(radius,...box.map(Math.abs));
 }
 return radius*2;
}
function cutCard(title,colour,physical,batchContext=false){
 let path=new Path2D(),polygons=0;
 const paths=[path];
 let momentX=0,momentY=0,radius=0;
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,sum=0;
 function add(poly){
   if(poly.length<3)return;
   const [x0,y0]=poly[0];
   // Bound the cost of tessellating large specimen-local context paths.
   if(batchContext&&polygons&&polygons%512===0){
     path=new Path2D();
     paths.push(path);
   }
   polygons++;
   path.moveTo(x0,y0);
   for(let n=0;n<poly.length;n++){
     const [x,y]=poly[n],[a,b]=poly[(n+1)%poly.length];
     const triangle=((x-x0)*(b-y0)-(y-y0)*(a-x0))/2;
     sum+=triangle;
     radius=Math.max(radius,Math.hypot(x,y));
     momentX+=triangle*(x0+x+a)/3;
     momentY+=triangle*(y0+y+b)/3;
     left=Math.min(left,x);right=Math.max(right,x);
     bottom=Math.min(bottom,y);top=Math.max(top,y);
     if(n)path.lineTo(x,y);
   }
   path.closePath();
 }
 function bounds(area){
   if(!(area>0)||!Number.isFinite(sum+momentX+momentY+left+right+top+bottom)||
      Math.abs(Math.abs(sum)-area)>area*1e-7||left>=right||bottom>=top)return null;
   return [left,right,bottom,top];
 }
 function finish(area,commonSpan){
   const card=document.createElement("figure"),label=document.createElement("figcaption");
   card.append(label);label.textContent=title;
   if(!area){label.append(" · Empty plane");return card}
   const span=commonSpan||Math.max(right-left,top-bottom);
   if(!bounds(area)){
     label.append(" · Section drawing unavailable");return card;
   }
   const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
   canvas.width=canvas.height=480;
   canvas.setAttribute("role","img");canvas.setAttribute("aria-label",title+" central section");
   const scale=408/span;
   const cx=commonSpan?0:(left+right)/2,cy=commonSpan?0:(top+bottom)/2;
   ctx.translate(240,224);ctx.scale(scale,-scale);ctx.translate(-cx,-cy);
   ctx.fillStyle=colour;paint(ctx);
   ctx.resetTransform();
   card.dataset.span=String(span);
   const x=momentX/sum,y=momentY/sum;
   card.dataset.centroid=JSON.stringify([x,y]);
   if(commonSpan){
     ctx.beginPath();ctx.moveTo(228,224);ctx.lineTo(252,224);
     ctx.moveTo(240,212);ctx.lineTo(240,236);
     ctx.moveTo(248+x*scale,224-y*scale);
     ctx.arc(240+x*scale,224-y*scale,8,0,2*Math.PI);
     ctx.strokeStyle="#071823";ctx.lineWidth=6;ctx.stroke();
     ctx.strokeStyle="#ffffff";ctx.lineWidth=2;ctx.stroke();
     label.append(" · Offset "+Math.hypot(x,y).toPrecision(4)+(physical?" assumed millimetres":" relative units"));
   }
   ctx.fillStyle="#edf9ff";ctx.fillRect(36,452,102,4);
   ctx.font="20px system-ui";ctx.fillText((span/4).toPrecision(4)+(physical?" assumed millimetres":" relative units"),150,461);
   card.dataset.polygonArea=String(Math.abs(sum));
   card.append(canvas);
   return card;
 }
 function paint(ctx){for(const part of paths)ctx.fill(part)}
 return {add,finish,bounds,paint,radius:()=>radius,mask:(span,size,rotation)=>cutMask(paths,span,size,rotation)};
}
if(typeof module!=="undefined")module.exports={inspectSectionPoint,fitSectionGuides,checkSectionGuides,guideRotation,compareCutMasks,sharedCutSpan,sectionFrame,sectionOrientation,sectionGuides};
function guideRotation(from,to){
 const dot=(a,b)=>a.reduce((sum,x,j)=>sum+x*b[j],0);
 const matrix=[dot(from.u,to.u),dot(from.u,to.v),dot(from.v,to.u),dot(from.v,to.v)];
 const [a,b,c,d]=matrix;
 if(!matrix.every(Number.isFinite)||Math.abs(a*d-b*c-1)>1e-10||
    Math.abs(a*a+b*b-1)>1e-10||Math.abs(c*c+d*d-1)>1e-10)
   throw Error("Incompatible section frames");
 return matrix;
}
function cutMask(paths,span,size,rotation){
 const canvas=document.createElement("canvas");
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext("2d",{willReadFrequently:true});
 ctx.translate(size/2,size/2);ctx.scale(size/span,-size/span);
 if(rotation)ctx.transform(...rotation,0,0);
 for(const part of paths)ctx.fill(part);
 const pixels=ctx.getImageData(0,0,size,size).data;
 const mask=new Uint8Array(size*size);
 for(let j=0;j<mask.length;j++)mask[j]=pixels[4*j+3]>=128?1:0;
 return mask;
}
function compareCutMasks(a,b,pixels){
 if(!a.length||a.length!==b.length||(pixels&&pixels.length!==4*a.length))throw Error("Invalid masks");
 const colours=[[0,0,0,0],[73,216,210,255],[255,164,89,255],[241,246,255,255]];
 const counts=[0,0,0,0];
 for(let i=0;i<a.length;i++){
   if((a[i]!==0&&a[i]!==1)||(b[i]!==0&&b[i]!==1))throw Error("Nonbinary mask");
   const code=a[i]+2*b[i];
   counts[code]++;
   if(pixels&&code)pixels.set(colours[code],4*i);
 }
 const [,first,second,both]=counts;
 const union=first+second+both;
 return {first,second,both,ratio:first+both&&second+both?both/union:null};
}
function compareCuts(panel,cards,span,guide,guides=[]){
 panel.replaceChildren();
 if(!span||!guide||cards.length<2)return;
 const valid=cards.filter(({card,area})=>card.bounds(area));
 if(valid.length<2)return;
 const sizes=[256,512,1024];
 const masks=sizes.map(size=>valid.map(({card})=>card.mask(span,size)));
 const intro=document.createElement("p");
 intro.textContent="White marks shared pixels. Teal marks the first stage alone and orange the second. Overlap is shared area divided by combined area, counting shared pixels once. Scores use 256, 512 and 1,024 pixels per side. These views compare separate specimens and depend on the chosen landmarks and spacing.";
 panel.append(intro);
 const grid=document.createElement("div");
 grid.className="cutPairs";panel.append(grid);
 if(guides.length>1){
   const button=document.createElement("button"),report=document.createElement("div");
   button.type="button";button.textContent="Compare all "+guides.length+" upward landmarks";
   report.id="guideSensitivity";report.setAttribute("aria-live","polite");
   button.onclick=()=>{
     try{showGuideSensitivity(report,valid,guide,guides);button.disabled=true}
     catch{report.textContent="Landmark comparison unavailable."}
   };
   panel.append(button,report);
 }
 for(let i=0;i<valid.length;i++)for(let j=i+1;j<valid.length;j++){
   const caption=document.createElement("figcaption"),figure=document.createElement("figure");
   const title=valid[i].stage+" / "+valid[j].stage;
   const canvas=document.createElement("canvas");
   canvas.width=canvas.height=1024;
   const ctx=canvas.getContext("2d"),image=ctx.createImageData(1024,1024);
   const scores=masks.map((m,k)=>compareCutMasks(m[i],m[j],k===2?image.data:null));
   figure.append(caption);grid.append(figure);
   if(scores.some(s=>s.ratio===null)){caption.textContent=title+" · Insufficient pixel coverage";continue}
   const last=scores[2],pixelArea=(span/1024)**2;
   const error=Math.max(...[last.first+last.both,last.second+last.both].map((n,k)=>
     Math.abs(n*pixelArea/valid[k?j:i].area-1)));
   caption.textContent=title+" · Overlap "+scores.map(s=>(100*s.ratio).toFixed(2)+"%").join(" / ")+
     " · Largest area discrepancy at 1,024 pixels "+(100*error).toFixed(2)+"%";
   figure.dataset.ratios=JSON.stringify(scores.map(s=>s.ratio));
   figure.dataset.areaError=String(error);
   canvas.setAttribute("role","img");canvas.setAttribute("aria-label",caption.textContent);
   ctx.putImageData(image,0,0);figure.append(canvas);
 }
}
function showGuideSensitivity(report,cards,selected,guides){
 // A circumscribed circle keeps the same pixels per unit for every rotation.
 const span=2*Math.max(...cards.map(({card})=>card.radius()));
 if(!(span>0&&Number.isFinite(span)))throw Error("Invalid guide span");
 const table=document.createElement("table"),body=document.createElement("tbody");
 const head=table.createTHead().insertRow(),pairs=[];
 function heading(row,text,scope){
   const th=document.createElement("th");th.scope=scope;th.textContent=text;row.append(th);
 }
 heading(head,"Upward landmark","col");
 for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
   const title=cards[i].stage+" / "+cards[j].stage;
   pairs.push({i,j,title,ratios:[]});heading(head,title,"col");
 }
 table.append(body);
 const percent=x=>(100*x).toFixed(2)+"%";
 for(const g of guides){
   const row=body.insertRow();
   if(g.key===selected.key)row.setAttribute("aria-current","true");
   heading(row,g.key.replaceAll("_"," ")+(g.key===selected.key?" (selected)":""),"row");
   const masks=cards.map(({card,index})=>card.mask(span,1024,guideRotation(selected.frames[index],g.frames[index])));
   for(const pair of pairs){
     const {ratio}=compareCutMasks(masks[pair.i],masks[pair.j]);
     const cell=row.insertCell();
     cell.textContent=ratio===null?"Unavailable":percent(ratio);
     if(ratio!==null){pair.ratios.push(ratio);cell.dataset.ratio=String(ratio)}
   }
 }
 const note=document.createElement("p"),summary=document.createElement("p"),wrap=document.createElement("div");
 note.textContent="Only the upward landmark changes. All rows use one rotation-safe frame at 1,024 pixels per side. Its scale can differ from the preview. The range describes sensitivity to orientation, not a confidence interval.";
 summary.textContent=pairs.map(({title,ratios})=>title+" · "+(ratios.length===guides.length?
   percent(Math.min(...ratios))+" to "+percent(Math.max(...ratios)):"Incomplete coverage")).join("   |   ");
 wrap.style.overflowX="auto";wrap.append(table);
 report.replaceChildren(note,summary,wrap);
}

function inspectSectionPoint({section,tissues},x,y){
 const {normal,plane,frame,centre,extent,dims}=section;
 const {u,v}=sectionBasis(normal,frame);
 const grid=centre.map((c,k)=>Math.floor((c+plane*normal[k]+x*u[k]+y*v[k])/extent[k]*dims[k]));
 if(grid.some((n,k)=>!Number.isSafeInteger(n)||n<0||n>=dims[k]))return null;
 const index=grid[0]+dims[0]*(grid[1]+dims[1]*grid[2]);
 const hits=[];
 tissues.forEach(({runs},j)=>{
   let low=0,high=runs.used/2;
   while(low<high){
     const p=2*Math.floor((low+high)/2),block=runs.blocks[p>>>16];
     const start=block[p%65536],length=block[p%65536+1];
     if(index<start)high=p/2;
     else if(index>=start+length)low=p/2+1;
     else{hits.push(j);break}
   }
 });
 if(hits.length>1)throw Error("Overlapping grid labels");
 return {grid,hit:hits[0]??null};
}
function renderContextSlices(panel,planes,target,physical,local=false){
 const colours=["#76e6d6","#fbac66","#bd9fff","#eb7498","#97ceff","#f5dc77","#98e17f","#c59c83","#728aa7","#ee97ed"];
 for(let j=colours.length;j<planes[0].tissues.length;j++)
   colours.push("hsl("+((j*137.508)%360)+" 68% "+(50+12*(j%3))+"%)");
 const bounds=planes.flatMap(p=>p.tissues.map(t=>{
   const box=t.card.bounds(t.area);
   if(t.area&&!box)throw Error("Unverified section polygon");
   return box;
 }));
 const span=sharedCutSpan(bounds);
 panel.replaceChildren();
 const note=document.createElement("p"),grid=document.createElement("div"),wrap=document.createElement("div");
 const table=document.createElement("table"),head=table.createTHead().insertRow(),body=table.createTBody();
 const unit=physical?"assumed square millimetres":"relative square units";
 note.textContent="Each plane stays anchored to the selected target. All panels share a scale. Areas in "+unit+
   ". Select a tissue to highlight it across stages. Blank space can include structures outside these ten labels.";
 if(local){
   const labels=planes[0].tissues;
   note.textContent=labels.filter(t=>t.area>0).length+" of "+labels.length+
     " occupied nonzero codes intersect this plane. Areas in "+unit+
     ". Extra names are specimen-specific candidates. Unresolved codes remain numbered. Select a row to highlight its region. This view fits the entire section.";
 }
 const readout=document.createElement("output");
 readout.setAttribute("aria-live","polite");
 note.append(" Select a point in a cut or focus it and use arrow keys. Hold Shift for larger steps. Escape clears the cursor. Grid indices start at zero.");
 grid.className="planes";wrap.style.overflowX="auto";wrap.append(table);panel.append(note,readout,grid,wrap);
 const windows=document.createElement("div");
 if(local)grid.after(windows,assemblyPanel(planes[0],colours));
 function heading(text){
   const h=document.createElement("th");h.scope="col";h.textContent=text;head.append(h);
 }
 heading("Tissue");
 const canvases=planes.map(({stage})=>{
   const fig=document.createElement("figure"),label=document.createElement("figcaption"),canvas=document.createElement("canvas");
   label.textContent="Stage "+stage;
   heading(label.textContent);
   canvas.width=canvas.height=540;canvas.setAttribute("role","img");
   canvas.setAttribute("aria-label",label.textContent+" tissue section");
   fig.append(label,canvas);grid.append(fig);
   return canvas;
 });
 let selected=null,cursor=null;
 function inspect(i,x,y){
   if(!span)return;
   const plane=planes[i],point=inspectSectionPoint(plane,(x-270)*span/456,(252-y)*span/456);
   selected=point?.hit??null;
   cursor={i,x,y,point};
   const tissue=plane.tissues[selected];
   const label=tissue?(local&&selected>=10?tissue.key:"Code "+tissue.code+" · "+tissue.key):
     local?"No occupied nonzero code":"Outside the ten shared labels";
   readout.textContent="Stage "+plane.stage+" · "+(point?"Grid ("+point.grid.join(", ")+") · "+label.replaceAll("_"," "):"Outside the source grid")+(tissue?.reason?" · "+tissue.reason:"");
   paint();
 }
 canvases.forEach((canvas,i)=>{
   canvas.tabIndex=0;canvas.style.cursor="crosshair";
   canvas.style.maxHeight="none";
   canvas.onclick=e=>{
     const box=canvas.getBoundingClientRect();
     const x=(e.clientX-box.left)*540/box.width,y=(e.clientY-box.top)*540/box.height;
     if(y<490)inspect(i,x,y);
   };
   canvas.onkeydown=e=>{
     if(e.key==="Escape"){cursor=null;selected=null;readout.textContent="";paint();return}
     const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
     if(!move)return;
     e.preventDefault();
     const start=cursor?.i===i?cursor:{x:270,y:252},step=e.shiftKey?10:1;
     inspect(i,Math.max(0,Math.min(539,start.x+step*move[0])),Math.max(0,Math.min(489,start.y+step*move[1])));
   };
 });
 const buttons=planes[0].tissues.map(({key},j)=>{
   const row=body.insertRow(),h=document.createElement("th"),button=document.createElement("button");
   h.scope="row";button.type="button";button.style.borderLeft="10px solid "+colours[j];
   button.textContent=key.replaceAll("_"," ")+(key===target?" (target)":"");
   if(local&&planes[0].tissues[j].area===0)button.disabled=true;
   button.onclick=()=>{cursor=null;selected=selected===j?null:j;readout.textContent=selected===null?"":(planes[0].tissues[j].reason||"");paint()};
   h.append(button);row.append(h);row.dataset.tissue=key;
   for(const plane of planes){
     const area=plane.tissues[j].area,cell=row.insertCell();
     cell.dataset.area=String(area);cell.textContent=area?area.toPrecision(6):"0";
   }
   return button;
 });
 function paint(){
   windows.replaceChildren();
   if(local&&cursor?.point){
     const plane=planes[0],code=Number(plane.tissues[selected]?.code??0);
     try{showSourceWindows(windows,plane,cursor.point.grid,colours,code)}
     catch{windows.textContent="Source windows unavailable. Grid consistency check failed."}
   }
   buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(j===selected)));
   canvases.forEach((canvas,i)=>{
     const ctx=canvas.getContext("2d");
     ctx.clearRect(0,0,540,540);
     ctx.fillStyle="#edf9ff";ctx.font="20px system-ui";
     if(!span){ctx.fillText("Empty plane",32,260);return}
     ctx.save();
     ctx.translate(270,252);ctx.scale(456/span,-456/span);
     planes[i].tissues.forEach(({card,area},j)=>{
       if(!area)return;
       ctx.globalAlpha=selected===null||selected===j?1:.15;
       ctx.fillStyle=colours[j];card.paint(ctx);
     });
     ctx.restore();
     if(cursor?.i===i){
       ctx.save();ctx.beginPath();ctx.arc(cursor.x,cursor.y,8,0,2*Math.PI);
       ctx.lineWidth=5;ctx.strokeStyle="#071823";ctx.stroke();
       ctx.lineWidth=2;ctx.strokeStyle="white";ctx.stroke();ctx.restore();
     }
     ctx.fillRect(32,510,114,4);
     ctx.fillText((span/4).toPrecision(4)+(physical?" assumed millimetres":" relative units"),160,519);
   });
 }
 paint();
}
