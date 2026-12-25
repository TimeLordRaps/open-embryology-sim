"use strict";
const {centroids,heldOutCoverage,collect,separation}=require("./landmark");
const {stage18,stage18Frame}=require("./slice_decode");
// Reproduce using atlas_6524.py. Never compact the unused table slot. The code list is derived from
// the de Bakker atlas and not redistributed (licence not cleared): data/derived/atlas_codes.js
// (build_local_data.py); a missing file raises LocalDataMissing.
const uniqueCodes=()=>require("./derived").derived("atlas_codes.js").stage18;
function identifiers(entries){
 const ids=new Map();
 for(const [id,name] of entries){
   if(!name)throw Error("Missing name");
   if(id&&name!=="Exterior"&&entries.filter(e=>e[1]===name).length===1)ids.set(name,id);
 }
 return ids;
}
function volume(raw,dims,steps,ids){
 if(raw.length!==dims.reduce((a,b)=>a*b))throw Error("Grid size mismatch");
 const counts=new Uint32Array(256);
 for(const id of raw)counts[id]++;
 return {raw,dims,steps,spacing:steps,counts,ids,centers:centroids(raw,dims,steps,counts)};
}
function collector([w,h,d],offset){
 if(!Number.isInteger(offset)||offset<0||offset>3)throw Error("Invalid offset");
 const dims=[w,h,d].map(n=>Math.ceil((n-offset)/4));
 const raw=new Uint8Array(dims.reduce((a,b)=>a*b));
 let i=0,next=0;
 function visit(plane,z){
   if(z!==next++||plane.length!==w*h)throw Error("Unexpected slice");
   if(z%4!==offset)return;
   for(let y=offset;y<h;y+=4)
     for(let x=offset;x<w;x+=4)raw[i++]=plane[y*w+x];
 }
 function finish(steps,ids){
   if(next!==d||i!==raw.length)throw Error("Incomplete sampling");
   return volume(raw,dims,steps.map(s=>s*4),ids);
 }
 return {visit,finish};
}
function intermediate(bytes){
 const dims=stage18Frame(bytes).dims; // from the pinned file's own header
 const grids=[0,1,2,3].map(k=>collector(dims,k));
 stage18(bytes,(plane,z)=>grids.forEach(g=>g.visit(plane,z)));
 const header=bytes.subarray(0,262144).toString("latin1").split("# Data section follows")[0];
 const block=header.split("    Materials {\n")[1].split("\n    }")[0];
 const names=[...block.matchAll(/^        ([^{}\n]+) \{\n([^{}]*)\}/gm)].map(m=>m[1].trim());
 // The material count is checked against the separately built atlas_identity.js (not redistributed).
 if(names.length!==require("./derived").derived("atlas_identity.js")["CS18-6524"].materials)throw Error("Material count");
 const ids=identifiers(uniqueCodes().map(i=>[i,names[i]]));
 const box=header.match(/^ +BoundingBox ([0-9eE.+ -]+),$/m)[1].trim().split(/ +/).map(Number);
 const steps=dims.map((n,i)=>(box[2*i+1]-box[2*i])/(n-1));
 return grids.map(g=>g.finish(steps,ids));
}
function destinations(record,total,id){
 const bins=record.destinations;
 if(!id||bins[id]!==record.hits||bins.reduce((a,b)=>a+b,0)+record.outside!==total)
   throw Error("Projection counts disagree");
 const other=total-record.outside-record.hits-bins[0];
 return [record.outside,bins[0],other];
}
function compare(endpoint,grids){
 const names=[...endpoint.ids.keys()].filter(n=>grids[0].ids.has(n)).sort();
 console.log("Shared",names.length,names.join(", "));
 const rows=names.flatMap(name=>["forward","reverse"].map(dir=>({name,dir,effects:[],misses:[]})));
 for(const grid of grids){
   const results=heldOutCoverage([endpoint,grid],names,true);
   for(const row of rows){
     const r=results.get(row.name),dir=row.dir;
     const id=(dir==="forward"?grid:endpoint).ids.get(row.name);
     row.misses.push(r.status==="MEASURED"?[r[dir],r.local[dir]].map(
       record=>destinations(record,r[dir].total,id)):null);
     row.effects.push(r.status==="MEASURED"?[r[dir].total,r[dir].hits,r.local[dir].hits]:null);
   }
 }
 return rows;
}
module.exports={intermediate,volume,destinations,collector,compare,identifiers};
Object.defineProperty(module.exports,"unique",{enumerable:true,get:uniqueCodes});
if(require.main===module){
 const bytes=require("node:fs").readFileSync(0),split=Number(process.argv[2]);
 const raw=bytes.subarray(split);
 const hash=require("node:crypto").createHash("sha256").update(raw).digest("hex");
 const v=require("./amira_volume").decodeAmira(raw);
 const ids=identifiers([...require("./palette_evidence").paletteEvidence(hash,v).names]);
 const endpoint=volume(v.values,v.dims,v.spacing,ids),grids=intermediate(bytes.subarray(0,split));
 const rows=compare(endpoint,grids);
 for(const row of rows)console.log(row.name,row.dir,JSON.stringify(row.effects));
 const zero=rows.filter(row=>row.effects.every(e=>e&&e[1]===0&&e[2]===0));
 const labels=[...new Set(zero.map(r=>r.name))];
 const names=rows.filter(r=>r.dir==="forward").map(r=>r.name);
 const base=collect(endpoint,labels);
 for(const [offset,grid] of grids.entries()){
   const mid=collect(grid,labels);
   for(const {name,dir} of zero){
     const forward=dir==="forward";
     const result=separation(forward?[endpoint,grid]:[grid,endpoint],names,name,
       (forward?base:mid).get(name),(forward?mid:base).get(name));
     console.log("distance",offset,name,dir,JSON.stringify(result));
   }
 }
 for(const row of zero)console.log("miss",row.name,row.dir,JSON.stringify(row.misses));
 for(const method of [0,1]){
   const counts=zero.map(row=>row.misses.map(m=>m[method]));
   console.log("zero directions",zero.length,"method",method,"any outside",
     counts.filter(c=>c.some(a=>a[0])).length,"all outside",counts.filter(c=>c.every(a=>!a[1]&&!a[2])).length,
     "all other nonzero",counts.filter(c=>c.every(a=>!a[0]&&!a[1])).length,
     "totals",[0,1,2].map(i=>counts.flat().reduce((n,a)=>n+a[i],0)));
 }
 for(let i=0;i<4;i++){
   const scores=rows.map(r=>r.effects[i]).map(e=>e?Math.sign(e[2]-e[1]):null);
   console.log("offset",i,"loss tie gain unknown",[-1,0,1,null].map(s=>scores.filter(x=>x===s).length));
 }
}
