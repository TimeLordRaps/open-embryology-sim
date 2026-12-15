"use strict";
// Parallel rays through the x-z rectangle. Each interval between grid
// crossings belongs to one cell. A ray on a boundary uses the higher index.
function gapRays(w,d,dx,dz,angle,pixel,columns){
 if(![w,d,columns].every(n=>Number.isSafeInteger(n)&&n>0)||
    ![dx,dz,pixel].every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(angle))throw Error("Invalid camera");
 const clean=v=>Math.abs(v)<1e-12?0:v;
 const c=clean(Math.cos(angle)),s=clean(Math.sin(angle)),width=w*dx,depth=d*dz;
 return Array.from({length:columns},(_,i)=>{
   const u=(i+.5-columns/2)*pixel,x=width/2+c*u,z=depth/2-s*u;
   const cuts=[];
   if(s)for(let j=0;j<=w;j++)cuts.push((j*dx-x)/s);
   if(c)for(let k=0;k<=d;k++)cuts.push((k*dz-z)/c);
   cuts.sort((a,b)=>a-b);
   const path=[];
   for(let j=1;j<cuts.length;j++){
     const t=(cuts[j]+cuts[j-1])/2;
     if(cuts[j]-cuts[j-1]<1e-10*Math.min(dx,dz))continue;
     const a=Math.floor((x+s*t)/dx),b=Math.floor((z+c*t)/dz);
     if(a>=0&&a<w&&b>=0&&b<d)path.push({x:a,z:b,near:cuts[j-1]});
   }
   return path;
 });
}

function gapProjection(stack,refs,w,h,pitch,degrees,side,focus=0){
 const d=stack.length,[dx,dy,dz]=pitch;
 if(!d||refs.length!==d||![...stack,...refs].every(p=>p.length===w*h)||
    !Number.isFinite(dy)||dy<=0||!Number.isInteger(side)||side<1)throw Error("Invalid volume");
 const span=Math.max(Math.hypot(w*dx,d*dz),h*dy),pixel=span*1.04/side;
 const paths=gapRays(w,d,dx,dz,degrees*Math.PI/180,pixel,side);
 const frames=Array.from({length:3},()=>({codes:new Uint8Array(side*side),depth:new Float32Array(side*side)}));
 for(let row=0;row<side;row++){
   const y=Math.floor(h/2+(row+.5-side/2)*pixel/dy);
   if(y<0||y>=h)continue;
   for(let col=0;col<side;col++){
     const index=row*side+col,path=paths[col];
     for(let j=0;j<path.length;j++){
       const {x,z,near}=path[j],at=y*w+x;
       const a=stack[z][at],b=refs[z][at];
       if(!frames[0].codes[index]&&a&&(!focus||a===focus)){
         frames[0].codes[index]=a;frames[0].depth[index]=near/span;
       }
       if(!frames[1].codes[index]&&b&&(!focus||b===focus)){
         frames[1].codes[index]=b;frames[1].depth[index]=near/span;
       }
       if(!frames[2].codes[index]&&a!==b&&(!focus||a===focus||b===focus)){
         frames[2].codes[index]=1;frames[2].depth[index]=near/span;
       }
       if(frames[0].codes[index]&&frames[1].codes[index]&&frames[2].codes[index])break;
     }
   }
 }
 return frames;
}

function gapShade(frame,side,palette,bytes){
 const {codes,depth}=frame;
 for(let i=0;i<codes.length;i++){
   const color=codes[i]?palette[codes[i]]:0x081825;
   let light=1;
   if(codes[i]){
     const slope=(j)=>codes[j]?Math.max(-1,Math.min(1,(depth[i]-depth[j])*side)):0;
     light=Math.max(.32,Math.min(1.12,.82-.48*depth[i]+.13*((i%side?slope(i-1):0)+slope(i-side))));
   }
   bytes[4*i]=(color>>16)*light;bytes[4*i+1]=((color>>8)&255)*light;
   bytes[4*i+2]=(color&255)*light;bytes[4*i+3]=255;
 }
}
if(typeof module!=="undefined")module.exports={gapRays,gapProjection};

