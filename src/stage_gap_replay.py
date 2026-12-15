"""Explicitly rebuild the stage 23 gap that changed the forecast ranking."""
import hashlib
import json
import re
import subprocess
from atlas_boundary import ROOT, fetch
from atlas_6524 import read

DIRECT=r"""
const {stageFaces}=require("./stage_faces"),{slices}=require("./slice_decode");
const {dims,entries,specimen}=JSON.parse(process.argv[1]),[w,h,d]=dims;
const bytes=require("fs").readFileSync(0),marker=Buffer.from("# Data section follows\n@1\n");
const start=bytes.indexOf(marker)+marker.length;
const size=Number(bytes.subarray(0,start).toString("latin1").match(/byte Labels.*HxByteRLE,(\d+)/)[1]);
const scan=stageFaces(dims);
let prior;
slices(bytes.subarray(start,start+size),w*h,d,(plane,z)=>{
 if(specimen==="CS23-9226"){
   if(z===120)prior=plane.slice();
   if(z>=121&&z<=136)return scan.visit(prior,z);
   if(z>=137&&z<=152)return;
   if(z===153)for(let missing=137;missing<=152;missing++)scan.visit(plane,missing);
 }
 scan.visit(plane,z);
});
const faces=scan.result();
console.log(JSON.stringify(Object.fromEntries(Object.keys(entries).map(k=>[k,faces[k]]))));
"""

def main():
    cases={}
    for name in ("src/guided_catalog.js","src/guided_middle.js"):
        text=(ROOT/name).read_text(encoding="utf8")
        cases.update(json.JSONDecoder().raw_decode(text[text.index("{"):])[0]["catalog"])
    stages=[]
    for code in ("CS13-836","CS18-6524","CS23-9226"):
        raw=read("am") if code=="CS18-6524" else fetch(code,"am")
        case=cases[hashlib.sha256(raw).hexdigest()]
        assert case["specimen"]==code
        faces=json.loads(subprocess.check_output(["node","-e",DIRECT,json.dumps(case)],input=raw,cwd=ROOT))
        box=list(map(float,re.search(rb"BoundingBox ([-+0-9.eE ]+),",raw[:262144])[1].split()))
        pitch=[(box[2*i+1]-box[2*i])/(d-1) for i,d in enumerate(case["dims"])]
        stages.append([case["entries"],faces,pitch])
    score=r"""
const {contactShares,contactPrediction,contactScore}=require("./stage_contact_forecast");
const [a,b,c]=JSON.parse(require("fs").readFileSync(0,"utf8")).map(args=>contactShares(...args));
const r=contactScore(contactPrediction(a,b),c);
console.log(JSON.stringify([r.rows.length,100*r.trend,100*r.persistence,100*(r.trend-r.persistence)]));
"""
    values=json.loads(subprocess.check_output(["node","-e",score],input=json.dumps(stages).encode(),cwd=ROOT))
    print("Pairs, trend error, persistence error, difference in percentage points",values)
    assert values[0]==45 and abs(values[3]+0.00035654)<5e-9

if __name__=="__main__":
    main()
