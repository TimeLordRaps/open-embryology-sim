"""Small heterogeneous grids, reflecting boundaries and finite propagation."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from large_reference import solve,remainder,np
from scipy.linalg import expm
from scipy.special import ive
rng=np.random.default_rng(923)
for n in (7,23,51):
    for trial in range(6):
        pitch=rng.uniform(3,12,3)
        seconds=(trial+1)/(2*sum(1/pitch))
        if trial==5:seconds*=.99999
        labels=rng.integers(1,4,n)
        op=np.zeros((n,n))
        edges=[]
        for step,h in enumerate(pitch,1):
            i=np.flatnonzero(rng.random(n-step)>.4)
            j=i+step
            op[i,j]=op[j,i]=1/h
            edges.append((i,j))
        op-=np.diag(op.sum(axis=1))
        ref=expm(op*seconds)@(labels==1)
        actual=solve(labels,edges,pitch,seconds,1)
        np.testing.assert_allclose(actual,ref,rtol=0,atol=1e-14)
        assert abs(actual.sum()-(labels==1).sum())<1e-12
for x in (.1,1,2,5.46,6):
    for k in (4,8,16,32):
        assert 2*sum(ive(np.arange(k+1,k+101),x))<=remainder(x,1,k)
def line(labels,k):
    i=np.arange(len(labels)-1)
    empty=np.empty(0,dtype=int)
    return solve(labels,[(i,i+1),(empty,empty),(empty,empty)],[2,10,10],3,1,k)
labels=np.full(101,2)
labels[50+8]=1
full=line(labels,8)[50]
assert full>0 and full==line(labels[42:59],8)[8]
assert line(labels[43:58],8)[7]==0
try:remainder(6.01,1)
except ValueError:pass
else:raise AssertionError('unsupported mean')
print('PASS 18 dense exponentials, 20 tail bounds, finite propagation and insufficient-margin counterexample')

