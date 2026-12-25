from brain_joint_time_test import template,invariants,dice,root
from brain_time_test import GRID_JS
import numpy as np
import subprocess

script=GRID_JS+r"""
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
for(const file of ['src/brain_constrain.js','src/brain_joint_time.js','src/brain_replay.js'])
 vm.runInThisContext(fs.readFileSync(file,'utf8'));
const raw=fs.readFileSync(0),n=raw.length/2,a=new Uint8Array(raw.subarray(0,n)),b=new Uint8Array(raw.subarray(n));
const f=atlasReplay(a,b),baseline=atlasReplay(a,b,brainGrid().width,brainGrid().height,false);
let last=f(0,40).data;
assert.deepEqual(last,a);
for(let t=1;t<=40;t++){
 const r=f(t,40);
 if(t<=20)assert.deepEqual(r.data,baseline(t,40).data);
 let changes=0;
 for(let i=0;i<n;i++)if(r.data[i]!==last[i]){
   if(last[i]!==a[i]||r.data[i]!==b[i])throw Error("Reversal");
   changes++;
 }
 if(t===40)assert.equal(changes,r.remaining);
 else {
   const rate=(r.changed-r.recovery.recovered)/39+(t>20?r.recovery.recovered/19:0);
   assert.ok(Math.abs(changes-rate)<=1);
 }
 last=r.data;
}
assert.deepEqual(last,b);
for(const steps of [2,3,20]){
 const halfway=Math.floor(steps/2);
 if(halfway<steps-1)assert.deepEqual(f(halfway,steps).data,baseline(halfway,steps).data);
 assert.equal(f(steps-1,steps).accepted,f(steps,steps).changed);
}
const mid=f(20,40);
const final=f(39,40),previous=baseline(39,40);
assert.equal(previous.remaining-final.remaining,mid.recovery.recovered);
assert.ok(final.remaining<=previous.remaining);
if(mid.recovery.settled)assert.equal(Object.values(mid.recovery.reasons).reduce((a,b)=>a+b,0),final.remaining);
for(let i=0;i<n;i++)if(previous.data[i]!==a[i])assert.equal(final.data[i],previous.data[i]);
process.stdout.write(mid.data);
process.stdout.write(baseline(20,40).data);
process.stdout.write(final.data);
process.stdout.write(previous.data);
"""
scores=[]
jumps=[]
a,truth=template(23),template(24)
for week in range(24,38):
    b=template(week+1)
    output=subprocess.check_output(["node","-e",script],input=a.tobytes()+b.tobytes(),cwd=root)
    mid,old,end,previous=np.frombuffer(output,dtype=np.uint8).reshape(4,*a.shape)
    assert invariants(a)==invariants(mid)==invariants(end)
    jumps.append([(v!=b).sum()/(a!=b).sum() for v in (previous,end)])
    scores.extend([[dice(v==c,truth==c) for v in (old,mid)] for c in range(1,10) if c!=4])
    print(week,np.mean(scores[-8:],axis=0),jumps[-1],flush=True)
    a,truth=truth,b
values=np.array(scores)
print("Original replay, extended replay, worse",values.mean(axis=0),sum(values[:,1]<values[:,0]))
print("Endpoint fraction mean, range",np.mean(jumps,axis=0),np.min(jumps,axis=0),np.max(jumps,axis=0))
