"""Recompute the exported experiment with the paired image stacks."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import io,json
from pathlib import Path
import numpy as np
from PIL import Image, ImageSequence
from atlas_stream import PAIRS, fetch
from section_errors import metrics

assert metrics(np.array([1,0,0,0]),4)==[150,300,3]
assert metrics(np.array([1,1,1]),2)==[33.3333,33.3333,0]
for a,s in [([0],1),([1],2),([1],0)]:
    try: metrics(np.array(a),s)
    except ValueError:continue
    raise AssertionError("Invalid sampling accepted")
data=derived_json('section_errors.js')
assert data.keys()==PAIRS.keys()
for key,entry in data.items():
    assert entry["source"]==PAIRS[key][0] and len(entry["labels"])==10
    with Image.open(io.BytesIO(fetch(key,"tif"))) as image:
        grid=np.stack([np.array(page) for page in ImageSequence.Iterator(image)])
    assert list(grid.shape[::-1])==entry["dims"]
    for label in entry["labels"].values():
        z,y,x=np.nonzero(grid==label["code"])
        for axis,coords in enumerate((x,y,z)):
            n=entry["dims"][axis]
            counts=np.bincount(coords,minlength=n)
            for j,k in enumerate(entry["budgets"]):
                # A plane contributes at k consecutive phases starting at (index*k) modulo n.
                histogram=np.zeros(n,dtype=np.int64)
                np.add.at(histogram,np.arange(n)*k%n,counts)
                observations=sum(np.roll(histogram,r) for r in range(k))
                relative=np.abs(observations*n/(k*len(coords))-1)
                expected=[relative.mean()*100,relative.max()*100,int(sum(observations==0))]
                np.testing.assert_allclose(label["budget"][axis][j],expected,atol=.00000051,rtol=0)
            for j,step in enumerate(entry["steps"][axis]):
                # Histogram the residues of every occupied coordinate directly.
                counts=np.bincount(coords%step,minlength=step)
                deviation=np.abs(counts*step-len(coords))
                check=[100*deviation.mean()/len(coords),100*deviation.max()/len(coords),sum(counts==0)]
                np.testing.assert_allclose(label["axes"][axis][j],check,atol=.000051,rtol=0)
    print("PASS",key,flush=True)
