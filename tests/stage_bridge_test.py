"""Synthetic controls for midpoint interpolation and exclusion of target observations."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import numpy as np
from stage_bridge import matched,predict,score

p=np.array([[0,0,0],[1,0,0],[0,2,0],[0,0,3],[2,4,6],[5,2,0]],float)
names=list("abcdef")
left=dict(names=names,pair=[p[:,[1,2,0]]*2+4,p])
right=dict(names=names[::-1],pair=[p[::-1]*4-1,p[::-1]])
labels,xyz=matched(left,right)
assert labels==names
np.testing.assert_allclose(score(left,right)[1],0,atol=1e-12)
xyz[0,-1,2]+=2
xyz[2,-1,0]-=4
est,actual=predict(xyz,5)
np.testing.assert_allclose(est[1],actual,atol=1e-12)
assert np.linalg.norm(est[0]-actual)>.1 and np.linalg.norm(est[2]-actual)>.1
xyz[1,-1]+=100
second,changed=predict(xyz,5)
np.testing.assert_array_equal(est,second)
assert np.linalg.norm(actual-changed)>10
with np.testing.assert_raises(ValueError):matched(left,dict(right,names=list("abcdef")))
with np.testing.assert_raises(ValueError):matched(left,dict(right,names=list("abcdee")))
with np.testing.assert_raises(ValueError):predict(xyz*0,0)
print("PASS alignment invariance, midpoint, exclusion, name order, duplicate, inconsistency and collapse")
