"use strict";
const assert=require("node:assert/strict");
const {stageNames}=require("../src/stage_names");
const {paletteEvidence}=require("../src/palette_evidence");
const middle="e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563";
const early="d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7";
const ids=n=>Array.from({length:n},(_,i)=>i);
function mock(n,hash,occupied,alias=false){
 const header="    Materials {\n"+ids(n).map(i=>"        label"+(alias&&i===3?2:i)+" {\n        }").join("\n")+"\n    }";
 return stageNames(new TextEncoder().encode(header).buffer,hash,paletteEvidence,occupied);
}
const used=ids(98).filter(k=>k!==95);
assert.equal(mock(98,middle,used).get(96),"label96");
assert.equal(mock(98,middle,used).has(95),false);
assert.equal(mock(98,middle,ids(98)).size,0);
assert.equal(mock(98,middle,used,true).has(2),false);
assert.equal(mock(98,middle,used,true).has(3),false);
assert.equal(mock(59,early,ids(59)).size,34);
assert.equal(mock(59,early,ids(58)).size,0);
assert.equal(mock(59,"unknown",ids(59)).size,0);
assert.equal(mock(59,early,ids(59)).has(21),false);
console.log("PASS missing slot, duplicate names, ambiguous codes, occupancy, unknown fingerprint");

const {paletteReason}=require("../src/stage_names");
const audit=require("../src/derived").loadDerived("stage_palette_audit.js");
assert.equal(Object.keys(audit).length,3);
for(const [hash,{size,rows}] of Object.entries(audit)){
 const occupied=hash===middle?used:ids(size);
 const names=mock(size,hash,occupied);
 for(const i of occupied.slice(1)){
   const reason=paletteReason(hash,occupied,i,audit);
   assert.equal(Boolean(reason),!names.has(i),hash+" code "+i);
   assert.equal(Boolean(reason),Object.hasOwn(rows,i));
 }
}
assert.match(paletteReason(middle,used,1,audit),/remaining slots for this code are 1, 31\./);
assert.equal(paletteReason(middle,ids(98),1,audit),"");
assert.equal(paletteReason(middle,used,95,audit),"");
assert.equal(paletteReason("unknown",used,1,audit),"");
for(const row of [[[1,31],[1],[1,32]],[[1,1],[1],[1]],[[1],[1],[1]],null]){
 assert.equal(paletteReason(middle,used,1,{[middle]:{size:98,rows:{1:row}}}),"");
}
console.log("PASS collision explanations, missing slot and malformed evidence");
