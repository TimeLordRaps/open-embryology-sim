"use strict";
// The allocation page loads two generated files: src/allocation_snapshot.js (saved
// default results) and src/allocation_worker.js (the simulation code it runs in a
// Web Worker). Both record a digest of every source they were built from. If a
// source changes and they are not rebuilt, the page silently runs or shows older
// code than the tests exercise. Rebuild with:
//   node src/build_allocation.js && node src/build_allocation_worker.js
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const root=path.join(__dirname,"..");
// Sources are keyed by repository path (src/...). Like the builders, read every CRLF
// as LF, so CRLF, LF and mixed checkouts give the same digests.
const normalize=s=>s.replace(/\r\n/g,"\n");
const text=name=>normalize(fs.readFileSync(path.join(root,name),"utf8"));
const digest=s=>crypto.createHash("sha256").update(s).digest("hex");
function load(name){
 const t=fs.readFileSync(path.join(root,"src",name),"utf8");
 return JSON.parse(t.slice(t.indexOf("=")+1,t.lastIndexOf(";")));
}
// override maps a source name to replacement text, for the falsification checks
// below; nothing on disk is changed, since other tests may be reading these files.
function stale(bundle,override={}){
 return Object.entries(load(bundle).sources)
  .filter(([name,d])=>digest(name in override?normalize(override[name]):text(name))!==d).map(([name])=>name);
}
for(const bundle of ["allocation_snapshot.js","allocation_worker.js"]){
 const sources=Object.keys(load(bundle).sources);
 assert.ok(sources.includes("src/reference_data.js")&&sources.includes("src/intergrowth_size.js")&&sources.length>10,bundle+" lists its sources");
 assert.deepEqual(stale(bundle),[],`${bundle} is out of date; rebuild it`);
}
// The worker embeds each module's text; it must be the current text, not just a matching digest.
const worker=load("allocation_worker.js");
let embedded=0;
for(const name of Object.keys(worker.sources)){
 if(name==="src/build_allocation_worker.js")continue;
 const marker=JSON.stringify("./"+path.basename(name,".js"))+":function(module,require){\n"+text(name)+"\n}";
 assert.ok(worker.body.includes(marker),name+" is not embedded as it stands");
 embedded++;
}
assert.ok(embedded>=20,"expected the worker to embed its simulation modules");
// The growth reference is computed from the equations at run time: the worker must
// embed the equation module and carry no copied centile table or file-system shim.
assert.ok(worker.body.includes('"./intergrowth_size":function(module,require){'),"worker embeds the INTERGROWTH equations");
assert.ok(!worker.body.includes("grow_fetal-ct_")&&!worker.body.includes('"node:fs"'),"worker carries no copied INTERGROWTH table");
// Every module the snapshot was computed from is also in the worker, so both reflect one code state.
for(const name of Object.keys(load("allocation_snapshot.js").sources)){
 if(name!=="src/build_allocation.js")assert.ok(name in worker.sources,name+" missing from worker");
}
// Falsification: a one-character change to a bundled source is reported as stale,
// but the same text with CRLF or mixed line endings is not.
const velocity=text("src/velocity.js");
assert.deepEqual(stale("allocation_worker.js",{"src/velocity.js":velocity+" "}),["src/velocity.js"]);
assert.deepEqual(stale("allocation_snapshot.js",{"src/velocity.js":velocity+" "}),["src/velocity.js"]);
assert.deepEqual(stale("allocation_worker.js",{"src/velocity.js":velocity.replace(/\n/g,"\r\n")}),[]);
assert.deepEqual(stale("allocation_worker.js",{"src/velocity.js":velocity.replace(/\n/,"\r\n")}),[]);
console.log(`Allocation snapshot and worker are current (${embedded} embedded modules)`);
