"""Compare held-out handedness errors and two-label exchanges without altering labels."""
import itertools, json, subprocess
from pathlib import Path
import numpy as np
from atlas_6524 import read
from atlas_stream import fetch

def residuals(pair, held, parity=1):
    keep=np.ones(pair.shape[1],bool)
    keep[held]=False
    centered=pair-pair[:,keep].mean(axis=1,keepdims=True)
    radii=np.sqrt((centered[:,keep]**2).sum(axis=2).mean(axis=1))
    a,b=centered/radii[:,None,None]
    u,s,vt=np.linalg.svd(a[keep].T@b[keep])
    sign=parity*np.sign(np.linalg.det(u@vt))
    if s[1]+sign*s[2]<1e-6:
        raise ValueError("Nonunique fit")
    return a[held]@u@np.diag([1,1,sign])@vt,b[held]

def audit(run):
    names=run["names"]
    pair=np.array(run["pair"])
    d=run["diagnostic"]
    errors=[]
    for k in range(len(names)):
        errors.append([np.linalg.norm(a-b) for a,b in
                       (residuals(pair,[k],sign) for sign in (1,-1))])
    np.testing.assert_allclose(d["errors"],errors,rtol=0,atol=1e-9)
    np.testing.assert_allclose(d["scores"],np.sqrt(np.mean(np.square(errors),axis=0)),atol=1e-9,rtol=0)
    changes={}
    for i,j in itertools.combinations(range(len(names)),2):
        a,b=residuals(pair,[i,j])
        changes[names[i],names[j]]=float(((a-b)**2).sum()-((a-b[::-1])**2).sum())
    print(len(names),np.round(d["scores"],6),sum(y<x-1e-9 for x,y in errors),
          "swaps with lower error",sum(x>1e-9 for x in changes.values()),flush=True)
    return changes

def catalog_centers():
    mid=read("am")
    a,b=[fetch(k,"am") for k in ("CS13-836","CS23-9226")]
    data=subprocess.check_output(["node","handedness.js",str(len(mid)),str(len(a))],
                                 input=mid+a+b,cwd=Path(__file__).parent.parent)
    return json.loads(data)

if __name__=="__main__":
    groups,end=catalog_centers()
    for runs in [*groups,[end]]:
        rows=[audit(run) for run in runs]
        stable={k:min(row[k] for row in rows) for k in rows[0]}
        print("consistent",sum(v>1e-9 for v in stable.values()),
              "largest",sorted(stable.items(),key=lambda item:-item[1])[:3],flush=True)
