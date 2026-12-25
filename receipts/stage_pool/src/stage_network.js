"use strict";
// Volumes and areas use the cube root of the original box volume as length unit.
// Columns of the transition matrix describe fractions of initial tracer mass.
function stageNetwork(volumes,edges,source,time,coupling,uptake=null){
 const size=volumes.length,n=size+(uptake?2:0);
 if(uptake!==null&&(!uptake||!Number.isInteger(uptake.index)||uptake.index<0||uptake.index>=size||
    !Number.isFinite(uptake.ratio)||uptake.ratio<0))throw RangeError("Invalid uptake");
 const sources=Array.isArray(source)?source:[source];
 if(size<1||size>128||!sources.length||new Set(sources).size!==sources.length||sources.some(i=>!Number.isInteger(i)||i<0||i>=size)||
    ![time,coupling].every(x=>Number.isFinite(x)&&x>=0)||
    !volumes.every(v=>Number.isFinite(v)&&v>0))throw RangeError("Invalid compartments");
 const matrix=f=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>f(i,j)));
 const identity=()=>matrix((i,j)=>+(i===j));
 const product=(a,b)=>{
   const out=matrix(()=>0);
   for(let i=0;i<n;i++)for(let k=0;k<n;k++){
     const x=a[i][k];
     if(!x)continue;
     const row=out[i],other=b[k];
     for(let j=0;j<n;j++)row[j]+=x*other[j];
   }
   return out;
 };
 const rates=matrix(()=>0),exit=Array(n).fill(0);
 for(const [i,j,area] of edges){
   if(![i,j].every(k=>Number.isInteger(k)&&k>=0&&k<size)||i===j||
      !Number.isFinite(area)||area<=0||rates[i][j])throw RangeError("Invalid interface");
   exit[i]+=rates[j][i]=area/volumes[i];
   exit[j]+=rates[i][j]=area/volumes[j];
 }
 if(uptake){
   // Two absorbing states collect consumption separately from transport.
   for(let j=0;j<size;j++){
     for(let i=0;i<size;i++)rates[i][j]*=coupling;
     const selected=j===uptake.index,loss=selected?uptake.ratio:1;
     rates[selected?size:size+1][j]=loss;
     exit[j]=exit[j]*coupling+loss;
   }
 }
 const peak=Math.max(...exit),duration=peak*time*(uptake?1:coupling);
 if(!Number.isFinite(duration)||duration>2**36)throw RangeError("Unsupported time scale");
 let transition=identity();
 if(duration>0){
   // Uniformization on a short interval, followed by stochastic squaring.
   const steps=Math.max(0,Math.ceil(Math.log2(duration)));
   const h=duration/2**steps;
   const jump=matrix((i,j)=>i===j?1-exit[j]/peak:rates[i][j]/peak);
   let power=identity(),weight=Math.exp(-h);
   transition=matrix((i,j)=>power[i][j]*weight);
   for(let k=1;k<=18;k++){
     power=product(power,jump);weight*=h/k;
     for(let i=0;i<n;i++)for(let j=0;j<n;j++)transition[i][j]+=weight*power[i][j];
   }
   for(let k=0;k<=steps;k++){
     if(k)transition=product(transition,transition);
     for(let j=0;j<n;j++){
       const sum=transition.reduce((s,row)=>s+row[j],0);
       if(!Number.isFinite(sum)||Math.abs(sum-1)>1e-12)throw Error("Transition drift");
       for(const row of transition)row[j]/=sum;
     }
   }
 }
 const initial=sources.reduce((s,j)=>s+volumes[j],0);
 const amounts=transition.map(row=>sources.reduce((s,j)=>s+row[j]*volumes[j],0));
 const mass=amounts.map(m=>m/initial);
 const concentration=amounts.slice(0,size).map((m,i)=>m/volumes[i]);
 const residual=Math.abs(mass.reduce((s,m)=>s+m,0)-1);
 if(residual>1e-12||concentration.some(c=>!Number.isFinite(c)||c<0||c>1+1e-10))throw Error("Invalid network state");
 if(uptake){
   const remaining=mass.slice(0,size).reduce((a,b)=>a+b,0);
   return {remaining,selected:mass[size],other:mass[size+1],concentration,residual};
 }
 return {mass,concentration,residual};
}
if(typeof module!=="undefined")module.exports={stageNetwork};

// Build the complete undirected interface graph before clipping or alignment.
function specimenGraph(model,target){
 const pair=typeof module!=="undefined"?require("./stage_exchange").specimenPair:specimenPair;
 const {counts,dims,surfaces}=model;
 const cells=dims.reduce((a,b)=>a*b,1);
 if(!Number.isSafeInteger(cells)||cells<=0||counts.some(v=>!Number.isSafeInteger(v)||v<0)||
    counts.reduce((a,b)=>a+b,0)!==cells)throw Error("Invalid specimen counts");
 const ids=counts.map((_,i)=>i).filter(i=>i&&counts[i]>0),source=ids.indexOf(target);
 if(source<0||ids.length>128)throw Error("Invalid network source or size");
 const volumes=ids.map(i=>counts[i]/cells),edges=[];
 for(const [i,a] of ids.entries()){
   for(const key of Object.keys(surfaces[a].contacts)){
     const b=Number(key),j=ids.indexOf(b);
     if(j<0||j===i||String(b)!==key||!surfaces[b].contacts[a])throw Error("Invalid contact graph");
     if(j<i)continue;
     const {area,boxVolume}=pair(model,a,b);
     edges.push([i,j,area/Math.cbrt(boxVolume)**2]);
   }
 }
 return {ids,source,volumes,edges};
}
if(typeof module!=="undefined")module.exports.specimenGraph=specimenGraph;

