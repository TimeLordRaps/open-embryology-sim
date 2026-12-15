const assert=require("node:assert/strict");
const {expandStationFaces}=require("../src/voxel_transport");
for(const dims of [[1,1,1],[4,3,2],[1,3,4],[3,1,5]]){
 const [w,h,d]=dims,n=w*h*d;
 const xyz=i=>[i%w,Math.floor(i/w)%h,Math.floor(i/(w*h))];
 for(let seed=0;seed<n;seed++){
   const marked=new Uint8Array(n);
   marked[seed]=1;
   const mask=Uint8Array.from(marked,(_,i)=>Number(i===seed||i%5!==2));
   const out=expandStationFaces(mask,dims,marked);
   for(let j=0;j<n;j++){
     const distance=xyz(j).reduce((sum,v,k)=>sum+Math.abs(v-xyz(seed)[k]),0);
     assert.equal(out[j],Number(mask[j]&&distance<=1));
     assert.equal(marked[j],Number(j===seed));
   }
 }
}
console.log("PASS masked single-layer expansion on rectangular and singleton grids");
const {preferStationGrid}=require("../src/voxel_transport");
const original=Array.from({length:17},(_,i)=>({maximum:i,rootMeanSquare:i/2}));
const better=original.map(r=>({...r}));
better[16].maximum=15;
assert(preferStationGrid(original,better));
assert(!preferStationGrid(original,original));
assert(!preferStationGrid(original,better.slice(1)));
for(const key of ["maximum","rootMeanSquare"]){
 for(const value of [Infinity,NaN,-1,10]){
   const invalid=better.map(r=>({...r}));
   invalid[2][key]=value;
   assert(!preferStationGrid(original,invalid));
 }
}
console.log("PASS strict peak improvement and earlier snapshot regression guards");
const {stationReach}=require("../src/voxel_transport");
const solid=new Uint8Array(13).fill(1),seed=new Uint8Array(13);
seed[6]=1;
const plan=stationReach(solid,[13,1,1],[6,6,5.88],seed);
assert.equal(plan.layers,4);
assert.equal(plan.marks.join(""),"0011111111100");
solid[8]=0;
assert.equal(stationReach(solid,[13,1,1],[5.88,6,6],seed).marks.join(""),"0011111100000");
for(const pitch of [0,-1,NaN,0.1])assert.throws(()=>stationReach(solid,[13,1,1],[pitch,6,6],seed),RangeError);
console.log("PASS spacing rule, masked interruption and unsupported pitch");
const {stationEffects}=require("../src/voxel_transport");
function screen(v,x,t){
 const row=value=>value===null?undefined:{samples:[1],branches:{loss:[1+value]}};
 return stationEffects({...row(v),uniformComparison:row(x),timeCheck:row(t)},0).loss;
}
assert.equal(screen(0,0,0).status,"NEAR_ZERO");
assert.equal(screen(.25,-.01,.24).status,"DIRECTION_UNRESOLVED");
assert.equal(screen(.25,.5,.24).status,"CHANGE_AS_LARGE");
assert.equal(screen(.25,null,.26).status,"INCOMPLETE");
assert.equal(screen(.25,null,null).largestChange,null);
assert.equal(screen(.25,.23,.26).status,"SAME_DIRECTION");
assert.throws(()=>screen(.25,NaN,.26));
console.log("PASS contrast screening with reversals, roundoff and missing checks");
const {pairedStationStatus}=require("../src/voxel_transport");
const negative=screen(-.25,-.23,-.26),positive=screen(.25,.23,.26),tiny=screen(0,0,0);
assert.equal(pairedStationStatus(negative,negative),"AGREES");
assert.equal(pairedStationStatus(negative,positive),"GRID_DEPENDENT");
assert.equal(pairedStationStatus(negative,tiny),"GRID_DEPENDENT");
assert.equal(pairedStationStatus(tiny,negative),"GRID_DEPENDENT");
assert.equal(pairedStationStatus(tiny,tiny),"UNRESOLVED");
assert.equal(pairedStationStatus(negative,screen(-.25,null,-.26)),"UNKNOWN");
assert.equal(pairedStationStatus(null,negative),"UNKNOWN");
console.log("PASS paired grid disagreement, incomplete and unresolved effects");
const {stationDepthStatus}=require("../src/voxel_transport");
for(const [a,b,c,d,expected] of [
 [negative,negative,negative,negative,"AGREES"],
 [negative,positive,negative,positive,"GRID_DEPENDENT"],
 [negative,negative,positive,positive,"DEPTH_DEPENDENT"],
 [negative,positive,positive,negative,"BOTH_DEPENDENT"],
 [negative,negative,tiny,negative,"BOTH_DEPENDENT"],
 [tiny,tiny,tiny,tiny,"UNRESOLVED"],
 [negative,null,positive,positive,"UNKNOWN"]
]){
 assert.equal(stationDepthStatus(a,b,c,d),expected);
 assert.equal(stationDepthStatus(c,d,a,b),expected);
}
console.log("PASS paired depth and layer screen, including depth order reversal");
