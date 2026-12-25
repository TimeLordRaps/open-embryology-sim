import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from dataclasses import replace
import numpy as np
from kidney_reference import load,parse,pooled,replay,predict

groups,parts=load()
assert sum(r.embryos for r in groups.values())==50
assert sum(r.organs for r in groups.values())==100
n,m,s=pooled(parts)
assert n==groups[23].organs==10
np.testing.assert_allclose([m,s],[groups[23].percent,groups[23].spread],atol=.05,rtol=0)
assert [groups[k].percent for k in range(14,24)]==[9.9,10.2,8.9,3,2.9,2.4,2.7,2.5,3.2,7.3]
for k,p,e in replay(groups):
    x=np.arange(14,k)
    y=np.array([groups[j].percent for j in x])
    z=np.polyval(np.polyfit(x,np.log(y/(100-y)),1),k)
    np.testing.assert_allclose(p,[y[-1],100/(1+np.exp(-z))],atol=1e-12,rtol=0)
    row=groups[k]
    # Synthetic symmetric controls match the two reported moments exactly.
    values=row.percent+np.tile([-1,1],row.organs//2)*row.spread*np.sqrt(1-1/row.organs)
    np.testing.assert_allclose(e,np.mean(np.subtract.outer(values,p)**2,axis=0))
    edited={j:replace(v,percent=99.) if j>=k else v for j,v in groups.items()}
    assert next(q for j,q,_ in replay(edited) if j==k)==p
with np.testing.assert_raises(ValueError):predict(groups,20)
with np.testing.assert_raises(ValueError):parse(b"invalid")
print("PASS counts, subgroup moments, eight past-only fits, squared errors and source rejection")
