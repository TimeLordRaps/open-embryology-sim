"""Compare streaming connectivity with direct three-dimensional labeling."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from mesentery_components import components, np, label
rng=np.random.default_rng(6524)
for shape in [(1,1,1),(9,3,5),(3,7,1),(7,8,9)]:
    for p in (0,.05,.25,.5,.8,1):
        for _ in range(10):
            mask=rng.random(shape)<p
            grid,n=label(mask)
            expected=sorted(np.bincount(grid.ravel())[1:],reverse=True)
            assert components(iter(mask))==expected
assert components([np.eye(3),np.fliplr(np.eye(3))])==[2,1,1,1,1]
try:
    components([np.ones((2,3)),np.ones((3,2))])
except ValueError:
    pass
else:
    raise AssertionError('accepted inconsistent dimensions')
print('PASS 240 grids, diagonal contacts and shape mismatch')
