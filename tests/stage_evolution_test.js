"use strict";
const assert=require("node:assert/strict");
const {pieceEvolution}=require("../src/stage_evolution");
const net={source:[0],volumes:[1,3,1],codes:[1,2,1],edges:[[0,1,1]]};
for(const t of [0,1e-6,1,16,16.01,128,8192,8193]){
 const s=pieceEvolution(net,t,1,0);
 assert.equal(s.mode,t<=8192?"series":"chebyshev");
 assert(Math.abs(s.concentration[0]-(.25+.75*Math.exp(-4*t/3)))<1e-11);
 assert.equal(s.concentration[2],0);
 assert(s.residual<1e-10);
}
assert.deepEqual(pieceEvolution({...net,source:[0,2]},1,0,1).concentration,[1,0,1]);
assert.throws(()=>pieceEvolution({...net,source:[0,0]},1,1,1));
assert.throws(()=>pieceEvolution({...net,edges:[[0,3,1]]},1,1,1));
console.log("PASS analytic pair, disconnected, fallback threshold, invalid links, multiple sources");
// A stiff isolated pair must not erase slow dynamics in another pair.
for(const peak of [8200,5e4,2e5,1e6]){
 const mixed={source:[0,2],volumes:[1,1,1,1],codes:[1,2,3,4],edges:[[0,1,peak],[2,3,.025]]};
 const s=pieceEvolution(mixed,1,1,1);
 assert.equal(s.mode,peak===1e6?"split":"chebyshev");
 assert(Math.abs(s.concentration[0]-.5)<1e-10);
 assert(Math.abs(s.concentration[2]-(1+Math.exp(-.05))/2)<1e-10);
 assert(s.residual<=1e-10);
}
console.log("PASS mixed fast and slow pairs, series and work-limit paths");