// At positive coupling each face-connected region independently equilibrates.
// Every source cell starts at unit concentration. Never pool disconnected mass.
function regionEquilibrium(model,target){
 const regions=new Map(),rows=[],initial=model.counts[target];
 if(!target||!initial)throw Error("Missing source");
 for(let id=1;id<model.counts.length;id++){
   const cells=model.counts[id];
   if(!cells)continue;
   const pieces=model.surfaces[id].pieces;
   let total=0;
   for(const [,n,key] of pieces){
     if(!Number.isSafeInteger(key)||key<0||!Number.isSafeInteger(n)||n<=0)throw Error("Invalid piece");
     const r=regions.get(key)||{cells:0,source:0};
     r.cells+=n;if(id===target)r.source+=n;
     regions.set(key,r);total+=n;
   }
   if(total!==cells)throw Error("Incomplete pieces");
   rows.push({id,cells,pieces:pieces.length});
 }
 let balance=0;
 for(const row of rows){
   let amount=0,reachable=0;
   for(const [,n,key] of model.surfaces[row.id].pieces){
     const r=regions.get(key);
     if(r.source)reachable+=n;
     amount+=n*r.source/r.cells;
   }
   row.reachable=reachable;row.mass=amount/initial;row.concentration=amount/row.cells;
   balance+=row.mass;
 }
 const residual=Math.abs(balance-1);
 if(!Number.isFinite(residual)||residual>1e-10)throw Error("Regional balance failure");
 return {regions:regions.size,seeded:[...regions.values()].filter(r=>r.source).length,rows,residual};
}
if(typeof module!=="undefined")module.exports.regionEquilibrium=regionEquilibrium;

