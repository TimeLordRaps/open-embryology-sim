"""Exhaustive small-grid oracle for consecutive missing sections."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import numpy as np
from stage_replacement_reference import rebuild

def check(grid):
    d,h,w=grid.shape
    labels=(1,2,3)
    cells=np.array([[(layer==a).sum() for a in labels] for layer in grid])
    for gap in range(1,d-1):
        hist=np.zeros((d,4,3,3),dtype=int)
        for z,y,x in np.ndindex(grid.shape):
            a=grid[z,y,x]
            if a not in labels:
                continue
            for axis,(p,q,r) in enumerate(((z,y,x-1),(z,y-1,x),(z-1,y,x),(z-gap-1,y,x))):
                if min(p,q,r)>=0 and grid[p,q,r] in labels:
                    hist[z,axis,a-1,grid[p,q,r]-1]+=1
        shared,bounds,valid=rebuild(cells,hist,gap,3)
        cases=[grid]
        for z in range(1,d-gap):
            for n in ([gap,0] if gap==1 else [gap,0,(gap+1)//2]):
                new=grid.copy()
                new[z:z+n]=grid[z-1]
                new[z+n:z+gap]=grid[z+gap]
                cases.append(new)
        assert len(cases)==len(valid)
        for i,new in enumerate(cases):
            assert valid[i]==all(np.any(new==a) for a in labels)
            padded=np.pad(new,1)
            for k,axis in enumerate((2,1,0)):
                u=np.take(padded,range(padded.shape[axis]-1),axis=axis)
                v=np.take(padded,range(1,padded.shape[axis]),axis=axis)
                for j,(a,b) in enumerate(((1,2),(1,3),(2,3))):
                    assert shared[i,k,j]==(((u==a)&(v==b))|((u==b)&(v==a))).sum()
                    assert bounds[i,k,j]==sum(((u==t)!=(v==t)).sum() for t in (a,b))

if __name__=="__main__":
    check(np.random.default_rng(42).integers(0,5,size=(10,4,7)))
    check(np.array([1,0,2,3,1,0]).reshape(6,1,1))
    print("PASS every interior gap length, both flanks, nearest, new contacts and vanished labels")
