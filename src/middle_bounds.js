"use strict";
// Uniformization of the symmetric cell-centre exchange operator. Each
// attempted jump across an artificial cut loses all known information.
// Propagate guaranteed tracer and guaranteed complement separately.
// Their missing mass covers every possible continuation bounded by [0,1],
// including a reflecting cut, plus uncomputed Poisson terms.
function middleContactRange(crop,dims,selected,pitch,params){
 const {origin,shape,centre,axis,values}=crop,[w,h,d]=shape,n=w*h*d;
 const {speed,seconds}=params;
 if(params.a!==1||params.b!==0||params.ka!==0||params.kb!==0||
    ![speed,seconds].every(x=>Number.isFinite(x)&&x>=0)||
    pitch.length!==3||!pitch.every(x=>Number.isFinite(x)&&x>0)||
    !Number.isInteger(axis)||axis<0||axis>2||n!==values.length||
    shape.some((s,k)=>!Number.isInteger(s)||s<1||s>19||origin[k]<0||origin[k]+s>dims[k]))
   throw RangeError("Unsupported tracer model or window");
 const stride=[1,w,w*h],anchor=centre.map((v,k)=>v-origin[k]);
 if(anchor.some((a,k)=>a<0||a>=shape[k])||anchor[axis]<1)throw Error("Contact outside crop");
 const first=anchor[0]+anchor[1]*w+anchor[2]*w*h;
 const sites=[first,first-stride[axis]];
 if(!sites.every(i=>values[i])||values[sites[0]]===values[sites[1]]||
    !sites.some(i=>values[i]===selected))throw Error("Missing contact");
 const rates=pitch.map(x=>1/x),rate=2*rates.reduce((a,b)=>a+b);
 const mean=rate*speed*seconds;
 if(!Number.isFinite(mean)||mean>700)throw RangeError("Jump budget exceeded");
 const [x,y,z]=rates.map(v=>v/rate);
 const active=[],links=new Int32Array(n*6);
 let a=new Float64Array(n+1),b=new Float64Array(n+1);
 let nextA=new Float64Array(n+1),nextB=new Float64Array(n+1);
 for(let i=0;i<n;i++){
   if(!values[i])continue;
   active.push(i);
   a[i]=Number(values[i]===selected);b[i]=1-a[i];
   for(let k=0;k<3;k++){
     const coordinate=Math.floor(i/stride[k])%shape[k];
     for(const sign of [-1,1]){
       const q=i+sign*stride[k],v=coordinate+sign;
       // Known excluded cells and real stack edges reflect. Index n is the zero sink.
       links[6*i+2*k+Number(sign>0)]=v>=0&&v<shape[k]?(values[q]?q:i):
         (v+origin[k]<0||v+origin[k]>=dims[k]?i:n);
     }
   }
 }
 function step(field,out){
   for(let j=0;j<active.length;j++){
     const i=active[j],k=6*i;
     out[i]=x*(field[links[k]]+field[links[k+1]])+
       y*(field[links[k+2]]+field[links[k+3]])+
       z*(field[links[k+4]]+field[links[k+5]]);
   }
 }
 const lower=[0,0],complement=[0,0];
 let weight=Math.exp(-mean),k=0,tail;
 for(;;){
   for(let j=0;j<2;j++){
     lower[j]+=weight*a[sites[j]];
     complement[j]+=weight*b[sites[j]];
   }
   const next=weight*mean/(k+1);
   tail=k+2>mean?next/(1-mean/(k+2)):Infinity;
   if(tail<=1e-12)break;
   if(++k>1100)throw Error("Poisson tail unresolved");
   step(a,nextA);step(b,nextB);
   [a,nextA]=[nextA,a];[b,nextB]=[nextB,b];weight=next;
 }
 const intervals=sites.map((i,j)=>{
   const low=Math.max(0,lower[j]-1e-11),high=Math.min(1,1-complement[j]+1e-11);
   if(!(low<=high))throw Error("Invalid interval");
   return {label:values[i],low,high};
 });
 return {origin,shape,intervals,terms:k+1,tail,maxWidth:Math.max(...intervals.map(r=>r.high-r.low))};
}
function middleAdaptive(getCrop,dims,selected,pitches,params){
 const target=0.001,cases={},cache=new Map();
 for(const [key,pitch] of Object.entries(pitches)){
   const history=[];
   for(const width of [7,11,15,19]){
     if(!cache.has(width))cache.set(width,getCrop(width));
     const result=middleContactRange(cache.get(width),dims,selected,pitch,params);
     history.push(result);
     if(result.maxWidth<=target)break;
   }
   cases[key]={history,status:history.at(-1).maxWidth<=target?"WITHIN_TARGET":"UNRESOLVED"};
 }
 return {target,cases,unit:"micromoles per litre",scope:"Synthetic cell model only. Unknown continuation at artificial cuts, sealed stack edges. Floating-point estimates with 1e-11 padding, no certified roundoff bound."};
}
if(typeof module!=="undefined")module.exports={middleContactRange,middleAdaptive};
