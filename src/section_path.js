"use strict";
// Retrospective tracer between two observed planes in a clipped label mask.
function sectionPath(values,dims,pos,label,axis,planes,spacing,solve){
 const unknown=reason=>({status:"UNKNOWN",reason,humanRequirements:"UNKNOWN"});
 if(!Array.isArray(spacing)||spacing.length!==3||spacing.some(v=>!Number.isFinite(v)||v<=0))
   return unknown("Enter positive grid spacing and its source.");
 if(!label||dims.length!==3||dims.some((n,i)=>!Number.isInteger(pos[i])||pos[i]<0||pos[i]>=n)||
    !Number.isInteger(axis)||axis<0||axis>2||values.length!==dims[0]*dims[1]*dims[2]||
    planes.some(p=>!Number.isInteger(p)||p<0||p>=dims[axis]))return unknown("Invalid grid or label.");
 const sorted=[...new Set(planes)].sort((a,b)=>a-b);
 const j=sorted.findIndex((p,i)=>i>0&&p>=pos[axis]&&sorted[i-1]<=pos[axis]);
 if(j<1)return unknown("Move the cursor between two sampled planes.");
 const lo=sorted[j-1],hi=sorted[j];
 if(hi-lo>16)return unknown("Increase the budget to bring sampled planes within 16 grid intervals.");
 const start=dims.map((n,i)=>i===axis?lo:Math.max(0,pos[i]-5));
 const size=dims.map((n,i)=>(i===axis?hi:Math.min(n-1,pos[i]+5))-start[i]+1);
 const stride=[1,dims[0],dims[0]*dims[1]],step=[1,size[0],size[0]*size[1]];
 const N=size[0]*size[1]*size[2],initial=new Float64Array(N),ends=[];
 const masks=[new Uint8Array(N),new Uint8Array(N),new Uint8Array(N)];
 const coords=i=>size.map((n,d)=>Math.floor(i/step[d])%n);
 for(let i=0;i<N;i++){
   const at=coords(i),k=at[axis],offset=at.reduce((s,p,d)=>s+(p+start[d])*stride[d],0);
   const lower=values[offset-k*stride[axis]]===label;
   const upper=values[offset+(hi-lo-k)*stride[axis]]===label;
   masks[0][i]=Number(values[offset]===label);
   masks[1][i]=Number(2*k<=hi-lo?lower:upper);
   masks[2][i]=Number(2*k<hi-lo?lower:upper);
   if(!k&&lower)initial[i]=1;
   if(k===hi-lo&&upper)ends.push(i);
 }
 if(!initial.some(Boolean)||!ends.length)return unknown("Both observed planes must contain the label inside the window.");
 // Interpolate signed grid distances using only the two observed faces.
 // Treat the outer rim as background. Zero ties belong to the label.
 const [u,v]=[0,1,2].filter(d=>d!==axis);
 const shape=new Uint8Array(N),gap=hi-lo;
 function distance(x,y,k){
   const at=(i,j)=>masks[0][i*step[u]+j*step[v]+k*step[axis]];
   const inside=at(x,y);
   let best=inside?Math.min(x+1,y+1,size[u]-x,size[v]-y)**2:Infinity;
   for(let j=0;j<size[v];j++)for(let i=0;i<size[u];i++)
     if(at(i,j)!==inside)best=Math.min(best,(i-x)**2+(j-y)**2);
   return (inside?1:-1)*Math.sqrt(best);
 }
 for(let y=0;y<size[v];y++)for(let x=0;x<size[u];x++){
   const a=distance(x,y,0),b=distance(x,y,gap);
   for(let k=0;k<=gap;k++)
     shape[x*step[u]+y*step[v]+k*step[axis]]=Number((gap-k)*a+k*b>=0);
 }
 function reaches(mask){
   const queue=[],seen=new Uint8Array(initial);
   for(let i=0;i<N;i++)if(seen[i])queue.push(i);
   for(let t=0;t<queue.length;t++){
     const i=queue[t],at=coords(i);
     for(let d=0;d<3;d++)for(const sign of [-1,1]){
       const next=i+sign*step[d];
       if(at[d]+sign<0||at[d]+sign>=size[d]||seen[next]||!mask[next])continue;
       seen[next]=1;queue.push(next);
     }
   }
   return ends.some(i=>seen[i]);
 }
 // Connectivity is monotone under adding cells. The two extreme completions
 // give exact bounds without assuming that missing sections resemble neighbors.
 function bound(observed){
   const minimum=new Uint8Array(N),maximum=new Uint8Array(N);
   for(let i=0;i<N;i++){
     const k=coords(i)[axis];
     if(k===0||k===gap||observed.has(k))minimum[i]=maximum[i]=masks[0][i];
     else maximum[i]=1;
   }
   return reaches(minimum)?"CONNECTED":reaches(maximum)?"UNKNOWN":"DISCONNECTED";
 }
 const evidence={endpoints:bound(new Set()),oneMore:Array.from({length:gap-1},(_,i)=>({
   plane:lo+i+1,status:bound(new Set([i+1]))
 }))};
 // Backward uniformization of the one-second reflecting diffusion model.
 // Permit each hidden destination to accept or reject a jump independently.
 // This relaxes the static mask constraint and can overestimate transport.
 const rates=spacing.map(h=>10/(h*h)),lambda=2*rates.reduce((a,b)=>a+b,0);
 const sources=initial.reduce((s,x)=>s+x,0);
 const layers=Array.from({length:N},(_,i)=>coords(i)[axis]);
 // For P=I+Q/mu with spectrum in [-1,1], P^n is the mean of
 // T_|S_n|(P) for a symmetric unit random walk S. Terms of degree
 // below gap cannot connect the two end planes. All have norm <= 1.
 let distanceLimit=null;
 function distanceUpper(){
   if(distanceLimit!==null)return distanceLimit;
   const mu=2*rates.reduce((s,r,d)=>s+(size[d]>1?r:0),0);
   let walk=new Float64Array(903),next=new Float64Array(903);
   walk[0]=1;
   let weight=Math.exp(-mu),sum=0;
   for(let n=0;n<=900;n++){
     let far=0;
     for(let k=gap;k<=n;k++)far+=walk[k];
     sum+=weight*far;
     weight*=mu/(n+1);
     const tail=n+2>mu?weight/(1-mu/(n+2)):Infinity;
     if(tail<=1e-12){
       distanceLimit=Math.min(1,(sum+tail+1e-11)*Math.sqrt(ends.length/sources));
       return distanceLimit;
     }
     next[0]=walk[1]/2;
     next[1]=walk[0]+walk[2]/2;
     for(let k=2;k<=n+1;k++)next[k]=(walk[k-1]+walk[k+1])/2;
     [walk,next]=[next,walk];
   }
   return 1;
 }
 function envelope(visible,status){
   if(status==="DISCONNECTED")return {status:"ZERO",lower:0,upper:0,tail:0};
   if(!Number.isFinite(lambda)||lambda<=0||lambda>500||lambda*N*gap>5000000)
     return {status:"UNKNOWN",reason:"Uniformization work limit"};
   const state=layers.map((k,i)=>visible.has(k)?masks[0][i]:2);
   const hidden=[];
   state.forEach((x,i)=>{if(x===2)hidden.push(i)});
   const relaxed=propagate(state,hidden.length===0);
   if(!hidden.length||relaxed.status==="UNKNOWN")return relaxed;
   const count=2**hidden.length;
   const enumerate=hidden.length<=8&&count*N*relaxed.terms<=2000000;
   let best=-1,maximum=0,winner=null;
   for(let bits=0;bits<(enumerate?count:1);bits++){
     const fixed=state.slice();
     hidden.forEach((index,k)=>{fixed[index]=enumerate?(bits>>k)&1:1});
     const r=propagate(fixed,true);
     if(r.status==="UNKNOWN")return relaxed;
     if(r.lower>best){best=r.lower;winner=bits}
     maximum=Math.max(maximum,r.upper);
   }
   // For any fixed completion, the discrete jump matrix is symmetric.
   // Bound the same mass in both directions at each Poisson jump count.
   const reverse=enumerate?null:propagate(state,false,relaxed.jumpMass);
   const paired=reverse?.status==="NUMERICAL"?reverse.upper:relaxed.upper;
   // exp(Q) - I/2 has operator norm at most 1/2 for symmetric Q <= 0.
   const spectral=Math.min(1,0.5*Math.sqrt(ends.length/sources)+1e-11);
   const distance=distanceUpper();
   const upper=Math.min(relaxed.upper,paired,spectral,distance,enumerate?maximum:1);
   delete relaxed.jumpMass;
   if(best>upper)return {status:"UNKNOWN",reason:"Inconsistent numerical estimates"};
   return {...relaxed,upper,relaxedUpper:relaxed.upper,
     staticMaximum:{lower:best,upper,pairedUpper:enumerate?null:paired,spectralUpper:spectral,distanceUpper:distance,hiddenCells:hidden.length,
       method:enumerate?"ENUMERATED":"FULL_FILL_WITNESS",
       evaluated:enumerate?count:1,
       witnessBits:enumerate?hidden.map((_,k)=>(winner>>k)&1):null}};
 }
 function propagate(state,fixedMask,forward=null){
   const edges=[];
   for(let i=0;i<N;i++)if(state[i]){
     const at=coords(i);
     for(let d=0;d<3;d++)for(const sign of [-1,1]){
       if(at[d]+sign<0||at[d]+sign>=size[d])continue;
       const j=i+sign*step[d];
       if(state[j])edges.push([i,j,rates[d]/lambda,state[j]===2]);
     }
   }
   let current=new Float64Array(N),next=new Float64Array(N);
   const jumpMass=[];
   if(forward)current.set(initial);
   else for(const i of ends)current[i]=1;
   let weight=Math.exp(-lambda),value=0;
   for(let n=0;n<=900;n++){
     let mass=0;
     if(forward){
       for(const i of ends)mass+=current[i];
       mass=Math.min(mass,forward[n]);
     }else{
       for(let i=0;i<N;i++)if(initial[i])mass+=current[i];
       if(!fixedMask)jumpMass.push(mass);
     }
     value+=weight*mass/sources;
     const following=weight*lambda/(n+1);
     const tail=n+2>lambda?following/(1-lambda/(n+2)):Infinity;
     if(tail<=1e-12&&Number.isFinite(value)){
       return {status:"NUMERICAL",terms:n+1,tail,...(!fixedMask&&!forward?{jumpMass}:{}),
         lower:fixedMask?Math.max(0,value-1e-11):0,
         upper:Math.min(1,value+tail+1e-11)};
     }
     weight=following;
     next.set(current);
     for(const [i,j,p,optional] of edges){
       const delta=current[j]-current[i];
       if(!optional||delta>0)next[i]+=p*delta;
     }
     [current,next]=[next,current];
   }
   return {status:"UNKNOWN",reason:"Poisson tail unresolved"};
 }
 // Choose from observed faces only. Stop as soon as the bounds agree.
 evidence.adaptive=[];
 const observed=new Set([0,gap]);
 function area(k){
   if(!observed.has(k))throw Error("Hidden plane");
   let count=0;
   for(let i=0;i<N;i++)if(coords(i)[axis]===k)count+=masks[0][i];
   return count;
 }
 evidence.transport=envelope(observed,evidence.endpoints);
 let left=0,right=gap;
 while(right-left>1){
   const lowerCells=area(left),upperCells=area(right);
   const next=lowerCells<=upperCells?++left:--right;
   observed.add(next);
   const status=bound(observed);
   evidence.adaptive.push({plane:lo+next,lowerCells,upperCells,status,transport:envelope(observed,status)});
   if(status!=="UNKNOWN")break;
 }
 function run(mask){
   const connected=reaches(mask);
   const measure=steps=>{
     const s=solve(initial,mask,size,spacing,10,1,0,"heun",1,steps);
     const fraction=ends.reduce((sum,i)=>sum+s.field[i],0)/initial.reduce((a,b)=>a+b,0);
     return {steps:s.steps,fraction,residualAttomoles:s.residual};
   };
   let coarse=measure(32),fine=measure(2*coarse.steps);
   for(let pass=0;pass<4&&Math.abs(fine.fraction-coarse.fraction)>1e-5;pass++){
     if(2*fine.steps*N>30000000)break;
     coarse=fine;
     fine=measure(2*coarse.steps);
   }
   const change=Math.abs(fine.fraction-coarse.fraction);
   return {connected,coarse,fine,change,refinement:change<=1e-5?"WITHIN_TOLERANCE":"UNRESOLVED"};
 }
 try{
   return {status:"SYNTHETIC",model:"section-tracer-7",evidence,label,axis,start,size,lo,hi,
     spacingMicrometres:spacing.slice(),diffusivitySquareMicrometresPerSecond:10,seconds:1,
     initialMicromolesPerLitre:1,humanRequirements:"UNKNOWN",
     reference:run(masks[0]),lowerTie:run(masks[1]),upperTie:run(masks[2]),shape:run(shape)};
 }catch{return unknown("Solver limits or numerical checks prevented comparison.")}
}
if(typeof module!=="undefined")module.exports={sectionPath};
