"use strict";
const {intermediate,volume,identifiers}=require("./intermediate");
const raw=require("node:fs").readFileSync(0);
function endpoint(){
 const hash=require("node:crypto").createHash("sha256").update(raw).digest("hex");
 const v=require("./amira_volume").decodeAmira(raw);
 const ids=identifiers([...require("./palette_evidence").paletteEvidence(hash,v).names]);
 return volume(v.values,v.dims,v.spacing,ids);
}
const grids=process.argv[2]==="18"?intermediate(raw):[endpoint()];
console.log(JSON.stringify(grids.map(g=>Object.fromEntries([...g.ids].map(([n,id])=>[n,g.centers[id]])))));
