"use strict";
// Stable index into the unpooled graph, even when comparing pooled transport.
function middleInterfaces(components,selected){
 const options=[];
 components.edges.forEach((e,index)=>{
   const a=components.labels[e.i],b=components.labels[e.j];
   if(a!==selected&&b!==selected)return;
   options.push({index,neighbour:a===selected?b:a,faces:e.faces.reduce((s,v)=>s+v,0)});
 });
 return options.sort((a,b)=>b.faces-a.faces||a.index-b.index);
}
function middleCrop(records,dims,components,selected,width=7,index=null,face=1){
 if(![7,11,15,19].includes(width))throw RangeError("Unsupported crop width");
 const [w,h,d]=dims,area=w*h;
 if(index===null){
   const options=middleInterfaces(components,selected);
   if(!options.length)return null;
   index=options[0].index;
 }
 const edge=components.edges[index];
 if(!Number.isInteger(index)||!edge||![components.labels[edge.i],components.labels[edge.j]].includes(selected))
   throw RangeError("Interface outside selection");
 const maximum=edge.faces.reduce((a,b)=>a+b);
 if(!Number.isSafeInteger(face)||face<1||face>maximum)throw RangeError("Face outside interface");
 const packed=components.locations[index][face-1];
 if(!Number.isSafeInteger(packed)||packed<0||packed>=3*w*h*d)throw RangeError("Invalid face address");
 const axis=packed%3,p=Math.floor(packed/3),centre=[p%w,Math.floor(p/w)%h,Math.floor(p/area)];
 const shape=dims.map(n=>Math.min(n,width));
 const origin=centre.map((x,i)=>Math.max(0,Math.min(x-Math.floor(width/2),dims[i]-shape[i])));
 const [nx,ny,nz]=shape,values=new Uint8Array(nx*ny*nz);
 for(const [id,r] of Object.entries(records)){
   for(let z=0;z<nz;z++){
     const low=(origin[2]+z)*area+origin[1]*w;
     let a=0,b=r.used/2;
     while(a<b){
       const mid=(a+b)>>>1,j=2*mid;
       if(r.blocks[j>>>16][j%65536]<low)a=mid+1;else b=mid;
     }
     for(let j=a*2;j<r.used;j+=2){
       const block=r.blocks[j>>>16],k=j%65536,offset=block[k]-low;
       if(offset>=ny*w)break;
       const row=(z*ny+Math.floor(offset/w))*nx,start=offset%w-origin[0];
       const left=Math.max(0,start),right=Math.min(nx,start+block[k+1]);
       if(left<right)values.fill(+id,row+left,row+right);
     }
   }
 }
 const here=centre[0]-origin[0]+nx*(centre[1]-origin[1]+ny*(centre[2]-origin[2]));
 if(centre[axis]<=origin[axis])throw RangeError("Invalid contact neighbour");
 const pair=[values[here],values[here-[1,nx,nx*ny][axis]]].sort((a,b)=>a-b);
 const expected=[components.labels[edge.i],components.labels[edge.j]].sort((a,b)=>a-b);
 if(pair[0]!==expected[0]||pair[1]!==expected[1])throw Error("Contact mismatch");
 return {origin,shape,values:Array.from(values),centre,pair,axis,interfaceFaces:maximum,
   contact:{edgeIndex:index,face,position:p,components:[edge.i+1,edge.j+1],normalFaces:edge.faces,
     scope:"One-based components of the unpooled graph. One-based face in traversal order. Position is the zero-based higher cell index."}};
}

