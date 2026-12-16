"use strict";
const assert=require("node:assert/strict");
const {stageNetwork,specimenGraph}=require("../src/stage_network");
const {boundaryRows}=require("../src/sequence_surface");
const {stageExchange,specimenPair}=require("../src/stage_exchange");
function specimen(values,step=[2,3,5]){
 const counts=Array(Math.max(...values)+1).fill(0),dims=[values.length,1,1];
 for(const id of values)counts[id]++;
 const rows=boundaryRows(dims,counts);
 for(const id of values)rows.push(id,1);
 return {counts,dims,step,surfaces:rows.result()};
}
function solve(g,t=1,k=.2){return stageNetwork(g.volumes,g.edges,g.source,t,k)}
const raw=specimen([1,1,3,5,5,0,7]),graph=specimenGraph(raw,1);
assert.deepEqual(graph.ids,[1,3,5,7]);
assert.deepEqual(graph.edges.map(e=>e.slice(0,2)),[[0,1],[1,2]]);
const state=solve(graph);
assert.ok(state.mass[2]>0);
assert.equal(state.mass[3],0);
assert.ok(state.residual<1e-12);
assert.deepEqual(solve(graph,0).mass,[1,0,0,0]);
const scaled=solve(specimenGraph({...raw,step:[20,30,50]},1));
for(let i=0;i<4;i++)assert.ok(Math.abs(scaled.mass[i]-state.mass[i])<1e-12);
const two=specimen([4,4,2,2,2]);
const result=solve(specimenGraph(two,4));
assert.ok(Math.abs(result.mass[0]-stageExchange(specimenPair(two,4,2),1,.2).transferred)<1e-12);
assert.throws(()=>specimenGraph(raw,0));
assert.throws(()=>specimenGraph(raw,4));
delete raw.surfaces[1].contacts[3];
assert.throws(()=>specimenGraph(raw,1));
const chain=n=>specimen(Array.from({length:n},(_,i)=>i+1));
const large=solve(specimenGraph(chain(128),64));
assert.ok(large.residual<1e-12&&large.mass[0]>0);
assert.throws(()=>specimenGraph(chain(129),1));
console.log("Indirect transfer, sealed background, scale, pair equivalence, missing links and 128-label limit passed");

const {regionEquilibrium}=require("../src/stage_network");
// A repeated label cannot carry mass across a background gap.
const bridge=specimen([1,2,0,2,3]);
const isolated=regionEquilibrium(bridge,1);
assert.equal(isolated.regions,2);
assert.equal(isolated.seeded,1);
assert.deepEqual(isolated.rows.map(r=>[r.pieces,r.reachable,r.mass]),[[1,1,.5],[2,1,.5],[1,0,0]]);
assert.ok(solve(specimenGraph(bridge,1)).mass[2]>0);
assert.deepEqual(regionEquilibrium(bridge,2).rows.map(r=>r.mass),[.25,.5,.25]);
assert.throws(()=>regionEquilibrium(bridge,0));
let seed=23;
for(let trial=0;trial<100;trial++){
 const dims=[7,6,5],counts=[0,0,0,0];
 const grid=Array.from({length:210},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)%11<6?0:1+(seed>>>16)%3);
 for(const code of grid)counts[code]++;
 const stream=boundaryRows(dims,counts);
 for(const code of grid)stream.push(code,1);
 const surfaces=stream.result();
 function flood(same){
   const seen=new Set(),groups=[];
   for(let p=0;p<grid.length;p++){
     if(!grid[p]||seen.has(p))continue;
     const group=[p];seen.add(p);
     for(const q of group){
       for(const [axis,stride] of [1,7,42].entries()){
         const coord=Math.floor(q/stride)%dims[axis];
         for(const dir of [-1,1]){
           const r=q+dir*stride;
           if(coord+dir<0||coord+dir>=dims[axis]||!grid[r]||seen.has(r)||(same&&grid[q]!==grid[r]))continue;
           seen.add(r);group.push(r);
         }
       }
     }
     groups.push(group);
   }
   return groups;
 }
 const pieces=flood(true),regions=flood(false);
 for(let id=1;id<=3;id++){
   const expected=pieces.filter(group=>grid[group[0]]===id).map(g=>[g[0],g.length]);
   assert.deepEqual(surfaces[id].pieces.map(([p,n])=>[p,n]).sort((a,b)=>a[0]-b[0]),expected);
   const answer=regionEquilibrium({surfaces,counts},id);
   assert.equal(answer.regions,regions.length);
   for(const row of answer.rows){
     let amount=0,reachable=0;
     for(const group of regions){
       const n=group.filter(p=>grid[p]===row.id).length,initial=group.filter(p=>grid[p]===id).length;
       if(initial)reachable+=n;
       amount+=initial*n/group.length;
     }
     assert.equal(row.reachable,reachable);
     assert.ok(Math.abs(row.mass-amount/counts[id])<1e-12);
   }
 }
}
console.log("Repeated-label bridge blocked and 100 independent flood-fill grids passed");

const {pieceModelGraph:pieceGraph,pieceStep,pieceRefinement}=require("../src/stage_network");
const split=pieceGraph(bridge,1);
const blocked=pieceStep(split,1,.5,128);
assert.equal(blocked.mass[3],0);
assert.equal(blocked.c[split.codes.lastIndexOf(2)],0);
const analytic=stageExchange({counts:[1,1],gridCells:5,area:15,boxVolume:150},1,.5);
assert.ok(Math.abs(blocked.mass[2]-analytic.transferred)<1e-12);
assert.equal(pieceStep(split,0,.5,32).mass[1],1);
assert.equal(pieceStep(split,.5,0,32).mass[1],1);
assert.throws(()=>pieceStep(split,1,1,-1));
const connected=specimen([1,1,2,3,3,4,4,4]);
const exact=solve(specimenGraph(connected,1),.8,.3);
const g=pieceGraph(connected,1);
const errors=[32,64,128].map(n=>{
 const result=pieceStep(g,.8,.3,n);
 return Math.max(...exact.mass.map((m,i)=>Math.abs(result.mass[i+1]-m)));
});
assert.ok(errors[2]<1e-5&&errors[0]>3.9*errors[1]&&errors[1]>3.9*errors[2]);
const fine=pieceRefinement(connected,1,.8,.3);
assert.ok(fine.changes[1]<fine.changes[0]&&fine.residual<1e-12);
connected.surfaces[1].interfaces=[];
assert.throws(()=>pieceGraph(connected,1),/Missing contact/);
console.log("Isolated regions, analytic pair, zero flux and refinement passed",errors);

