"""Time convergence at fixed spatial discretization, against the matrix exponential."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
import numpy as np
from scipy.sparse import diags
from scipy.sparse.linalg import expm_multiply
from adaptive_station_test import lattice
from adaptive_station_benchmark import node

script=r"""
const {adaptiveStation}=require('./src/voxel_transport');
const [mask,labels,dims,pitch,marks,diffusivity]=JSON.parse(require("fs").readFileSync(0));
function run(n,auto){
 const frames=[];
 const result=adaptiveStation(mask,labels,dims,pitch,2,marks,n,(step,mean)=>{
   if(auto||step%(n/16)===0)frames.push(Array.from(mean));
 },diffusivity,auto);
 return {steps:result.steps,frames};
}
const a=run(32,true);
console.log(JSON.stringify([a,run(2*a.steps,false),run(4*a.steps,false)]));
"""
def compare(pitch,diffusivity,full):
    z,y,x=np.indices((3,4,6))
    mask=(x!=3)|(y==1)
    labels=np.where(x+y+z<5,2,1)
    marks=mask if full else mask&(x>0)&(x<5)
    op,parent,volumes=lattice(mask,labels,marks,pitch,diffusivity)
    generator=op-diags(.1*(labels.flat[parent]==2))
    states=expm_multiply(generator,np.ones(len(parent)),start=0,stop=1,num=17)
    ref=np.array([np.bincount(parent,weights=v*volumes,minlength=mask.size) for v in states])
    runs=node(script,json.dumps([mask.ravel().tolist(),labels.ravel().tolist(),mask.shape[::-1],
                                 pitch,marks.ravel().tolist(),diffusivity]).encode())
    fields=np.array([r["frames"] for r in runs])
    assert fields.shape==(3,17,mask.size)
    errors=np.abs(fields-ref).max(axis=(1,2))
    change=np.abs(fields[1]-fields[0]).max()
    print(pitch,diffusivity,full,runs[0]["steps"],errors,change)
    assert np.all(errors[1:]<errors[:-1]/3)
    return errors[0],change

if __name__=="__main__":
    for full in [False,True]:
        for h,d in [([24,24,144],10),([6,9,14],20),([4,4,4],10),([4,4,4],20)]:
            compare(h,d,full)
