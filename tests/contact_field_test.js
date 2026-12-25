"use strict";
const assert=require("node:assert/strict");
const {faceHistory,contactField}=require("../src/face_history");
const run=(...spans)=>({used:spans.length,blocks:[Uint32Array.from(spans)]});
const pitch=[5,7,11];
// Discrete cosine eigenvectors diagonalize a reflecting chain of equal cells.
function exact(count,cut,index,t,h){
 let v=cut/count;
 for(let m=1;m<count;m++){
   const theta=Math.PI*m/count;
   v+=Math.sin(cut*theta)/(count*Math.sin(theta/2))*Math.cos((index+.5)*theta)*
      Math.exp(-4*t*Math.sin(theta/2)**2/h);
 }
 return v;
}
let comparisons=0;
for(let axis=0;axis<3;axis++){
 const count=101,cut=50,dims=[1,1,1];dims[axis]=count;
 const records={1:run(...Array.from({length:cut},(_,j)=>[j,1]).flat()),
                2:run(...Array.from({length:count-cut},(_,j)=>[j+cut,1]).flat())};
 const args=[records,dims,3*cut+axis,1,pitch];
 const history=faceHistory(...args,{low:0,high:1});
 const {frames,mask}=contactField(...args,history);
 assert.equal(mask.filter(Boolean).length,67);
 for(const [i,{values,tail}] of frames.entries()){
   assert.ok(i===0?tail===0:tail>0);
   for(let offset=-16;offset<=16;offset++){
     const j=axis*1089+544+offset;
     const k=((axis+2)%3)*1089+544+33*offset;
     assert.equal(mask[j],offset<0?1:2);
     assert.equal(values[j],values[k]);
     const v=exact(count,cut,cut+offset,i/10,pitch[axis]);
     assert.ok(values[j]-1e-11<=v&&v<=values[j]+tail+1e-11);
     comparisons++;
   }
 }
 history[10]={seconds:1,low:.99,high:1};
 assert.throws(()=>contactField(...args,history),/disagree/);
}
console.log(comparisons,"reflecting-chain comparisons passed");
// A rectangular source in a reflecting box has a separable exact solution.
const dims=[13,15,17],cuts=[6,7,8],origin=[6,6,7],a=[],b=[];
for(let z=0;z<17;z++)for(let y=0;y<15;y++){
 const p=13*(y+15*z);
 if(z<8&&y<7){a.push(p,6);b.push(p+6,7)}
 else b.push(p,13);
}
const args=[{1:run(...a),2:run(...b)},dims,3*(6+13*(6+15*7)),1,pitch];
const history=faceHistory(...args,{low:0,high:1});
const field=contactField(...args,history);
let checked=0;
for(const [i,{values,tail}] of field.frames.entries()){
 const factors=dims.map((n,t)=>Array.from({length:n},(_,j)=>exact(n,cuts[t],j,i/10,pitch[t])));
 for(let plane=0;plane<3;plane++)for(let j=0;j<1089;j++){
   const xyz=[...origin],k=plane*1089+j;
   xyz[plane]+=j%33-16;xyz[(plane+1)%3]+=Math.floor(j/33)-16;
   if(xyz.some((v,t)=>v<0||v>=dims[t])){assert.equal(field.mask[k],0);continue}
   assert.equal(field.mask[k],xyz.every((v,t)=>v<cuts[t])?1:2);
   const exactValue=xyz.reduce((s,v,t)=>s*factors[t][v],1);
   assert.ok(values[k]-1e-11<=exactValue&&exactValue<=values[k]+tail+1e-11);
   checked++;
 }
}
console.log(checked,"three-dimensional box comparisons passed including slice intersections");
const {volumeFaces}=require("../src/contact_volume");
assert.equal(field.receiverOffset,.5);
let volumeChecks=0;
for(const [i,{values,tail}] of field.frames.entries()){
 const factors=dims.map((n,t)=>Array.from({length:n},(_,j)=>exact(n,cuts[t],j,i/10,pitch[t])));
 for(let j=0;j<33**3;j++){
   const xyz=[j%33,Math.floor(j/33)%33,Math.floor(j/1089)].map((n,t)=>n-16+origin[t]);
   if(xyz.some((v,t)=>v<0||v>=dims[t])){assert.equal(field.volume[j],0);continue}
   assert.equal(field.volume[j],xyz.every((v,t)=>v<cuts[t])?1:2);
   const target=xyz.reduce((s,v,t)=>s*factors[t][v],1),v=values[field.base+j];
   assert.ok(v-1e-11<=target&&target<=v+tail+1e-11);
   volumeChecks++;
 }
}
const full=new Uint8Array(33**3).fill(1);
for(const [last,sign,z] of [[32,1,16.5],[16,1,.5],[0,1,-15.5],[16,-1,-16.5]]){
 const walls=volumeFaces(full,pitch,last,sign,0,1,0);
 assert.equal(walls.length,1089);
 assert.ok(walls.every(f=>f.pos[2]===z&&f.i===2));
}
const diagonal=volumeFaces(full,pitch,32,.8,.6,.8,.6);
assert.equal(diagonal.length,3267);
assert.ok(diagonal.every((f,i)=>!i||f.z>=diagonal[i-1].z));
const swapped=[...args];swapped[3]=2;
const reverse=contactField(...swapped,faceHistory(...swapped,{low:0,high:1}));
assert.equal(reverse.receiverOffset,-.5);
assert.equal(reverse.volume[17968],1);
assert.equal(reverse.volume[17969],2);
console.log(volumeChecks,"volume comparisons, exposed walls and reversed receiver passed");
