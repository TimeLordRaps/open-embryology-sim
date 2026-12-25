"""Compare cropped contact intervals to full synthetic domains with sealed edges."""
import json
import subprocess
import numpy as np
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import expm_multiply

script="""
const {middleAdaptive}=require('./src/middle_bounds');
const inputs=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(inputs.map(({crops,dims,pitch,speed,seconds})=>
 middleAdaptive(w=>crops[w],dims,1,{test:pitch},{a:1,b:0,ka:0,kb:0,speed,seconds}).cases.test)));
"""
rng=np.random.default_rng(6524)
jobs=[]
answers=[]
for shape in [(1,1,25),(5,9,23),(21,21,21)]:
    for speed,seconds in [(0,5),(1,0),(1,5),(4,8)]:
        for axis in range(3):
            if shape[2-axis]<2:continue
            data=rng.choice([0,1,2],size=shape,p=[.18,.4,.42])
            centre=np.array(shape[::-1])//2
            neighbour=centre.copy()
            neighbour[axis]-=1
            sites=[tuple(x[::-1]) for x in (centre,neighbour)]
            data[sites[0]],data[sites[1]]=1,2
            pitch=np.array([4.48,4.5,10])
            crops={}
            for width in [7,11,15,19]:
                origin=np.maximum(0,centre-width//2)
                sub=data[tuple(slice(i,i+width) for i in origin[::-1])]
                crops[width]=dict(shape=sub.shape[::-1],origin=origin.tolist(),values=sub.ravel().tolist(),
                                  centre=centre.tolist(),axis=axis)
            jobs.append(dict(crops=crops,dims=shape[::-1],pitch=pitch.tolist(),speed=speed,seconds=seconds))
            grid=np.arange(data.size).reshape(shape)
            adj=coo_matrix((data.size,data.size)).tocsr()
            for k,h in enumerate(pitch[::-1]):
                rotated=np.moveaxis(grid,k,0)
                u,v=rotated[:-1],rotated[1:]
                valid=(data.ravel()[u]!=0)&(data.ravel()[v]!=0)
                adj+=coo_matrix((np.full(valid.sum(),speed/h),(u[valid],v[valid])),shape=adj.shape)
            adj=adj+adj.T
            op=adj-diags(np.asarray(adj.sum(axis=0)).ravel())
            field=expm_multiply(seconds*op,(data.ravel()==1).astype(float)).reshape(shape)
            answers.append([field[p] for p in sites])
runs=json.loads(subprocess.check_output(['node','-e',script],input=json.dumps(jobs).encode()))
assert len(runs)==len(jobs)
for run,answer in zip(runs,answers):
    for step in run['history']:
        for v,r in zip(answer,step['intervals'],strict=True):
            assert 0<=r['low']<=v+1e-12 and v-1e-12<=r['high']<=1,(v,r)
    if run['status']=='UNRESOLVED':
        assert len(run['history'])==4
assert {r['status'] for r in runs}=={'WITHIN_TARGET','UNRESOLVED'}
print('PASS',len(jobs),'full domains',sum(len(r['history']) for r in runs),'contact pairs')
