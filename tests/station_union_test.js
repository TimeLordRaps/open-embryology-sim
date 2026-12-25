const assert=require("node:assert/strict");
const {joinStationWindows:join}=require("../src/voxel_transport.js");
for(const axis of [0,1,2]){
 const scope=n=>({originXYZ:[5,6,7].map((v,i)=>v+(i===axis?n:0)),dimensionsXYZ:[2,2,2]});
 const part=i=>({patch:new Uint16Array(8).fill(68),mask:new Uint8Array(8).fill(1),indices:[i,null]});
 const a=part(2**axis),b=part(0);
 const solve=()=>join([a,b],[scope(0),scope(1)]);
 const r=solve();
 assert.deepEqual(r,join([b,a],[scope(1),scope(0)]));
 assert.equal(r.patch.length,12);
 assert.equal(r.dims[axis],3);
 assert.deepEqual(r.indices,[2**axis,null]);
 assert.throws(()=>join([a,part(null)],[scope(0),scope(3)]),/Incomplete/);
 b.patch[0]=114;
 assert.throws(solve,/Conflicting/);
 b.patch[0]=68;b.mask[0]=0;
 assert.throws(solve,/Conflicting/);
 b.mask[0]=1;b.indices[0]=1;
 assert.throws(solve,/position mismatch/);
}
console.log("PASS three axes, order, gaps, conflicts and inconsistent positions");
