"""Analytical disconnected pairs plus negative controls for containment."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from whole_grid import solve,np
from whole_grid_check import verify,envelope
edges=[(np.array([0]),np.array([1])),(np.array([2]),np.array([3])),(np.array([4]),np.array([5]))]
pitch=[3.,5.,120.]
initial=np.zeros((7,2))
initial[::2,0]=1
initial[:,1]=1-initial[:,0]
field=solve(np.arange(7),edges,pitch,initial)
expected=(1-np.exp(-10/np.array(pitch)))/2
np.testing.assert_allclose(field[[1,3,5],0],expected,rtol=0,atol=1e-14)
np.testing.assert_allclose(field.sum(axis=1),1,rtol=0,atol=1e-14)
np.testing.assert_allclose(field[-1],initial[-1],rtol=0,atol=1e-14)
def site(face):
    return dict(face=face,cases=dict(table=dict(low=.2,high=.3,status='WITHIN_TARGET')))
vals=np.array([.25,.1,.4])
assert verify(vals,[site(1)],'table')>0
assert envelope(vals,[site(1)],'table')==dict(low=.2,high=.3,below=1,above=1)
for invalid in [[site(0)],[site(2)],[site(3)],[site(1),site(1)]]:
    try:verify(vals,invalid,'table')
    except AssertionError:continue
    raise AssertionError('invalid interval or face accepted')
print('PASS analytical exchanges, disconnected cell, complementary fields and containment counterexamples')
