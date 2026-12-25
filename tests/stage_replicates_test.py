"""Independent checks against Santos et al. Table 2, stages 13 through 18."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import numpy as np
from stage_replicates import load,series,replay,forecast,parse

published=[
    [(6.4,1.3),(8.4,2.2),(8.9,.8),(11.7,1.2),(12.2,1.2),(15.4,2.2)],
    [(1.06,.44),(.99,.21),(1.18,.55),(1.29,.48),(1.18,.20),(1.14,.48)]]
groups=load()
for i,reference in enumerate(published):
    values=series(groups,i)
    assert sum(map(len,values.values()))==[26,33][i]
    actual=[[np.mean(v),np.std(v,ddof=1)] for v in values.values()]
    np.testing.assert_allclose(actual,reference,rtol=0,atol=[.050001,.005001][i])
    for k,p,e in replay(values):
        x=np.arange(13,k)
        y=[np.mean(values[s]) for s in x]
        trend=np.polyval(np.polyfit(x,y,1),k)
        np.testing.assert_allclose(p,[y[-1],trend],rtol=0,atol=1e-12)
        np.testing.assert_allclose(e,np.abs(np.subtract.outer(values[k],p)).mean(axis=0))
        changed={s:v if s<k else [1000.] for s,v in values.items()}
        assert dict((s,q) for s,q,_ in replay(changed))[k]==p
    with np.testing.assert_raises(ValueError):forecast(values,17)
with np.testing.assert_raises(ValueError):parse(b"unverified")
assert series({13:[(0,None),(None,1)]},0)=={13:[0]}
print("PASS 24 rounded table entries, 8 past-only forecasts, missingness and fingerprint rejection")
from stage_replicates import deletion_gaps
for i in (0,1):
    gaps=list(deletion_gaps(groups,i))
    assert len(gaps)==37
    expected=[]
    for s,rows in groups.items():
        for j in range(len(rows)):
            reduced={k:[r for m,r in enumerate(v) if (k,m)!=(s,j)] for k,v in groups.items()}
            values=series(reduced,i)
            differences=[]
            for k in range(15,19):
                x=np.arange(13,k)
                y=[np.mean(values[t]) for t in x]
                p=np.polyval(np.polyfit(x,y,1),k)
                differences.append(np.mean(np.abs(values[k]-p)-np.abs(values[k]-y[-1])))
            expected.append(np.mean(differences))
    np.testing.assert_allclose(gaps,expected,atol=1e-12,rtol=0)
print("PASS 74 single-deletion replays")
