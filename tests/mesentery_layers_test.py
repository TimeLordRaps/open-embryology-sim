"""Compare streamed distances against exhaustive point pairs on small grids."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from mesentery_layers import layers, np
from scipy.spatial.distance import cdist

rng = np.random.default_rng(6524)
for shape in [(1,1,1),(1,4,6),(6,1,1),(4,5,6)]:
    for density in (0,.1,.5,.95,1):
        for depth in (9.99,10,10.01):
            grid = rng.random(shape)<density
            pitch = [4,4.5,depth]
            bins = dict.fromkeys([9,10,11],0)
            total,_ = layers(grid,True,{'test':(pitch,bins)})
            assert total==grid.sum()
            distances=cdist(np.argwhere(grid),np.argwhere(~grid),metric='cityblock',w=pitch[::-1])
            for limit,count in bins.items():
                assert count==np.any(distances<=limit,axis=1).sum()
print('PASS 180 weighted distance comparisons')
