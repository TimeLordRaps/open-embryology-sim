"use strict";
const {run,thirdManifest}=require("./allocation_adaptive_width");
const {source,rows}=require("../fixtures/allocation_adaptive_width.json");
const assert=require("node:assert/strict");
const fourth=()=>thirdManifest("guarded-v1",source);
module.exports={fourth};
if(require.main===module){
 const replay=run(12,true);
 assert.deepEqual(replay.source,source);
 assert.deepEqual(replay.rows.map(({guarded,widened,...r})=>r),rows);
 console.log("All 2160 previous rows reproduced");
 const fresh=run(12,true,fourth());
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_guarded_width.json"),JSON.stringify({replay:replay.rows,fresh}));
}