const {flowCloud,projectFlow}=require("../src/specimen3512");
const {sampleIntermediate}=require("../src/intermediate_sample");
function decodeCells(cells,dims){
 const counts=Array(Math.max(...cells)+1).fill(0),encoded=[];
 for(const id of cells)counts[id]++;
 for(let i=0;i<cells.length;i+=101){
   const part=cells.slice(i,i+101);
   encoded.push(128+part.length,...part);
 }
 encoded.push(0,10);
 const grid={dims,counts,offset:0,size:encoded.length-1,step:[2,3,5]};
 return {...grid,...sampleIntermediate(Uint8Array.from(encoded).buffer,grid)};
}
const scene=decodeCells([1,2,0,2,3],[5,1,1]);
const trace=pieceRefinement(scene,1,1,.5,true),cloud=flowCloud(scene,trace.count);
assert.equal(trace.frames.length,17);
assert.equal(trace.coarse.length,17);
for(const [i,f] of trace.frames.entries()){
 assert.equal(f[cloud[11]],0);
 assert.equal(f[cloud[15]],0);
 assert.equal(f[cloud[7]]>0,i>0);
 assert.ok(Math.abs(f[cloud[3]]+f[cloud[7]]-1)<1e-12);
}
const ctx={canvas:{width:100,height:60},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(img){this.img=img.data}};
const read=(x,y)=>Array.from(ctx.img.slice(4*(y*100+x),4*(y*100+x+1)));
projectFlow(ctx,cloud,trace.frames[0],trace.coarse[0],false,0);
assert.deepEqual(read(5,30),[255,220,101,255]);
assert.deepEqual(read(95,30),[35,52,85,255]);
assert.deepEqual(read(50,30),[0,0,0,0]);
projectFlow(ctx,cloud,trace.frames[0],trace.coarse[0],false,90);
assert.deepEqual(read(50,30),[255,220,101,255]);
projectFlow(ctx,cloud,trace.frames[0],trace.coarse[0],true,90);
assert.deepEqual(read(50,30),[35,52,85,255]);
// Two runs initially separate join through the next row. Sampling is capped.
const cells=Array(22000).fill(1);
cells[30]=0;cells.fill(0,11000,11100);
const largeScene=decodeCells(cells,[100,110,2]);
assert.equal(largeScene.points[1].length,9000);
assert.ok(largeScene.surfaces[1].owners.every(id=>id===0));
scene.surfaces[2].owners[1]=17;
assert.throws(()=>flowCloud(scene,trace.count),/Unknown piece/);
console.log("Snapshot isolation, overlap maximum, difference scale, sample cap and late joins passed");
const stats={},sliceCloud=Float64Array.from([0,0,-10,0,0,0,0,1,0,0,10,2]);
const values=[1,.25,0],near=[1,.2499,0];
assert.equal(projectFlow(ctx,sliceCloud,values,near,false,0,50,stats),.25);
assert.equal(stats.visible,1);
assert.deepEqual(read(50,30),[18,201,186,255]);
projectFlow(ctx,sliceCloud,values,near,true,0,50,stats);
assert.ok(Math.abs(stats.high-.0001)<1e-12);
assert.deepEqual(read(50,30),[255,220,101,255]);
projectFlow(ctx,sliceCloud,values,near,true,0,20,stats);
assert.equal(stats.visible,0);
assert.deepEqual(read(50,30),[0,0,0,0]);
console.log("Section exclusion, empty depth range and difference legend passed");

const {rayFlow}=require("../src/specimen3512");
const layered=decodeCells([1,0,1],[1,1,3]);
assert.deepEqual([...layered.lattice.owners],[1,0,2]);
const rays={},layers=[1,0];
function traceRay(degrees,volume,slice=null){
 return rayFlow(ctx,layered,layers,layers,false,degrees,slice,rays,volume);
}
assert.equal(traceRay(0,false),0);
const front=read(50,30);
assert.equal(front[3],255);
assert.equal(traceRay(180,false),1);
assert.ok(read(50,30)[0]>front[0]);
assert.equal(traceRay(0,true),1);
const blend=read(50,30);
const expectedAlpha=255*(1-Math.exp(-4*10/Math.hypot(2,15)));
assert.ok(Math.abs(blend[3]-expectedAlpha)<1);
assert.equal(traceRay(180,true),1);
assert.ok(read(50,30)[0]>blend[0]);
assert.equal(traceRay(0,false,50),0);
assert.equal(rays.visible,0);
assert.equal(traceRay(0,false,10),1);
assert.equal(traceRay(0,false,90),0);
assert.equal(rayFlow(ctx,layered,[0,.75],[0,.5],true,0,null,rays,false),.25);
assert.equal(rays.high,.25);
assert.ok(largeScene.lattice.owners.every((owner,i)=>owner===largeScene.lattice.values[i]));
console.log("Piece ownership, late union, ray occlusion, opacity, clipping and sensitivity passed");

for(const rates of [[.8,.1],[0,1],[1,0],[.5,.5]]){
 const inert=pieceStep(split,1,0,128,null,rates);
 assert.ok(Math.abs(inert.remaining-Math.exp(-rates[0]))<1e-12);
 assert.ok(Math.abs(inert.removed+inert.remaining-1)<1e-12);
 const reactive=pieceStep(split,1,.2,128,null,rates);
 assert.equal(reactive.consumed[3],0);
 assert.equal(reactive.mass[3],0);
 assert.ok(reactive.residual<1e-12);
 assert.ok(reactive.removed>0);
 const start=pieceStep(split,0,.2,128,null,rates);
 assert.equal(start.removed,0);
 assert.equal(start.remaining,1);
}
const same=pieceRefinement(bridge,1,1,.5,true,[.5,.5]);
for(let j=0;j<17;j++)for(let i=0;i<split.codes.length;i++)
 assert.ok(Math.abs(same.frames[j][i]-trace.frames[j][i]*Math.exp(-.5*j/16))<1e-12);
for(const [i,f] of [.75,1.25].entries())assert.ok(Math.abs(same.sensitivity[i]+Math.exp(-.5*f)-1)<1e-12);
for(const invalid of [[NaN,0],[-.1,0],[0,Infinity],[1],null])assert.throws(()=>pieceStep(split,1,1,16,null,invalid));
console.log("Uptake isolation, no transfer, no time, equal-rate trajectory and scenario endpoints passed");

// One source with unit uptake and refill solves c(t)=(1+exp(-2t))/2
// until the reserve is exhausted. Afterwards only uptake continues.
const alone=pieceGraph(specimen([1]),1);
const exhaustion=.4,cap=exhaustion/2+Math.expm1(-2*exhaustion)/4;
const endpoint=.5*(1+Math.exp(-2*exhaustion))*Math.exp(exhaustion-1);
const depletionErrors=[32,64,128,256].map(n=>{
 const r=pieceStep(alone,1,0,n,null,[1,0],[1,cap]);
 assert.ok(Math.abs(r.supplied-cap)<1e-14&&r.unused<1e-14);
 assert.ok(Math.abs(r.remaining+r.removed-1-cap)<1e-12);
 return Math.abs(r.remaining-endpoint);
});
console.log("Depletion endpoint errors",depletionErrors);
assert.ok(depletionErrors.at(-1)<1e-5&&depletionErrors.at(-1)<depletionErrors[0]);
for(const supply of [[0,1],[1,0],[0,0]]){
 const result=pieceStep(split,1,.3,64,null,[.8,.4],supply);
 assert.equal(result.supplied,0);
 assert.deepEqual(result.c,pieceStep(split,1,.3,64,null,[.8,.4]).c);
}
const asym=pieceGraph(specimen([1,2,0,1]),1);
const filled=pieceStep(asym,1,1,128,null,[0,0],[1,.1]);
assert.ok(Math.abs(filled.supplied-.05)<1e-12);
assert.equal(filled.added[asym.codes.lastIndexOf(1)],0);
assert.equal(filled.c[asym.codes.lastIndexOf(1)],1);
assert.ok(Math.abs(filled.unused-.05)<1e-12);
assert.equal(pieceStep(asym,0,1,32,null,[1,1],[1,1]).supplied,0);
for(const invalid of [[-1,0],[0,NaN],[2,0],[1],null])assert.throws(()=>pieceStep(asym,1,1,32,null,[0,0],invalid));
console.log("Zero supply, disconnected reserves, capacity and invalid settings passed");

const {pieceEnsemble}=require("../src/stage_network");
const weighted=pieceEnsemble(alone,1,0,[.8,.2],[0,0]);
assert.equal(weighted.rows.length,9);
assert.deepEqual(weighted.rows.map(x=>16*x.weight),[1,2,1,2,4,2,1,2,1]);
for(let j=0;j<=16;j++){
 const values=[.6,.8,1].map(r=>Math.exp(-r*j/16));
 const expected=(values[0]+2*values[1]+values[2])/4;
 const variance=values.reduce((sum,v,i)=>sum+(i===1?2:1)*(v-expected)**2/4,0);
 assert.ok(Math.abs(weighted.mean[j][0]-expected)<1e-12);
 assert.ok(Math.abs(weighted.spread[j][0]-Math.sqrt(variance))<1e-12);
}
assert.ok(Math.abs(weighted.mean[16][0]-weighted.budget.remaining)<1e-12);
assert.ok(Math.abs(weighted.budget.removed+weighted.budget.remaining-1)<1e-12);
const fixed=pieceEnsemble(split,1,.2,[0,0],[0,0]);
assert.ok(fixed.spread.every(frame=>frame.every(v=>v===0)));
const limited=pieceEnsemble(asym,1,1,[0,0],[1,.1]);
assert.ok(Math.abs(limited.budget.supplied-.0375)<1e-12);
assert.deepEqual(limited,pieceEnsemble(asym,1,1,[0,0],[1,.1]));
assert.ok(limited.spread.every(frame=>frame[asym.codes.lastIndexOf(1)]===0));
for(const bad of [[-1,0],[1.1,0],[NaN,0],null,[]])assert.throws(()=>pieceEnsemble(split,1,1,[0,0],bad));
console.log("Weighted analytical decay, zero spread, reserve weighting, disconnected pieces and repeatability passed");

