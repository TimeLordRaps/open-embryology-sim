"use strict";
const assert=require("node:assert/strict");
const {middleComponents}=require("../src/middle_components");
const code=require("node:fs").readFileSync(__dirname+"/../src/contact_lens.js","utf8").split("const contactLens=")[0];
const geometry=Function("middleComponents",code+";return lensGeometry")(middleComponents);
const run=p=>({used:2,blocks:[Uint32Array.of(p,1)]});
for(const [axis,step] of [1,3,9].entries()){
 const input={records:{4:run(0),7:run(step)},dims:[3,3,3],index:0,source:4,total:1,flags:[1]};
 const m=geometry(input);
 assert.equal(m.locations[0],3*step+axis);
 assert.equal(m.receiverId,7);
 assert.equal(m.source[0],0);
 assert.equal(m.receiver[0],step);
 for(const face of [0,1.5,2])assert.throws(()=>geometry({...input,flags:[face]}),/Invalid face/);
 assert.throws(()=>geometry({...input,total:2}),/Changed interface/);
 assert.throws(()=>geometry({...input,source:8}),/Changed source/);
 const damaged=Function("middleComponents",code+";return lensGeometry")((...args)=>{
   const g=middleComponents(...args);g.locations[0][0]+=3;return g;
 });
 assert.throws(()=>damaged(input),/Marker does not separate/);
}
console.log("All three face orientations and invalid inputs checked");
const {locatorProjection}=require("../src/contact_locator");
const dims=[101,113,127],pitch=[2,3,7],center=[31,42,53];
const packed=center[0]+dims[0]*(center[1]+dims[1]*center[2]);
for(const [rot,expected,span] of [
 [[1,0,1,0],[62,126],[66,99]],
 [[0,1,1,0],[371,126],[231,99]],
 [[1,0,0,1],[62,-371],[66,231]],
 [[0,-1,0,-1],[-371,62],[231,66]]
]){
 const map=locatorProjection(dims,pitch,...rot),corners=map.box(center);
 assert.deepEqual(map.cell(packed),expected);
 for(let axis=0;axis<2;axis++){
   const values=corners.map(p=>p[axis]);
   assert.equal(Math.max(...values)-Math.min(...values),span[axis]);
   assert.equal(values.reduce((x,y)=>x+y,0)/8,expected[axis]);
 }
}
const context=geometry({records:{4:run(0),7:run(1),8:run(26)},dims:[3,3,3],index:0,source:4,total:1,flags:[1]});
assert.equal(context.context.length,1);
assert.deepEqual([...context.context[0]],[26]);
console.log("Locator centres, physical spans, axis reversals and context membership checked");
const {scaleCamera}=require("../src/contact_locator");
const scene={origin:[30,-15],bounds:[
 {left:-450,right:450,top:-300,bottom:300},
 {left:-60,right:120,top:-75,bottom:45}
]};
const cameraAt=z=>scaleCamera(scene,1000,800,10,z);
assert.deepEqual(cameraAt(0),{scale:1,x:530,y:385});
assert.deepEqual(cameraAt(50),{scale:5,x:500,y:400});
assert.deepEqual(cameraAt(100),{scale:10,x:500,y:400});
for(let j=0;j<=100;j++){
 const c=cameraAt(j);
 for(const [x,y] of [[30,-15],[39,5],[-10,0]]){
   const a=j<=50?[500+x,400+y]:[500+5*(x-30),400+5*(y+15)];
   const b=j<=50?[500+5*(x-30),400+5*(y+15)]:[500+10*(x-30),400+10*(y+15)];
   const t=(j<=50?j:j-50)/50;
   const projected=[c.x+c.scale*(x-30),c.y+c.scale*(y+15)];
   projected.forEach((v,i)=>assert.ok(Math.abs(v-(a[i]+t*(b[i]-a[i])))<1e-9));
 }
}
console.log("101 camera positions checked against fixed point trajectories");
