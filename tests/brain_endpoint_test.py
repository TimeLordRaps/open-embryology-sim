"""Independent component and contact comparison for every viewer interval."""
from brain_joint_time_test import template,invariants,root
from brain_time_test import GRID_JS
import numpy as np
import json,subprocess

script=GRID_JS+r"""
const fs=require('fs'),vm=require('vm');
for(const file of ['src/brain_connect.js','src/brain_endpoint.js'])
 vm.runInThisContext(fs.readFileSync(file,'utf8'));
const raw=fs.readFileSync(0),n=raw.length/2;
console.log(JSON.stringify(endpointAudit(new Uint8Array(raw.subarray(0,n)),new Uint8Array(raw.subarray(n)))));
"""
def compare(a,b):
    return json.loads(subprocess.check_output(['node','-e',script],cwd=root,input=a.tobytes()+b.tobytes()))

if __name__=='__main__':
    maps={i:template(i) for i in range(23,39)}
    signatures={}
    for i,a in maps.items():
        contacts,groups=invariants(a)
        signatures[i]=dict(contacts=sorted(contacts),groups=[g[0] for g in groups])
    edge=np.ones(a.shape,dtype=bool)
    edge[1:-1,1:-1,1:-1]=False
    for gap in [1,2]:
        totals=[]
        for i in range(23,39-gap):
            a,b=maps[i],maps[i+gap]
            r=compare(a,b)
            assert r['before']==signatures[i] and r['after']==signatures[i+gap]
            assert r['fixed']==np.count_nonzero((a!=b)&edge)
            assert r['minimum']<=np.count_nonzero(a!=b)
            totals.append([r['minimum']>0,r['minimum'],r['fixed'],r['disjoint'],len(r['gained']),len(r['lost'])])
            print(i,i+gap,totals[-1],flush=True)
        print('gap, conflicts, lower bound, fixed, matched, gained, lost',gap,np.sum(totals,axis=0))
