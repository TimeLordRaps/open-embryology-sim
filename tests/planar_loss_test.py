"""Continuum benchmark for a reflecting slab with discontinuous first-order loss."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.optimize import brentq
from scipy.sparse import diags
from scipy.sparse.linalg import expm_multiply

# Lengths in micrometres, time in seconds, concentration in micromoles per litre.
DIFFUSIVITY, RATE, TIME = 10., .1, 1.
SOLVER = """
const {diffuseField,planarLossGrid}=require('./src/voxel_transport');
const jobs=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
console.log(JSON.stringify(jobs.map(j=>{
 const n=j.initial.length,dims=[1,1,1],spacing=[60,60,60];
 dims[j.axis]=n;spacing[j.axis]=j.length/n;
 const {loss,fraction}=planarLossGrid(dims,spacing,j.axis,j.cut,j.rate,0,j.mode);
 const run=diffuseField(j.initial,new Uint8Array(n).fill(1),dims,spacing,j.diffusivity,j.time,loss,"heun",1,j.steps);
 return {field:Array.from(run.field),volume:fraction.reduce((a,b)=>a+b)*spacing[j.axis],
         residual:run.residual,initial:run.initial,steps:run.steps};
})));
"""


def mode_average(cut,n,length):
    # Match concentration and derivative at the interface with unit concentration there.
    def match(decay):
        a=np.sqrt((RATE-decay)/DIFFUSIVITY)
        b=np.sqrt(decay/DIFFUSIVITY)
        return a*np.tanh(a*cut)-b*np.tan(b*(length-cut))
    upper=min(RATE,DIFFUSIVITY*(np.pi/(2*(length-cut)))**2)
    decay=brentq(match,0.,upper*(1-1e-10),xtol=1e-16)
    assert abs(match(decay))<1e-12
    a=np.sqrt((RATE-decay)/DIFFUSIVITY)
    b=np.sqrt(decay/DIFFUSIVITY)
    x=np.linspace(0,length,n+1)
    left=np.sinh(a*np.minimum(x,cut))/(a*np.cosh(a*cut))
    right=(np.sin(b*(length-cut))-np.sin(b*(length-np.maximum(x,cut))))/(b*np.cos(b*(length-cut)))
    initial=np.diff(left+right)*n/length
    assert np.all(initial>0)
    return initial,initial*np.exp(-TIME*decay)


def benchmark(length):
    jobs=[]
    targets=[]
    for cut in (20.,30.,40.):
        for n in (16,32,64,128,256):
            initial,target=mode_average(cut,n,length)
            for mode in ("centre","fractional"):
                for steps in (2048,4096):
                    jobs.append(dict(initial=initial.tolist(),axis=int(np.log2(n))%3,length=length,
                                     cut=cut,rate=RATE,diffusivity=DIFFUSIVITY,time=TIME,
                                     mode=mode,steps=steps))
                    targets.append(target)
    output=json.loads(subprocess.check_output(["node","-e",SOLVER],cwd=Path(__file__).parent.parent,input=json.dumps(jobs).encode()))
    errors={}
    restricted={}
    for j,target,r in zip(jobs,targets,output,strict=True):
        n=len(target)
        assert r["steps"]==j["steps"] and abs(r["residual"])<1e-9*r["initial"]
        if j["mode"]=="fractional":assert abs(r["volume"]-j["cut"])<1e-12
        error=np.sqrt(np.mean((np.array(r["field"])-target)**2))
        errors[j["cut"],n,j["mode"],j["steps"]]=error
        if j["steps"]==4096 and j["mode"]=="fractional":
            restricted[j["cut"],n]=np.array(r["field"]).reshape(16,-1).mean(axis=1)
    for cut in (20.,30.,40.):
        for n in (16,32,64,128,256):
            a,b=[errors[cut,n,m,4096] for m in ("centre","fractional")]
            shift=abs(b-errors[cut,n,"fractional",2048])
            assert shift<.01*b
            change=None if n==16 else np.sqrt(np.mean((restricted[cut,n]-restricted[cut,n//2])**2))
            print(length,cut,n,a,b,change)
            if n>16:assert b<errors[cut,n//2,"fractional",4096]
            if length==60 and cut!=30:assert b<a
            if length==480 and cut==40 and n==16:assert b>a
            if cut==30:assert a==b
    return errors


def uniform_start():
    # Match the atlas experiment's uniform initial field, with one flat interface.
    for length in (480.,2400.):
        jobs=[dict(initial=[1.]*n,axis=0,length=length,cut=length/2,rate=RATE,
                   diffusivity=DIFFUSIVITY,time=TIME,mode="fractional",steps=512)
              for n in (16,32,64,128,256,512,1024)]
        output=json.loads(subprocess.check_output(["node","-e",SOLVER],cwd=Path(__file__).parent.parent,input=json.dumps(jobs).encode()))
        previous=None
        changes=[]
        for result in output:
            n=len(result["field"])
            coupling=DIFFUSIVITY*(n/length)**2
            diagonal=np.full(n,-2*coupling)
            diagonal[[0,-1]]+=coupling
            diagonal[:n//2]-=RATE
            generator=diags([coupling,diagonal,coupling],[-1,0,1],shape=(n,n))
            reference=expm_multiply(TIME*generator,np.ones(n))
            assert np.max(np.abs(reference-result["field"]))<1e-5
            assert result["steps"]==512
            average=np.array(result["field"]).reshape(16,-1).mean(axis=1)
            if previous is not None:changes.append(np.sqrt(np.mean((average-previous)**2)))
            previous=average
        assert changes[1]>changes[0] and changes[-1]<changes[-2]
        print("uniform",length,list(map(float,changes)))


if __name__=="__main__":
    for length in (60.,480.):benchmark(length)
    uniform_start()

