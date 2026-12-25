"use strict";
const assert=require("node:assert/strict");
const {auditBalance}=require("../src/allocation_forecasts");
function fixture(balance){
 const errors=x=>[0,1,2].map(j=>[{week:32,updated:5},{week:36,updated:j===2?x:5}]);
 const check=(id,x)=>({id,followups:{queued:errors(balance?x:4),paired:errors(balance?4:x)}});
 const revision=(week,x)=>({week,futures:{bands:{stresses:[check("base",1)],
   interactions:{pairs:[check("pair",3)],excluded:[check("excluded",5)]},
   grid:{switches:[check("switch",x)]}}}});
 const path=(name,x)=>({name,revisions:[revision(4,x),revision(7,2)]});
 return {queues:{q:{balance}},paths:[path("First",3),path("Second",9)],
   outcomes:[{queueKey:"q",surge:0,pause:0,paths:[0]},{queueKey:"q",surge:1,pause:0,paths:[0,1]}]};
}
for(const balance of [true,false]){
 const a=fixture(balance);
 assert.deepEqual(auditBalance(a),{comparisons:96,maximum:5,witness:{pair:1,surge:1,pause:0,name:"Second",
   review:4,assumption:"switch",metric:2,visit:36,original:4,balanced:9}});
 const row=a.paths[1].revisions[0].futures.bands.grid.switches[0].followups.paired[2][1];
 row.week=37;
 assert.throws(()=>auditBalance(a),/Invalid paired/);
 row.week=36;row.updated=NaN;
 assert.throws(()=>auditBalance(a),/Invalid paired/);
 a.outcomes=[];
 assert.throws(()=>auditBalance(a),/Empty comparison/);
}
console.log("Direction, duplicate paths, early revisions, growth switches, mismatched weeks and nonfinite errors passed");