// Build compact piece indices only after the last row can no longer join roots.
// Named pieceModelGraph: stage_piece_graph.js owns the global pieceGraph
// (records,dims,partition) used by the stage_view worker; the two collided.
function pieceModelGraph(model,target){
 const {counts,surfaces,dims,step}=model;
 const index=new Map(),codes=[],sizes=[],regions=[],left=[],right=[],weights=[];
 const scale=Math.cbrt(dims.reduce((v,n,k)=>v*n*step[k],1));
 if(!counts[target]||!target||!step.every(s=>s>0&&Number.isFinite(s)))throw Error("Invalid geometry");
 for(let code=1;code<counts.length;code++){
   let sum=0;
   for(const [first,size,region] of surfaces[code].pieces||[]){
     if(index.has(first)||!Number.isSafeInteger(size)||size<=0)throw Error("Invalid piece");
     index.set(first,sizes.length);sizes.push(size);codes.push(code);regions.push(region);sum+=size;
   }
   if(sum!==counts[code])throw Error("Incomplete pieces");
 }
 for(let code=1;code<counts.length;code++){
   const totals=new Map();
   for(const [a,b,x,y,z] of surfaces[code].interfaces||[]){
     const i=index.get(a),j=index.get(b),other=codes[j];
     if(codes[i]!==code||!(other>code)||regions[i]!==regions[j]||!surfaces[code].contacts[other])throw Error("Invalid edge");
     const sum=totals.get(other)||[0,0,0];
     sum[0]+=x;sum[1]+=y;sum[2]+=z;totals.set(other,sum);
     const w=scale*(x/step[0]+y/step[1]+z/step[2]);
     if(!(w>0&&Number.isFinite(w))||![x,y,z].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error("Invalid area");
     left.push(i);right.push(j);weights.push(w);
   }
   for(const [other,axes] of Object.entries(surfaces[code].contacts)){
     if(+other>code&&axes.some((v,k)=>v!==totals.get(+other)?.[k]))throw Error("Missing contact");
   }
 }
 return {codes,sizes:Float64Array.from(sizes),regions,left:Int32Array.from(left),right:Int32Array.from(right),
   weights:Float64Array.from(weights),target,initial:counts[target],labels:counts.length};
}
function pieceStep(graph,time,coupling,steps,capture=null,uptake=[0,0],supply=[0,0],uniform=false){
 const limit=uniform?100:1;
 if(uniform&&(supply[0]!==0||supply[1]!==0))throw Error("Uniform pool must be closed");
 if(![time,coupling].every(x=>Number.isFinite(x)&&x>=0&&x<=limit)||!Number.isInteger(steps)||steps<1||steps>(uniform?16384:4096))throw Error("Invalid step");
 const {codes,sizes,regions,left,right,weights,target,labels}=graph;
 const initial=uniform?sizes.reduce((a,b)=>a+b,0):graph.initial;
 const perLabel=uptake instanceof Float64Array;
 if(!(perLabel?uptake.length===labels&&uptake[0]===0:Array.isArray(uptake)&&uptake.length===2)||
    ![...uptake].every(x=>Number.isFinite(x)&&x>=0&&x<=(uniform?100:2)))throw Error("Invalid uptake");
 const c=Float64Array.from(codes,id=>Number(uniform||id===target));
 const used=new Float64Array(c.length),consumed=new Float64Array(labels);
 const losses=uptake.map(rate=>-Math.expm1(-rate*time/steps));
 if(!Array.isArray(supply)||supply.length!==2||![supply[0],supply[1]].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error("Invalid supply");
 const [refillRate,capacity]=supply,added=new Float64Array(c.length);
 const fractionIn=-Math.expm1(-refillRate*time/(2*steps));
 const sources=[];
 if(fractionIn&&capacity)for(let i=0;i<c.length;i++)if(codes[i]===target)sources.push(i);
 // Each source piece has its own reserve proportional to its original volume.
 function refill(){
   for(const i of sources){
     const available=Math.max(0,capacity-added[i]);
     const amount=Math.min(available,Math.max(0,1-c[i])*fractionIn);
     c[i]+=amount;added[i]+=amount;
   }
 }
 const reactive=losses.some(x=>x>0);
 const alpha=new Float64Array(left.length),beta=new Float64Array(left.length);
 for(let e=0;e<left.length;e++){
   const a=sizes[left[e]],b=sizes[right[e]];
   const fraction=-Math.expm1(-weights[e]*(1/a+1/b)*time*coupling/(2*steps));
   alpha[e]=fraction*b/(a+b);beta[e]=fraction*a/(a+b);
 }
 // Each half-step solves an isolated pair exactly. Reverse order on return.
 function sweep(start,end,inc){
   for(let e=start;e!==end;e+=inc){
     const i=left[e],j=right[e],delta=c[i]-c[j];
     c[i]-=alpha[e]*delta;c[j]+=beta[e]*delta;
   }
 }
 if(capture)capture(c,0);
 for(let k=0;k<steps&&(capture||reactive||time*coupling>0);k++){
   if(time*coupling>0)sweep(0,left.length,1);
   if(sources.length)refill();
   if(reactive)for(let i=0;i<c.length;i++){
     const loss=c[i]*losses[perLabel?codes[i]:codes[i]===target?0:1];
     c[i]-=loss;used[i]+=loss;
   }
   if(sources.length)refill();
   if(time*coupling>0)sweep(left.length-1,-1,-1);
   if(capture)capture(c,k+1);
 }
 const mass=new Float64Array(labels),balance=new Map();
 let supplied=0;
 for(let i=0;i<c.length;i++){
   if(!Number.isFinite(c[i])||c[i]<-1e-12||c[i]>1+1e-12)throw Error("Invalid concentration");
   const amount=c[i]*sizes[i];
   mass[codes[i]]+=amount/initial;
   const group=balance.get(regions[i])||[0,0];
   consumed[codes[i]]+=used[i]*sizes[i]/initial;
   if(added[i]>capacity+1e-12||added[i]<0)throw Error("Reserve exceeded");
   supplied+=added[i]*sizes[i]/initial;
   group[0]+=amount+used[i]*sizes[i];
   if(uniform||codes[i]===target)group[1]+=sizes[i]*(1+added[i]);
   balance.set(regions[i],group);
 }
 const remaining=mass.reduce((x,y)=>x+y,0),removed=consumed.reduce((x,y)=>x+y,0);
 let residual=Math.abs(remaining+removed-1-supplied);
 for(const [after,before] of balance.values())residual=Math.max(residual,Math.abs(after-before)/(before||1));
 if(!(residual<1e-9))throw Error("Regional drift");
 return {mass,residual,c,consumed,remaining,removed,supplied,unused:Math.max(0,capacity-supplied),added};
}
function pieceRefinement(model,target,t,k,record=false,uptake=[0,0],supply=[0,0]){
 const graph=pieceModelGraph(model,target),changes=[];
 let previous,answer;
 const frames=[],coarse=[];
 for(const n of [32,64,128]){
   const save=record&&n>=64?(c,j)=>{
     if(j%(n/16)===0)(n===128?frames:coarse).push(c.slice());
   }:null;
   answer=pieceStep(graph,t,k,n,save,uptake,supply);
   if(previous)changes.push(answer.mass.reduce((peak,m,i)=>Math.max(peak,Math.abs(m-previous.mass[i]),Math.abs(answer.consumed[i]-previous.consumed[i])),Math.abs(answer.supplied-previous.supplied)));
   previous=answer;
 }
 const sensitivity=uptake.some(x=>x>0)?[.75,1.25].map(f=>pieceStep(graph,t,k,128,null,uptake.map(x=>x*f),supply).removed):[0,0];
 return {frames,coarse,sensitivity,supplied:answer.supplied,unused:answer.unused,consumed:answer.consumed,remaining:answer.remaining,removed:answer.removed,mass:answer.mass,residual:answer.residual,count:graph.codes.length,edges:graph.left.length,changes};
}
function piecePool(graph,time,speed,ratio){
 // Tunable weight (see src/parameters.js registry; dose-swept in tests/parameter_sweep_test.js).
 const ELIGIBILITY_CHANGE=1e-6;
 const fraction=graph.initial/graph.sizes.reduce((a,b)=>a+b,0);
 const count=graph.codes.filter(id=>id===graph.target).length;
 if(!(fraction>0&&fraction<=1&&count))throw Error("Missing target");
 // Two saturated exchange sweeps can agree before either resolves the fast transient.
 // Require even the coarser step to span at most one inverse exit rate.
 const exit=Float64Array.from(graph.codes,id=>id===graph.target?ratio:1);
 for(let e=0;e<graph.left.length;e++){
   const i=graph.left[e],j=graph.right[e],flow=speed*graph.weights[e];
   exit[i]+=flow/graph.sizes[i];exit[j]+=flow/graph.sizes[j];
 }
 const minimum=speed&&ratio!==1?2*time*exit.reduce((a,b)=>Math.max(a,b),0):0;
 if(!Number.isFinite(minimum)||minimum>16384)return {rateLimited:true};
 let previous,prior,baseline=null;
 for(let steps=64;steps<=16384;steps*=2){
   const state=pieceStep(graph,time,speed,steps,null,[ratio,1],[0,0],true);
   const concentration=state.mass[graph.target]/fraction;
   const values=[state.remaining,concentration,state.consumed[graph.target]];
   if(previous){
     const change=Math.max(...values.map((x,i)=>Math.abs(x-previous[i])));
     if(change<=ELIGIBILITY_CHANGE||steps===16384){
       const local=[],delta=[];
       for(let i=0;i<graph.codes.length;i++)if(graph.codes[i]===graph.target){
         local.push(state.c[i]);delta.push(Math.abs(state.c[i]-prior[i]));
       }
       const eligible=delta.filter(x=>x<=ELIGIBILITY_CHANGE).length;
       if(!baseline&&change<=ELIGIBILITY_CHANGE)baseline={steps,eligible};
       // Require local stability too. Never combine pieces from different resolutions.
       if((eligible===count&&steps>=minimum)||steps===16384)
         return {count,steps,change,remaining:values[0],concentration,selected:values[2],residual:state.residual,local,delta,baseline};
     }
   }
   previous=values;prior=state.c;
 }
}
// Sparse uniformization on concentrations, with a separate integrated loss at each node.
function sparsePiecePool(graph,time,speed,ratio,joint=null){
 // Tunable weights (see src/parameters.js registry; values hand-verified by dose sweep).
 const BALANCE_TOLERANCE=1e-9,POISSON_TAIL=1e-16,POISSON_MAX_TERMS=128,MAX_INTERVALS=1024;
 const {codes,sizes,regions,left,right,weights,target}=graph,n=codes.length;
 if(![time,speed,ratio].every(x=>Number.isFinite(x)&&x>=0&&x<=100)||!n||sizes.length!==n||
    regions.length!==n||left.length!==right.length||left.length!==weights.length)throw Error("Invalid pool");
 const rates=new Map();
 if(joint!==null){
   if(!Array.isArray(joint)||!joint.length)throw Error("Empty joint scenario");
   for(const item of joint){
     if(!Number.isInteger(item.target)||item.target<=0||rates.has(item.target)||
        !Number.isFinite(item.rate)||item.rate<0||item.rate>100)throw Error("Invalid joint rate");
     rates.set(item.target,item.rate);
   }
 }
 const loss=Float64Array.from(codes,x=>joint?(rates.get(x)??1):(x===target?ratio:1)),exit=loss.slice();
 const a=new Float64Array(left.length),b=a.slice();
 for(let e=0;e<left.length;e++){
   const i=left[e],j=right[e];
   if(![i,j].every(k=>Number.isInteger(k)&&k>=0&&k<n)||i===j||regions[i]!==regions[j]||
      !(weights[e]>0&&Number.isFinite(weights[e])))throw Error("Invalid contact");
   exit[i]+=a[e]=speed*weights[e]/sizes[i];
   exit[j]+=b[e]=speed*weights[e]/sizes[j];
 }
 if(!sizes.every(v=>Number.isSafeInteger(v)&&v>0))throw Error("Invalid volume");
 const peak=exit.reduce((x,y)=>Math.max(x,y),0)||1;
 const intervals=Math.max(1,Math.ceil(peak*time/16));
 if(!Number.isFinite(intervals)||intervals>MAX_INTERVALS)return {rateLimited:true};
 for(let e=0;e<a.length;e++){a[e]/=peak;b[e]/=peak}
 for(let i=0;i<n;i++){exit[i]=1-exit[i]/peak;loss[i]/=peak}
 function run(steps){
   const h=peak*time/steps;
   const c=new Float64Array(n).fill(1),used=new Float64Array(n);
   let v=new Float64Array(n),next=v.slice();
   const integral=v.slice();
   for(let step=0;step<steps;step++){
     let weight=Math.exp(-h);
     v.set(c);integral.fill(0);
     for(let i=0;i<n;i++)c[i]=weight*v[i];
     for(let k=1;k<=POISSON_MAX_TERMS;k++){
       for(let i=0;i<n;i++){
         integral[i]+=loss[i]*v[i];
         next[i]=exit[i]*v[i];
       }
       for(let e=0;e<left.length;e++){
         const i=left[e],j=right[e];
         next[i]+=a[e]*v[j];next[j]+=b[e]*v[i];
       }
       const swap=v;v=next;next=swap;
       weight*=h/k;
       for(let i=0;i<n;i++){c[i]+=weight*v[i];used[i]+=weight*integral[i]}
       // Geometric majorant of the remaining Poisson probability.
       if(k>h&&weight*h/(k+1)/(1-h/(k+2))<POISSON_TAIL)break;
       if(k===POISSON_MAX_TERMS)throw Error("Poisson tail unresolved");
     }
   }
   const groups=new Map(),local=[];
   let total=0,remaining=0,selected=0,amount=0,volume=0,residual=0;
   for(let i=0;i<n;i++){
     if(!(c[i]>=0&&c[i]<=1+BALANCE_TOLERANCE&&used[i]>=0&&Number.isFinite(used[i])))throw Error("Invalid state");
     const size=sizes[i],group=groups.get(regions[i])||[0,0];
     total+=size;remaining+=size*c[i];
     group[0]+=size;group[1]+=size*(c[i]+used[i]);groups.set(regions[i],group);
     if(codes[i]===target){
       local.push(c[i]);volume+=size;amount+=size*c[i];selected+=size*used[i];
     }
   }
   for(const [before,after] of groups.values())residual=Math.max(residual,Math.abs(after/before-1));
   if(!volume||volume!==graph.initial||!(residual<BALANCE_TOLERANCE))throw Error("Invalid regional balance");
   if(joint)return {c,used,total,steps,residual,remaining:remaining/total};
   return {steps,local,residual,count:local.length,concentration:amount/volume,remaining:remaining/total,selected:selected/total};
 }
 const coarse=run(intervals),fine=run(2*intervals);
 if(joint){
   const rows=new Map(joint.map(x=>[x.target,{local:[],delta:[],volume:0,amount:0,use:0,prior:0,priorUse:0}]));
   let other=0,priorOther=0;
   for(let i=0;i<n;i++){
     const row=rows.get(codes[i]),v=sizes[i];
     if(!row){other+=v*fine.used[i];priorOther+=v*coarse.used[i];continue}
     row.local.push(fine.c[i]);row.delta.push(Math.abs(fine.c[i]-coarse.c[i]));
     row.volume+=v;row.amount+=v*fine.c[i];row.prior+=v*coarse.c[i];
     row.use+=v*fine.used[i];row.priorUse+=v*coarse.used[i];
   }
   let change=Math.max(Math.abs(fine.remaining-coarse.remaining),Math.abs(other-priorOther)/fine.total);
   const results=joint.map(({target,initial})=>{
     const x=rows.get(target);
     if(!x.volume||x.volume!==initial)throw Error("Joint volume mismatch");
     change=Math.max(change,Math.abs(x.amount-x.prior)/x.volume,Math.abs(x.use-x.priorUse)/fine.total);
     return {count:x.local.length,local:x.local,delta:x.delta,concentration:x.amount/x.volume,selected:x.use/fine.total};
   });
   const background=other/fine.total;
   if(Math.abs(results.reduce((s,x)=>s+x.selected,background+fine.remaining)-1)>BALANCE_TOLERANCE)throw Error("Joint balance");
   return results.map(x=>({...x,change,background,remaining:fine.remaining,steps:fine.steps,residual:fine.residual,sparse:true,joint:true}));
 }
 const delta=fine.local.map((v,i)=>Math.abs(v-coarse.local[i]));
 const change=Math.max(...["remaining","concentration","selected"].map(k=>Math.abs(fine[k]-coarse[k])));
 return {...fine,change,delta,sparse:true};
}
if(typeof module!=="undefined")Object.assign(module.exports,{pieceModelGraph,pieceStep,pieceRefinement,piecePool,sparsePiecePool});

// Exact small ensembles or balanced samples across all anatomical labels.
function pieceEnsemble(graph,time,coupling,uptake,supply,steps=128,independent=null){
 const paired=independent?.mode==="paired",sampled=paired||independent?.mode==="all";
 const separate=!sampled&&independent!==null;
 if(sampled&&(!(uptake instanceof Float64Array)||!Number.isInteger(independent.seed)||
    independent.seed<0||independent.seed>4294967295))throw Error("Invalid sampling inputs");
 if(separate&&(!(uptake instanceof Float64Array)||!graph.codes.includes(independent)))throw Error("Invalid independent label");
 if(![64,128,256,512].includes(steps))throw Error("Invalid ensemble resolution");
 const stride=steps/16;
 const pair=a=>Array.isArray(a)&&a.length===2;
 if(!(pair(uptake)||(uptake instanceof Float64Array&&uptake.length===graph.labels&&uptake[0]===0))||
    !pair(supply)||![...uptake,...supply].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error("Invalid scenario inputs");
 const frames=()=>Array.from({length:17},()=>new Float64Array(graph.codes.length));
 const mean=frames(),spread=frames(),rows=[],weights=[.25,.5,.25];
 let total=0,residual=0,refinement=0;
 const budget={remaining:0,removed:0,supplied:0};
 // Shuffle each marginal independently using a reproducible 32-bit generator.
 let state=sampled?independent.seed:0;
 function uniform(){
   state=(state+0x6D2B79F5)>>>0;
   let z=Math.imul(state^(state>>>15),1|state);
   z^=z+Math.imul(z^(z>>>7),61|z);
   return ((z^(z>>>14))>>>0)/4294967296;
 }
 function balanced(){
   const values=Array.from({length:32},(_,i)=>i<8?0:i<24?1:2);
   for(let i=31;i>0;i--){
     const j=Math.floor(uniform()*(i+1));
     [values[i],values[j]]=[values[j],values[i]];
   }
   return values;
 }
 const draws=sampled?Array.from({length:graph.labels},balanced):null;
 let pairedLabels;
 if(paired){
   const strength=new Map();
   for(let e=0;e<graph.left.length;e++){
     const a=graph.codes[graph.left[e]],b=graph.codes[graph.right[e]];
     if(a!==graph.target&&b!==graph.target)continue;
     const other=a===graph.target?b:a;
     strength.set(other,(strength.get(other)||0)+graph.weights[e]);
   }
   pairedLabels=[graph.target,...Array.from(strength.keys()).sort((a,b)=>strength.get(b)-strength.get(a)||a-b).slice(0,7)];
   // Five binary row coordinates. For each slope in the field of eight
   // elements, use two independent parity masks. Multiplication by x
   // reduces modulo x^3 + x + 1. The reserve uses only the low bits.
   const parity=x=>((0x6996>>>((x^(x>>>4))&15))&1);
   for(const [column,id] of [0,...pairedLabels].entries()){
     const slope=column-1;
     const a=column?8|slope:1;
     const b=column?16|((slope<<1)^((slope&4)?11:0)):2;
     const levels=[0,1,1,2];
     for(let i=3;i>0;i--){
       const j=Math.floor(uniform()*(i+1));
       [levels[i],levels[j]]=[levels[j],levels[i]];
     }
     draws[id]=Array.from({length:32},(_,r)=>levels[parity(r&a)+2*parity(r&b)]);
   }
 }
 for(let index=0;index<(sampled?32:separate?27:9);index++){
   const group=separate?Math.floor(index/3):index;
   const i=sampled?1:Math.floor(group/3),j=sampled?draws[0][index]:group%3,k=index%3;
   const demand=.75+.25*i,availability=.5+.25*j,weight=sampled?1/32:weights[i]*weights[j]*(separate?weights[k]:1);
   const loss=uptake.map(x=>x*demand),reserve=[supply[0],supply[1]*availability];
   const factors=sampled?draws.map((series,id)=>id===0?0:.75+.25*series[index]):null;
   if(sampled)for(let id=1;id<loss.length;id++)loss[id]*=factors[id];
   const labelFactor=separate ? .75+.25*k : demand;
   if(separate)loss[independent]=uptake[independent]*labelFactor;
   const coarse=pieceStep(graph,time,coupling,steps/2,null,loss,reserve);
   const samples=[],inventory=[];
   const result=pieceStep(graph,time,coupling,steps,(c,step)=>{
     if(step%stride)return;
     samples.push(c.slice());
     if(step===steps/4||step===steps/2||step===steps){
       let amount=0;
       for(let p=0;p<c.length;p++)amount+=c[p]*graph.sizes[p];
       inventory.push(amount/graph.initial);
     }
     const m=mean[step/stride],v=spread[step/stride];
     for(let p=0;p<c.length;p++){
       const delta=c[p]-m[p];
       m[p]+=weight/(total+weight)*delta;
       v[p]+=weight*delta*(c[p]-m[p]);
     }
   },loss,reserve);
   total+=weight;
   const {remaining,removed,supplied}=result;
   rows.push({demand,availability,weight,remaining,removed,supplied,inventory,samples,...(sampled?{demand:null,factors,seed:independent.seed}:separate?{independent,labelFactor}:{})});
   residual=Math.max(residual,result.residual,coarse.residual);
   for(const key of Object.keys(budget)){
     budget[key]+=weight*result[key];
     refinement=Math.max(refinement,Math.abs(result[key]-coarse[key]));
   }
 }
 if(total!==1||Math.abs(budget.remaining+budget.removed-1-budget.supplied)>1e-9)throw Error("Ensemble drift");
 for(const values of spread)for(let i=0;i<values.length;i++)values[i]=Math.sqrt(Math.max(0,values[i]/total));
 return {mean,spread,rows,budget,residual,refinement,...(paired?{pairedLabels}:{})};
}
if(typeof module!=="undefined")module.exports.pieceEnsemble=pieceEnsemble;

// Only earlier binary observations enter the likelihood. The last reading
// is integrated out when scoring, never supplied as evidence.
// Preserve the final whole-specimen target when observing one atlas label.
function labelReadings(rows,graph,code){
 if(code===null)return rows;
 const {codes,sizes,initial}=graph;
 if(!codes.includes(code)||codes.length!==sizes.length||!(initial>0))throw Error("Invalid tracer label");
 const indices=[];
 for(let i=0;i<codes.length;i++)if(codes[i]===code)indices.push(i);
 return rows.map(row=>{
   const inventory=[4,8].map(j=>{
     const frame=row.samples[j];
     if(frame.length!==codes.length)throw Error("Frame and anatomy mismatch");
     let amount=0;
     for(const i of indices)amount+=frame[i]*sizes[i];
     return amount/initial;
   });
   inventory.push(row.inventory[2]);
   return {...row,inventory};
 });
}
// Hold the regional share fixed across scenarios separately at each early time.
function shareControl(whole,local){
 if(!whole.length||whole.length!==local.length)throw Error("Unpaired scenarios");
 const shares=[0,1].map(j=>{
   let total=0,part=0;
   for(const [i,r] of whole.entries()){
     const s=local[i],x=r.inventory[j],y=s.inventory[j];
     if(s.samples!==r.samples||s.weight!==r.weight||!Number.isFinite(x)||!Number.isFinite(y)||
        x<0||y<0||y>x*(1+1e-12))throw Error("Invalid regional pair");
     total+=r.weight*x;
     part+=r.weight*y;
   }
   return total===0?null:part/total;
 });
 const rows=whole.map(r=>({...r,inventory:[...shares.map((s,j)=>s===null?0:s*r.inventory[j]),r.inventory[2]]}));
 return {rows,shares};
}
if(typeof module!=="undefined")Object.assign(module.exports,{labelReadings,shareControl});
function tracerForecast(rows,readings,noisePrior=0){
 if(!Number.isFinite(noisePrior)||noisePrior<0||noisePrior>1)throw Error("Invalid sensor prior");
 if(!Array.isArray(readings)||readings.length!==2||![readings[0],readings[1]].every(x=>x===0||x===1||x===null))throw Error("Invalid readings");
 if(!rows.length||rows.some(r=>!(r.weight>0&&Number.isFinite(r.weight))||r.inventory.length!==3||
   ![...r.inventory,r.remaining].every(Number.isFinite))||Math.abs(rows.reduce((s,r)=>s+r.weight,0)-1)>1e-12)throw Error("Invalid scenarios");
 const centres=[0,1,2].map(j=>rows.reduce((s,r)=>s+r.weight*r.inventory[j],0));
 function sensor(scale){
   return rows.map(r=>r.inventory.map((v,j)=>.01+.98/(1+Math.exp((centres[j]-v)/scale))));
 }
 const base=sensor(.02),stress=sensor(.04);
 function predict(model,history){
   const joint=rows.map((r,i)=>history.reduce((p,x,j)=>x===null?p:p*(x?model[i][j]:1-model[i][j]),r.weight));
   const evidence=joint.reduce((a,b)=>a+b,0),weights=joint.map(x=>x/evidence);
   return {weights,evidence,probability:weights.reduce((s,w,i)=>s+w*model[i][2],0),
     remaining:weights.reduce((s,w,i)=>s+w*rows[i].remaining,0)};
 }
 // One unknown noise level persists across the whole reading history.
 function combine(p,q,history){
   const evidence=(1-noisePrior)*p.evidence+noisePrior*q.evidence;
   const noisy=noisePrior*q.evidence/evidence;
   const mix=(x,y)=>x*(1-noisy)+y*noisy;
   const low=Math.min(p.probability,q.probability),high=Math.max(p.probability,q.probability);
   const decision=!history.some(x=>x!==null)?"ABSTAIN":low>.55?"HIGH":high<.45?"LOW":"ABSTAIN";
   return {weights:p.weights.map((x,i)=>mix(x,q.weights[i])),evidence,noisy,low,high,decision,
     probability:mix(p.probability,q.probability),remaining:mix(p.remaining,q.remaining)};
 }
 function forecast(history){return combine(predict(base,history),predict(stress,history),history)}
 const matched=[],shifted=[],gaps=[],coverage=[],mistakes=[],baseGaps=[];
 for(let n=0;n<=2;n++){
   let score=0,other=0,gap=0,baseGap=0,issued=0,wrong=0;
   for(let h=0;h<2**n;h++){
     const history=Array.from({length:n},(_,j)=>(h>>j)&1);
     const p=predict(base,history),q=predict(stress,history);
     const f=combine(p,q,history),v=f.probability;
     const loss=u=>u*(1-v)**2+(1-u)*v**2;
     score+=p.evidence*loss(p.probability);
     other+=q.evidence*loss(q.probability);
     gap+=q.evidence*Math.abs(q.probability-v);
     baseGap+=p.evidence*Math.abs(p.probability-v);
     if(f.decision!=="ABSTAIN"){
       issued+=f.evidence;
       wrong+=f.evidence*(f.decision==="HIGH"?1-v:v);
     }
   }
   matched.push(score);shifted.push(other);gaps.push(gap);baseGaps.push(baseGap);
   coverage.push(issued);mistakes.push(issued?wrong/issued:null);
 }
 return {...forecast(readings),prior:forecast([]).probability,matched,shifted,gaps,baseGaps,coverage,mistakes};
}
function posteriorFrame(rows,weights,j,spread){
 const out=new Float64Array(rows[0].samples[j].length);
 for(let i=0;i<rows.length;i++){
   const frame=rows[i].samples[j];
   for(let p=0;p<out.length;p++)out[p]+=weights[i]*frame[p];
 }
 if(!spread)return out;
 const variance=new Float64Array(out.length);
 for(let i=0;i<rows.length;i++){
   const frame=rows[i].samples[j];
   for(let p=0;p<out.length;p++)variance[p]+=weights[i]*(frame[p]-out[p])**2;
 }
 return variance.map(x=>Math.sqrt(x));
}
// Compare disjoint pools of complete balanced batches, never individual rows.
function samplePools(rows){
 if(![64,128].includes(rows.length))throw Error("Expected two or four batches");
 const halves=[[],[]];
 rows.forEach((row,i)=>halves[Math.floor(i/32)%2].push({...row,weight:2/rows.length}));
 return halves;
}
function poolMapModel(rows,history,prior){
 return samplePools(rows).map(pool=>({pool,forecast:tracerForecast(pool,history,prior)}));
}
function poolMapFrame(model,graph,j){
 if(model.length!==2||!Number.isInteger(j)||j<0||j>16)throw Error("Invalid pool frame");
 const [a,b]=model.map(({pool,forecast})=>posteriorFrame(pool,forecast.weights,j,false));
 if(a.length!==graph.codes.length||b.length!==a.length||graph.sizes.length!==a.length)throw Error("Pool geometry mismatch");
 const values=new Float64Array(a.length),byLabel=new Map();
 let sum=0,volume=0,peak=0;
 for(let i=0;i<a.length;i++){
   const size=graph.sizes[i],code=graph.codes[i];
   if(!(size>0&&Number.isFinite(size)&&Number.isFinite(a[i])&&Number.isFinite(b[i])))throw Error("Invalid pool data");
   const gap=Math.abs(a[i]-b[i]);
   // Suppress tiny summation differences before automatic colour scaling.
   values[i]=gap<1e-13?0:gap;
   const contribution=size*values[i]**2;
   byLabel.set(code,(byLabel.get(code)||0)+contribution);
   sum+=contribution;volume+=size;peak=Math.max(peak,values[i]);
 }
 if(!volume)throw Error("Empty pool geometry");
 let dominant=null,largest=0;
 for(const [code,x] of byLabel)if(x>largest){dominant=code;largest=x}
 return {values,peak,rms:Math.sqrt(sum/volume),dominant,share:sum?largest/sum:null};
}
function fragmentAudit(graph,values,minimum){
 if(!Number.isSafeInteger(minimum)||minimum<1||!values.length||
    graph.sizes.length!==values.length||graph.codes.length!==values.length)throw Error("Invalid size audit");
 const groups=[0,1].map(()=>({pieces:0,cells:0,squares:0,peak:null,index:null,code:null}));
 for(let i=0;i<values.length;i++){
   const size=graph.sizes[i],v=values[i];
   if(!Number.isSafeInteger(size)||size<1||!Number.isFinite(v)||v<0)throw Error("Invalid piece data");
   const group=groups[Number(size>=minimum)];
   group.pieces++;group.cells+=size;group.squares+=size*v*v;
   if(group.peak===null||v>group.peak){
     group.peak=v;group.index=v>0?i:null;group.code=v>0?graph.codes[i]:null;
   }
 }
 const cells=groups[0].cells+groups[1].cells,total=groups[0].squares+groups[1].squares;
 for(const g of groups){
   g.volumeShare=g.cells/cells;
   g.gapShare=total?g.squares/total:null;
   g.rms=g.cells?Math.sqrt(g.squares/g.cells):null;
 }
 return groups;
}
if(typeof module!=="undefined")Object.assign(module.exports,{poolMapModel,poolMapFrame,fragmentAudit});
function sampleGap(rows,history=null,prior=0){
 const halves=samplePools(rows);
 const gap=(h,p)=>Math.abs(tracerForecast(halves[0],h,p).probability-tracerForecast(halves[1],h,p).probability);
 if(history!==null)return gap(history,prior);
 let worst=0;
 for(const a of [null,0,1])for(const b of [null,0,1])for(const p of [0,.5,1])
   worst=Math.max(worst,gap([a,b],p));
 return worst;
}
// Check every stored frame and piece, independent of camera and display sampling.
function spatialStop(rows,graph){
 const threshold=.01,localThreshold=.001;
 let forecastGap=0,peak=0,witness=null;
 if(!graph.codes.length)throw Error("Empty spatial check");
 for(const a of [null,0,1])for(const b of [null,0,1])for(const prior of [0,.5,1]){
   const history=[a,b],model=poolMapModel(rows,history,prior);
   const [left,right]=model;
   forecastGap=Math.max(forecastGap,Math.abs(left.forecast.probability-right.forecast.probability));
   if(a===null&&b===null&&prior!==0)continue;
   for(let j=0;j<=16;j++){
     const x=posteriorFrame(left.pool,left.forecast.weights,j,false);
     const y=posteriorFrame(right.pool,right.forecast.weights,j,false);
     if(x.length!==graph.codes.length||x.length!==y.length)throw Error("Spatial check geometry mismatch");
     for(let i=0;i<x.length;i++){
       const delta=Math.abs(x[i]-y[i]);
       if(!Number.isFinite(delta))throw Error("Invalid spatial check");
       if(delta>peak&&delta>=1e-13){
         peak=delta;
         witness={history,prior,frame:j,piece:i,code:graph.codes[i]};
       }
     }
   }
 }
 if(!Number.isFinite(forecastGap))throw Error("Invalid forecast gap");
 return {forecastGap,threshold,peak,localThreshold,witness,met:forecastGap<=threshold&&peak<=localThreshold};
}
function adaptiveEnsemble(graph,time,coupling,uptake,supply,steps,options){
 if(options?.mode!=="adaptive")return pieceEnsemble(graph,time,coupling,uptake,supply,steps,options);
 const seed=options.seed;
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error("Invalid adaptive seed");
 const rows=[],gaps=[],checks=[];
 let residual=0,refinement=0;
 for(let batch=0;batch<4;batch++){
   const run=pieceEnsemble(graph,time,coupling,uptake,supply,steps,{mode:"all",seed:(seed+Math.imul(batch,0x9e3779b9))>>>0});
   rows.push(...run.rows);
   residual=Math.max(residual,run.residual);
   refinement=Math.max(refinement,run.refinement);
   if(batch%2===1){
     const check=spatialStop(rows,graph);
     checks.push(check);
     gaps.push(check.forecastGap);
     if(check.met)break;
   }
 }
 const budget={remaining:0,removed:0,supplied:0};
 for(const row of rows){
   row.weight=1/rows.length;
   for(const key of Object.keys(budget))budget[key]+=row.weight*row[key];
 }
 const weights=rows.map(r=>r.weight);
 const frames=spread=>Array.from({length:17},(_,j)=>posteriorFrame(rows,weights,j,spread));
 return {rows,budget,residual,refinement,mean:frames(false),spread:frames(true),
   sampling:{gaps,checks,...checks[checks.length-1]}};
}
if(typeof module!=="undefined")Object.assign(module.exports,{sampleGap,spatialStop,adaptiveEnsemble});
// Conditional variance of the posterior mean equals expected squared-error reduction.
function tracerPlan(rows,history,prior,cost,access,budget){
 const credits=x=>Number.isSafeInteger(x)&&x>=0;
 const pair=(xs,test)=>Array.isArray(xs)&&xs.length===2&&test(xs[0])&&test(xs[1]);
 if(!credits(budget)||!pair(cost,credits)||!credits(cost[0]+cost[1])||
    !pair(access,x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error("Invalid planning assumptions");
 const current=tracerForecast(rows,history,prior),p=current.probability;
 function gain(h,slots){
   if(!slots.length){
     const next=tracerForecast(rows,h,prior);
     return next.evidence/current.evidence*(next.probability-p)**2;
   }
   const [i,...rest]=slots;
   let total=(1-access[i])*gain(h,rest);
   for(const bit of [0,1]){
     const observed=h.slice();
     observed[i]=bit;
     total+=access[i]*gain(observed,rest);
   }
   return total;
 }
 const choices=history[1]!==null?[]:history[0]!==null?[[1]]:[[0],[1],[0,1]];
 const plans=choices.map(slots=>{
   const price=slots.reduce((sum,i)=>sum+cost[i],0);
   const reduction=gain(history,slots);
   return {slots,price,reduction,affordable:price<=budget};
 });
 let best=null;
 for(const plan of plans){
   if(!plan.affordable||plan.reduction<=1e-15)continue;
   if(!best||plan.reduction>best.reduction+1e-15||
      (Math.abs(plan.reduction-best.reduction)<=1e-15&&plan.price<best.price))best=plan;
 }
 return {baseline:p*(1-p),plans,best};
}
if(typeof module!=="undefined")Object.assign(module.exports,{tracerForecast,posteriorFrame,tracerPlan});
