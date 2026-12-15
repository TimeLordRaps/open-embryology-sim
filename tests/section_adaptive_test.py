"""Reconstruct each plan from scratch, including all censored starts."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from section_adaptive import adaptive
from section_shared_test import load
import numpy as np

def direct(p,cap,r):
    m,n=p.shape
    errors=[]
    costs=[]
    stops=[0]*len(cap)
    for start in range(n):
        for j,k in enumerate(cap):
            indices=[(start+i*n//k)%n for i in range(k)]
            sample=p[:,indices]
            if all(sum(row>0)>=r for row in sample):
                stops[j]+=1
                break
        costs.append(k)
        errors.append([100*(sum(sample[i])/k/np.mean(row)-1) for i,row in enumerate(p)])
    return stops,np.mean(costs),np.abs(errors).mean(),np.mean(errors,axis=0)

rng=np.random.default_rng(2741)
for n in range(8,33):
    p=rng.integers(0,6,(4,n))
    p[p<4]=0
    p[:,0]=2
    budgets=(2,4,8)
    for j,rows in enumerate(adaptive(p,budgets)):
        for r,actual in rows.items():
            counts,cost,error,bias=direct(p,budgets[:j+1],r)
            assert actual["stops"]==counts and actual["incomplete"]==n-sum(counts)
            np.testing.assert_allclose([actual["effort"],actual["absolute"],*actual["bias"]],
                [cost,error,*bias],atol=.00000051,rtol=0)
for budgets in ((),(2,6),(1,2,4,8,16,32,64)):
    try:adaptive(p,budgets)
    except ValueError:continue
    raise AssertionError("Invalid budget allowed")
print("PASS 300 independent synthetic comparisons")
if __name__=="__main__":
    for g in [*load("section_errors.js").values(),load("section_middle.js")]:
        for i,axis in enumerate(g["shared"]):
            n=g["dims"][i]
            for j,record in enumerate(axis):
                k=g["budgets"][j]
                for r,row in record["adaptive"].items():
                    stops=row["stops"]
                    assert sum(stops)+row["incomplete"]==n
                    assert len(stops)==j+1 and len(row["bias"])==10
                    if j:assert stops[:-1]==axis[j-1]["adaptive"][r]["stops"]
                    assert abs((sum(b*f for b,f in zip(g["budgets"],stops))+k*row["incomplete"])/n-row["effort"])<.00000051
                    if row["effort"]==k:
                        assert max(map(abs,row["bias"]))==0
                        assert record["average"]==row["absolute"]
    print("PASS all 216 atlas plans")
