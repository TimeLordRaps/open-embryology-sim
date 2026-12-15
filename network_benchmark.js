const {compartmentGrid,networkTrial}=require("./oxygen_network");
const raw=require("node:fs").readFileSync(process.argv[2]||0);
const hash=require("node:crypto").createHash("sha256").update(raw).digest("hex");
if(!["d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7",
"900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e"].includes(hash))
 throw Error("Unknown volume");
const a=require("./amira_volume").decodeAmira(raw), counts=new Uint32Array(256);
for(const v of a.values)counts[v]++;
const start=performance.now(),g=compartmentGrid(a.values,a.dims,counts,[]);
for(const steps of [128,256,512]){
const mid=performance.now();
const {geometry,localMaximum,unresolved,globalWithin,worstComponent,refinement}=networkTrial(
 g,[1,1,1],2,{a:1,b:3,ka:.2,kb:.05,speed:1,seconds:5},steps);
console.log(JSON.stringify({hash,regions:g.labels.length,links:g.edges.length,
 steps,graphMilliseconds:steps===128?mid-start:undefined,trialMilliseconds:performance.now()-mid,
 geometry,localMaximum,unresolved,globalWithin,worstComponent,refinement}));
 if(!unresolved&&globalWithin)break;
}
