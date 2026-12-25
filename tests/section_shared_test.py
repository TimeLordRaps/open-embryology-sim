"""Check dependence between label misses under a shared systematic sample."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from itertools import product
from pathlib import Path
import json
import numpy as np
from section_errors import shared

def exhaustive():
    checks=0
    for n in range(1,6):
        rows=[r for r in product(range(2),repeat=n) if sum(r)]
        for pair in product(rows,repeat=2):
            for k in range(1,n+1):
                bins=[0]*3
                errors=[]
                for phase in range(n):
                    counts=[sum(row[(phase+j*n//k)%n] for j in range(k)) for row in pair]
                    bins[counts.count(0)]+=1
                    errors.append([100*abs(count*n/(sum(row)*k)-1) for count,row in zip(counts,pair)])
                actual=shared(np.array(pair),k)
                assert actual["misses"]==bins
                assert abs(actual["average"]-np.mean(errors))<.00000051
                assert abs(actual["worstLabelMean"]-np.mean(np.max(errors,axis=1)))<.00000051
                checks+=1
    print("PASS synthetic",checks)

def locate(name):
    """Find a data file by name in tests/, src/, pages/ or the repository root.

    Files derived from sources whose licence is not cleared are not in the repository:
    they are read from data/derived/ after a digest check (src/local_data.py), and a
    missing one raises LocalDataMissing, which makes the test a SKIP."""
    here=Path(__file__).resolve().parent
    import local_data
    if local_data.is_derived(name):
        return local_data.derived_path(name)
    for base in (here,here.parent/"src",here.parent/"pages",here.parent):
        if (base/name).is_file():
            return base/name
    raise FileNotFoundError(name)

def load(name):
    return json.loads(locate(name).read_text().split("=",1)[1].strip()[:-1])

if __name__=="__main__":
    exhaustive()
    grids=list(load("section_errors.js").values())+[load("section_middle.js")]
    for g in grids:
        assert len(g["labels"])==10
        for axis,n in enumerate(g["dims"]):
            for j,k in enumerate(g["budgets"]):
                actual=g["shared"][axis][j]
                individual=[item["budget"][axis][j] for item in g["labels"].values()]
                bins=actual["misses"]
                assert len(bins)==11 and sum(bins)==n
                assert sum(i*f for i,f in enumerate(bins))==sum(r[2] for r in individual)
                assert abs(actual["average"]-np.mean([r[0] for r in individual]))<.0000011
                assert actual["average"]<=actual["worstLabelMean"]
    print("PASS 54 joint histograms")