function middleGradient(crop,selected,pitches,params){
 if(!crop)return {status:"NO_CANDIDATE_CONTACT"};
 const {compartmentGrid,networkTrial}=typeof module!=="undefined"?require("./oxygen_network"):window;
 const {shape,values}=crop,[w,h]=shape;
 const labels=[],edges=[],positions=[],totals={},index=new Int32Array(values.length);
 for(const [p,id] of values.entries()){
   if(!id)continue;
   totals[id]=(totals[id]||0)+1;
   const j=labels.length;
   labels.push(id);positions.push(p);index[p]=j;
   for(const [axis,k] of [p%w?p-1:-1,Math.floor(p/w)%h?p-w:-1,p-w*h].entries()){
     if(k<0||!values[k])continue;
     const faces=[0,0,0];faces[axis]=1;
     edges.push({i:index[k],j,faces});
   }
 }
 const mixed=compartmentGrid(values,shape,totals,[]);
 const grid={labels,edges,counts:labels.map(()=>1)};
 const cases={};
 for(const [key,pitch] of Object.entries(pitches)){
   const run=graph=>networkTrial(graph,pitch,selected,params,256);
   const spatial=run(grid),uniform=run(mixed);
   const concentration=n=>1000*n.remaining/n.volume;
   const field=values.map((id,p)=>id?concentration(spatial.fine.nodes[index[p]]):null);
   const baseline=values.map((id,p)=>id?concentration(uniform.fine.nodes[mixed.grid[p]-1]):null);
   const transfer=t=>t.fine.nodes.reduce((s,n)=>s+(n.label===selected?0:n.remaining),0)/t.fine.initial;
   cases[key]={field,baseline,spatialFractionOutside:transfer(spatial),mixedFractionOutside:transfer(uniform),
     maximumDifference:Math.max(...positions.map(p=>Math.abs(field[p]-baseline[p]))),
     relativeResiduals:[spatial,uniform].map(t=>t.fine.residual/t.fine.initial),
     refinement:[spatial.refinement,uniform.refinement]};
 }
 return {status:"SYNTHETIC",scope:"Sealed crop. Same exchange speed across every active face, including internal faces. Zero denotes excluded space. Columns vary fastest, then rows, then depth.",
   concentrationUnit:"micromoles per litre",steps:256,crop,cases};
}
function compareMiddleWindows(inner,outer){
 const a=inner.crop,b=outer.crop;
 if(a.axis!==b.axis||a.centre.some((v,i)=>v!==b.centre[i]))throw Error("Changed contact");
 const [w,h]=a.shape,[W,H]=b.shape;
 const offsets=a.origin.map((v,i)=>v-b.origin[i]);
 if(offsets.some((n,i)=>n<0||n+a.shape[i]>b.shape[i]))throw Error("Missing overlap");
 const indices=a.values.map((id,p)=>{
   const x=p%w+offsets[0],y=Math.floor(p/w)%h+offsets[1],z=Math.floor(p/(w*h))+offsets[2];
   const q=x+W*(y+H*z);
   if(b.values[q]!==id)throw Error("Changed tissue label");
   return q;
 });
 const anchor=a.centre.map((v,i)=>v-a.origin[i]);
 const at=anchor[0]+w*(anchor[1]+h*anchor[2]);
 const sites=[at,at-[1,w,w*h][a.axis]];
 const cases={};
 for(const [key,c] of Object.entries(inner.cases)){
   const larger=outer.cases[key];
   const aligned=indices.map(q=>larger.field[q]);
   const differences=c.field.map((v,i)=>v===null?0:Math.abs(v-aligned[i]));
   const maximum=Math.max(...differences);
   cases[key]={maximum,contactMaximum:Math.max(...sites.map(i=>differences[i])),
     resolved:[c,larger].every(t=>t.refinement[0]==="WITHIN_TOLERANCE")};
 }
 return {scope:"Absolute spatial concentration changes at matching grid centres. Two sealed windows cannot establish domain convergence.",
   outer,indices,cases};
}
if(typeof module!=="undefined")module.exports={middleInterfaces,middleCrop,middleGradient,compareMiddleWindows};
function drawMiddleGradient(output,gradient){
 const info=document.createElement("p");
 output.append(info);
 if(gradient.status!=="SYNTHETIC"){
   info.textContent=gradient.status==="NO_CANDIDATE_CONTACT"?"No face contact with another candidate. Local comparison unavailable.":"Local calculation unavailable.";
   return;
 }
 const {crop,cases}=gradient,[w,h,d]=crop.shape;
 info.textContent="Local check · Labels "+crop.pair.join(" and ")+" · "+crop.shape.join(" × ")+
   " grid cells around face "+crop.contact.face.toLocaleString("en-US")+" of the selected interface ("+crop.interfaceFaces.toLocaleString("en-US")+" faces). White outlines mark the two contact cells on their respective planes. Crop boundaries are sealed. The same synthetic speed applies inside and between labels. Pooling above does not change this check.";
 const picker=document.createElement("select"),slider=document.createElement("input");
 picker.setAttribute("aria-label","Local spacing assumption");
 for(const [key,title] of Object.entries({centres:"Centre bounds",edges:"Edge bounds",table:"Published depth"}))picker.add(new Option(title,key));
 slider.type="range";slider.min=0;slider.max=d-1;slider.value=crop.centre[2]-crop.origin[2];
 slider.setAttribute("aria-label","Local depth plane");
 const canvas=document.createElement("canvas"),legend=document.createElement("p"),summary=document.createElement("p");
 canvas.width=600;canvas.height=280;
 canvas.style.cssText="height:auto;max-width:600px;cursor:auto;touch-action:auto";
 canvas.setAttribute("aria-label","Grid-cell concentration on left, mixed regions on right");
 const toggle=document.createElement("button");
 toggle.type="button";toggle.disabled=!gradient.windows;
 let expanded=false;
 toggle.onclick=()=>{expanded=!expanded;draw()};
 const uncertainty=document.createElement("p");
 output.append(picker,slider,toggle,legend,canvas,summary,uncertainty);
 function draw(){
   const c=cases[picker.value],z=+slider.value,ctx=canvas.getContext("2d");
   const run=gradient.adaptive?.cases?.[picker.value];
   uncertainty.textContent="Contact uncertainty unavailable.";
   if(run){
     const last=run.history.at(-1);
     uncertainty.textContent="Separate adaptive calculation · "+run.history.map(r=>r.shape[0]).join(" → ")+
       " cells per axis. Allowing unknown tissue beyond the crop gives these estimated contact ranges in micromoles per litre. "+
       last.intervals.map(r=>"Label "+r.label+" ["+(Math.floor(r.low*1e6)/1e6).toFixed(6)+", "+
         (Math.ceil(r.high*1e6)/1e6).toFixed(6)+"]").join(" · ")+". "+
       (run.status==="WITHIN_TARGET"?"Both widths meet":"Window limit reached before both widths met")+
       " the synthetic target of "+gradient.adaptive.target+" micromoles per litre. Physical calibration remains unknown.";
   }
   const windows=gradient.windows;
   toggle.textContent=!windows?"Larger window unavailable":expanded?"Compare mixed regions":"Compare larger window";
   const right=expanded?windows.indices.map(i=>windows.outer.cases[picker.value].field[i]):c.baseline;
   const description=expanded?"7-cell window left, matching cells from 11-cell window right":"Grid cells left, mixed regions right";
   canvas.setAttribute("aria-label",description);
   ctx.fillStyle="#071522";ctx.fillRect(0,0,600,280);
   legend.textContent="Depth index "+(crop.origin[2]+z)+" · "+description+". Indigo to gold spans zero to one micromole per litre. Blank cells are excluded.";
   for(const [side,field] of [c.field,right].entries()){
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){
       const v=field[(z*h+y)*w+x];
       if(v===null)continue;
       ctx.fillStyle="rgb("+[55+200*v,58+152*v,143-58*v].map(Math.round).join(",")+")";
       const left=10+side*300+x*40;
       ctx.fillRect(left,y*40,38,38);
       const offset=[x,y,z].map((v,i)=>crop.centre[i]-crop.origin[i]-v);
       if(offset.every((v,i)=>v===0||(i===crop.axis&&v===1))){
         ctx.lineWidth=3;ctx.strokeStyle="#fff";ctx.strokeRect(left+2,y*40+2,34,34);
       }
     }
   }
   if(expanded){
     const comparison=windows.cases[picker.value];
     summary.textContent="Peak change at the two contacting cells · "+comparison.contactMaximum.toPrecision(4)+
       " micromoles per litre. Peak across the smaller window · "+comparison.maximum.toPrecision(4)+
       " micromoles per litre. Step refinement "+(comparison.resolved?"within tolerance.":"unresolved.")+
       " Both windows have sealed edges. Domain convergence remains unknown.";
     return;
   }
   summary.textContent="Peak absolute difference across the crop · "+c.maximumDifference.toPrecision(4)+
     " micromoles per litre. Step refinement "+(c.refinement.every(v=>v==="WITHIN_TOLERANCE")?"within tolerance.":"unresolved.");
 }
 picker.oninput=slider.oninput=draw;draw();
}
