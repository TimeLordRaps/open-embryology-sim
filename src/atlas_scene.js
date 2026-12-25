"use strict";
const atlasScene=(()=>{
 const el=id=>document.getElementById(id);
 const message=el("atlasMessage"),panel=el("pathScene"),file=el("atlasLocal");
 let loaded=null,current=null,generation=0,busy=false;
 const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
 function hide(){
   panel.hidden=true;
   el("pathAngle").oninput=el("pathStep").oninput=el("pathUnits").onchange=null;
   el("pathCanvas").getContext("2d").clearRect(0,0,900,600);
   el("pathCanvas").removeAttribute("aria-label");
   el("pathSceneStatus").textContent=el("pathPlanes").textContent="";
 }
 function render(){
   hide();
   if(busy)return;
   if(!loaded){message.textContent="No local geometry loaded.";return}
   if(!current){message.textContent="UNKNOWN · No matching replay.";return}
   const {key,r,a,t,i}=current;
   const [id,g,name,kind]=key;
   if(loaded.id!==id){message.textContent="Loaded "+loaded.id+". Select that specimen or load "+id+".";return}
   const entry=loaded.items.get(JSON.stringify([g,name,kind]));
   if(!entry||entry.origin.join()!==r.origin.join()){
     message.textContent="UNKNOWN · Crop mismatch.";return;
   }
   const pitch=el("atlasPitch").value,z=r.origin[2],gap=Number(g);
   const steps=r.steps.map((s,j)=>{
     const full=j===gap-1,disconnected=s.bounds[pitch][t]===0;
     const v=full?a.results[pitch][t]:s.bounds[pitch][t];
     return {plane:z+s.offset,status:disconnected?"DISCONNECTED":full?"CONNECTED":"UNKNOWN",
       transport:{status:"NUMERICAL",lower:full?v:0,upper:v}};
   });
   const size=[11,11,gap+1];
   const info={axis:2,label:1,depthOrigin:z,lo:z,hi:z+gap,start:[0,0,z],size,
     spacingMicrometres:atlasSpacing.cases[id].pitches[pitch],
     evidence:{endpoints:steps[0].status,transport:steps[0].transport,adaptive:steps.slice(1)}};
   bindSectionScene(el,info,entry.mask,size,i);
   message.textContent=id+" · "+name+" · File and crop matched · "+(t?"60 seconds elapsed":"1 second elapsed");
 }
 async function decode(bytes){
   // The crop table and spacing come from data/derived/ (build_local_data.py), never from the repository.
   if(!derived("atlas_crop_hashes.js",typeof atlasCropHashes==="undefined"?undefined:atlasCropHashes)||!derived("atlas_spacing.js",typeof atlasSpacing==="undefined"?undefined:atlasSpacing))
     throw Error("The crop table derived from the de Bakker atlas is not included (licence not cleared). Build it with: python -B build_local_data.py");
   const hash=await digest(bytes);
   const id=Object.keys(atlasCropHashes).find(k=>atlasCropHashes[k].am===hash);
   if(!id)throw Error("File fingerprint does not match a supported atlas.");
   const meta=atlasCropHashes[id],items=new Map(),requests=new Map();
   const [w,h,d]=meta.dims;
   for(const [g,labels] of Object.entries(meta.crops))for(const [name,kinds] of Object.entries(labels))
     for(const [kind,crop] of Object.entries(kinds)){
       const [x,y,z]=crop.origin,mask=new Uint8Array(121*(Number(g)+1));
       if(x<0||y<0||z<0||x+11>w||y+11>h||z+Number(g)>=d)throw Error("Invalid crop.");
       items.set(JSON.stringify([g,name,kind]),{...crop,mask});
       for(let k=0;k<=Number(g);k++){
         if(!requests.has(z+k))requests.set(z+k,[]);
         requests.get(z+k).push(plane=>{
           for(let j=0;j<121;j++)mask[k*121+j]=Number(plane[(y+Math.floor(j/11))*w+x+j%11]===crop.code);
         });
       }
     }
   const text=new TextDecoder("latin1").decode(bytes.subarray(0,262144));
   const marker="\n# Data section follows\n@1\n",start=text.indexOf(marker)+marker.length;
   const n=Number(text.match(/byte Labels \} @1\(HxByteRLE,(\d+)\)/)?.[1]);
   if(!n||start<marker.length)throw Error("Missing label stream.");
   slices(bytes.subarray(start,start+n),w*h,d,(plane,z)=>{
     for(const visit of requests.get(z)||[])visit(plane);
   });
   for(const item of items.values())if(await digest(item.mask)!==item.hash)throw Error("Image stack crop mismatch.");
   return {id,items};
 }
 file.onchange=async()=>{
   const f=file.files[0],token=++generation;
   loaded=null;hide();busy=true;
   message.textContent="Checking local file and crops…";
   try{
     if(!f||!f.size||f.size>64*1024*1024)throw Error("Choose a supported atlas label file.");
     const data=await decode(new Uint8Array(await f.arrayBuffer()));
     if(token!==generation)return;
     loaded=data;busy=false;render();
   }catch(e){
     if(token===generation){busy=false;loaded=null;hide();message.textContent="UNKNOWN · "+e.message}
   }finally{if(token===generation)file.value=""}
 };
 el("atlasClear").onclick=()=>{generation++;busy=false;loaded=null;file.value="";render()};
 el("atlasPitch").onchange=render;
 return {reset(){current=null;render()},update(key,r,a,t,i){current={key,r,a,t,i};render()}};
})();
