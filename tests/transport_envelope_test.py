"""Enumerate static masks and solve symmetric diffusion by eigendecomposition."""
import numpy as np
from itertools import product
import json,subprocess

def exact(a,h):
    size=len(a)
    q=np.zeros((size,size))
    for i in range(size):
        for j,d in [(i+1,0),(i+2,2)]:
            if j>=size or (not d and i%2) or not (a[i] and a[j]):
                continue
            rate=10/h[d]**2
            q[i,j]=q[j,i]=rate
            q[i,i]-=rate
            q[j,j]-=rate
    e,v=np.linalg.eigh(q)
    x=np.zeros(size)
    x[:2]=a[:2]
    y=v@(np.exp(e)*(v.T@x))
    return y[-2:].sum()/x.sum()

cases=[]
for depth in range(2,6):
    for a in product((0,1),repeat=depth*2):
        if any(a[:2]) and any(a[-2:]):
            cases.append([a,[2,1,depth],[0,0,1],1,2,[0,depth-1],[2,3,4]])
js="""
const {sectionPath}=require('./src/section_path'),{diffuseField}=require('./src/voxel_transport');
console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(a=>
 sectionPath(...a,diffuseField).evidence)))
"""
results=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(cases),text=True))
bounds={}
for case,r in zip(cases,results,strict=True):
    a,d,_,_,_,_,h=case
    truth=exact(a,h)
    known={0,d[2]-1}
    previous=1
    for step in [r]+r['adaptive']:
        if 'plane' in step:known.add(step['plane'])
        t=step['transport']
        assert t['status'] in ('NUMERICAL','ZERO')
        assert 0<=t['lower']<=t['upper']<=previous+2e-11
        assert t['lower']-1e-13<=truth<=t['upper']+1e-13
        assert t['tail']<=1e-12
        previous=t['upper']
        key=tuple((i,a[2*i:2*i+2]) for i in sorted(known))
        prior,values=bounds.setdefault(key,(t,[]))
        assert prior==t
        values.append(truth)
    assert t['upper']-t['lower']<3e-11
for key,(t,values) in bounds.items():
    if len(values)==1 or t['status']=='ZERO':
        continue
    peak=t['staticMaximum']
    assert peak['method']=='ENUMERATED'
    assert peak['evaluated']==len(values)==2**peak['hiddenCells']
    assert t['upper']<=t['relaxedUpper']
    assert peak['lower']<=max(values)+1e-13<=peak['upper']+1e-13
    observed=dict(key)
    bits=iter(peak['witnessBits'])
    reconstructed=[]
    for k in range(max(observed)+1):
        reconstructed.extend(observed[k] if k in observed else [next(bits),next(bits)])
    assert next(bits,None) is None
    assert abs(exact(reconstructed,[2,3,4])-max(values))<3e-11
slack=[t['upper']-max(v) for t,v in bounds.values() if len(v)>1]
assert max(slack)<3e-11
print(len(cases),'masks',len(bounds),'observations',len(slack),'partial cases, max excess',max(slack))