function gapVolume(read,z,n,copies,left,right,grid,tissues,colors,pitch,output,experiment){
 const make=t=>document.createElement(t),panel=make("details"),heading=make("summary");
 heading.textContent="Rotate the reconstructed volume";panel.className="gapVolume";
 const controls=make("div"),row=make("div"),note=make("div");
 controls.className="controls";row.className="controls";
 const focus=make("select"),angle=make("input"),caption=make("span");
 focus.add(new Option("All candidates","0"));
 for(const t of tissues)focus.add(new Option(t.name.replaceAll("_"," "),t.code));
 angle.type="range";angle.min=-180;angle.max=180;angle.value=35;
 const turn=make("label"),target=make("label");
 target.append("Visible candidate",focus);turn.append(caption,angle);
 controls.append(turn,target);
 const side=360,canvases=["Original volume","Copied planes","Changed cells"].map(text=>{
   const box=make("div"),canvas=make("canvas");
   canvas.width=canvas.height=side;canvas.setAttribute("aria-label",text);
   box.append(text,canvas);row.append(box);return canvas;
 });
 const source=make("select"),time=make("input"),coupling=make("input"),report=make("div");
 source.add(new Option("Off · tissue colors",""));
 for(const t of tissues)source.add(new Option(t.name.replaceAll("_"," "),t.name));
 function control(text,node,initial){
   const label=make("label");
   if(initial!==undefined){
     node.type="range";node.min=0;node.max=initial;node.step=.001;node.value=.1;
   }
   label.append(text,node);controls.append(label);
 }
 const use=make("input"),refill=make("input");
 control("Synthetic tracer · starting candidate",source);
 control("Dimensionless time",time,2);control("Dimensionless coupling",coupling,1);
 control("Consumption per model time",use,2);control("Refill per model time",refill,2);
 use.value=refill.value=0;
 panel.append(heading,controls,row,note,report);
 let network=null,frames=null,pose="";
 function tracer(){
   report.replaceChildren();delete report.dataset.exchange;
   use.disabled=refill.disabled=time.disabled=coupling.disabled=!source.value;
   if(!source.value)return [colors,colors];
   network??=gapNetworks(grid,output,experiment,stack,refs,pitch);
   const index=network.names.indexOf(source.value);
   const open=+use.value>0||+refill.value>0;
   const solve=open?(...args)=>gapBalance(...args,+use.value,+refill.value):stageNetwork;
   const states=gapEvolution(network,index,+time.value,+coupling.value,solve);
   if(!states){
     report.textContent="UNKNOWN · tissue colors retained. Missing "+network.lost.join(", ");
     return [colors,colors];
   }
   const mass=states.map(s=>s.mass),errors=states.map(s=>s.residual);
   const balance=open?states.map(({remaining,supplied,used,consumed})=>({remaining,supplied,used,consumed})):null;
   report.dataset.exchange=JSON.stringify({mass,errors,index,names:network.names,balance});
   if(open){
     report.append("Uniform first-order consumption "+use.value+" and source refill "+refill.value+" toward concentration one per model time. All amounts relative to each grid’s initial mass.");
     balance.forEach((b,i)=>{
       const text=make("div");
       text.textContent=(i?"Reconstructed":"Original")+" · 1 initial + "+b.supplied.toPrecision(6)+" supplied = "+b.remaining.toPrecision(6)+" remaining + "+b.used.toPrecision(6)+" consumed (rounded)";
       report.append(text);
     });
   }
   report.append((open?"Well-mixed":"Closed, well-mixed")+" compartments across the entire grid. Synthetic tracer only. Initial concentration is one in the starting candidate and zero elsewhere. Dark blue to cyan shows relative concentration from zero to one before shading. Gold remains anatomical change. Time "+time.value+" · coupling "+coupling.value+".");
   const line=make("div");
   line.textContent="Original → reconstructed share of initial tracer mass by candidate. Maximum relative balance error "+Math.max(...errors).toExponential(2)+".";
   report.append(line);
   for(const [j,name] of network.names.entries()){
     const item=make("div");
     item.textContent=name.replaceAll("_"," ")+" · "+mass.map(m=>(100*m[j]).toFixed(5)+"%").join(" → ");
     if(open)item.append(" · consumed "+balance.map(v=>(100*v.consumed[j]).toFixed(5)+"%").join(" → "));
     report.append(item);
   }
   return states.map(state=>{
     const palette=new Uint32Array(256);
     network.ids.forEach((id,j)=>{
       const c=Math.min(1,state.concentration[j]);
       palette[id]=((35+Math.round(60*c))<<16)|((58+Math.round(197*c))<<8)|(105+Math.round(125*c));
     });
     return palette;
   });
 }
 let stack=null,refs=null,request=0;
 const [w,h]=grid.dims;
 function draw(){
   if(!panel.open||!panel.isConnected)return;
   row.style.display="none";
   try{
     if(!stack){
       const data=Array.from({length:n},(_,j)=>read(z+j));
       refs=data.map((_,j)=>j<copies?left:right);stack=data;
     }
     const key=angle.value+"/"+focus.value;
     if(key!==pose){
       frames=gapProjection(stack,refs,w,h,pitch,+angle.value,side,+focus.value);
       pose=key;
     }
     const palettes=tracer();
     frames.forEach((frame,j)=>{
       const ctx=canvases[j].getContext("2d"),img=ctx.createImageData(side,side);
       gapShade(frame,side,j===2?[0,0xffbe50]:palettes[j],img.data);ctx.putImageData(img,0,0);
     });
     caption.textContent="Rotation · "+angle.value+"°";
     note.textContent="Planes "+(z+1)+"–"+(z+n)+" only · header-centre spacing assumed. Each view shows the first occupied cell along each sampled ray. Gold shows changed cells even behind unchanged tissue. Thin features can fall between rays.";
     row.style.display="grid";
   }catch{note.textContent="Volume unavailable. Check plane data and spacing."}
 }
 function schedule(){cancelAnimationFrame(request);request=requestAnimationFrame(draw)}
 panel.ontoggle=()=>{if(panel.open)schedule();else{cancelAnimationFrame(request);stack=refs=network=frames=null;pose=""}};
 use.oninput=refill.oninput=angle.oninput=focus.onchange=source.onchange=time.oninput=coupling.oninput=schedule;
 return panel;
}