const {tracerForecast,posteriorFrame}=require("../src/stage_network");
const fixture=[0,1].map(i=>({weight:.5,inventory:[.48+.04*i,.48+.04*i,.48+.04*i],remaining:.48+.04*i,samples:[[i,1-i]]}));
const missing=tracerForecast(fixture,[null,null]);
assert.deepEqual(missing.weights,[.5,.5]);
const likelihood=.01+.98/(1+Math.exp(-1));
const early=tracerForecast(fixture,[1,null]),late=tracerForecast(fixture,[null,1]);
assert.ok(Math.abs(early.weights[1]-likelihood)<1e-14);
assert.deepEqual(early.weights,late.weights);
const both=tracerForecast(fixture,[1,1]);
const upper=likelihood**2/(likelihood**2+(1-likelihood)**2);
assert.ok(Math.abs(both.weights[1]-upper)<1e-14);
assert.ok(Math.abs(both.probability-(upper*likelihood+(1-upper)*(1-likelihood)))<1e-14);
assert.ok(both.matched[2]<both.matched[1]&&both.matched[1]<both.matched[0]);
assert.ok(both.gaps[2]>0&&both.shifted[2]>both.matched[2]);
const reversed=fixture.map((r,i)=>({...r,inventory:[...r.inventory.slice(0,2),fixture[1-i].remaining]}));
const changed=tracerForecast(reversed,[1,1]);
assert.deepEqual(both.weights,changed.weights);
assert.ok(changed.probability<.5);
assert.throws(()=>tracerForecast(fixture,[1,1,1]));
assert.throws(()=>tracerForecast(fixture,[0,undefined]));
assert.ok(Math.abs(posteriorFrame(fixture,both.weights,0,false)[0]-upper)<1e-14);
assert.ok(Math.abs(posteriorFrame(fixture,both.weights,0,true)[1]-Math.sqrt(upper*(1-upper)))<1e-14);
const flat=tracerForecast(fixed.rows,[0,1]);
assert.deepEqual(flat.weights,fixed.rows.map(r=>r.weight));
assert.deepEqual(flat.matched,[.25,.25,.25]);
const observed=tracerForecast(weighted.rows,[1,0]);
assert.ok(Math.abs(observed.remaining-posteriorFrame(weighted.rows,observed.weights,16,false)[0])<1e-12);
console.log("Sequential updates, withheld reading separation, noise mismatch, missing readings and map moments passed");

// Sum the loss over every scenario and binary observation triple directly.
for(const [scale,key] of [[.02,"matched"],[.04,"shifted"]]){
 const rows=weighted.rows;
 const means=[0,1,2].map(j=>rows.reduce((sum,r)=>sum+r.weight*r.inventory[j],0));
 const scores=[0,0,0];
 for(const r of rows)for(let mask=0;mask<8;mask++){
   const bits=[mask&1,(mask>>1)&1,(mask>>2)&1];
   let probability=r.weight;
   for(let j=0;j<3;j++){
     const high=.5+.49*Math.tanh((r.inventory[j]-means[j])/(2*scale));
     probability*=bits[j]?high:1-high;
   }
   for(let n=0;n<=2;n++){
     const history=[n>0?bits[0]:null,n>1?bits[1]:null];
     const pred=tracerForecast(rows,history).probability;
     scores[n]+=probability*(pred-bits[2])**2;
   }
 }
 assert.ok(scores.every((score,i)=>Math.abs(score-observed[key][i])<1e-13));
}
console.log("Direct enumeration of final outcomes reproduces all six forecast scores");

