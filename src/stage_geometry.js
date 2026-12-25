"use strict";
// Compute full centres from horizontal runs. Rendering and shape profiles use systematic samples.
function stageCloud(raw,g,phase=0.5){
 if(!Number.isFinite(phase)||phase<0||phase>=1)throw Error('Invalid sampling phase');
 const bytes=new Uint8Array(raw),[w,h,d]=g.dims;
 const header=new TextDecoder("latin1").decode(bytes.subarray(0,262144));
 const marker="\n# Data section follows\n@1\n",i=header.indexOf(marker);
 const size=Number(header.slice(0,i).match(/byte Labels \} @1\(HxByteRLE,(\d+)\)/)?.[1]);
 if(i<0||!size||!header.includes("define Lattice "+g.dims.join(" ")+"\n"))throw Error("Invalid grid");
 const start=i+marker.length;
 const {result}=indexSections(bytes.subarray(start,start+size),g.dims,g.entries,slices);
 const labels={};
 for(const [id,r] of Object.entries(result)){
   const count=r.profile.reduce((a,b)=>a+b,0),limit=Math.min(count,6000);
   const points=new Float32Array(3*limit);
   let done=0,k=0,sx=0,sy=0,sz=0;
   for(let j=0;j<r.used;j+=2){
     const block=r.blocks[j>>>16],p=block[j%65536],n=block[j%65536+1];
     const x=p%w,y=Math.floor(p/w)%h,z=Math.floor(p/(w*h));
     sx+=n*(x+n/2);sy+=n*(y+.5);sz+=n*(z+.5);
     while(k<limit){
       const rank=Math.floor((k+phase)*count/limit);
       if(rank>=done+n)break;
       points[3*k]=(x+rank-done+.5)/w;
       points[3*k+1]=(y+.5)/h;
       points[3*k+2]=(z+.5)/d;
       k++;
     }
     done+=n;
   }
   if(done!==count||k!==limit)throw Error("Incomplete sample");
   labels[g.entries[id].name]={count,points,centre:[sx/w/count,sy/h/count,sz/d/count]};
 }
 return labels;
}
function checkedLandmarks(src,dst,keys){
 if(keys.length<4)throw Error("Too few landmarks");
 const delta=keys.map(k=>[src[k].centre,dst[k].centre]);
 if(delta.some(pair=>pair.some(p=>p.length!==3||!p.every(Number.isFinite))))throw Error("Invalid centre");
 for(const side of [0,1]){
   const vectors=delta.slice(1).map(p=>p[side].map((x,j)=>x-delta[0][side][j]));
   const spans=vectors.some(a=>vectors.some(b=>vectors.some(c=>Math.abs(
     a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))>1e-12)));
   if(!spans)throw Error("Insufficient spatial extent");
 }
 return delta;
}
function stageCandidates(src,dst,keys){
 const delta=checkedLandmarks(src,dst,keys);
 const candidates=[];
 for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
   for(let bits=0;bits<8;bits++){
     const sign=order.map((_,j)=>bits&(1<<j)?-1:1);
     const offsets=delta.map(([a,b])=>order.map((k,j)=>b[j]-sign[j]*a[k]));
     const shift=order.map((_,j)=>offsets.reduce((s,p)=>s+p[j],0)/keys.length);
     const score=offsets.reduce((s,p)=>s+p.reduce((t,x,j)=>t+(x-shift[j])**2,0),0);
     candidates.push({order,sign,shift,score});
   }
 }
 return candidates.sort((a,b)=>a.score-b.score);
}
function preservesHandedness({order,sign}){
 let determinant=sign[0]*sign[1]*sign[2];
 for(let i=0;i<3;i++)for(let j=0;j<i;j++)if(order[j]>order[i])determinant*=-1;
 return determinant===1;
}
function stageRotation(src,dst,keys){
 const pairs=checkedLandmarks(src,dst,keys);
 const solve=typeof module!=="undefined"?require("./landmark").fitCenters:fitCenters;
 const frames=solve([0,1].map(i=>pairs.map(pair=>pair[i])));
 if(!frames)throw Error("Ambiguous rotation");
 // The second frame stores the rotation from the first to the second.
 const [moving,fixed]=frames;
 const basis=[[1,0,0],[0,1,0],[0,0,1]].map(fixed.rotate);
 const matrix=basis.map((_,i)=>basis.map(col=>col[i]));
 const shift=fixed.rotate(moving.origin).map((x,i)=>fixed.origin[i]-x);
 return {matrix,shift};
}
function stageRegional(src,dst,keys){
 const rigid=stageRotation(src,dst,keys);
 const centres=keys.map(k=>transformStage(rigid,src[k].centre));
 const residuals=keys.map((k,i)=>dst[k].centre.map((v,j)=>v-centres[i][j]));
 const diameter=points=>{
   let max=0;
   for(const a of points)for(const b of points)max=Math.max(max,Math.hypot(...a.map((x,j)=>x-b[j])));
   return max;
 };
 const variance=landmarkRadius(src,keys)**2;
 // Bound the derivative of the weighted displacement by the two diameters.
 const rawBound=diameter(centres)*diameter(residuals)/(4*variance);
 if(!Number.isFinite(rawBound))throw Error("Invalid regional fit");
 const gain=rawBound>0.5?0.5/rawBound:1;
 return {...rigid,field:{centres,residuals,variance,gain,bound:gain*rawBound}};
}
function regionalPoint(field,q){
 const {centres,residuals,variance,gain}=field;
 const distances=centres.map(c=>(q[0]-c[0])**2+(q[1]-c[1])**2+(q[2]-c[2])**2);
 const min=Math.min(...distances);
 let sum=0;
 const shift=[0,0,0];
 for(let i=0;i<centres.length;i++){
   const w=Math.exp((min-distances[i])/(2*variance));
   sum+=w;
   for(let j=0;j<3;j++)shift[j]+=w*residuals[i][j];
 }
 if(!(sum>0))throw Error("Invalid regional weights");
 return q.map((x,j)=>x+gain*shift[j]/sum);
}
function stageFit(src,dst,keys,method="pair"){
 if(method==="regional")return stageRegional(src,dst,keys);
 if(method==="rotation")return stageRotation(src,dst,keys);
 const candidates=stageCandidates(src,dst,keys).filter(f=>method!=="proper"||preservesHandedness(f));
 if(candidates[1].score-candidates[0].score<1e-12)throw Error("Ambiguous orientation");
 return candidates[0];
}
function transformStage(f,p){
 const scale=f.factor??1;
 if(f.matrix){
   const q=f.matrix.map((row,j)=>scale*(row[0]*p[0]+row[1]*p[1]+row[2]*p[2])+f.shift[j]);
   return f.field?regionalPoint(f.field,q):q;
 }
 return f.order.map((k,j)=>scale*f.sign[j]*p[k]+f.shift[j]);
}
function stageJoint(labels,reference,keys){
 if(labels.length!==3||![0,1,2].includes(reference))throw Error("Expected three stages");
 const pair=[0,1,2].filter(i=>i!==reference);
 // For any orientations, the least-squares translations match all three
 // landmark means. Score all pairs, including the two non-reference grids.
 const [a,b]=pair.map(i=>stageCandidates(labels[i],labels[reference],keys).map(f=>({
   f,points:keys.flatMap(k=>transformStage(f,labels[i][k].centre))
 })));
 let best=Infinity,next=Infinity,choice;
 for(const x of a)for(const y of b){
   let score=x.f.score+y.f.score;
   for(let j=0;j<x.points.length;j++)score+=(x.points[j]-y.points[j])**2;
   if(score<best){next=best;best=score;choice=[x.f,y.f]}
   else next=Math.min(next,score);
 }
 if(!choice||next-best<1e-12)throw Error("Ambiguous joint orientation");
 const result=[];
 pair.forEach((i,j)=>result[i]=choice[j]);
 return result;
}
function landmarkRadius(source,keys){
 const mean=[0,1,2].map(j=>keys.reduce((sum,k)=>sum+source[k].centre[j],0)/keys.length);
 let squared=0;
 for(const k of keys)for(let j=0;j<3;j++)squared+=(source[k].centre[j]-mean[j])**2;
 const radius=Math.sqrt(squared/keys.length);
 if(!Number.isFinite(radius)||radius<1e-10)throw Error("Insufficient landmark spread");
 return radius;
}
function stageComparison(labels,target,reference,method="pair",match=false){
 const exclude=new Set([target]);
 for(const pair of [["Heart_lumen","Myocardium"],["Neural_tube","Neural_canal"]])
   if(pair.includes(target))pair.forEach(k=>exclude.add(k));
 const dest=labels[reference],keys=Object.keys(dest).filter(k=>!exclude.has(k)).sort();
 if(!["pair","joint","proper","rotation","regional"].includes(method))throw Error("Unknown alignment");
 if(typeof match!=="boolean")throw Error("Unknown size convention");
 const fits=keep=>{
   // Estimate size again for each omission, without access to the withheld target.
   const radii=match?labels.map(g=>landmarkRadius(g,keep)):labels.map(()=>1);
   const factors=radii.map(r=>radii[reference]/r);
   const scaled=labels.map((g,i)=>factors[i]===1?g:Object.fromEntries(keep.map(k=>
     [k,{centre:g[k].centre.map(x=>x*factors[i])}])));
   const fitted=method==="joint"?stageJoint(scaled,reference,keep):
     scaled.map((src,i)=>i===reference?null:stageFit(src,dest,keep,method));
   return fitted.map((f,i)=>f&&match?{...f,factor:factors[i]}:f);
 };
 const baseline=fits(keys),refits=keys.map(omit=>fits(keys.filter(k=>k!==omit)));
 const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
 return labels.map((src,i)=>{
   const fixed=i===reference;
   const fit=fixed?{order:[0,1,2],sign:[1,1,1],shift:[0,0,0]}:baseline[i];
   const c=transformStage(fit,src[target].centre);
   const variants=fixed?[]:keys.map((omit,j)=>{
     const f=refits[j][i];
     const point=transformStage(f,src[target].centre);
     if(f.matrix){
       const trace=f.matrix.reduce((t,row,i)=>t+row.reduce((s,x,k)=>s+x*fit.matrix[i][k],0),0);
       const degrees=Math.acos(Math.min(1,Math.max(-1,(trace-1)/2)))*180/Math.PI;
       return {omit,point,move:distance(point,c),degrees,fit:f};
     }
     const changed=f.order.some((v,j)=>v!==fit.order[j]||f.sign[j]!==fit.sign[j]);
     return {omit,point,move:distance(point,c),changed,fit:f};
   }).sort((a,b)=>b.move-a.move);
   return {fit,c,variants,error:distance(c,dest[target].centre),keys};
 });
}
if(typeof module!=="undefined")module.exports={stageCloud,stageFit,transformStage,stageComparison};
