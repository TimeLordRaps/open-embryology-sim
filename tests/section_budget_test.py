"""Check every nonempty binary section profile up to eight planes by cyclic rotation."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from itertools import product
import numpy as np
from section_errors import fixed_count

checks=0
for n in range(1,9):
    for profile in product((0,1),repeat=n):
        if not sum(profile):continue
        for k in range(1,n+1):
            pattern={i*n//k for i in range(k)}
            assert len(pattern)==k
            counts=[sum(profile[(i+r)%n] for i in pattern) for r in range(n)]
            error=[abs(c*n/(k*sum(profile))-1)*100 for c in counts]
            result=fixed_count(np.array(profile),k)
            np.testing.assert_allclose(result,[sum(error)/n,max(error),counts.count(0)],atol=.00000051,rtol=0)
            checks+=1
for a,k in [([1],0),([1],2),([0],1),([-1,2],1)]:
    try:fixed_count(np.array(a),k)
    except ValueError:continue
    raise AssertionError("Invalid profile accepted")
print("PASS",checks,"profile and budget pairs")
