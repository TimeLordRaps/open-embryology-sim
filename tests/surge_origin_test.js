"use strict";
const assert=require("node:assert/strict");
const {surgeAccessByOrigin:summary}=require("../src/surge");
const input={cases:["Ridge","Valley","Ridge","Harbor"].map(origin=>({origin,arrival:1,deadline:4}))};
const job=(caseNumber,complete)=>({caseNumber,arrival:1,due:5,complete});
const baseline={encounters:[job(3,5),job(1,6),job(4,2)]};
const selected={encounters:[job(4,7),job(3,3),job(1,5)]};
const out={baseline,selected,unavailable:[2]};
assert.deepEqual(summary(input,out),[
 {origin:"Ridge",total:2,baselineOnTime:1,onTime:2,late:0,unassigned:0},
 {origin:"Valley",total:1,baselineOnTime:0,onTime:0,late:0,unassigned:1},
 {origin:"Harbor",total:1,baselineOnTime:1,onTime:0,late:1,unassigned:0}
]);
for(const unavailable of [[2,2],[0],[1],[]])
 assert.throws(()=>summary(input,{...out,unavailable}));
for(const replacement of [job(3,3),job(1,NaN),job(1,0),{...job(1,3),due:6},job(2,5)])
 assert.throws(()=>summary(input,{...out,selected:{encounters:[job(4,7),job(3,3),replacement]}}));
console.log("Origin counts, shuffled assignments, deadline equality and nine malformed inputs passed");
