"""Independent direct subgrid and sorted-neighborhood checks."""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np
from adjacency_reference_test import interfaces

def reference(grid):
    masks=np.zeros((256,256),dtype=np.uint8)
    for bit in range(8):
        sample=grid[bit//4::2,(bit//2)%2::2,bit%2::2]
        masks[interfaces(sample).any(axis=2)] |= 1<<bit
    filtered=grid.copy()
    for z in range(1,len(grid)-1):
        p=grid[z]
        neighbors=np.stack([grid[z-1,1:-1,1:-1],grid[z+1,1:-1,1:-1],
            p[2:,1:-1],p[:-2,1:-1],p[1:-1,2:],p[1:-1,:-2]])
        neighbors.sort(axis=0)
        for i in range(3):
            match=neighbors[i]==neighbors[i+3]
            filtered[z,1:-1,1:-1][match]=neighbors[i][match]
    return masks,interfaces(filtered).any(axis=2),np.count_nonzero(grid!=filtered)

def check(grid):
    js="""const data=Uint8Array.from(require('fs').readFileSync(0));
    const lookup=require('./src/adjacency').boundaryStress(data,JSON.parse(process.argv[1]));
    const ids=[...new Set(data)].filter(Boolean);
    let rows=[];
    for(const a of ids)for(const b of ids)if(a<b)rows.push([a,b,lookup(a,b)]);
    console.log(JSON.stringify(rows));"""
    rows=json.loads(subprocess.check_output(['node','-e',js,json.dumps(grid.shape[::-1])],
        cwd=Path(__file__).resolve().parent.parent,input=grid.tobytes()))
    masks,contacts,changed=reference(grid)
    for a,b,result in rows:
        mask=int(masks[a,b])
        expected=dict(mask=mask,phases=mask.bit_count(),smoothed=bool(contacts[a,b]),changed=int(changed))
        if result!=expected:
            raise AssertionError((a,b,result,expected))
    print(len(rows),"pairs checked,",changed,"cells relabeled")

if __name__=="__main__":
    rng=np.random.default_rng(145)
    for shape in [(2,2,2),(9,10,13),(22,25,20)]:
        check(rng.integers(0,5,size=shape,dtype=np.uint8))
    for path in sys.argv[1:]:
        from PIL import Image,ImageSequence
        with Image.open(path) as im:
            check(np.stack([np.asarray(page).copy() for page in ImageSequence.Iterator(im)]))
