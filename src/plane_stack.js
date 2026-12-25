"use strict";
// Rasterize just the selected cross-section. Multiple cells may occupy one display pixel.
function planeMask(values,dims,label,axis,index){
 const [u,v]=[0,1,2].filter(i=>i!==axis);
 const strides=[1,dims[0],dims[0]*dims[1]];
 const width=Math.min(384,dims[u]),height=Math.min(384,dims[v]);
 const pixels=new Uint8Array(width*height);
 let cells=0;
 for(let y=0;y<dims[v];y++){
   const row=index*strides[axis]+y*strides[v],offset=Math.floor(y*height/dims[v])*width;
   for(let x=0;x<dims[u];x++)if(values[row+x*strides[u]]===label){
     pixels[offset+Math.floor(x*width/dims[u])]=1;
     cells++;
   }
 }
 return {width,height,cells,pixels};
}

function mountPlaneStack(find,values,dims,pos,draw,mask=planeMask){
 const enabled=find("stackEnabled"),panel=find("stackPanel"),canvas=find("stackCanvas");
 const tilt=find("stackTilt"),jump=find("stackJump"),status=find("stackStatus");
 let plan,key,tiles=[];
 function update(next){
   plan=next;
   panel.hidden=!enabled.checked||!plan;
   if(panel.hidden){tiles=[];key=null;return}
   const a="XYZ".indexOf(plan.axis),[u,v]=[0,1,2].filter(i=>i!==a);
   const sorted=plan.indices.slice().sort((x,y)=>x-y);
   const active=sorted.findIndex(i=>i>=pos[a]);
   const first=Math.floor((active<0?0:active)/12)*12;
   const indices=sorted.slice(first,first+12);
   const id=[a,plan.label,...indices].join("/");
   if(id!==key){
     tiles=indices.map(i=>{
       const m=mask(values,dims,plan.label,a,i);
       const image=document.createElement("canvas");
       image.width=m.width;image.height=m.height;
       const ctx=image.getContext("2d"),data=ctx.createImageData(m.width,m.height);
       m.pixels.forEach((hit,j)=>{if(hit)data.data.set([93,229,204,223],4*j)});
       ctx.putImageData(data,0,0);
       return {i,image,cells:m.cells};
     });
     jump.replaceChildren(new Option("Go to a sampled plane",""),...tiles.map(t=>new Option(plan.axis+" "+t.i+" · "+t.cells+" cells",t.i)));
     key=id;
   }
   jump.value=indices.includes(pos[a])?String(pos[a]):"";
   const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
   const angle=Number(tilt.value)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
   // Orthographic camera, fixed elevation above transverse horizontal.
   const project=(x,y,z)=>[x*c+z*s,y*.94+(x*s-z*c)*.34];
   const scale=Math.min((w-104)/(dims[u]*c+dims[a]*s),(h-100)/(dims[v]*.94+(dims[u]*s+dims[a]*c)*.34));
   const point=(x,y,z)=>project(x-dims[u]/2,y-dims[v]/2,z-dims[a]/2).map((t,i)=>t*scale+(i?h:w)/2);
   ctx.fillStyle="#061521";ctx.fillRect(0,0,w,h);
   ctx.strokeStyle="#365267";ctx.lineWidth=1.5;
   for(const x of [0,dims[u]])for(const y of [0,dims[v]]){
     ctx.beginPath();ctx.moveTo(...point(x,y,0));ctx.lineTo(...point(x,y,dims[a]));ctx.stroke();
   }
   for(const t of tiles.slice().reverse()){
     const z=t.i+.5,origin=point(0,0,z);
     const corners=[origin,point(dims[u],0,z),point(dims[u],dims[v],z),point(0,dims[v],z)];
     ctx.beginPath();ctx.moveTo(...origin);
     corners.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();
     ctx.fillStyle=t.cells?"#34668020":"#ffb5690c";ctx.fill();
     ctx.save();
     ctx.transform(c*scale,.34*s*scale,0,.94*scale,...origin);
     ctx.imageSmoothingEnabled=false;
     ctx.drawImage(t.image,0,0,dims[u],dims[v]);ctx.restore();
     ctx.lineWidth=t.i===pos[a]?4:1.8;
     ctx.strokeStyle=t.i===pos[a]?"white":t.cells?"#66c2d9aa":"#ffb569aa";
     ctx.stroke();
   }
   ctx.font="20px system-ui";ctx.fillStyle="#d4edf5";
   ctx.fillText(plan.axis+"   "+indices[0]+"  →  "+indices.at(-1),22,30);
   ctx.fillText("XYZ"[u]+" across   /   "+"XYZ"[v]+" down",22,h-14);
   status.textContent="Showing "+(first+1)+"–"+(first+tiles.length)+" of "+sorted.length+" sampled planes. "+
     tiles.reduce((n,t)=>n+t.cells,0).toLocaleString("en-US")+" selected cells in view. "+
     tiles.filter(t=>!t.cells).length+" empty planes.";
   find("stackPage").hidden=sorted.length<=12;
   find("stackPage").onclick=()=>{pos[a]=sorted[(first+12)%sorted.length];draw()};
   jump.onchange=()=>{if(jump.value!==""){pos[a]=Number(jump.value);draw()}};
 }
 enabled.onchange=tilt.oninput=()=>update(plan);
 return update;
}
if(typeof module!=="undefined")module.exports={planeMask};
