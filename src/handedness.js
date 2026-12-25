"use strict";
const {intermediate,volume,identifiers}=require("./intermediate");
const {handedness}=require("./landmark");
const bytes=require("node:fs").readFileSync(0);
const [a,b]=process.argv.slice(2).map(Number);
const grids=intermediate(bytes.subarray(0,a));
const endpoints=[bytes.subarray(a,a+b),bytes.subarray(a+b)].map(raw=>{
 const hash=require("node:crypto").createHash("sha256").update(raw).digest("hex");
 const v=require("./amira_volume").decodeAmira(raw);
 const ids=identifiers([...require("./palette_evidence").paletteEvidence(hash,v).names]);
 return volume(v.values,v.dims,v.spacing,ids);
});
function audit(u,v){
 const names=[...u.ids.keys()].filter(n=>v.ids.has(n)).sort();
 const pair=[u,v].map(g=>names.map(n=>g.centers[g.ids.get(n)]));
 return {names,pair,diagnostic:handedness(pair)};
}
console.log(JSON.stringify([endpoints.map(e=>grids.map(g=>audit(e,g))),audit(...endpoints)]));
