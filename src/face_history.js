"use strict";
// Receiver-centred reverse walk. One extra cell covers either face orientation.
function labelCube(records,[w,h,d],packed,selected,radius){
 const L=2*radius+1,A=L*L,N=A*L,C=(N-1)/2;
 const p=Math.floor(packed/3),axis=packed%3,x=p%w,y=Math.floor(p/w)%h,z=Math.floor(p/(w*h));
 if(!Number.isSafeInteger(packed)||p<0||p>=w*h*d||![x,y,z][axis])throw Error("Invalid shared face");
 const labels=new Uint8Array(N);
 for(const [id,r] of Object.entries(records)){
   let lo=0,hi=r.used/2;
   while(lo<hi){
     const m=Math.floor((lo+hi)/2),j=m*2;
     if(r.blocks[j>>>16][j%65536]<(z-radius)*w*h)lo=m+1;else hi=m;
   }
   for(let j=2*lo;j<r.used;j+=2){
     const b=r.blocks[j>>>16],k=j%65536,q=b[k],dz=Math.floor(q/(w*h))-z;
     if(dz>radius)break;
     const dy=Math.floor(q/w)%h-y,dx=q%w-x;
     if(Math.abs(dy)>radius||dx>radius||dx+b[k+1]<=-radius)continue;
     const base=C+dz*A+dy*L;
     labels.fill(+id,base+Math.max(-radius,dx),base+Math.min(radius+1,dx+b[k+1]));
   }
 }
 const other=C-[1,L,A][axis];
 if(!labels[C]||!labels[other]||(labels[C]===selected)===(labels[other]===selected))throw Error("Missing contact");
 const start=labels[C]===selected?other:C;
 return {labels,start,L,A,N,axis};
}
function faceHistory(records,dims,packed,selected,pitch,endpoint){
 const {labels,start,L,A,N}=labelCube(records,dims,packed,selected,25);
 const rate=2*pitch.reduce((s,v)=>s+1/v,0);
 if(pitch.length!==3||!pitch.every(v=>v>0&&Number.isFinite(v))||rate*5>6)throw Error("Unsupported spacing");
 const strides=[1,-1,L,-L,A,-A],weights=strides.map((_,i)=>1/pitch[i>>1]/rate);
 let mass=new Float64Array(N),next=new Float64Array(N),active=[start];
 mass[start]=1;
 const response=[0];
 for(let step=1;step<=24;step++){
   const used=[];
   for(const i of active){
     for(let a=0;a<6;a++){
       const j=labels[i+strides[a]]?i+strides[a]:i;
       if(!next[j])used.push(j);
       next[j]+=mass[i]*weights[a];
     }
     mass[i]=0;
   }
   let hit=0;
   for(const j of used)if(labels[j]===selected)hit+=next[j];
   response.push(hit);
   [mass,next]=[next,mass];active=used;
 }
 const samples=Array.from({length:51},(_,i)=>{
   const seconds=i/10,mean=rate*seconds;
   let weight=Math.exp(-mean),sum=weight,value=0;
   for(let k=1;k<=24;k++){weight*=mean/k;sum+=weight;value+=weight*response[k]}
   return {seconds,low:Math.max(0,value-1e-11),high:i?Math.min(1,value+Math.max(0,1-sum)+1e-11):0};
 });
 const end=samples[50];
 if(!(end.low<=endpoint.high&&end.high>=endpoint.low))throw Error("Endpoint mismatch");
 return samples;
}
if(typeof module!=="undefined")module.exports={faceHistory};

// Forward concentration field. Shrink the valid domain one layer per jump.
function contactField(records,dims,packed,selected,pitch,history){
 const {labels,start,L,A,N,axis}=labelCube(records,dims,packed,selected,41);
 const rate=2*pitch.reduce((s,h)=>s+1/h,0);
 if(pitch.length!==3||!pitch.every(h=>h>0&&Number.isFinite(h))||rate*5>6||history.length!==51)throw Error("Unsupported field");
 const strides=[1,L,A],weights=pitch.map(h=>1/(rate*h)),side=33;
 const base=3*side*side;
 const offsets=Int32Array.from({length:base+side**3},(_,i)=>{
   if(i>=base){
     const j=i-base;
     return start+j%33-16+(Math.floor(j/33)%33-16)*L+(Math.floor(j/1089)-16)*A;
   }
   const plane=Math.floor(i/(side*side));
   return start+(i%side-16)*strides[plane]+(Math.floor(i/side)%side-16)*strides[(plane+1)%3];
 });
 let a=Float64Array.from(labels,id=>Number(id===selected)),b=new Float64Array(N);
 const terms=[Float64Array.from(offsets,j=>a[j])];
 for(let k=1;k<=24;k++){
   for(let z=k;z<L-k;z++)for(let y=k;y<L-k;y++){
     let j=z*A+y*L+k;
     for(let x=k;x<L-k;x++,j++){
       if(!labels[j])continue;
       let sum=0;
       for(let t=0;t<3;t++){
         const l=j-strides[t],r=j+strides[t];
         sum+=weights[t]*((labels[l]?a[l]:a[j])+(labels[r]?a[r]:a[j]));
       }
       b[j]=sum;
     }
   }
   [a,b]=[b,a];terms.push(Float64Array.from(offsets,j=>a[j]));
 }
 const frames=history.map(({seconds,low,high})=>{
   const mean=seconds*rate,values=new Float64Array(offsets.length);
   let w=Math.exp(-mean);
   for(let k=0;k<=24;k++){
     if(k)w*=mean/k;

     for(let j=0;j<values.length;j++)values[j]+=w*terms[k][j];
   }
   // Beyond term 25 each successive ratio is at most mean/26.
   const tail=w*mean/25/(1-mean/26);
   for(let t=0;t<3;t++){
     const v=values[t*1089+544];
     if(!(v<=high+1e-11&&v+tail+1e-11>=low))throw Error("Spatial and receiver histories disagree");
   }
   return {values,tail};
 });
 const ids=Uint8Array.from(offsets,j=>labels[j]);
 return {frames,mask:ids.subarray(0,base),volume:ids.subarray(base),base,axis,
   receiverOffset:start===(N-1)/2?.5:-.5};
}
if(typeof module!=="undefined")module.exports.contactField=contactField;
