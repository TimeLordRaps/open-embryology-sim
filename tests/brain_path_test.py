"""Four-week stress test outside the viewer limit. Compare quarter points."""
import subprocess
import numpy as np
from brain_joint_time_test import template, dice, root
from brain_time_test import GRID_JS

script=GRID_JS+r"""
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
for(const file of ['src/brain_constrain.js','src/brain_joint_time.js','src/brain_replay.js','src/brain_spatial.js'])
 vm.runInThisContext(fs.readFileSync(file,'utf8'));
const raw=fs.readFileSync(0),n=raw.length/2;
const a=new Uint8Array(raw.subarray(0,n)),b=new Uint8Array(raw.subarray(n));
const path=spatialReplay(a,b),mid=spatialMidpoint(a,b).data;
assert.throws(()=>path(1,3),RangeError);
const prior=[atlasReplay(a,mid),atlasReplay(mid,b)];
let last=path(0,40).data;
const report=path(0,40);
const jumps=prior.map(f=>f(20,20).remaining);
assert.ok(report.midpointJump<=jumps[0]&&report.endJump<=jumps[1]);
assert.equal(report.saved,jumps[0]+jumps[1]-report.midpointJump-report.endJump);
process.stdout.write(Buffer.from(new Uint32Array([...jumps,report.midpointJump,report.endJump]).buffer));
assert.deepEqual(last,a);
for(let t=1;t<=40;t++){
 const r=path(t,40),target=t<=20?mid:b;
 let changes=0;
 for(let i=0;i<n;i++){
   if(r.difference[i]!==+(r.data[i]!==r.base[i]))throw Error("overlay");
   if(last[i]!==r.data[i]){
     if(r.data[i]!==target[i])throw Error("reversal");
     changes++;
   }
 }
 if(t===20||t===40){
   assert.deepEqual(r.data,target);
   assert.equal(changes,t===20?r.midpointJump:r.endJump);
 }
 if(t===10||t===30){
   assert.deepEqual(r.data,prior[t===10?0:1](10,20).data);
   process.stdout.write(r.base);
   process.stdout.write(r.data);
 }
 last=r.data;
}
"""
if __name__=="__main__":
    maps=[template(w) for w in range(23,39)]
    scores=[[],[]]
    jumps=[]
    errors=np.zeros((2,2),dtype=np.int64)
    for i in range(12):
        raw=subprocess.check_output(["node","-e",script],cwd=root,
            input=maps[i].tobytes()+maps[i+4].tobytes())
        jumps.append(np.frombuffer(raw,dtype="<u4",count=4))
        pairs=np.frombuffer(raw,dtype=np.uint8,offset=16).reshape(2,2,*maps[i].shape)
        for k,pair in enumerate(pairs):
            truth=maps[i+1+2*k]
            scores[k].extend([[dice(x==c,truth==c) for x in pair] for c in range(1,10) if c!=4])
            errors[k]+=[np.count_nonzero(x!=truth) for x in pair]
        print("Passed",23+i,27+i,flush=True)
    print("Old midpoint/end, new midpoint/end",np.sum(jumps,axis=0))
    for k,s in enumerate(scores):
        v=np.array(s)
        print("Quarter",1+2*k,"original and spatial overlap",v.mean(axis=0),
              "worse",sum(v[:,1]<v[:,0]),"errors",errors[k])
