"""Post-score directional derivatives of mean squared pair error at persistence."""
import hashlib
import numpy as np
from scipy.spatial.distance import pdist
from stage_forward import aligned_history, normalize, load
from stage_nonlinear import freeze, steps, score

def slope(b,d,observed):
    # b has zero mean and unit root mean square radius.
    tangent=d-d.mean(axis=0)
    tangent-=b*np.mean(np.sum(b*tangent,axis=1))
    i,j=np.triu_indices(len(b),1)
    diff=b[i]-b[j]
    length=np.linalg.norm(diff,axis=1)
    if np.any(length==0):
        raise ValueError("Pair distance is not differentiable")
    rate=np.sum(diff*(tangent[i]-tangent[j]),axis=1)/length
    return 2*np.mean((length-observed)*rate)

def check(b,d,observed):
    def loss(t):
        return np.mean((pdist(normalize(b+t*d))-observed)**2)
    h=1e-5
    value=slope(b,d,observed)
    np.testing.assert_allclose(value,(loss(h)-loss(-h))/(2*h),rtol=1e-7,atol=1e-9)
    return value

if __name__=="__main__":
    early,=load(13)
    grids=load(18)
    frozen=freeze(early,grids)
    print("Frozen",hashlib.sha256(frozen).hexdigest(),flush=True)
    names,history=aligned_history(early,grids)
    directions=[(b,(b-a,*steps(a,b))) for a,b in history]
    future,=load(23)
    print(score(frozen,future))
    observed=pdist(normalize([future[n] for n in names]))
    print("Mean squared error slopes for linear, uniform, local")
    for b,ds in directions:
        print([float(check(b,d,observed)) for d in ds])
