"""Offline controls for forward shape predictions."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from stage_forward import benchmark, freeze, score, normalize
import json
import numpy as np
from unittest.mock import patch

a=np.array([[0,0,0],[2,0,0],[0,3,0],[0,0,5],[2,3,6]],float)
b=a.copy()
b[4]+=[1,-1,1]
def table(x):
    return dict(zip("abcde",x.tolist()))

history=table(a)
recent=table(b)
frozen=freeze(history,[recent]*4)
assert frozen==freeze(history,[recent]*4)
assert len(json.loads(frozen)["names"])==5
errs,wins=score(frozen,table(b[:,[1,2,0]]*7+25))
assert np.all(errs[:,0]<1e-12) and np.all(errs[:,1]>0.01)
assert not wins.any()
# Independently recover normalized pair distances from all interpoint lengths.
def lengths(x):
    d=np.array([np.linalg.norm(p-q) for i,p in enumerate(x) for q in x[i+1:]])
    return len(x)*d/np.linalg.norm(d)
expected=np.sqrt(np.mean((lengths(b)-lengths(a))**2))
np.testing.assert_allclose(score(frozen,history)[0][:,0],expected,rtol=0,atol=1e-12)
for bad in [dict(recent,e=None),{n:v for n,v in recent.items() if n!="a"}]:
    with np.testing.assert_raises(ValueError):score(frozen,bad)
with np.testing.assert_raises(ValueError):freeze(history,[table(a*0)])
with np.testing.assert_raises(ValueError):freeze(history,[table(np.outer(np.arange(5),[1,0,0]))])
with np.testing.assert_raises(ValueError):normalize([[np.nan]*3]*5)
for future in (recent,history):
    log=[]
    def loader(stage):
        log.append(stage)
        return {13:[history],18:[recent]*4,23:[future]}[stage]
    def capture(*args):
        result=freeze(*args)
        assert result==frozen
        log.append("frozen")
        return result
    with patch("stage_forward.freeze",capture):
        benchmark(loader)
    assert log==[13,18,"frozen",23]
print("PASS target exclusion, repeated bytes, rigid invariance, pair distances and invalid geometry")
