"""Independent comparison of 10 hidden cells by dense symmetric eigensolves."""
import numpy as np
from scipy.stats import skellam
from itertools import product
import json,subprocess

def maxima(h):
    # Same 1024 internal fillings, nine endpoint pairs.
    middle=np.array(list(product((0,1),repeat=10)),bool)
    ends=[(1,0),(0,1),(1,1)]
    for start,end in product(ends,repeat=2):
        masks=np.ones((len(middle),14),bool)
        masks[:,:2]=start
        masks[:,-2:]=end
        masks[:,2:-2]=middle
        matrices=np.zeros((len(masks),14,14))
        for i in range(14):
            for j,d in ((i+1,0),(i+2,2)):
                if j>=14 or (d==0 and i%2):continue
                rate=(masks[:,i]&masks[:,j])*(10/h[d]**2)
                matrices[:,i,j]=matrices[:,j,i]=rate
                matrices[:,i,i]-=rate
                matrices[:,j,j]-=rate
        vals,vec=np.linalg.eigh(matrices)
        start_projection=vec[:,:2,:].sum(axis=1)
        end_projection=vec[:,-2:,:].sum(axis=1)
        fractions=(start_projection*end_projection*np.exp(vals)).sum(axis=1)/sum(start)
        yield masks, fractions

cases=[]
truth=[]
for h in ([2,3,4],[1,3,1],[4,2,1]):
    for masks,f in maxima(h):
        for i in (0,-1):
            cases.append([masks[i].astype(int).tolist(),[2,1,7],[0,0,3],1,2,[0,6],h])
        truth.append((f.max(),f[-1]))
js="""
const {sectionPath}=require('./src/section_path'),{diffuseField}=require('./src/voxel_transport');
console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(a=>
 sectionPath(...a,diffuseField).evidence.transport)))
"""
results=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(cases),text=True))
old,new=[],[]
for case,(peak,witness),a,b in zip(cases[::2],truth,results[::2],results[1::2],strict=True):
    cells,_,_,_,_,_,h=case
    half=10/h[0]**2+10/h[2]**2
    distance=2*skellam.sf(5,half,half)*np.sqrt(sum(cells[-2:])/sum(cells[:2]))
    assert abs(min(1,distance)-a['staticMaximum']['distanceUpper'])<2e-11
    assert a==b and 'jumpMass' not in a
    m=a['staticMaximum']
    assert m['hiddenCells']==10 and m['method']=='FULL_FILL_WITNESS'
    assert abs(m['lower']-witness)<2e-11
    assert m['lower']<=peak+1e-13 and peak<=a['upper']+1e-13
    assert a['upper']==min(m['pairedUpper'],m['spectralUpper'],m['distanceUpper'],a['relaxedUpper'])
    old.append(a['relaxedUpper']-peak)
    new.append(a['upper']-peak)
assert all(y<=x for x,y in zip(old,new))
assert any(y<x-1e-6 for x,y in zip(old,new))
print('endpoint cases',len(new),'improved',sum(x-y>1e-6 for x,y in zip(old,new)))
print('mean excess',np.mean(old),np.mean(new),'worst',max(old),max(new))
