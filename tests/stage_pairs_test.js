"use strict";
const assert=require("node:assert/strict");
const {stagePairs,centreGaps}=require("../src/stage_pairs");
const {stageMaterials}=require("../src/stage_materials");
const {slices}=require("../src/slice_decode");
const cell=candidate=>({candidate});
const groups=stagePairs([{1:cell("A"),2:cell("B"),3:cell("C"),4:cell("C")},
  {1:cell("B"),2:cell("a"),3:cell("C")},{5:cell("A"),7:cell(null)}]);
assert.deepEqual(groups.map(([n,g])=>[n,[...g]]),[["A",[[0,"1"],[2,"5"]]],["B",[[0,"2"],[1,"1"]]]]);
assert.deepEqual(centreGaps([{marker:[1,2,3]},{},{marker:[4,6,15]}]),[{i:0,j:2,distance:13}]);
const dims=[7,5,3];
const data=[3,0,54,1,1,2,47,1,0];
const header=Buffer.from("define Lattice "+dims.join(" ")+"\nLattice { byte Labels } @1(HxByteRLE,"+data.length+")\n# Data section follows\n@1\n");
const out=stageMaterials(Buffer.concat([header,Buffer.from(data)]),{dims,entries:{}},slices);
for(const [code,item] of Object.entries(out)){
 const totals=[0,0,0];
 let count=0;
 for(let z=0;z<3;z++)for(let y=0;y<5;y++)for(let x=0;x<7;x++){
   const q=x+7*y+35*z;
   if((q<3?0:q===57?2:1)!==+code)continue;
   count++;
   [x,y,z].forEach((v,i)=>totals[i]+=v+.5);
 }
 assert.equal(count,item.count);
 assert.deepEqual(item.centre,totals.map((v,i)=>v/count/dims[i]));
}
console.log("PASS group isolation, distance, full centres across rows and planes");
