"use strict";
function pieceGraph(records,dims,partition,resolution=3,observePlane=null){
 const [w,h,d]=dims,plane=w*h,nodes=[],pieces={},links=new Map();
 const streams=Object.entries(records).map(([key,r])=>{
   const code=Number(key);
   const info=partition(r,dims,nodes,code,resolution);
   const ids=info.ids;delete info.ids;pieces[key]=info;
   return {r,ids,cursor:0};
 });
 let last=new Uint32Array(plane),now=new Uint32Array(plane);
 function touch(a,b,k){
   if(!b||a===b)return;
   const i=Math.min(a,b)-1,j=Math.max(a,b)-1,key=i*nodes.length+j;
   let edge=links.get(key);
   if(!edge){edge=[i,j,[0,0,0]];links.set(key,edge)}
   edge[2][k]++;
 }
 for(let z=0;z<d;z++){
   now.fill(0);
   for(const s of streams){
     const {r,ids}=s;
     while(s.cursor<ids.length){
       const i=s.cursor,block=r.blocks[i>>>15],j=(i&32767)*2;
       const p=block[j]-z*plane;
       if(p>=plane)break;
       now.fill(ids[i]+1,p,p+block[j+1]);s.cursor++;
     }
   }
   for(let y=0;y<h;y++)for(let p=y*w;p<(y+1)*w;p++){
     const a=now[p];
     if(!a)continue;
     if(p>y*w&&now[p-1]!==a)touch(a,now[p-1],0);
     if(y&&now[p-w]!==a)touch(a,now[p-w],1);
     if(z&&last[p]!==a)touch(a,last[p],2);
   }
   if(observePlane)observePlane(now,z);
   [now,last]=[last,now];
 }
 return {nodes,pieces,links:[...links.values()]};
}
function pieceNetwork(graph,grid,extent,base,target,areaOf){
 const cells=grid.dims.reduce((a,b)=>a*b,1),length=Math.cbrt(extent.reduce((a,b)=>a*b,1));
 const keys=[],source=[],clouds=[],volumes=[],codes=[];
 graph.nodes.forEach(({code,count,band},i)=>{
   const name=grid.entries[code].name;
   keys.push(name+(graph.blocks?" / block ":" / band ")+(band+1)+" / piece "+(i+1));
   if(name===target)source.push(i);
   volumes.push(count/cells);codes.push(code);clouds.push([]);
 });
 for(const [code,{name}] of Object.entries(grid.entries)){
   const samples=graph.pieces[code].sampleIds,cloud=base.clouds[base.keys.indexOf(name)];
   if(samples.length!==cloud.length)throw Error("Sample mismatch");
   cloud.forEach((p,k)=>clouds[samples[k]].push(p));
 }
 const edges=graph.links.map(([i,j,f])=>[i,j,areaOf(f,grid.dims,extent)/length**2]);
 return {keys,source,clouds,volumes,codes,edges,resolved:true};
}
// Symmetric composition of exact two-compartment exchange operators.
function pieceSolve(net,time,external,internal,steps=128){
 const {source,volumes:v,codes,edges}=net;
 if(!Number.isInteger(steps)||steps<1||![time,external,internal].every(x=>Number.isFinite(x)&&x>=0)||
    !source.length||!v.every(x=>Number.isFinite(x)&&x>0))throw RangeError("Invalid piece model");
 const c=v.map(()=>0);
 for(const i of source)c[i]=1;
 const initial=source.reduce((s,i)=>s+v[i],0);
 const ops=edges.map(([i,j,area])=>{
   const k=codes[i]===codes[j]?internal:external;
   const f=-Math.expm1(-area*k*time*(1/v[i]+1/v[j])/(2*steps));
   return [i,j,f*v[j]/(v[i]+v[j]),f*v[i]/(v[i]+v[j])];
 });
 function update([i,j,a,b]){
   const delta=c[i]-c[j];c[i]-=a*delta;c[j]+=b*delta;
 }
 for(let t=0;t<steps;t++){
   for(const op of ops)update(op);
   for(let k=ops.length-1;k>=0;k--)update(ops[k]);
 }
 const mass=c.map((x,i)=>x*v[i]/initial);
 const residual=Math.abs(mass.reduce((a,b)=>a+b,0)-1);
 if(!Number.isFinite(residual)||residual>1e-10||c.some(x=>x<0||x>1))throw Error("Piece balance failure");
 return {mass,concentration:c,residual};
}
if(typeof module!=="undefined")module.exports={pieceGraph,pieceNetwork,pieceSolve};
