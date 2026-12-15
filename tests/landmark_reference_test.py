"""Independent singular value decomposition check for leave-one-out camera fits."""
import json
from pathlib import Path
import subprocess
import numpy as np

solver = """
const {multiAlign}=require('./src/landmark');
const pairs=JSON.parse(require('fs').readFileSync(0,'utf8'));
const results=pairs.map(pair=>{
 const names=pair[0].map((_,i)=>String(i));
 const ids=new Map(names.map((n,i)=>[n,i]));
 return multiAlign(pair.map(centers=>({centers,ids,dims:[100,100,100],steps:[1,1,1]})),names)
   .residuals.map(r=>[r.error,r.baseline]);
});
process.stdout.write(JSON.stringify(results));
"""

def reference(pair):
    rows=[]
    for i in range(pair.shape[1]):
        train=np.delete(pair,i,axis=1)
        mean=train.mean(axis=1,keepdims=True)
        radius=np.sqrt(np.mean(np.sum((train-mean)**2,axis=2),axis=1))
        a,b=(train-mean)/radius[:,None,None]
        left,_,right=np.linalg.svd(a.T@b)
        rotation=left@np.diag([1.,1.,np.sign(np.linalg.det(left@right))])@right
        x,y=(pair[:,i]-mean[:,0])/radius[:,None]
        rows.append([np.linalg.norm(x@rotation-y),np.linalg.norm(x-y)])
    return rows

def check(pairs):
    actual=json.loads(subprocess.check_output(["node","-e",solver],input=json.dumps(pairs.tolist()),
        text=True,cwd=Path(__file__).resolve().parent.parent))
    expected=np.array([reference(p) for p in pairs])
    np.testing.assert_allclose(actual,expected,rtol=1e-10,atol=1e-10)
    print("Maximum absolute difference",np.max(np.abs(actual-expected)))

if __name__=="__main__":
    rng=np.random.default_rng(219)
    pairs=rng.normal(size=(50,2,14,3))
    pairs[:,1]*=np.array([3.,1.,.5])
    pairs[:,1]+=15
    check(pairs)
