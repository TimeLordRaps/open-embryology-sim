"use strict";
// Index 256 is the field boundary, distinct from stored code zero.
function stageFaces([w,h,d],entries={}){
 const older=new Uint8Array(w*h),bridges={};
 const previous=new Uint8Array(w*h),counts=new Float64Array(256*257*3);
 let next=0;
 const parts={counts:new Uint32Array(768),links:{}};
 function link(a,b,k){
   const key=Math.min(a,b)+"/"+Math.max(a,b);
   (parts.links[key]??=[0,0,0])[k]++;
 }
 const wanted=new Uint8Array(256),samples={};
 const surfaces={};
 for(const id of Object.keys(entries)){
   wanted[id]=1;
   surfaces[id]={profile:new Uint32Array(3*d),bridges:new Uint32Array(d)};
 }
 // One deterministic reservoir per unordered interface, in normalized file coordinates.
 function contact(a,b,k,x,y,z){
   add(a,b,k);
   if(!a||!b||!(wanted[a]||wanted[b]))return;
   if(wanted[a]&&wanted[b])
     link(a+256*Math.floor(3*z/d),b+256*Math.floor(3*(k===2?z-1:z)/d),k);
   const key=Math.min(a,b)*256+Math.max(a,b);
   const item=samples[key]??={count:0,state:key,points:[],moments:new Float64Array(21)};
   if(wanted[a]&&wanted[b]){
     const profile=item.profile??=new Uint32Array(3*d);
     profile[3*z+k]++;
   }
   const n=++item.count;
   // Welford moments by face normal in grid coordinates, before subsampling.
   const m=item.moments,base=k*7,size=++m[base];
   for(let j=0;j<3;j++){
     const v=(j===0?x:j===1?y:z)+(j===k?0:.5);
     const delta=v-m[base+1+j];
     m[base+1+j]+=delta/size;
     m[base+4+j]+=delta*(v-m[base+1+j]);
   }
   let slot=n-1;
   if(n>2048){
     let s=item.state;
     s^=s<<13;s^=s>>>17;s^=s<<5;
     item.state=s>>>0;
     slot=Math.floor(item.state/4294967296*n);
     if(slot>=2048)return;
   }
   item.points[3*slot]=(x+(k===0?0:.5))/w;
   item.points[3*slot+1]=(y+(k===1?0:.5))/h;
   item.points[3*slot+2]=(z+(k===2?0:.5))/d;
 }
 function add(a,b,k){
   // End caps remain fixed under interior replacements, even at plane 1 or d-2.
   if(k!==2||b!==256){
     const slot=3*(next-1)+k;
     if(wanted[a])surfaces[a].profile[slot]++;
     if(wanted[b])surfaces[b].profile[slot]++;
   }
   counts[(a*257+b)*3+k]++;
   if(b!==256)counts[(b*257+a)*3+k]++;
 }
 function visit(p,z){
   if(z!==next++||z>=d||p.length!==w*h)throw Error("Invalid plane");
   const offset=256*Math.floor(3*z/d),prior=256*Math.floor(3*(z-1)/d);
   if(z&&offset!==prior)for(let i=0;i<p.length;i++)
     if(wanted[p[i]]&&p[i]===previous[i])link(p[i]+offset,p[i]+prior,2);
   for(let y=0;y<h;y++){
     const start=y*w;
     add(p[start],256,0);add(p[start+w-1],256,0);
     for(let i=start;i<start+w;i++){
       const a=p[i];parts.counts[offset+a]++;
       if(i>start&&a!==p[i-1])contact(a,p[i-1],0,i-start,y,z);
       if(y&&a!==p[i-w])contact(a,p[i-w],1,i-start,y,z);
       if(z>=2&&a!==older[i]){
         if(wanted[a])surfaces[a].bridges[z-1]++;
         if(wanted[older[i]])surfaces[older[i]].bridges[z-1]++;
       }
       if(z>=2&&wanted[a]&&wanted[older[i]]&&a!==older[i]){
         const key=Math.min(a,older[i])*256+Math.max(a,older[i]);
         (bridges[key]??=new Uint32Array(d))[z-1]++;
       }
       if(z&&a!==previous[i])contact(a,previous[i],2,i-start,y,z);
     }
   }
   for(let x=0;x<w;x++){add(p[x],256,1);add(p[p.length-w+x],256,1)}
   if(!z)for(const a of p)add(a,256,2);
   if(z===d-1)for(const a of p)add(a,256,2);
   older.set(previous);previous.set(p);
 }
 function result(){
   if(next!==d)throw Error("Incomplete grid");
   for(const [key,item] of Object.entries(samples))
     if(item.profile)item.bridges=bridges[key]??new Uint32Array(d);
   const out={};
   for(let a=0;a<256;a++)for(let b=0;b<=256;b++){
     const j=(a*257+b)*3;
     if(counts[j]+counts[j+1]+counts[j+2])
       (out[a]??={})[b]=Array.from(counts.subarray(j,j+3));
   }
   return out;
 }
 return {visit,result,samples,parts,replacement:{surfaces,bridges}};
}
function faceArea(faces,dims,extent){
 const step=extent.map((x,i)=>x/dims[i]);
 return faces.reduce((s,n,i)=>s+n*step[(i+1)%3]*step[(i+2)%3],0);
}
function interfaceShape(item,faces,dims,extent){
 if(!item||item.moments?.length!==21||faces.length!==3||dims.length!==3||extent.length!==3||
    dims.some(n=>!Number.isInteger(n)||n<1)||extent.some(v=>!Number.isFinite(v)||v<=0)||
    faces.some((n,k)=>!Number.isSafeInteger(n)||n<0||n!==item.moments[k*7])||
    faces.reduce((a,b)=>a+b,0)!==item.count||item.count<=0)throw Error("Inconsistent interface");
 const step=extent.map((x,j)=>x/dims[j]),m=item.moments;
 const area=faceArea(faces,dims,extent);
 const weights=step.map((_,k)=>step[(k+1)%3]*step[(k+2)%3]/area);
 const centre=step.map((s,j)=>s*faces.reduce((v,n,k)=>v+weights[k]*n*m[k*7+1+j],0));
 let variance=0;
 faces.forEach((n,k)=>{
   for(let j=0;j<3;j++){
     const offset=step[j]*m[k*7+1+j]-centre[j];
     // Uniform area within each rectangle contributes pitch squared / 12 per tangent.
     variance+=weights[k]*(n*offset**2+step[j]**2*(m[k*7+4+j]+(k===j?0:n/12)));
   }
 });
 if(!Number.isFinite(variance)||variance<0||!centre.every(Number.isFinite))throw Error("Invalid moments");
 return {area,centre,radius:Math.sqrt(variance)};
}
if(typeof module!=="undefined")module.exports={stageFaces,faceArea,interfaceShape};

