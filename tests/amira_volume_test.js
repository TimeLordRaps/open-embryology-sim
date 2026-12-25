"use strict";
const {decodeAmira}=require("../src/amira_volume");
const assert=require("node:assert/strict");
function fixture(payload,dims="2 2 2"){
 const header=`# AmiraMesh BINARY-LITTLE-ENDIAN 2.1
define Lattice ${dims}
Parameters {
    CoordType "uniform"
}
Lattice { byte Labels } @1(HxByteRLE,${payload.length})

# Data section follows
@1
`;
 return Buffer.concat([Buffer.from(header),Buffer.from([...payload,10])]);
}
const test=[4,1,132,0,2,3,4,0];
assert.deepEqual([...decodeAmira(fixture(test)).values],[1,1,1,1,0,2,3,4]);
for(const bad of [[0],[8,2],[9,2,0],[7,2,0],[136,2,0],[128,8,1,0]])assert.throws(()=>decodeAmira(fixture(bad)));
assert.throws(()=>decodeAmira(fixture(test,"4096 4096 4096")));
console.log("Decoder tests passed");
