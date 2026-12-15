"use strict";
// Concentrations, integrated concentrations and a constant reservoir state.
// Uniform first-order use in all compartments. Refill acts only at the source.
function gapBalance(volumes,edges,source,time,coupling,use,refill){
 const n=volumes.length,size=2*n+1,last=size-1;
 if(n<1||n>32||!volumes.every(x=>Number.isFinite(x)&&x>0)||
    !Number.isInteger(source)||source<0||source>=n||
    ![time,coupling,use,refill].every(x=>Number.isFinite(x)&&x>=0))
   throw Error("Invalid balance inputs");
 const blank=()=>Array.from({length:size},()=>new Float64Array(size));
 const a=blank(),seen=new Set();
 for(const [i,j,area] of edges){
   const id=Math.min(i,j)*n+Math.max(i,j);
   if(![i,j].every(x=>Number.isInteger(x)&&x>=0&&x<n)||i===j||
      !Number.isFinite(area)||area<=0||seen.has(id))throw Error("Invalid edge");
   seen.add(id);
   a[i][j]=coupling*area/volumes[i];a[j][i]=coupling*area/volumes[j];
   a[i][i]-=a[i][j];a[j][j]-=a[j][i];
 }
 for(let i=0;i<n;i++){a[i][i]-=use;a[n+i][i]=1}
 a[source][source]-=refill;a[source][last]=refill;
 const norm=time*Math.max(...a.map(row=>row.reduce((sum,v)=>sum+Math.abs(v),0)));
 if(!Number.isFinite(norm)||norm>2**24)throw Error("Unsupported time scale");
 const steps=Math.max(0,Math.ceil(Math.log2(norm*2))),dt=time/2**steps;
 function product(b,c){
   const out=blank();
   for(let i=0;i<size;i++)for(let k=0;k<size;k++){
     const v=b[i][k];if(!v)continue;
     for(let j=0;j<size;j++)out[i][j]+=v*c[k][j];
   }
   return out;
 }
 let transition=blank(),term=blank();
 for(let i=0;i<size;i++)transition[i][i]=term[i][i]=1;
 // Scaled matrix has infinity norm at most one half.
 for(let k=1;k<=18;k++){
   term=product(term,a);
   for(let i=0;i<size;i++)for(let j=0;j<size;j++){
     term[i][j]*=dt/k;transition[i][j]+=term[i][j];
   }
 }
 for(let k=0;k<steps;k++)transition=product(transition,transition);
 const state=transition.map(row=>row[source]+row[last]);
 const concentration=state.slice(0,n),integral=state.slice(n,2*n);
 const mass=volumes.map((v,i)=>concentration[i]*v/volumes[source]);
 const consumed=volumes.map((v,i)=>use*integral[i]*v/volumes[source]);
 const supplied=refill*Math.max(0,time-integral[source]);
 const sum=values=>values.reduce((s,v)=>s+v,0);
 const remaining=sum(mass),used=sum(consumed);
 const residual=Math.abs(1+supplied-remaining-used)/(1+supplied);
 if(!Number.isFinite(residual)||residual>1e-9||concentration.some(x=>x<0||x>1+1e-9)||
    integral.some(x=>x<0||x>time+1e-9))throw Error("Balance failure");
 return {mass,concentration,consumed,supplied,remaining,used,residual};
}
if(typeof module!=="undefined")module.exports={gapBalance};
