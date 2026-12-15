"use strict";
// Split maximal row runs at transverse cuts before labelling.
function blockGraph(records,dims,side=3,observePlane=null){
 if(![3,6,12].includes(side)||dims.some(n=>n<side))throw RangeError("Grid too small");
 const split={},w=dims[0];
 let bytes=0;
 for(const [code,r] of Object.entries(records)){
   const out=split[code]={used:0,blocks:[]};
   for(let j=0;j<r.used;j+=2){
     const block=r.blocks[j>>>16],p=block[j%65536],end=p+block[j%65536+1];
     for(let q=p;q<end;){
       const x=q%w,cut=Math.ceil((Math.floor(side*x/w)+1)*w/side);
       const len=Math.min(end-q,cut-x);
       if(out.used%65536===0){
         bytes+=262144;
         if(bytes>192*1024*1024)throw Error("Block index limit exceeded");
         out.blocks.push(new Uint32Array(65536));
       }
       const dest=out.blocks[out.blocks.length-1];
       dest[out.used++%65536]=q;dest[out.used++%65536]=len;q+=len;
     }
   }
 }
 const graph=pieceGraph(split,dims,(r,d,n,c)=>bandPieces(r,d,n,c,side**3,true),3,observePlane);
 graph.blocks=true;graph.side=side;
 return graph;
}

// Undo only the new cuts. Minimum cell offsets identify connected parents.
function nestedParents(coarse,fine){
 if(fine.side!==2*coarse.side)throw Error("Unmatched grids");
 const nodes=fine.nodes,root=nodes.map((_,i)=>i);
 function find(i){
   while(root[i]!==i){root[i]=root[root[i]];i=root[i]}
   return i;
 }
 const blocks=nodes.map(n=>n.block.map(x=>Math.floor(x/2)).join(","));
 for(const [i,j] of fine.links){
   if(nodes[i].code!==nodes[j].code||blocks[i]!==blocks[j])continue;
   const a=find(i),b=find(j);
   if(nodes[a].first<nodes[b].first)root[b]=a;
   else root[a]=b;
 }
 const index=new Map(coarse.nodes.map((n,i)=>[n.first,i]));
 const remaining=coarse.nodes.map(n=>n.count);
 const parents=nodes.map((n,i)=>{
   const j=index.get(nodes[find(i)].first),p=coarse.nodes[j];
   if(!p||p.code!==n.code||p.block.join(",")!==blocks[i])throw Error("Parent mismatch");
   remaining[j]-=n.count;
   return j;
 });
 if(remaining.some(x=>x!==0))throw Error("Nested volume mismatch");
 const key=(a,b)=>Math.min(a,b)+","+Math.max(a,b);
 const contacts=new Map(coarse.links.map(([a,b,f])=>[key(a,b),f.slice()]));
 for(const [i,j,f] of fine.links){
   if(parents[i]===parents[j])continue;
   const left=contacts.get(key(parents[i],parents[j]));
   if(!left)throw Error("Unexpected contact");
   f.forEach((v,k)=>left[k]-=v);
 }
 for(const f of contacts.values())if(f.some(x=>x!==0))throw Error("Nested face mismatch");
 return parents;
}
function spatialDifference(volumes,parents,fine,coarse){
 if(volumes.length!==fine.length||fine.length!==parents.length)throw Error("Invalid projection size");
 const weights=new Float64Array(coarse.length),means=new Float64Array(coarse.length);
 let total=0,squares=0,peak=0;
 volumes.forEach((v,i)=>{
   const gap=Math.abs(fine[i]-coarse[parents[i]]);
   if(!Number.isInteger(parents[i])||!Number.isFinite(gap)||!Number.isFinite(v)||!(v>0))throw Error("Invalid projection");
   weights[parents[i]]+=v;means[parents[i]]+=v*fine[i];
   total+=v;squares+=v*gap*gap;peak=Math.max(peak,gap);
 });
 if(!total)throw Error("Empty projection");
 let shift=0,spread=0;
 weights.forEach((w,j)=>{
   if(!w)throw Error("Missing parent coverage");
   means[j]/=w;
   shift+=w*(means[j]-coarse[j])**2;
 });
 volumes.forEach((v,i)=>spread+=v*(fine[i]-means[parents[i]])**2);
 if(!Number.isFinite(shift+spread+squares+total)||Math.abs(shift+spread-squares)>1e-12*total)
   throw Error("Projection decomposition failed");
 return {weighted:Math.sqrt(squares/total),peak,shift:Math.sqrt(shift/total),spread:Math.sqrt(spread/total)};
}

// Direct contact means a fine connected piece has a face link to a source
// piece. Do not interpret every cell in that piece as a boundary cell.
function spatialLabels(net,parents,fine,coarse){
 const {volumes,codes,edges,source}=net;
 if(codes.length!==volumes.length||parents.length!==volumes.length||fine.length!==volumes.length)
   throw Error("Invalid label projection");
 const seeds=new Set(source),touch=new Set(),groups=new Map();
 for(const [i,j] of edges){
   if(seeds.has(i)&&!seeds.has(j))touch.add(j);
   if(seeds.has(j)&&!seeds.has(i))touch.add(i);
 }
 let volume=0,total=0;
 volumes.forEach((v,i)=>{
   const code=codes[i],square=v*(fine[i]-coarse[parents[i]])**2;
   if(!(v>0)||!Number.isFinite(square)||!Number.isInteger(code))throw Error("Invalid label contribution");
   if(!groups.has(code))groups.set(code,{code,index:i,size:0,sum:0,near:0,nearSum:0});
   const g=groups.get(code);
   g.size+=v;g.sum+=square;volume+=v;total+=square;
   if(touch.has(i)){g.near+=v;g.nearSum+=square}
 });
 if(!volume||!Number.isFinite(total+volume))throw Error("Invalid label totals");
 return [...groups.values()].sort((a,b)=>b.sum-a.sum||a.code-b.code).map(g=>({
   code:g.code,index:g.index,volume:g.size/volume,share:total?g.sum/total:null,
   magnitude:Math.sqrt(g.sum/g.size),contactVolume:g.near/g.size,
   contactShare:g.sum?g.nearSum/g.sum:null,source:seeds.has(g.index)
 }));
}