// Each shared face belongs to the plane containing its higher-index cell.
function contactPlane(current,previous,w,a,b){
 if(!Number.isInteger(w)||w<1||!current.length||current.length%w||
    (previous&&previous.length!==current.length)||a===b||!a||!b)throw Error("Invalid plane");
 const counts=[0,0,0],marks=new Uint8Array(current.length);
 for(let j=0;j<current.length;j++){
   const v=current[j];
   if(v!==a&&v!==b)continue;
   const other=v===a?b:a;
   if(j%w&&current[j-1]===other){counts[0]++;marks[j]|=1}
   if(j>=w&&current[j-w]===other){counts[1]++;marks[j]|=1}
   if(previous&&previous[j]===other){counts[2]++;marks[j]|=2}
 }
 return {counts,marks};
}
if(typeof module!=="undefined")module.exports.contactPlane=contactPlane;

// Replace one interior plane with either neighbor, keeping lattice dimensions fixed.
// Both replacements create one identical seam and one seam between the outer planes.
function sectionSensitivity(profile,bridges,totals,dims,extent){
 const d=dims[2],base=faceArea(totals,dims,extent);
 if(profile.length!==3*d||bridges?.length!==d||!Number.isFinite(base)||base<=0||
    extent.some(x=>!Number.isFinite(x)||x<=0))throw Error("Invalid section data");
 const changes=Array(d).fill(null);
 let worst=null;
 for(let z=1;z<d-1;z++){
   const i=3*z,across=bridges[z]-profile[i+2]-profile[i+5];
   changes[z]=[-3,3].map((offset,side)=>{
     const delta=[profile[i+offset]-profile[i],profile[i+offset+1]-profile[i+1],across];
     const change=faceArea(delta,dims,extent)/base;
     if(!Number.isFinite(change)||delta.some((v,k)=>totals[k]+v<0))throw Error("Inconsistent section");
     if(!worst||Math.abs(change)>Math.abs(worst.change))worst={z,side,change};
     return change;
   });
 }
 return {changes,worst};
}
if(typeof module!=="undefined")module.exports.sectionSensitivity=sectionSensitivity;
