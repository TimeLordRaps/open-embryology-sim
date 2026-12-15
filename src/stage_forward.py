"""Retrospective relative shape forecast. No stage 23 access until predictions are frozen."""
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np
from scipy.spatial.distance import pdist
from atlas_stream import fetch
from atlas_6524 import read

def load(stage):
    raw=read("am") if stage==18 else fetch({13:"CS13-836",23:"CS23-9226"}[stage],"am")
    return json.loads(subprocess.check_output(["node","stage_forward.js",str(stage)],
                      cwd=Path(__file__).parent.parent,input=raw))

def normalize(points):
    a=np.asarray(points,float)
    if a.ndim!=2 or a.shape[1]!=3 or len(a)<4 or not np.isfinite(a).all():
        raise ValueError("Incomplete landmark geometry")
    a=a-a.mean(axis=0)
    radius=np.sqrt(np.sum(a*a)/len(a))
    if not np.isfinite(radius) or radius<=1e-12:
        raise ValueError("Collapsed geometry")
    return a/radius

def aligned_history(early,grids):
    if not grids:
        raise ValueError("No observed grids")
    names=sorted(early.keys() & grids[0].keys())
    a=normalize([early[n] for n in names])
    history=[]
    for grid in grids:
        if sorted(early.keys() & grid.keys())!=names:
            raise ValueError("Sampling changed observed candidate set")
        b=normalize([grid[n] for n in names])
        u,s,vt=np.linalg.svd(a.T@b)
        sign=np.sign(np.linalg.det(u@vt))
        if s[1]+sign*s[2]<1e-6:
            raise ValueError("Ambiguous orientation")
        aligned=a@u@np.diag([1,1,sign])@vt
        history.append((aligned,b))
    return names,history

def freeze(early,grids):
    names,history=aligned_history(early,grids)
    predictions=[]
    for aligned,b in history:
        # One equal stage-index step, with no assumption of elapsed days.
        predictions.append([b.tolist(),normalize(2*b-aligned).tolist()])
    return json.dumps(dict(names=names,models=["persistence","linear"],predictions=predictions),
                      allow_nan=False,separators=(",",":")).encode()

def score(frozen,future):
    data=json.loads(frozen)
    names=data["names"]
    if any(future.get(n) is None for n in names):
        raise ValueError("Incomplete target. Frozen cohort cannot be reduced.")
    observed=pdist(normalize([future[n] for n in names]))
    errors=np.array([[pdist(p)-observed for p in models] for models in data["predictions"]])
    return np.sqrt(np.mean(errors**2,axis=2)),np.sum(abs(errors[:,1])+1e-9<abs(errors[:,0]),axis=1)

def benchmark(loader=load):
    early,=loader(13)
    grids=loader(18)
    if len(grids)!=4:
        raise ValueError("Expected four offsets")
    frozen=freeze(early,grids)
    print("Frozen",hashlib.sha256(frozen).hexdigest(),"centers",len(json.loads(frozen)["names"]),flush=True)
    future,=loader(23)
    return score(frozen,future)

if __name__=="__main__":
    errors,wins=benchmark()
    print("Root mean square pair distance errors by offset, persistence and linear")
    print(errors)
    print("Pairs with lower linear error",wins)
