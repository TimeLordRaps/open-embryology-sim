"use strict";
const {pieceGraph}=require("./stage_piece_graph"),{bandPieces}=require("./stage_components");
const {indexSections}=require("./middle_index"),{slices}=require("./slice_decode");
const fs=require("node:fs"),vm=require("node:vm"),crypto=require("node:crypto");
const ctx=vm.createContext({pieceGraph,bandPieces});
vm.runInContext(fs.readFileSync("stage_blocks.js","utf8"),ctx);
const {dims,entries}=JSON.parse(process.argv[2]),raw=fs.readFileSync(0);
const marker=Buffer.from("\n# Data section follows\n@1\n"),i=raw.indexOf(marker);
if(i<0)throw Error("Missing payload");
const n=Number(raw.subarray(0,i).toString("latin1").match(/byte Labels \} @1\(HxByteRLE,(\d+)\)/)[1]);
const start=i+marker.length;
const {result}=indexSections(raw.subarray(start,start+n),dims,entries,slices);
const output={};
for(const side of [3,6,12]){
 const hash=crypto.createHash("sha256");
 const {nodes,links}=ctx.blockGraph(result,dims,side,plane=>hash.update(Uint16Array.from(plane)));
 if(nodes.length>65535||require("node:os").endianness()!=="LE")throw Error("Unsupported plane encoding");
 output[side]={nodes,links,digest:hash.digest("hex")};
}
console.log(JSON.stringify(output));
