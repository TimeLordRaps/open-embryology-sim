"""Compare streamed piece transport with an independent dense grid reconstruction."""
import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.linalg import expm
from scipy.ndimage import label

rng=np.random.default_rng(140)
cases=[]
for i in range(24):
    grid=rng.integers(0,4,size=(3,4,5))
    grid[0,0,0]=1
    cases.append(dict(dims=list(grid.shape[::-1]),step=[2,3,5],values=grid.flatten().tolist()))
script="""
const {boundaryRows}=require('./src/sequence_surface');
const {pieceModelGraph:pieceGraph,pieceStep}=require('./src/stage_network');
const output=JSON.parse(require('fs').readFileSync(0)).map(model=>{
 const counts=[0,0,0,0];
 for(const id of model.values)counts[id]++;
 const decoder=boundaryRows(model.dims,counts);
 for(const id of model.values)decoder.push(id,1);
 const surfaces=decoder.result(),graph=pieceGraph({...model,surfaces,counts},1);
 return {seeds:surfaces.flatMap(s=>(s.pieces||[]).map(p=>p[0])),
   supplied:[32,64,128].map(n=>{
     const r=pieceStep(graph,.25,.2,n,null,[.8,.15],[.7,1]);
     return {c:Array.from(r.c),input:r.supplied,removed:r.removed};
   }),
   reactive:[32,64,128].map(n=>{
     const r=pieceStep(graph,.25,.2,n,null,[.8,.15]);
     return {c:Array.from(r.c),used:Array.from(r.consumed)};
   }),
   results:[32,64,128].map(n=>Array.from(pieceStep(graph,.25,.2,n).c))};
});
console.log(JSON.stringify(output));
"""
out=json.loads(subprocess.check_output(['node','-e',script],input=json.dumps(cases).encode(),cwd=Path(__file__).parent.parent))
errors=[]
reactive_errors=[]
supply_errors=[]
for case,result in zip(cases,out,strict=True):
    grid=np.array(case['values']).reshape(case['dims'][::-1])
    ids=np.zeros_like(grid)
    seeds=[]
    for code in (1,2,3):
        components,count=label(grid==code)
        for j in range(1,count+1):
            seeds.append(int(np.flatnonzero(components==j)[0]))
            ids[components==j]=len(seeds)
    assert sorted(seeds)==sorted(result['seeds'])
    spacing=np.array(case['step'][::-1])
    volumes=np.bincount(ids.ravel(),minlength=len(seeds)+1)[1:]*spacing.prod()
    contacts=np.zeros((len(seeds),len(seeds)))
    for axis in range(3):
        planes=np.moveaxis(ids,axis,0)
        for a,b in zip(planes[:-1].flat,planes[1:].flat):
            if a and b and a!=b:
                contacts[a-1,b-1]+=spacing.prod()/spacing[axis]
                contacts[b-1,a-1]+=spacing.prod()/spacing[axis]
    op=(contacts-np.diag(contacts.sum(1)))/volumes[:,None]
    initial=(grid.ravel()[seeds]==1).astype(float)
    exact=expm(.25*.2*np.cbrt(grid.size*spacing.prod())*op)@initial
    rates=np.diag(np.where(initial==1,.8,.15))
    zeros=np.zeros_like(rates)
    augmented=np.block([[.2*np.cbrt(grid.size*spacing.prod())*op-rates,zeros],[rates,zeros]])
    full=expm(.25*augmented)@np.concatenate([initial,np.zeros_like(initial)])
    concentration,consumed=np.split(full,2)
    used=np.bincount(grid.ravel()[seeds],weights=consumed*volumes/(volumes@initial),minlength=4)
    ordered=concentration[[seeds.index(k) for k in result['seeds']]]
    reactive_errors.append([[np.max(np.abs(r['c']-ordered)),np.max(np.abs(r['used']-used))] for r in result['reactive']])
    # Capacity cannot bind here, since 0.7 * 0.25 < 1. Add a constant
    # coordinate for the affine source and integrate input and uptake.
    n=len(seeds)
    system=np.zeros((n+3,n+3))
    feed=.7*initial
    system[:n,:n]=augmented[:n,:n]-np.diag(feed)
    system[:n,-1]=feed
    system[n,:n]=-volumes*feed/(volumes@initial)
    system[n,-1]=volumes@feed/(volumes@initial)
    system[n+1,:n]=volumes@rates/(volumes@initial)
    reference=expm(.25*system)@np.r_[initial,0.,0.,1.]
    ranked=reference[[seeds.index(k) for k in result['seeds']]]
    supply_errors.append([[np.max(abs(r['c']-ranked)),abs(r['input']-reference[n]),abs(r['removed']-reference[n+1])] for r in result['supplied']])
    expected=exact[[seeds.index(k) for k in result['seeds']]]
    errors.append(np.max(np.abs(np.array(result['results'])-expected),axis=1))
worst=np.max(errors,axis=0)
print('Maximum piece concentration error at 32, 64 and 128 steps',worst)
assert worst[-1]<1e-4 and np.all(worst[:-1]>3.8*worst[1:])

uptake_worst=np.max(reactive_errors,axis=0)
print('Uptake error for concentrations and consumed shares at 32, 64 and 128 steps',uptake_worst)
assert np.all(uptake_worst[-1]<1e-5) and np.all(uptake_worst[:-1]>3.8*uptake_worst[1:])

supply_worst=np.max(supply_errors,axis=0)
print('Maximum concentration, input and uptake errors with replenishment',supply_worst)
assert np.all(supply_worst[-1]<1e-5) and np.all(supply_worst[:-1]>3.8*supply_worst[1:])
