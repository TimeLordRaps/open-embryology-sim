"""Exploratory displacement saturation with a matched uniform damping control."""
import hashlib
import json
import numpy as np
from scipy.spatial.distance import pdist, squareform
from stage_forward import aligned_history, load, normalize

MODELS=("persistence","linear","uniform","local")

def steps(aligned,recent):
    distances=squareform(pdist(recent))
    np.fill_diagonal(distances,np.inf)
    limit=distances.min(axis=1,keepdims=True)/2
    if np.any(limit<=0):
        raise ValueError("Coincident centers give no local scale")
    delta=recent-aligned
    local=delta*(limit/np.hypot(limit,np.linalg.norm(delta,axis=1,keepdims=True)))
    length=np.linalg.norm(delta)
    uniform=delta*(np.linalg.norm(local)/length if length else 0)
    return uniform,local

def freeze(early,grids):
    names,history=aligned_history(early,grids)
    predictions=[]
    for aligned,b in history:
        uniform,local=steps(aligned,b)
        predictions.append([b,normalize(2*b-aligned),normalize(b+uniform),normalize(b+local)])
    return json.dumps(dict(names=names,models=MODELS,predictions=np.array(predictions).tolist()),
                      allow_nan=False,separators=(",",":")).encode()

def score(frozen,future):
    data=json.loads(frozen)
    names=data["names"]
    if any(future.get(n) is None for n in names):
        raise ValueError("Incomplete future geometry")
    observed=pdist(normalize([future[n] for n in names]))
    errors=np.array([[pdist(p)-observed for p in models] for models in data["predictions"]])
    rms=np.sqrt(np.mean(errors**2,axis=2))
    wins=np.sum(abs(errors[:,3:4])+1e-9<abs(errors[:,:3]),axis=2)
    return rms,wins

def benchmark(loader=load):
    early,=loader(13)
    grids=loader(18)
    if len(grids)!=4:
        raise ValueError("Expected four offsets")
    frozen=freeze(early,grids)
    print("Frozen",hashlib.sha256(frozen).hexdigest(),flush=True)
    future,=loader(23)
    return score(frozen,future)

if __name__=="__main__":
    errors,wins=benchmark()
    print("Root mean square errors",MODELS)
    print(errors)
    print("Local pair wins against",MODELS[:3])
    print(wins)
