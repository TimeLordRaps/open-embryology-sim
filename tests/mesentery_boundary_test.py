"""Independent scalar reference for the streaming interface counts."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from collections import Counter
import numpy as np
from mesentery_boundary import boundary


def direct(grid, code):
    total = exposed = multiple = 0
    counts = Counter()
    for index in np.ndindex(grid.shape):
        if grid[index] != code:
            continue
        total += 1
        adjacent = set()
        for axis in range(3):
            for step in (-1,1):
                pos = list(index)
                pos[axis] += step
                if 0 <= pos[axis] < grid.shape[axis]:
                    adjacent.add(int(grid[tuple(pos)]))
        adjacent.discard(code)
        exposed += bool(adjacent)
        multiple += len(adjacent)>1
        counts.update(adjacent)
    return total,exposed,multiple,dict(counts)


rng = np.random.default_rng(6524)
for shape in [(1,1,1),(1,3,7),(6,1,2),(7,5,8)]:
    for _ in range(25):
        grid = rng.choice(np.array([0,45,45,255],dtype=np.uint8),size=shape)
        for code in [0,45,255]:
            assert boundary(iter(grid),code)==direct(grid,code)
grid = np.zeros((3,3,3),dtype=np.uint8)
grid[1,1,1]=45
assert boundary(grid,45)==(1,1,0,{0:1})
grid[0,1,1]=255
assert boundary(grid,45)==(1,1,1,{0:1,255:1})
try:
    boundary([grid[0],grid[1,:2]],45)
except ValueError:
    pass
else:
    raise AssertionError('inconsistent shape accepted')
print('PASS 300 comparisons, repeated faces, mixed interfaces and geometry rejection')
