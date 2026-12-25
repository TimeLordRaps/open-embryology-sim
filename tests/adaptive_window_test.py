"""Check all nested windows against a separate reflecting line matrix."""
import json
import subprocess
import numpy as np
from scipy.linalg import expm

script = """
const {adaptiveWindow}=require('./src/voxel_transport');
const assert=require("node:assert/strict");
function run(tolerance,n=64,cut=24,method="heun",empty=false){
 const source=Uint16Array.from({length:n},(_,i)=>i<cut?2:1);
 if(empty)source.fill(0,cut+4,cut+12);
 const scope={originXYZ:[cut,0,0],dimensionsXYZ:[16,1,1],sourceDimensionsXYZ:[n,1,1]};
 return adaptiveWindow(tolerance,source,scope,source.slice(cut,cut+16),1,new Set([0]),
   [1,1,1],1,1,0,0,30,method,1,()=>{});
}
for(const bad of [NaN,0,-1,Infinity])assert.throws(()=>run(bad),RangeError);
assert.equal(run(1,32,8).adaptive.status,"UNKNOWN");
assert.match(run(1,32,8).adaptive.reason,/source edges/);
assert.match(run(1e-18).adaptive.reason,/roundoff/);
assert.match(run(1,64,24,"heun",true).adaptive.reason,/No included/);
assert.equal(run(1,64,24,"euler").adaptive.history.length,2);
const check=run(1e-9);
assert.equal(check.adaptive.history.length,3);
assert.equal(check.adaptive.status,"UNKNOWN");
// Alternating labels have a persistent time error even when distant cuts barely matter.
const alternating=Uint16Array.from({length:64},(_,i)=>1+i%2);
const alternatingRun=tolerance=>adaptiveWindow(tolerance,alternating,
 {originXYZ:[24,0,0],dimensionsXYZ:[16,1,1],sourceDimensionsXYZ:[64,1,1]},
 alternating.slice(24,40),1,new Set([0]),[1,1,1],1,1,0,0,.3,"euler",1,()=>{});
const experiment=alternatingRun(1e-5);
const unresolved=alternatingRun(1e-7);
const bounded=adaptiveWindow(1e-4,alternating.slice(8,56),
 {originXYZ:[16,0,0],dimensionsXYZ:[16,1,1],sourceDimensionsXYZ:[48,1,1]},
 alternating.slice(24,40),1,new Set([0]),[1,1,1],1,1,0,0,.3,"euler",1,()=>{});
assert.equal(bounded.adaptive.status,"WITHIN_TOLERANCE");
assert(bounded.adaptive.levels.every(l=>l.history.length===2));
assert.equal(unresolved.adaptive.status,"UNKNOWN");
assert.match(unresolved.adaptive.reason,/refinement limit/);
assert.equal(experiment.adaptive.status,"WITHIN_TOLERANCE");
assert(experiment.adaptive.levels[0].history.slice(-2).every(r=>r.changeFromPrevious<=1e-5&&
  r.coarseChangeFromPrevious<=1e-5&&r.temporalMaximum>1e-5));
console.log(JSON.stringify([check.adaptive,experiment.adaptive]));
"""
report,alternating=json.loads(subprocess.check_output(["node","-e",script]))
previous=np.ones(8)
for row in report["history"]:
    pad=row["pad"]
    n=16+2*pad
    gradient=np.diff(np.eye(n),axis=0)
    field=expm(-30*gradient.T@gradient)@np.r_[np.full(pad,3.),np.ones(n-pad)]
    core=field[pad+4:pad+12]
    delta=np.max(np.abs(core-previous))
    print(n,row["changeFromPrevious"],delta)
    assert abs(row["changeFromPrevious"]-delta)<1e-5
    assert abs(row["changeFromOriginal"]-np.max(abs(core-1)))<1e-5
    def paired_field(steps):
        A=-30*(gradient.T@gradient)/steps
        update=np.eye(n)+A+A@A/2
        return (np.linalg.matrix_power(update,steps)@np.r_[np.full(pad,3.),np.ones(n-pad)])[pad+4:pad+12]
    temporal=np.abs(paired_field(report["coarseSteps"])-paired_field(report["fineSteps"]))
    assert abs(temporal.max()-row["temporalMaximum"])<1e-12
    x,y,z=row["temporalPeakSourceXYZ"]
    assert y==z==0 and abs(temporal[x-28]-temporal.max())<1e-12
    previous=core
levels=alternating["levels"]
assert 1<len(levels)<=9
for prev,current in zip(levels,levels[1:]):
    assert current["coarseSteps"]==prev["fineSteps"]
    for a,b in zip(prev["history"],current["history"]):
        assert a["changeFromPrevious"]==b["coarseChangeFromPrevious"]
    assert current["cumulativeCellSteps"]-prev["cumulativeCellSteps"]==current["fineSteps"]*(16+sum(r["dimensionsXYZ"][0] for r in current["history"]))
for row in alternating["history"][-2:]:
    assert max(row[k] for k in ("temporalMaximum","coarseChangeFromPrevious","changeFromPrevious"))<=1e-5
# Full independent alternating-line reference for the final expanded domain.
n=alternating["history"][-1]["dimensionsXYZ"][0]
gradient=np.diff(np.eye(n),axis=0)
initial=np.tile([1.,3.],n//2)
exact=expm(-.3*gradient.T@gradient)@initial
def field(steps):
    return np.linalg.matrix_power(np.eye(n)-(.3/steps)*gradient.T@gradient,steps)@initial
core=slice(n//2-4,n//2+4)
errors=[np.max(abs(field(l["fineSteps"])-exact)[core]) for l in levels]
assert all(a>b for a,b in zip(errors,errors[1:])) and errors[-1]<1e-5
assert abs(np.max(abs(field(alternating["fineSteps"])-field(alternating["coarseSteps"]))[core])-row["temporalMaximum"])<1e-10
print("alternating line fine steps",alternating["fineSteps"],"reference error",errors[0],errors[-1])

