"use strict";
const {createHash}=require("node:crypto");
const {manifest}=require("../fixtures/allocation_cohort_replay.json");
const {repeatAccess}=require("./allocation_access_repeats");
function freshManifest(){
 const used=new Set(manifest.flatMap(m=>[m.seed,m.noise,0]));
 function next(key){
   for(let i=0;;i++){
     const v=createHash("sha256").update("mixed-access-holdout-v1/"+key+"/"+i).digest().readUInt32LE();
     if(!used.has(v)){used.add(v);return v;}
   }
 }
 return manifest.map(({block,batch,i},k)=>({block,batch,i,seed:next(k+"/path"),noise:next(k+"/noise")}));
}
module.exports={freshManifest};
if(require.main===module){
 const source=freshManifest();
 const rows=repeatAccess(12,100,source);
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_access_holdout.json"),JSON.stringify({source,rows}));
}
