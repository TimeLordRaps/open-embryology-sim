"""Check the local browser calculation against full masked matrix exponentials."""
import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.sparse import diags
from scipy.sparse.linalg import expm_multiply
from adaptive_station_test import lattice

def probe(labels, pitch, index, *extra):
    args=[(labels!=0).ravel().tolist(),labels.ravel().tolist(),labels.shape[::-1],pitch,2,index,*extra]
    script="""const {stationProbe}=require('./src/voxel_transport');
    console.log(JSON.stringify(stationProbe(...JSON.parse(require('fs').readFileSync(0,'utf8')))))"""
    return json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode(),
                                               cwd=Path(__file__).parent.parent))

labels=np.array([[[2,1,0],[0,2,1]],[[1,0,1],[2,2,2]]])
pitch=[17,25,39]
mask=labels!=0
reports=[probe(labels,pitch,i) for i in (0,4,11)]
shared=probe(labels,pitch,4,[0,None,4,11,4],2)
assert shared["slots"]==[2,None,0,1,0] and shared["covered"]==4
assert shared["work"]<sum(r["work"] for r in reports)
for level,n in enumerate((2,4,8)):
    graph,source,volume=lattice(mask,labels,mask,pitch,subdivisions=n)
    generator=graph-diags(.1*(labels.flat[source]==2))
    state=expm_multiply(generator,np.ones(len(source)),start=0,stop=1,num=17)
    for report,i in zip(reports,(0,4,11)):
        expected=state[:,source==i].mean(axis=1)
        slot=shared["slots"][[0,2,3][(0,4,11).index(i)]]
        np.testing.assert_allclose(shared["byLevel"][level][slot],expected,rtol=0,atol=2e-14)
        np.testing.assert_allclose(report["values"][level],expected,rtol=0,atol=2e-14)
assert probe(labels,[4]*3,0)["status"]=="UNKNOWN"
formerly_limited=probe(np.full((24,16,16),2),[12]*3,3208)
assert formerly_limited["status"]=="SOLVED"
assert sum(np.prod(p["size"])*(p["jumps"]+1) for p in formerly_limited["plans"])>30_000_000
assert formerly_limited["work"]<=30_000_000
assert probe(np.full((32,32,32),2),[11]*3,16912)["reason"]=="reference work limit"



# A far point cannot fit. A later adjacent point and a repeated position still fit.
limited=probe(np.full((24,16,16),2),[24,24,144],3208,[3208,0,3209,3208,None],0)
assert limited["slots"]==[0,None,1,0,None],limited["slots"]
assert limited["work"]<=30_000_000


# Count the clipped halo directly, independently of the worker histogram.
for plan in limited["plans"]:
    n=plan["n"]
    axes=[]
    for first,length,lo,hi in zip(plan["start"],plan["size"],[8,8,12],[9,8,12]):
        x=np.arange(first,first+length)
        axes.append(np.maximum(0,np.maximum(lo*n-x,x-(hi+1)*n+1)))
    distance=axes[0][:,None,None]+axes[1][None,:,None]+axes[2][None,None,:]
    assert (distance<=plan["jumps"]).sum()==plan["cells"]
    assert np.maximum(0,plan["jumps"]+1-distance).sum()==plan["visits"]
assert sum(p["visits"] for p in limited["plans"])==limited["work"]

# Nonuniform labels and internal holes crossing packed row boundaries.
rng=np.random.default_rng(134)
labels=rng.integers(0,3,size=(6,7,8))
labels.flat[195]=2
mask=labels!=0
pitch=[54,65,80]
packed=probe(labels,pitch,195)
for level,n in enumerate((2,4,8)):
    plan=packed["plans"][level]
    assert plan["cells"]<np.prod(plan["size"])
    graph,source,_=lattice(mask,labels,mask,pitch,subdivisions=n)
    generator=graph-diags(.1*(labels.flat[source]==2))
    state=expm_multiply(generator,np.ones(len(source)),start=0,stop=1,num=17)
    np.testing.assert_allclose(packed["values"][level],state[:,source==195].mean(axis=1),atol=2e-14,rtol=0)
print("PASS masked exponentials, packed rows, work counts and budget exclusions")

# Four dispersed corners fit before the batch cap. Repeated positions share one slot.
batch_script="""
const {routeProbes}=require('./src/voxel_transport');
const mask=new Uint8Array(32768).fill(1),labels=new Uint8Array(32768).fill(2);
labels[1]=1;
const solve=(route,k)=>routeProbes(mask,labels,[32,32,32],[12,12,12],2,route,k);
console.log(JSON.stringify([solve([0,31,992,1023,31744,31775,32736,32767,0,null],0),
                            solve([0,null,31,992,0],2)]));
"""
partial,complete=json.loads(subprocess.check_output(["node","-e",batch_script],cwd=Path(__file__).parent.parent))
assert partial["coverageStatus"]=="PARTIAL" and partial["reason"]=="batch limit"
assert partial["slots"]==[0,1,2,3,None,None,None,None,0,None]
assert partial["covered"]==5 and partial["eligible"]==9
assert complete["coverageStatus"]=="COMPLETE" and complete["eligible"]==4
assert complete["slots"]==[1,None,0,2,1]
assert complete["values"]==[series[0] for series in complete["byLevel"]]
np.testing.assert_array_equal(np.array(complete["byLevel"])[:,1],partial["values"])
assert complete["peak"]>0 and complete["peak"]==partial["peak"]
print("PASS batch cap, duplicates, missing positions and ring preservation")
