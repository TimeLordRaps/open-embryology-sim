"""Stiff synthetic graphs with unequal volumes and isolated nodes."""
import json,subprocess
from pathlib import Path
import numpy as np
from scipy.linalg import expm
rng=np.random.default_rng(59)
cases=[]
expected=[]
for n in [5,9,19]:
    for k in range(4):
        v=rng.uniform(.1,1,n)
        pairs=[(i,i+1) for i in range(n-2)]+[(0,n-2)]
        rates=rng.uniform(.01,1,len(pairs))
        rates[0]=10000+1000*k
        m=np.zeros((n,n))
        for (i,j),r in zip(pairs,rates):
            m[i,j]=m[j,i]=r
        m-=np.diag(m.sum(1))
        start=np.zeros(n)
        start[[0,n-2]]=1
        expected.append(expm(m/v[:,None])@start)
        cases.append(dict(source=[0,n-2],volumes=v.tolist(),codes=list(range(n)),
                          edges=[[i,j,float(r)] for (i,j),r in zip(pairs,rates)]))
js="""const {pieceEvolution}=require('./src/stage_evolution');
const inputs=JSON.parse(require('fs').readFileSync(0));
console.log(JSON.stringify(inputs.map(net=>pieceEvolution(net,1,1,1))))"""
results=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(cases).encode(),cwd=Path(__file__).parent.parent))
worst=0
for result,ref in zip(results,expected,strict=True):
    assert result['mode']=='chebyshev'
    assert result['concentration'][-1]==0 and result['residual']<1e-10
    worst=max(worst,max(abs(ref-result['concentration'])))
assert worst<1e-9
print('PASS',len(cases),'stiff graphs, maximum discrepancy',worst)
