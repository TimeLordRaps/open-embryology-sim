"""Retrospective landmark influence. Refit all predefined omissions before scoring."""
import hashlib
from itertools import combinations
import json
import numpy as np
from scipy.spatial.distance import pdist, squareform
from stage_nonlinear import freeze, score, load, normalize, MODELS

def prepare(early,grids):
    full=freeze(early,grids)
    names=json.loads(full)["names"]
    if len(names)<6:
        raise ValueError("Need six or more centers for two omissions")
    trials={():full}
    for size in (1,2):
        for removed in combinations(names,size):
            # Removing from early data excludes these names before either cloud is normalized.
            trials[removed]=freeze({k:v for k,v in early.items() if k not in removed},grids)
    return trials

def contributions(full,future):
    data=json.loads(full)
    names=data["names"]
    observed=pdist(normalize([future[n] for n in names]))
    # Split each squared pair error equally between its two endpoints.
    shares=np.array([[squareform((pdist(p)-observed)**2).sum(axis=0)/(2*len(observed))
                      for p in models] for models in data["predictions"]])
    np.testing.assert_allclose(shares.sum(axis=2),score(full,future)[0]**2,atol=1e-13,rtol=1e-12)
    return names,shares

def run(loader=load):
    early,=loader(13)
    grids=loader(18)
    if len(grids)!=4:
        raise ValueError("Expected four offsets")
    trials=prepare(early,grids)
    digest=hashlib.sha256()
    for key,payload in trials.items():
        digest.update(json.dumps(key).encode()+b"\n"+payload+b"\n")
    print("Frozen",len(trials),digest.hexdigest(),flush=True)
    future,=loader(23)
    errors={k:score(payload,future)[0] for k,payload in trials.items()}
    names,shares=contributions(trials[()],future)
    return errors,names,shares

def report(errors,names,shares):
    for i,model in enumerate(MODELS):
        total=shares[:,i].sum(axis=1,keepdims=True)
        if np.any(total==0):
            print(model,"zero error at one or more offsets, fractions unavailable")
            continue
        fractions=shares[:,i]/total
        top=np.argsort(-fractions.mean(axis=0))[:3]
        print(model,[(names[j],round(float(fractions[:,j].min()),4),
                      round(float(fractions[:,j].max()),4)) for j in top])
    for size in (0,1,2):
        selected=[(k,v) for k,v in errors.items() if len(k)==size]
        delta=np.stack([v[:,1:]-v[:,:1] for k,v in selected])
        print("omitted",size,"trials",len(selected),"min gaps",delta.min(axis=(0,1)),
              "wins against persistence",(delta < -1e-9).sum(axis=(0,1)))
        for (key,_),row in zip(selected,delta):
            if np.any(row < -1e-9):
                print("reversal",key,np.round(row.min(axis=0),5),np.round(row.max(axis=0),5))

if __name__=="__main__":
    report(*run())
