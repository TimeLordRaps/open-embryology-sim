"""Disjoint within-specimen screening of a fixed, reference-free grid rule."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
import subprocess
import atlas_stream
from station_stage_test import extract
import adaptive_station_benchmark as bench

script=r"""
const {adaptiveStation,stationReach,expandStationFaces}=require('./src/voxel_transport');
const jobs=JSON.parse(require("fs").readFileSync(0));
for(const {labels,spacing,width:w,label} of jobs){
 const mask=Uint8Array.from(labels,x=>x!==0),boundary=new Uint8Array(mask.length),dims=[w,w,w];
 for(let i=0;i<mask.length;i++)if(mask[i])for(const s of [1,w,w*w]){
   if(Math.floor(i/s)%w<w-1&&mask[i+s]&&labels[i]!==labels[i+s])boundary[i]=boundary[i+s]=1;
 }
 const {layers,marks}=stationReach(mask,dims,spacing,boundary);
 function run(m){
   const snapshots=[];
   const {activeCells}=adaptiveStation(mask,labels,dims,spacing,2,m,32,(_,field)=>snapshots.push(field));
   return {activeCells,snapshots};
 }
 const base=run(expandStationFaces(mask,dims,boundary)),trial=run(marks),ref=run(mask);
 function score(result){
   if(result.snapshots.length!==17)throw Error("Incomplete snapshots");
   let peak=0,squares=0,count=0;
   result.snapshots.forEach((field,t)=>field.forEach((v,i)=>{
     if(mask[i]){
       const diff=Math.abs(v-ref.snapshots[t][i]);
       peak=Math.max(peak,diff);squares+=diff*diff;count++;
     }
   }));
   return [peak,Math.sqrt(squares/count)];
 }
 console.log(JSON.stringify({label,layers,base:score(base),trial:score(trial),
   cells:[base.activeCells,trial.activeCells,ref.activeCells]}));
}
"""
if __name__=="__main__":
    rows=[]
    for key,ids in [("CS13-836",[46,47,42,41,51]),("CS23-9226",[113,68,114,112,62])]:
        payload=subprocess.check_output(["node","-e",extract,json.dumps(ids),"holdout"],
            cwd=bench.ROOT,input=atlas_stream.fetch(key,"am"))
        batch=[json.loads(line) for line in subprocess.check_output(
            ["node","-e",script],cwd=bench.ROOT,input=payload).splitlines()]
        assert [r["label"] for r in batch]==ids
        for row in batch:
            print(key,row,flush=True)
        rows.extend(batch)
    assert all(r["trial"][0]<=1e-5 and all(a<=b for a,b in zip(r["trial"],r["base"]))
               and r["cells"][1]<r["cells"][2] for r in rows)
