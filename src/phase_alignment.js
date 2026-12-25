"use strict";
const {centroids,heldOutCoverage}=require("./landmark");
function sample(volume,phase){
 if(!Number.isInteger(phase)||phase<0||phase>7)throw RangeError("Invalid offset");
 const start=[phase&1,(phase>>1)&1,phase>>2];
 const [w,h,d]=volume.dims;
 const dims=volume.dims.map((n,i)=>Math.ceil((n-start[i])/2));
 const raw=new Uint8Array(dims[0]*dims[1]*dims[2]),counts=new Uint32Array(256);
 let index=0;
 for(let z=start[2];z<d;z+=2)
   for(let y=start[1];y<h;y+=2)
     for(let x=start[0];x<w;x+=2){
       const id=volume.values[x+w*(y+h*z)];
       raw[index++]=id;
       counts[id]++;
     }
 const steps=volume.spacing.map(v=>v*2);
 return {raw,dims,steps,spacing:steps,counts,ids:volume.ids,centers:centroids(raw,dims,steps,counts)};
}
function audit(pair,names){
 const rows=names.flatMap(name=>["forward","reverse"].map(direction=>({name,direction,effects:[]})));
 for(let phase=0;phase<8;phase++){
   const results=heldOutCoverage(pair.map(v=>sample(v,phase)),names);
   for(const {name,direction,effects} of rows){
     const r=results.get(name);
     effects.push(r.status==="MEASURED"?r.local[direction].hits-r[direction].hits:null);
   }
 }
 return rows;
}
module.exports={sample,audit};
if(require.main===module){
 const bytes=require("node:fs").readFileSync(0);
 const offset=Number(process.argv[2]);
 const pair=[bytes.subarray(0,offset),bytes.subarray(offset)].map(raw=>{
   const hash=require("node:crypto").createHash("sha256").update(raw).digest("hex");
   const v=require("./amira_volume").decodeAmira(raw);
   const {names}=require("./palette_evidence").paletteEvidence(hash,v);
   v.ids=new Map([...names].filter(([id,n])=>id&&n!=="Exterior"&&[...names.values()].filter(x=>x===n).length===1)
     .map(([id,n])=>[n,id]));
   return v;
 });
 const names=[...pair[0].ids.keys()].filter(n=>pair[1].ids.has(n)).sort();
 console.log(JSON.stringify(audit(pair,names)));
}
