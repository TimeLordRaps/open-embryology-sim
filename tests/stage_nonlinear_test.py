"""Controls for local saturation, including a stationary and a large-motion case."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
import numpy as np
from unittest.mock import patch
import stage_nonlinear as model
import stage_forward as base

def table(points):
    return dict(zip("abcdef",points.tolist()))

a=np.array([[0,0,0],[1,0,0],[0,2,0],[0,0,3],[1,2,4],[5,3,1]],float)
b=a.copy()
b[-1]+=[2,-1,1]
uniform,local=model.steps(a,b)
assert np.all(local[:-1]==0)
assert np.linalg.norm(local[-1])<np.linalg.norm(b[-1]-a[-1])
for d,p in zip(local,b):
    radius=min(np.linalg.norm(p-q) for q in b if np.any(q!=p))/2
    assert np.linalg.norm(d)<radius
np.testing.assert_allclose(np.linalg.norm(uniform),np.linalg.norm(local),atol=1e-12)
for d in model.steps(a,a):assert not d.any()
near=b.copy()
near[1]=near[0]
with np.testing.assert_raises(ValueError):model.steps(a,near)
grids=[table(b)]*4
frozen=model.freeze(table(a),grids)
ref=json.loads(base.freeze(table(a),grids))
result=json.loads(frozen)
assert result["names"]==ref["names"]
assert [p[:2] for p in result["predictions"]]==ref["predictions"]
for future in (table(a),table(b)):
    log=[]
    def loader(stage):
        log.append(stage)
        return {13:[table(a)],18:grids,23:[future]}[stage]
    original=model.freeze
    def capture(*args):
        payload=original(*args)
        assert payload==frozen
        log.append("freeze")
        return payload
    with patch.object(model,"freeze",capture):
        errors,wins=model.benchmark(loader)
    assert log==[13,18,"freeze",23]
    np.testing.assert_allclose(errors[:,:2],base.score(base.freeze(table(a),grids),future)[0])
assert np.all(errors[:,0]<1e-12) and np.all(errors[:,3]>0)
assert np.all(wins[:,0]==0)
with np.testing.assert_raises(ValueError):model.score(frozen,{})
rotated=model.freeze(table(a),[table(7*b[:,[2,0,1]]+10)]*4)
np.testing.assert_allclose(model.score(rotated,table(a))[0],model.score(frozen,table(a))[0],atol=1e-12)
print("PASS local bounds, uniform control, stationary, baseline agreement, future isolation and orientation")

# A synthetic target moving in the proposed direction must be distinguishable
# from a stationary target or one moving in the opposite direction.
from stage_direction import check
from scipy.spatial.distance import pdist
recent=base.normalize(b)
step=recent-base.normalize(a)
assert check(recent,step,pdist(base.normalize(recent+.01*step)))<0
assert check(recent,step,pdist(base.normalize(recent-.01*step)))>0
assert abs(check(recent,step,pdist(recent)))<1e-12
assert abs(check(recent,3*recent+2,pdist(a)))<1e-12
print("PASS derivative sign, stationary target, translation and scaling controls")