// Independent joint enumeration. Keep the sensor state fixed for all three
// observations, then marginalize scenarios and the unknown sensor together.
for(const prior of [0,.25,.5,1]){
 const rows=weighted.rows;
 const means=[0,1,2].map(j=>rows.reduce((s,r)=>s+r.weight*r.inventory[j],0));
 const cases=[];
 for(const noisy of [0,1])for(const [id,r] of rows.entries())for(let mask=0;mask<8;mask++){
   const bits=[mask&1,(mask>>1)&1,(mask>>2)&1];
   let joint=r.weight;
   for(let j=0;j<3;j++){
     const high=.5+.49*Math.tanh((r.inventory[j]-means[j])/(noisy ? .08 : .04));
     joint*=bits[j]?high:1-high;
   }
   cases.push({id,noisy,bits,joint,weight:joint*(noisy?prior:1-prior)});
 }
 for(const a of [null,0,1])for(const b of [null,0,1]){
   const r=tracerForecast(rows,[a,b],prior);
   const group=cases.filter(x=>(a===null||x.bits[0]===a)&&(b===null||x.bits[1]===b));
   const sum=f=>group.reduce((s,x)=>s+x.weight*f(x),0);
   const z=sum(()=>1);
   assert.ok(Math.abs(r.probability-sum(x=>x.bits[2])/z)<1e-12);
   const plan=require("../src/stage_network").tracerPlan(rows,[a,b],prior,[1,2],[.8,.9],2);
   assert.equal(plan.plans.length,b!==null?0:a!==null?1:3);
   for(const option of plan.plans){
     let loss=0;
     for(let mask=0;mask<4;mask++){
       const bins=new Map();
       for(const x of group){
         const k=option.slots.filter(i=>mask&(1<<i)).map(i=>x.bits[i]).join("");
         const bin=bins.get(k)||[0,0];
         bin[x.bits[2]]+=x.weight;
         bins.set(k,bin);
       }
       for(const [lo,hi] of bins.values())if(lo+hi>0)
         loss+=(mask&1?.8:.2)*(mask&2?.9:.1)*lo*hi/(lo+hi)/z;
     }
     assert.ok(Math.abs(plan.baseline-loss-option.reduction)<1e-12);
     assert.equal(option.affordable,option.price<=2);
   }

   assert.ok(Math.abs(r.noisy-sum(x=>x.noisy)/z)<1e-12);
   assert.ok(r.weights.every((w,i)=>Math.abs(w-sum(x=>Number(x.id===i))/z)<1e-12));
   if(a===null&&b===null)assert.equal(r.decision,"ABSTAIN");
 }
 for(let n=0;n<=2;n++){
   let issued=0,wrong=0;
   const scores=[0,0],r=tracerForecast(rows,[null,null],prior);
   for(const x of cases){
     const f=tracerForecast(rows,[n>0?x.bits[0]:null,n>1?x.bits[1]:null],prior);
     scores[x.noisy]+=x.joint*(f.probability-x.bits[2])**2;
     if(f.decision==="ABSTAIN")continue;
     issued+=x.weight;
     if(Number(f.decision==="HIGH")!==x.bits[2])wrong+=x.weight;
   }
   assert.ok(Math.abs(scores[0]-r.matched[n])<1e-12&&Math.abs(scores[1]-r.shifted[n])<1e-12);
   assert.ok(Math.abs(issued-r.coverage[n])<1e-12);
   if(issued)assert.ok(Math.abs(r.mistakes[n]-wrong/issued)<1e-12);
   else assert.equal(r.mistakes[n],null);
 }
}
assert.equal(tracerForecast(fixed.rows,[1,1],.5).decision,"ABSTAIN");
assert.equal(tracerForecast(fixture,[0,0],.5).decision,"LOW");
for(const p of [-.1,1.1,NaN,null])assert.throws(()=>tracerForecast(fixture,[1,0],p));
console.log("Joint sensor posterior, missingness, classification coverage and conditional errors passed");
const {labelReadings,tracerPlan}=require("../src/stage_network");
const areas=Array.from(new Set(asym.codes),code=>labelReadings(limited.rows,asym,code));
for(const [i,r] of limited.rows.entries()){
 for(const j of [0,1]){
   assert.ok(Math.abs(areas.reduce((s,rows)=>s+rows[i].inventory[j],0)-r.inventory[j])<1e-12);
 }
 for(const rows of areas)assert.equal(rows[i].inventory[2],r.inventory[2]);
}
assert.throws(()=>labelReadings(limited.rows,asym,999));
assert.equal(labelReadings(limited.rows,asym,null),limited.rows);
const syntheticGraph={codes:[1,2,1],sizes:[2,3,4],initial:6};
const syntheticRows=fixture.map((r,i)=>({...r,samples:Array.from({length:17},(_,j)=>[j/100,.25,i*.2])}));
const signal=labelReadings(syntheticRows,syntheticGraph,1);
assert.ok(Math.abs(signal[1].inventory[0]-.88/6)<1e-12);
assert.ok(Math.abs(signal[1].inventory[1]-.96/6)<1e-12);
const silent=labelReadings(syntheticRows,syntheticGraph,2);
const compare=rows=>tracerPlan(rows,[null,null],.5,[1,2],[1,1],3);
assert.equal(compare(silent).best,null);
assert.ok(compare(signal).best.reduction>0);
assert.equal(compare(signal).baseline,compare(silent).baseline);
assert.throws(()=>labelReadings(syntheticRows,{...syntheticGraph,codes:[1],sizes:[2]},1));
console.log("Label mass conservation, disconnected pieces, fixed target and silent sensor passed");
const {shareControl}=require("../src/stage_network");
const varying=fixture.map((r,i)=>({...r,weight:i?.75:.25,inventory:[.2+.4*i,.8-.4*i,r.inventory[2]]}));
const proportional=varying.map(r=>({...r,inventory:[r.inventory[0]/2,r.inventory[1]/4,r.inventory[2]]}));
const nullModel=shareControl(varying,proportional);
assert.deepEqual(nullModel.shares,[.5,.25]);
assert.deepEqual(nullModel.rows,proportional);
assert.deepEqual(compare(nullModel.rows),compare(proportional));
const varyingLocal=varying.map((r,i)=>({...r,inventory:[i?.3:0,i?0:.4,r.inventory[2]]}));
const matched=shareControl(varying,varyingLocal);
for(const j of [0,1]){
 const mean=rows=>rows.reduce((s,r)=>s+r.weight*r.inventory[j],0);
 assert.ok(Math.abs(mean(matched.rows)-mean(varyingLocal))<1e-14);
 assert.ok(Math.abs(matched.shares[j]-[.45,.2][j])<1e-14);
}
assert.ok(Math.abs(compare(matched.rows).best.reduction-compare(varyingLocal).best.reduction)>1e-6);
assert.deepEqual(matched.rows.map(r=>r.inventory[2]),varying.map(r=>r.inventory[2]));
assert.throws(()=>shareControl(varying,varyingLocal.slice().reverse()));
const empty=varying.map(r=>({...r,inventory:[0,0,r.inventory[2]]}));
assert.deepEqual(shareControl(empty,empty).shares,[null,null]);
assert.equal(compare(shareControl(empty,empty).rows).best,null);
assert.throws(()=>shareControl(empty,varying));
console.log("Fixed shares, weighted means, final target, zero totals and invalid pairs passed");
// Equal-volume pair with unequal removal. Exact exponential of a symmetric two-by-two matrix.
const pairStudy=pieceGraph(specimen([1,2]),1);
const exchangeRate=pairStudy.weights[0];
const refinementErrors=[];
for(const n of [64,128,256,512]){
 const model=pieceEnsemble(pairStudy,1,1,[.9,.1],[0,0],n);
 let worst=0;
 for(const row of model.rows){
   const offset=-.4*row.demand, radius=Math.hypot(offset,exchangeRate);
   assert.equal(row.samples.length,17);
   for(let j=0;j<=16;j++){
     const t=j/16,decay=Math.exp(-(exchangeRate+.5*row.demand)*t);
     const s=Math.sinh(radius*t)/radius;
     const x=decay*(Math.cosh(radius*t)+offset*s),y=decay*exchangeRate*s;
     worst=Math.max(worst,Math.abs(row.samples[j][0]-x),Math.abs(row.samples[j][1]-y));
     const k=[4,8,16].indexOf(j);
     if(k>=0)assert.ok(Math.abs(row.inventory[k]-x-y)<2e-4);
   }
 }
 refinementErrors.push(worst);
}
console.log("Maximum pair errors",refinementErrors);
for(let j=1;j<4;j++)assert.ok(refinementErrors[j]<.26*refinementErrors[j-1]);
assert.ok(refinementErrors[3]<1e-5);
assert.deepEqual(pieceEnsemble(asym,1,1,[0,0],[1,.1],128),limited);
for(const n of [0,63,129,1024,NaN,null])assert.throws(()=>pieceEnsemble(asym,1,1,[0,0],[0,0],n));
const labelFixture=specimen([2,1,3,0,1,2]);
const labelGraph=pieceGraph(labelFixture,1);
const ratesByLabel=Float64Array.of(0,.2,.4,.4);
assert.deepEqual(pieceEnsemble(labelGraph,1,1,ratesByLabel,[1,.1]),
                 pieceEnsemble(labelGraph,1,1,[.2,.4],[1,.1]));
const selective=Float64Array.of(0,0,0,.7);
const individual=pieceStep(labelGraph,1,1,128,null,selective);
assert.ok(individual.mass[2]>0&&individual.consumed[2]===0);
assert.ok(individual.consumed[3]>0&&individual.consumed[1]===0);
assert.ok(individual.residual<1e-12);
const independent=pieceEnsemble(labelGraph,1,1,selective,[0,0]);
for(const row of independent.rows){
 const replay=pieceStep(labelGraph,1,1,128,null,Float64Array.of(0,0,0,.7*row.demand));
 assert.equal(row.remaining,replay.remaining);
 assert.deepEqual(row.samples[16],replay.c);
}
for(const invalid of [[0,.1,.2],[1,0,0,0],[0,0,-.1,.1],[0,0,NaN,.2],[0,0,1.01,0]])
 assert.throws(()=>pieceEnsemble(labelGraph,1,1,Float64Array.from(invalid),[0,0]));
