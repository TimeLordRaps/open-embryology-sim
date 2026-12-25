"""Check omission isolation and independently sum the incident pair errors."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
import numpy as np
from unittest.mock import patch
import stage_influence as study

rng=np.random.default_rng(419)
a,b,c=rng.normal(size=(3,7,3))
def table(points):
    return dict(zip("abcdefg",points.tolist()))

early=table(a)
grids=[table(b)]*4
trials=study.prepare(early,grids)
assert len(trials)==29
for removed,payload in trials.items():
    assert set(json.loads(payload)["names"])==set(early)-set(removed)
changed=study.prepare(dict(early,a=[90,80,70]),[dict(grid,b=[50,60,70]) for grid in grids])
assert trials[("a","b")]==changed[("a","b")]
assert trials[("a",)]!=changed[("a",)]
assert trials[("b",)]!=changed[("b",)]
names,shares=study.contributions(trials[()],table(c))
observed=study.normalize(c)
for i,predicted in enumerate(json.loads(trials[()])["predictions"][0]):
    p=np.array(predicted)
    for j in range(7):
        incident=sum((np.linalg.norm(p[j]-p[k])-np.linalg.norm(observed[j]-observed[k]))**2
                     for k in range(7) if k!=j)
        np.testing.assert_allclose(shares[:,i,j],incident/42,atol=1e-14)
events=[]
def loader(stage):
    events.append(stage)
    return {13:[early],18:grids,23:[table(c)]}[stage]
original=study.freeze
def logged(*args):
    events.append("freeze")
    return original(*args)
with patch.object(study,"freeze",logged):
    errors,_,_=study.run(loader)
assert events==[13,18]+["freeze"]*29+[23]
assert len(errors)==29
with np.testing.assert_raises(ValueError):
    study.prepare({k:early[k] for k in "abcde"},grids)
print("PASS all omission sets, no withheld influence, direct pair totals and future isolation")

from stage_motion import isolate,evaluate
from scipy.spatial.distance import pdist
from stage_forward import normalize
source=normalize(a)
current=normalize(b)
trial=isolate(source,current)
_,motions,predicted=trial
for i,d in enumerate(motions):
    assert not np.delete(d,i,axis=0).any()
    np.testing.assert_allclose(d[i],current[i]-source[i])
    slopes,change=evaluate(trial,pdist(predicted[i]))
    np.testing.assert_allclose(change[i],-np.mean((pdist(predicted[i])-pdist(current))**2),atol=1e-14)
assert np.all(evaluate(trial,pdist(current))[1]>=-1e-12)
print("PASS isolated motion masks, exact target, slope sum and stationary baseline")
