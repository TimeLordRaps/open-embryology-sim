"use strict";
// Reverse walk from each receiving cell. Omitted Poisson mass bounds all
// remaining contributions because the initial field is between zero and one.
function scanSteps(pitches,params){
 const mean=Math.max(...["centres","edges","table"].map(k=>
   2*pitches[k].reduce((s,h)=>s+1/h,0)*params.speed*params.seconds));
 if(!Number.isFinite(mean)||mean>6)throw RangeError("Scan requires a mean jump count at most six");
 return mean>2?24:16;
}
function scanEnvelope({records,dims,locations,selected,params,pitches,bounds},observe,progress){
 const [w,h,d]=dims,W=w+2,H=h+2,plane=W*H,size=plane*(d+2);
 if(dims.length!==3||!dims.every(x=>Number.isInteger(x)&&x>0)||size>128*1024**2||
    !locations.length||params.a!==1||params.b!==0||params.ka!==0||params.kb!==0||
    ![params.seconds,params.speed].every(x=>Number.isFinite(x)&&x>=0)||
    !Number.isInteger(selected)||selected<1||selected>255)throw RangeError("Unsupported grid or tracer");
 const labels=new Uint8Array(size);
 const padded=p=>plane+W+1+p%w+W*(Math.floor(p/w)%h)+plane*Math.floor(p/(w*h));
 for(const [id,r] of Object.entries(records)){
   if(!(Number.isInteger(+id)&&+id>0&&+id<256&&Number.isInteger(r.used)&&r.used>=0&&r.used%2===0))
     throw Error("Invalid runs");
   for(let j=0;j<r.used;j+=2){
     const b=r.blocks[j>>>16],p=b[j%65536],n=b[j%65536+1];
     if(!(p>=0&&p<w*h*d&&n>0&&p%w+n<=w))throw Error("Invalid span");
     const start=padded(p);
     labels.fill(+id,start,start+n);
   }
 }
 const receivers=new Uint32Array(locations.length);
 const stride=[1,W,plane];
 for(let i=0;i<locations.length;i++){
   const v=locations[i],a=padded(Math.floor(v/3)),b=a-stride[v%3];
   if(!Number.isSafeInteger(v)||v<0||v>=3*w*h*d||!labels[a]||!labels[b]||
      (labels[a]===selected)===(labels[b]===selected))throw Error("Invalid contact");
   receivers[i]=labels[a]===selected?b:a;
 }
 const steps=scanSteps(pitches,params),L=steps*2+1,N=L**3,centre=(N-1)/2;
 const dx=[1,-1,W,-W,plane,-plane],local=[1,-1,L,-L,L*L,-L*L];
 let mass=new Float64Array(N),next=new Float64Array(N);
 let list=new Int32Array(N),other=new Int32Array(N);
 const offset=new Int32Array(N);
 const cases={};
 for(const key of ["centres","edges","table"]){
   const pitch=pitches[key],range=bounds[key];
   if(pitch.length!==3||!pitch.every(v=>Number.isFinite(v)&&v>0)||
      ![range.low,range.high].every(Number.isFinite)||!(0<=range.low&&range.low<=range.high&&range.high<=1))
     throw RangeError("Invalid envelope");
   const rate=2*pitch.reduce((s,v)=>s+1/v,0),mean=rate*params.speed*params.seconds;

   const weights=dx.map((_,i)=>1/pitch[i>>1]/rate);
   const initial=Math.exp(-mean),counts=Array(steps+1).fill(0),outside=[],ambiguous=[];
   for(let i=0;i<receivers.length;i++){
     if(progress&&i%32768===0)progress(key,i,receivers.length);
     const start=receivers[i];
     let length=1,weight=initial,total=weight,value=0;
     list[0]=centre;mass[centre]=1;
     for(let k=1;k<=steps;k++){
       let used=0,hit=0;
       for(let j=0;j<length;j++){
         const t=list[j],v=mass[t],pos=start+offset[t];
         mass[t]=0;
         for(let a=0;a<6;a++){
           const open=labels[pos+dx[a]]!==0;
           const u=open?t+local[a]:t;
           if(next[u]===0){
             other[used++]=u;
             offset[u]=offset[t]+(open?dx[a]:0);
           }
           next[u]+=v*weights[a];
         }
       }
       [mass,next]=[next,mass];[list,other]=[other,list];length=used;
       for(let j=0;j<length;j++){
         const t=list[j];
         if(labels[start+offset[t]]===selected)hit+=mass[t];
       }
       weight*=mean/k;total+=weight;value+=weight*hit;
       const low=Math.max(0,value-1e-11),high=Math.min(1,value+Math.max(0,1-total)+1e-11);
       const inside=low>=range.low&&high<=range.high;
       if(inside||k===steps){
         counts[k]++;
         if(!inside)(high<range.low||low>range.high?outside:ambiguous).push({face:i+1,low,high});
         if(observe)observe(key,i,low,high);
         for(let j=0;j<length;j++)mass[list[j]]=0;
         break;
       }
     }
   }
   cases[key]={counts,outside,ambiguous};
 }
 return {cases,bounds,faces:locations.length,selected,params,pitches,unit:"micromoles per litre",
   scope:"Synthetic reverse walk. Truncated after at most "+steps+" jumps with omitted mass and numerical padding. No certified floating-point error bound."};
}
if(typeof module!=="undefined")module.exports={scanEnvelope,scanSteps};