console.log("Label rates, legacy replay, selective consumption and nine scenario maps passed");
const independentRates=Float64Array.of(0,.3,.8,.1);
const branched=pieceEnsemble(labelGraph,1,1,independentRates,[1,.1],128,2);
assert.equal(branched.rows.length,27);
const triples=new Set();
for(const r of branched.rows){
 const {demand:d,availability:a,labelFactor:f}=r;
 triples.add([d,a,f].join("/"));
 assert.equal(r.independent,2);
 assert.equal(r.weight,(d===1?.5:.25)*(a===.75?.5:.25)*(f===1?.5:.25));
 const direct=pieceStep(labelGraph,1,1,128,null,Float64Array.of(0,.3*d,.8*f,.1*d),[1,.1*a]);
 assert.deepEqual(r.samples[16],direct.c);
 assert.equal(r.remaining,direct.remaining);
}
assert.equal(triples.size,27);
const covariance=branched.rows.reduce((s,r)=>s+r.weight*(r.demand-1)*(r.labelFactor-1),0);
assert.equal(covariance,0);
for(let j=0;j<17;j++)for(let i=0;i<labelGraph.codes.length;i++){
 const avg=branched.rows.reduce((s,r)=>s+r.weight*r.samples[j][i],0);
 const variance=branched.rows.reduce((s,r)=>s+r.weight*(r.samples[j][i]-avg)**2,0);
 assert.ok(Math.abs(avg-branched.mean[j][i])<1e-13);
 assert.ok(Math.abs(Math.sqrt(variance)-branched.spread[j][i])<1e-13);
}
const sharedResult=pieceEnsemble(labelGraph,1,1,independentRates,[1,.1]);
const forecastOf=rows=>tracerForecast(rows,[1,1],.5).probability;
console.log("Synthetic graph shared and independent forecasts",forecastOf(sharedResult.rows),forecastOf(branched.rows));
assert.ok(Math.abs(forecastOf(sharedResult.rows)-forecastOf(branched.rows))>1e-5);
const zeroBranch=pieceEnsemble(labelGraph,1,1,selective,[0,0],128,2);
assert.ok(Math.abs(forecastOf(zeroBranch.rows)-forecastOf(independent.rows))<1e-13);
for(const id of [0,4,NaN,"2"])assert.throws(()=>pieceEnsemble(labelGraph,1,1,independentRates,[0,0],128,id));
assert.throws(()=>pieceEnsemble(labelGraph,1,1,[.2,.5],[0,0],128,2));
console.log("Independent factor weights, 27 direct solves, 17 map moments and zero-rate invariance passed");
// Direct product of three label factors and the reserve axis.
const exhaustive=[];
for(const a of [0,1,2])for(const b of [0,1,2])for(const c of [0,1,2])for(const d of [0,1,2]){
 const weight=[a,b,c,d].reduce((w,i)=>w*(i===1?.5:.25),1);
 const rates=Float64Array.of(0,.3*(.75+a/4),.8*(.75+b/4),.1*(.75+c/4));
 const inventory=[];
 const result=pieceStep(labelGraph,1,1,128,(frame,j)=>{
   if([32,64,128].includes(j))inventory.push(frame.reduce((s,x,i)=>s+x*labelGraph.sizes[i],0)/labelGraph.initial);
 },rates,[1,.1*(.5+d/4)]);
 exhaustive.push({weight,inventory,remaining:result.remaining});
}
const exactPrediction=forecastOf(exhaustive);
const sampleRun=seed=>pieceEnsemble(labelGraph,1,1,independentRates,[1,.1],128,{mode:"all",seed});
assert.deepEqual(sampleRun(17),sampleRun(17));
assert.notDeepEqual(sampleRun(17).rows[0].factors,sampleRun(42).rows[0].factors);
const errorsBySeed=[];
for(const seed of [17,42,73,101]){
 const run=sampleRun(seed);
 assert.equal(run.rows.length,32);
 for(const id of [0,1,2,3]){
   const values=run.rows.map(r=>id?r.factors[id]:r.availability);
   assert.deepEqual([...new Set(values)].sort().map(x=>values.filter(y=>x===y).length),[8,16,8]);
 }
 for(const r of run.rows){
   const rates=independentRates.map((x,i)=>x*r.factors[i]);
   const replay=pieceStep(labelGraph,1,1,128,null,rates,[1,.1*r.availability]);
   assert.deepEqual(r.samples[16],replay.c);
   assert.equal(r.weight,1/32);
   assert.equal(r.demand,null);
 }
 errorsBySeed.push(forecastOf(run.rows)-exactPrediction);
}
console.log("Exact 81-state prediction and signed 32-sample errors",exactPrediction,errorsBySeed);
for(const seed of [-1,.1,NaN,2**32,undefined])assert.throws(()=>sampleRun(seed));
const {adaptiveEnsemble,sampleGap}=require("../src/stage_network");
function adaptiveRun(seed,rates=independentRates){
 return adaptiveEnsemble(labelGraph,1,1,rates,[1,.1],128,{mode:"adaptive",seed});
}
const earlyStop=adaptiveRun(17,new Float64Array(4));
assert.equal(earlyStop.rows.length,64);
assert.equal(earlyStop.sampling.met,true);
assert.ok(earlyStop.sampling.gaps.length===1&&earlyStop.sampling.gaps[0]<1e-13);
assert.throws(()=>sampleGap(sampleRun(17).rows));
assert.throws(()=>adaptiveRun(-1));
for(const seed of [17,42,73,101]){
 const run=adaptiveRun(seed),n=run.rows.length;
 const error=forecastOf(run.rows)-exactPrediction;
 console.log("Adaptive",seed,n,run.sampling.gaps,error);
 assert.equal(n,run.sampling.gaps[0]>.01?128:64);
 assert.equal(run.sampling.met,run.sampling.gaps.at(-1)<=.01);
 const seeds=[...new Set(run.rows.map(r=>r.seed))];
 assert.equal(seeds.length,n/32);
 const pools=[0,1].map(side=>run.rows.filter(r=>seeds.indexOf(r.seed)%2===side).map(r=>({...r,weight:2/n})));
 assert.ok(Math.abs(sampleGap(run.rows,[1,1],.5)-Math.abs(forecastOf(pools[0])-forecastOf(pools[1])))<1e-13);
 assert.equal(run.rows.reduce((s,r)=>s+r.weight,0),1);
 assert.ok(Math.abs(run.budget.remaining+run.budget.removed-1-run.budget.supplied)<1e-12);
 for(let j=0;j<17;j++)for(let i=0;i<labelGraph.codes.length;i++){
   const second=run.rows.reduce((s,r)=>s+r.samples[j][i]**2/n,0);
   assert.ok(Math.abs(second-run.mean[j][i]**2-run.spread[j][i]**2)<1e-12);
 }
}
assert.deepEqual(adaptiveRun(17),adaptiveRun(17));
for(const seed of [17,42,73,101]){
 const models=[sampleRun(seed),adaptiveRun(seed)];
 const diagnostics=models.map(({rows})=>{
   const errors=[];
   for(const a of [null,0,1])for(const b of [null,0,1])for(const p of [0,.5,1]){
     const predict=xs=>tracerForecast(xs,[a,b],p).probability;
     errors.push(Math.abs(predict(rows)-predict(exhaustive)));
   }
   return [errors.reduce((s,x)=>s+x,0)/errors.length,Math.max(...errors)];
 });
 console.log("Reference mean and maximum errors",seed,JSON.stringify(diagnostics));
}
// Test every joint frequency, including the reserve, at full column capacity.
const star=pieceGraph(specimen([1,2,1,3,1,4,1,5,1,6,1,7,1,8,1,9]),1);
const starRates=Float64Array.from({length:10},(_,i)=>i?.5:0);
const pairRun=seed=>pieceEnsemble(star,1,1,starRates,[1,.1],128,{mode:"paired",seed});
const starResult=pairRun(17);
assert.deepEqual(starResult.pairedLabels,[1,2,3,4,5,6,7,8]);
assert.deepEqual(starResult,pairRun(17));
for(const seed of [17,42,73,101]){
 const run=pairRun(seed);
 const columns=[0,...run.pairedLabels].map(id=>run.rows.map(r=>id?4*r.factors[id]-3:4*r.availability-2));
 for(let i=0;i<columns.length;i++)for(let j=0;j<i;j++){
   const counts=Array(9).fill(0);
   columns[i].forEach((v,k)=>counts[3*v+columns[j][k]]++);
   assert.deepEqual(counts,[2,4,2,4,8,4,2,4,2]);
 }
 assert.equal(run.rows.filter(r=>r.factors[9]===1).length,16);
}
const predictions=rows=>{
 const values=[];
 for(const a of [null,0,1])for(const b of [null,0,1])for(const p of [0,.5,1])
   values.push(tracerForecast(rows,[a,b],p).probability);
 return values;
};
const truth=predictions(exhaustive);
const benchmark=[[],[]];
let worse=0,worseSeeds=0;
for(let seed=0;seed<32;seed++){
 const runs=[sampleRun(seed),pieceEnsemble(labelGraph,1,1,independentRates,[1,.1],128,{mode:"paired",seed})];
 const bytes=run=>run.rows.reduce((s,r)=>s+r.samples.reduce((z,f)=>z+f.byteLength,0),0);
 assert.equal(bytes(runs[0]),bytes(runs[1]));
 const errors=runs.map(run=>predictions(run.rows).map((p,i)=>Math.abs(p-truth[i])));
 errors.forEach((xs,i)=>benchmark[i].push(...xs));
 worse+=errors[1].filter((x,i)=>x>errors[0][i]).length;
 if(errors[1].reduce((x,y)=>x+y)>errors[0].reduce((x,y)=>x+y))worseSeeds++;
}
console.log("Equal-size reference mean and maximum",benchmark.map(xs=>[xs.reduce((a,b)=>a+b)/xs.length,Math.max(...xs)]),"worse forecasts and seeds",worse,worseSeeds);
const {poolMapModel,poolMapFrame}=require("../src/stage_network");
// Both pools have identical total readings but opposite spatial distributions.
const spatialRows=Array.from({length:64},(_,i)=>({
 weight:1/64,inventory:[.5,.5,.5],remaining:.5,
 samples:Array.from({length:17},(_,j)=>j===0?[1,0,1]:i<32?[.5,0,.5]:[0,.25,.25])
}));
const spatialGraph={codes:[1,2,1],sizes:[1,3,1]};
const spatialModel=poolMapModel(spatialRows,[1,0],.5);
assert.equal(sampleGap(spatialRows,[1,0],.5),0);
const spatial=poolMapFrame(spatialModel,spatialGraph,16);
assert.deepEqual(Array.from(spatial.values),[.5,.25,.25]);
assert.equal(spatial.peak,.5);
assert.ok(Math.abs(spatial.rms-Math.sqrt(.5/5))<1e-14);
assert.equal(spatial.dominant,1);
assert.equal(spatial.share,.625);
assert.equal(poolMapFrame(spatialModel,spatialGraph,0).share,null);
assert.throws(()=>poolMapFrame(spatialModel,spatialGraph,17));
assert.throws(()=>poolMapFrame(spatialModel,labelGraph,16));
for(const model of [adaptiveRun(17),earlyStop]){
 const rows=labelReadings(model.rows,labelGraph,2);
 const pools=poolMapModel(rows,[1,null],.5);
 const gap=poolMapFrame(pools,labelGraph,8);
 const expected=pools.map(({pool})=>{
   const mean=pool.reduce((s,r)=>s+r.inventory[0]/pool.length,0);
   const weights=pool.map(r=>.5+.245*(Math.tanh((r.inventory[0]-mean)/.04)+Math.tanh((r.inventory[0]-mean)/.08)));
   const sum=weights.reduce((a,b)=>a+b,0);
   return labelGraph.codes.map((_,i)=>pool.reduce((s,r,k)=>s+weights[k]*r.samples[8][i]/sum,0));
 });
 gap.values.forEach((x,i)=>assert.ok(Math.abs(x-Math.abs(expected[0][i]-expected[1][i]))<2e-13));
}
console.log("Spatial pool disagreement, disconnected volume contributions and regional posterior replay passed");
const {spatialStop}=require("../src/stage_network");
const hiddenLocal=spatialStop(spatialRows,spatialGraph);
assert.equal(hiddenLocal.forecastGap,0);
assert.equal(hiddenLocal.peak,.5);
assert.equal(hiddenLocal.met,false);
assert.equal(hiddenLocal.witness.frame,1);
const transient=spatialRows.map((r,i)=>({...r,samples:r.samples.map((_,j)=>j===7&&i<32?[.998,0,1]:[1,0,1])}));
assert.equal(spatialStop(transient,spatialGraph).witness.frame,7);
assert.throws(()=>spatialStop(transient,{codes:[]}));
for(const run of [adaptiveRun(17),earlyStop]){
 const check=run.sampling;
 assert.equal(check.forecastGap,sampleGap(run.rows));
 assert.equal(check.met,check.forecastGap<=.01&&check.peak<=.001);
 if(check.witness){
   const {history,prior,frame,piece}=check.witness;
   const map=poolMapFrame(poolMapModel(run.rows,history,prior),labelGraph,frame);
   assert.equal(check.peak,map.values[piece]);
   assert.equal(check.peak,map.peak);
 }
}
console.log("Whole-forecast agreement, transient local trigger and spatial replay passed");
const spatialOnlyRun=adaptiveRun(15,independentRates.map(rate=>rate*.3));
assert.equal(spatialOnlyRun.rows.length,128);
for(const c of spatialOnlyRun.sampling.checks){
 assert.ok(c.forecastGap<=c.threshold&&c.peak>c.localThreshold&&!c.met);
 assert.equal(c.witness.frame,6);
}
console.log("Spatial-only doubling and unresolved cap",JSON.stringify(spatialOnlyRun.sampling.checks));
const {pieceAnchor}=require("../src/specimen3512");
const anchorScene=decodeCells([1,2,0,2,3],[5,1,1]);
const anchorCloud=flowCloud(anchorScene,4);
const positions=[];
const markerCtx={...ctx,save(){},restore(){},beginPath(){},arc(x,y){positions.push([x,y])},stroke(){}};
const focus=pieceAnchor(anchorScene,2,2);
assert.deepEqual(focus.xyz,[3,0,0]);
assert.deepEqual(focus.point,[2,0,0]);
assert.throws(()=>pieceAnchor(anchorScene,2,3));
assert.throws(()=>pieceAnchor(anchorScene,4,1));
const markerStats={};
const markerValues=[1,.9,.25,.75];
function markedProjection(angle,slice=null,points=anchorCloud){
 projectFlow(markerCtx,points,markerValues,null,false,angle,slice,markerStats,focus);
}
markedProjection(0);
assert.deepEqual(positions.at(-1),[73,30]);
assert.equal(markerStats.hits,1);
assert.equal(markerCtx.img[(30*100+5)*4+3],48);
markedProjection(90);
assert.deepEqual(positions.at(-1),[50,30]);
assert.deepEqual(Array.from(markerCtx.img.slice((30*100+50)*4,(30*100+51)*4)),[18,201,186,255]);
markedProjection(90,100);
assert.equal(markerStats.anchorVisible,false);
assert.equal(markerStats.hits,0);
const omitted=anchorCloud.filter((_,i)=>anchorCloud[i-i%4+3]!==focus.index);
markedProjection(0,null,omitted);
assert.equal(markerStats.anchorVisible,true);
assert.equal(markerStats.hits,0);
const xyzScene=decodeCells([0,0,0,0,0,0,0,1],[2,2,2]);
assert.deepEqual(pieceAnchor(xyzScene,0,1).point,[1,1.5,2.5]);
console.log("Piece anchor indexing, anisotropic spacing, occlusion, rotation, slice and omitted samples passed");
const {fragmentAudit}=require("../src/stage_network");
const splitSizes=fragmentAudit(spatialGraph,spatial.values,2);
assert.deepEqual(splitSizes.map(g=>[g.pieces,g.cells,g.volumeShare,g.gapShare,g.peak,g.code]),[
 [2,2,.4,.625,.5,1],[1,3,.6,.375,.25,2]
]);
assert.ok(Math.abs(splitSizes.reduce((s,g)=>s+g.volumeShare*g.rms**2,0)-spatial.rms**2)<1e-14);
assert.deepEqual(fragmentAudit(spatialGraph,spatial.values,3),splitSizes);
const noLarge=fragmentAudit(spatialGraph,spatial.values,4);
assert.equal(noLarge[1].peak,null);
assert.equal(noLarge[1].rms,null);
assert.equal(noLarge[0].gapShare,1);
assert.equal(fragmentAudit(spatialGraph,spatial.values,1)[0].pieces,0);
for(const g of fragmentAudit(spatialGraph,[0,0,0],2)){
 assert.equal(g.gapShare,null);
 assert.equal(g.code,null);
 assert.equal(g.peak,0);
}
for(const bad of [0,NaN,1.1,-1])assert.throws(()=>fragmentAudit(spatialGraph,spatial.values,bad));
assert.throws(()=>fragmentAudit(spatialGraph,[NaN,0,0],2));
assert.throws(()=>fragmentAudit(spatialGraph,[1,0],2));
console.log("Piece size partition, weighted reconstruction, empty groups and zero gaps passed");
const {tissueSeries}=require("../src/specimen3512");
const metadata={case:"CS13-836",names:{1:"A",2:"B"},counts:[1,2,3,2],dims:[2,2,2],box:[-1,1,2,5,0,5]};
const [tissueA]=tissueSeries([metadata],"A");
assert.equal(tissueA.volume,60);
assert.equal(tissueA.share,2/7);
assert.equal(tissueSeries([metadata],"Missing")[0].id,null);
assert.equal(tissueSeries([{...metadata,names:{1:"A",2:"A"}}],"A")[0].reason,"Ambiguous");
assert.throws(()=>tissueSeries([{...metadata,counts:[1,2,3]}],"A"));
assert.throws(()=>tissueSeries([{...metadata,box:[1,1,2,5,0,5]}],"A"));
console.log("Tissue series volume, nonzero denominator, missing and ambiguous names passed");
const {tissueCorrespondence}=require("../src/specimen3512");
const sourceLandmarks=Object.fromEntries([[0,0,0],[2,0,0],[0,3,0],[0,0,4],[1,2,3],[2,3,1],[1,1,1]].map((centre,i)=>[String(i),{centre}]));
const alignedLandmarks=Object.fromEntries(Object.entries(sourceLandmarks).map(([k,{centre:[x,y,z]}])=>[k,{centre:[-3*y+8,3*x-2,3*z+6]}]));
const consistent=tissueCorrespondence(sourceLandmarks,alignedLandmarks,"6");
assert.equal(consistent.status,"Consistent");
assert.equal(consistent.hits,6);
assert.ok(consistent.gap<1e-10);
const shifted={...alignedLandmarks,6:{centre:[8,-2,6]}};
assert.equal(tissueCorrespondence(sourceLandmarks,shifted,"6").status,"Not mutual");
const tied={...alignedLandmarks,extra:alignedLandmarks[6]};
assert.equal(tissueCorrespondence(sourceLandmarks,tied,"6").status,"Not mutual");
assert.equal(tissueCorrespondence(tied,sourceLandmarks,"6").status,"Not mutual");
assert.equal(tissueCorrespondence(sourceLandmarks,alignedLandmarks,"X").reason,"Missing candidate");
const flatLandmarks=Object.fromEntries(Object.keys(sourceLandmarks).map(k=>[k,{centre:[+k,0,0]}]));
assert.equal(tissueCorrespondence(flatLandmarks,alignedLandmarks,"6").reason,"Unresolved fit");
console.log("Held-out correspondence, scaled rotation, ties, missing and degenerate landmarks passed");
const perturbedLandmarks={...alignedLandmarks,0:{centre:[21,-2,6]}};
const unstable=tissueCorrespondence(sourceLandmarks,perturbedLandmarks,"6");
assert.equal(unstable.status,"Sensitive");
assert.equal(unstable.hits,5);
assert.equal(unstable.mutual,true);
const alteredTarget={...alignedLandmarks,6:{centre:[5,1,12]}};
const referenceRadius=Math.sqrt(Object.values(sourceLandmarks).slice(0,6).reduce((sum,item,_,list)=>sum+item.centre.reduce((s,v,k)=>s+(v-list.reduce((m,l)=>m+l.centre[k]/6,0))**2,0),0)/6);
assert.ok(Math.abs(tissueCorrespondence(sourceLandmarks,alteredTarget,"6").gap-1/referenceRadius)<1e-10);
console.log("Omission sensitivity and target-independent scaling passed");
const {tissueProfile}=require("../src/specimen3512");
const profileGrid={counts:[0,8,2],names:{1:"A",2:"B"}};
const profileSurface={axes:[8,8,8],contacts:{2:[4,0,0]}};
const profileA=tissueProfile(profileGrid,profileSurface,1,[1,2,3]);
assert.ok(Math.abs(profileA.contacts.B-24/88)<1e-14);
assert.ok(Math.abs(profileA.shape-Math.log(88/48**(2/3)))<1e-14);
assert.ok(Math.abs(tissueProfile(profileGrid,profileSurface,1,[5,10,15]).shape-profileA.shape)<1e-14);
assert.equal(tissueProfile(profileGrid,{axes:[0,0,0],contacts:{}},1,[1,2,3]),null);
const annotate=labels=>Object.fromEntries(Object.entries(labels).map(([name,x])=>[name,{...x,profile:{shape:2,contacts:{}}}]));
const profileSrc=annotate(sourceLandmarks),profileDst=annotate(tied);
assert.equal(tissueCorrespondence(profileSrc,profileDst,"6").combinedStatus,"Not mutual");
profileDst.extra.profile.shape=3;
const shapeMatch=tissueCorrespondence(profileSrc,profileDst,"6");
assert.equal(shapeMatch.status,"Not mutual");
assert.equal(shapeMatch.combinedStatus,"Consistent");
profileDst.extra.profile.shape=2;
profileDst.extra.profile.contacts={"6":.5};
assert.equal(tissueCorrespondence(profileSrc,profileDst,"6").combinedStatus,"Not mutual");
profileDst.extra.profile.contacts={"0":.5};
const omitContact=tissueCorrespondence(profileSrc,profileDst,"6");
assert.equal(omitContact.combinedStatus,"Sensitive");
assert.equal(omitContact.supported,5);
profileDst.extra.profile.contacts={"0":.5,"1":.1};
assert.equal(tissueCorrespondence(profileSrc,profileDst,"6").combinedStatus,"Consistent");
profileDst.extra.profile=null;
assert.equal(tissueCorrespondence(profileSrc,profileDst,"6").combinedStatus,"Unknown");
console.log("Anisotropic contacts, scale invariance, shape ties, target exclusion and contact omission passed");
const selfA=annotate(sourceLandmarks),selfB=annotate(sourceLandmarks);
for(const side of [selfA,selfB]){
 side[6].centre=[.05,.05,.05];
 side[6].profile.contacts={0:.5};
}
selfB[6].profile.shape=2.1;
const selfCheck=tissueCorrespondence(selfA,selfB,"6");
assert.equal(selfCheck.status,"Consistent");
assert.equal(selfCheck.variants.shape,"Not mutual");
assert.equal(selfCheck.variants.contact,"Consistent");
assert.equal(selfCheck.combinedStatus,"Sensitive");
assert.equal(selfCheck.variants.matched,"Not mutual");
assert.deepEqual(tissueCorrespondence(selfB,selfA,"6").variants,selfCheck.variants);
assert.equal(shapeMatch.variants.shape,"Consistent");
assert.equal(shapeMatch.variants.contact,"Not mutual");
assert.equal(omitContact.variants.contact,"Sensitive");
assert.equal(consistent.variants.matched,"Unknown");
console.log("Rival contact bias, direction reversal and feature separation passed");
const {tissueAxes}=require("../src/specimen3512");
const rectangle=decodeCells(Array(24).fill(1),[2,3,4]);
const rectangleAxes=tissueAxes(rectangle.moments[1],24,[2,3,5]);
const normRect=Math.hypot(4,9,20);
assert.ok(rectangleAxes.every((x,i)=>Math.abs(x-[20,9,4][i]/normRect)<1e-13));
const runRect=sampleIntermediate(Uint8Array.of(24,1,0,10).buffer,{dims:[2,3,4],offset:0,size:3,counts:[0,24]});
assert.ok(runRect.moments[1].every((x,i)=>Math.abs(x-rectangle.moments[1][i])<1e-12));
const oneCell=tissueAxes([0,0,0,0,0,0],1,[1,1,1]);
assert.ok(oneCell.every(x=>Math.abs(x-1/Math.sqrt(3))<1e-14));
assert.equal(tissueAxes([0,0,0,0,0,0],0,[1,1,1]),null);
assert.equal(tissueAxes([0,0,0,1,0,0],1,[1,1,1]),null);
assert.equal(tissueAxes(null,1,[1,1,1]),null);
assert.equal(consistent.variants.axes,"Unknown");
console.log("Full cuboid moments, cross-plane runs, anisotropy and invalid axes passed");
const rotationBasis=[[.36,.48,-.8],[-.8,.6,0],[.48,.64,.6]];
const component=(i,j)=>[1,4,9].reduce((s,x,k)=>s+x*rotationBasis[i][k]*rotationBasis[j][k],0);
const rotatedMoments=[[0,0],[1,1],[2,2],[0,1],[0,2],[1,2]].map(([i,j])=>component(i,j));
const rotatedAxes=tissueAxes(rotatedMoments,1,[1,1,1]);
const baseAxes=tissueAxes([1,4,9,0,0,0],1,[1,1,1]);
assert.ok(rotatedAxes.every((x,i)=>Math.abs(x-baseAxes[i])<1e-13));
console.log("Oblique covariance rotation preserves principal spreads");
const {tissueCoordinates}=require("../src/specimen3512");
const pairGeometry=require("../src/stage_geometry");
const fitNames=Object.keys(sourceLandmarks).filter(x=>x!=="6");
const coordA=tissueCoordinates(sourceLandmarks,fitNames);
const coordB=tissueCoordinates(alignedLandmarks,fitNames);
const coordMoved=tissueCoordinates(alteredTarget,fitNames);
const sharedFit=pairGeometry.stageFit(coordA.normalized,coordB.normalized,fitNames,"rotation");
for(const [x,y,z] of [[0,0,0],[.5,-1,3],[2,5,6],[1,1,1]]){
 const transformed=pairGeometry.transformStage(sharedFit,coordA.point([x,y,z]));
 const expected=coordB.point([-3*y+8,3*x-2,3*z+6]);
 assert.ok(Math.hypot(...expected.map((v,i)=>v-transformed[i]))<1e-10);
 assert.deepEqual(coordB.point([x,y,z]),coordMoved.point([x,y,z]));
}
assert.throws(()=>tissueCoordinates(sourceLandmarks,[]));
console.log("Withheld tissue surface coordinates and aligned off-centre points passed");
const {pairedSurfaceDistances}=require("../src/specimen3512");
const cloudA=Array.from({length:143},(_,i)=>[Math.sin(i*.3),i%7,Math.cos(i*.07)]);
const cloudB=Array.from({length:93},(_,i)=>[Math.cos(i*.7),i%5,Math.sin(i*.09)]);
cloudB.push(cloudB[0],cloudA[0]);
const originalPoints=JSON.stringify([cloudA,cloudB]);
const measuredSurface=pairedSurfaceDistances(cloudA,cloudB);
assert.equal(JSON.stringify([cloudA,cloudB]),originalPoints);
for(const [source,dest,summary] of [[cloudA,cloudB,measuredSurface.sides[0]],[cloudB,cloudA,measuredSurface.sides[1]]]){
 const brute=source.map(p=>Math.min(...dest.map(q=>Math.hypot(...p.map((v,k)=>v-q[k])))));
 assert.ok(summary.values.every((v,i)=>Math.abs(v-brute[i])<1e-13));
 assert.ok(Math.abs(summary.p95-brute.sort((x,y)=>x-y)[Math.ceil(.95*brute.length)-1])<1e-13);
}
assert.equal(measuredSurface.mean,pairedSurfaceDistances(cloudB,cloudA).mean);
assert.equal(pairedSurfaceDistances([[1,2,3]],[[1,2,9]]).mean,6);
assert.equal(pairedSurfaceDistances(cloudA,cloudA).limit,0);
assert.throws(()=>pairedSurfaceDistances([],cloudA));
assert.throws(()=>pairedSurfaceDistances([[NaN,0,1]],cloudB));
console.log("All directional distances matched brute force, including overlap in projection, duplicates and unequal sizes");
const {surfaceSamplingAudit}=require("../src/specimen3512");
const summaryFor=(a,b)=>({sides:[{values:a},{values:b}]});
const testFull=summaryFor([1,5,3],[2,6]);
const testHalf=summaryFor([2,4],[3]);
const faceCodes=[[0,8,16],[1,9]];
const spacing=[[2,3,5],[1,1,1]];
const auditSample=surfaceSamplingAudit(testFull,testHalf,faceCodes,spacing);
assert.deepEqual(auditSample.equal,[3.5,2,3]);
assert.ok(Math.abs(auditSample.area[0]-((15+50+18)/31+4)/2)<1e-14);
assert.ok(Math.abs(auditSample.area[1]-((15+18)/21+2)/2)<1e-14);
assert.ok(Math.abs(auditSample.area[2]-((30+24)/21+3)/2)<1e-14);
assert.deepEqual(surfaceSamplingAudit(testFull,testHalf,faceCodes,[[2,2,2],[3,3,3]]).area,auditSample.equal);
assert.deepEqual(surfaceSamplingAudit(testFull,testHalf,faceCodes,[[4,6,10],[1,1,1]]),auditSample);
assert.throws(()=>surfaceSamplingAudit(testFull,summaryFor([0,4],[3]),faceCodes,spacing));
assert.throws(()=>surfaceSamplingAudit(testFull,testHalf,faceCodes,[[0,1,1],[1,1,1]]));
const thinner=pairedSurfaceDistances(...[cloudA,cloudB].map(ps=>ps.filter((_,i)=>i%2===0)));
const nested=surfaceSamplingAudit(measuredSurface,thinner,[cloudA,cloudB].map(ps=>ps.map((_,i)=>i*6+i%6)),spacing);
assert.equal(nested.equal[0],measuredSurface.mean);
assert.equal(nested.equal[2],thinner.mean);
assert.ok(nested.area[2]>=nested.area[1]);
console.log("Face areas, isotropic equivalence, odd lengths, nested search and invalid inputs passed");

