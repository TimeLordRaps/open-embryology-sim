"""Post-score dissection of individual linear motions. Never select a forecast from these results."""
import hashlib
import numpy as np
from scipy.spatial.distance import pdist
from stage_direction import check
from stage_forward import aligned_history, load, normalize

def isolate(a,b):
    motions=np.eye(len(b))[:,:,None]*(b-a)[None,:,:]
    forecasts=np.stack([normalize(b+d) for d in motions])
    return b,motions,forecasts

def evaluate(trial,observed):
    b,motions,forecasts=trial
    slopes=np.array([check(b,d,observed) for d in motions])
    np.testing.assert_allclose(slopes.sum(),check(b,motions.sum(axis=0),observed),atol=1e-12,rtol=0)
    def loss(p):
        return np.mean((pdist(p)-observed)**2)
    baseline=loss(b)
    return np.stack([slopes,[loss(p)-baseline for p in forecasts]])

def run(loader=load):
    early,=loader(13)
    grids=loader(18)
    if len(grids)!=4:
        raise ValueError("Expected four offsets")
    names,history=aligned_history(early,grids)
    trials=[isolate(a,b) for a,b in history]
    for trial in trials:
        for array in trial:
            array.setflags(write=False)
    digest=hashlib.sha256(repr(names).encode())
    for trial in trials:
        for array in trial:
            digest.update(array.tobytes())
    print("Frozen motion arrays",digest.hexdigest(),flush=True)
    future,=loader(23)
    observed=pdist(normalize([future[n] for n in names]))
    return names,np.stack([evaluate(trial,observed) for trial in trials])

if __name__=="__main__":
    names,results=run()
    for n,r in zip(names,results.transpose(2,1,0)):
        print(n,*[(round(float(v.min()),6),round(float(v.max()),6)) for v in r])
