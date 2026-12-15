"use strict";
const {cases}=require("./trajectory");
const {measurements,scanReading}=require("./growth");
const {visitRecord}=require("./continuity");
const {saveProjection,compareProjection}=require("./saved_forecast");
function checkRecalculation(original,computed,path=""){
 if(original===computed)return;
 if(typeof computed==="number"&&Number.isFinite(original)&&
   /^\.(snapshot\.forecast\.\d+|review\.(issued\.\d+\.grids\.\d+\.points\.\d+|checks\.\d+))\.(low|high)$/.test(path)
   &&Math.abs(original-computed)<=1e-12)return;
 if(!computed||typeof computed!=="object"||!original||typeof original!=="object"||
   Array.isArray(original)!==Array.isArray(computed)||
   JSON.stringify(Object.keys(original))!==JSON.stringify(Object.keys(computed)))
   throw Error("Replay mismatch at "+path);
 for(const key of Object.keys(computed))checkRecalculation(original[key],computed[key],path+"."+key);
}
function replayHistory(record){
 const person=cases.find(p=>p.name===record.snapshot.caseName);
 if(!person||!measurements.includes(record.snapshot.metric)||!Array.isArray(record.plans))
   throw Error("Unknown replay input");
 const computed=visitRecord(person,record.index,record.snapshot.metric,record.snapshot.hour,record.plans,scanReading);
 checkRecalculation(record,computed);
 return person;
}
function verifyComparison(raw){
 const saved=JSON.parse(raw);
 if(saved?.format!=="fictional-comparison-1"||saved.outcome?.version!=="0.14.0")
   throw Error("Expected a scored fictional comparison.");
 const {source,target}=saved.forecast;
 const person=replayHistory(source);
 replayHistory(saved.outcome);
 const forecast=saveProjection(source,person.visits.map(v=>v[0]),target.week,target.step);
 const outcome=saved.outcome;
 const result=compareProjection(forecast,outcome);
 if(result.status!=="Scored"||JSON.stringify({format:saved.format,forecast,outcome,result})!==JSON.stringify(saved))
   throw Error("Outcome or score did not match the saved projection.");
 return result;
}
if(require.main===module){
 const fs=require("node:fs");
 try{
   const path=process.argv[2];
   if(!path||process.argv.length!==3)throw Error("Usage: node verify_comparison.js <comparison-file>");
   const stats=fs.statSync(path);
   if(!stats.isFile()||stats.size>196608)throw Error("Expected a local comparison file up to 192 kibibytes.");
   const result=verifyComparison(fs.readFileSync(path,"utf8"));
   console.log("Local numerical replay matched within 1e-12 millimetres for simulated bounds. No independent timing or clinical evidence.",result);
 }catch(error){
   console.error("Could not verify the comparison.",error.message);
   process.exitCode=1;
 }
}
module.exports={verifyComparison};