{
 const {gridFaceDistances}=require("../src/specimen3512");
 const {facePosition}=require("../src/sequence_surface");
 const strip={dims:[3,2,2],step:[2,3,5],runs:[5*4096+2],count:3,queries:[[1,0,2.5],[6,2.5,4.5]]};
 assert.deepEqual(gridFaceDistances(strip),[0,Math.sqrt(6)]);
 for(const bad of [{count:2},{runs:[5*4096+3]},{runs:[2]},{queries:[[NaN,0,0]]},{step:[0,1,1]}])
   assert.throws(()=>gridFaceDistances({...strip,...bad}));
 const faces=Array.from({length:90},(_,i)=>(i*31)%360);
 const queries=Array.from({length:151},(_,i)=>[i%19-4,(i*7)%21-4,(i*13)%23-4]);
 const model={dims:[5,4,3],step:strip.step,faces,count:faces.length,queries};
 const exact=queries.map(q=>Math.min(...faces.map(f=>{
   const center=facePosition(f,model);
   return Math.hypot(...center.map((x,j)=>Math.max(0,Math.abs(q[j]-x)-(Math.floor(f%6/2)===j?0:model.step[j]/2))));
 })));
 for(const runs of [null,faces.map(f=>f*4096)]){
   const actual=gridFaceDistances({...model,runs});
   assert.equal(actual.length,exact.length);
   exact.forEach((x,i)=>assert.ok(Math.abs(x-actual[i])<1e-12));
 }
 console.log("Boundary search agrees with exhaustive face distances for 151 queries in both encodings");
}

{
 const {gridFaceDistances}=require("../src/specimen3512");
 // The target is a horizontal rectangle at z=0.5. Rotate source x into z.
 const target={dims:[1,1,1],step:[100,100,1],faces:[5],count:1,queries:[[0,0,2.5]]};
 const source={dims:[3,1,1],step:[2,3,5],offset:[0,0,1.5],columns:[[0,0,2],[0,3,0],[-5,0,0]],count:4};
 // Three z normals (area 6) at distances 1,3,5 and one x normal (area 15) at distance 2.
 for(const encoding of [{runs:[5*4096+2,4096]},{faces:[5,11,17,1]}]){
   const result=gridFaceDistances({...target,source:{...source,...encoding}});
   assert.deepEqual(result,{values:[2],total:4,equal:11/4,area:84/33});
   assert.throws(()=>gridFaceDistances({...target,source:{...source,...encoding,count:3}}));
 }
 console.log("Complete query means match explicit unequal areas, rotation and translation");
}

{
 const {fittedSurfaceMean}=require("../src/specimen3512");
 const markers=[[0,0,0],[3,0,0],[0,4,0],[0,0,5],[1,2,3]];
 const labels=points=>Object.fromEntries(points.map((centre,i)=>[String(i),{centre}]));
 const rotate=([x,y,z])=>[8-y,2+x,z-4];
 const src=labels(markers),dst=labels(markers.map(rotate)),keys=Object.keys(src);
 const points=[[1,2,0],[2,4,3],[-1,3,2]];
 const gap=names=>fittedSurfaceMean(src,dst,names,points,points.map(rotate));
 assert.ok(gap(keys)<1e-10);
 dst["4"].centre[0]+=2;
 assert.ok(gap(keys)>.1);
 assert.ok(gap(keys.slice(0,4))<1e-10);
 assert.throws(()=>gap(["0","1"]));
 console.log("Omitting a displaced landmark restores the rigid surface match");
}
