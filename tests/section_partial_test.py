"""Exact enumeration using only acquired plane indices in each outcome."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from fractions import Fraction as F
import numpy as np
from section_adaptive import adaptive
from section_shared_test import load

def direct(profile,budgets,r):
    n=len(profile[0])
    k=budgets[-1]
    cost=error=F(0)
    bias=[F(0)]*len(profile)
    for start in range(n):
        def planes(size):
            return [(start+i*n//size)%n for i in range(size)]
        for b in budgets:
            pilot=planes(b)
            if all(sum(row[i]>0 for i in pilot)>=r for row in profile):break
        blocks=[[],[]]
        previous=set(pilot)
        for size in budgets:
            if size<=b:continue
            added=[i for i in planes(size) if i not in previous]
            for j,i in enumerate(added):blocks[j%2].append(i)
            previous.update(added)
        assert len(previous)==k
        w=F(b,k) if b<k else F(0)
        for prob,extra,mult in [(1-2*w,blocks[0]+blocks[1],1),(w,blocks[0],2),(w,blocks[1],2)]:
            assert prob>=0
            cost+=prob*(b+len(extra))
            for j,row in enumerate(profile):
                count=sum(row[i] for i in pilot)+mult*sum(row[i] for i in extra)
                assert count>=0
                signed=F(n*count,k*sum(row))-1
                error+=prob*abs(signed)
                bias[j]+=prob*signed
    assert not any(bias)
    return float(cost/n),float(error*100/(len(profile)*n))

def check():
    rng=np.random.default_rng(207)
    checks=0
    for n in (8,9,15,16,23,32):
        p=rng.integers(0,10,(3,n))
        p[p<6]=0
        p[:,0]=1
        for budgets in ((1,2,4,8),(2,4,8)):
            for j,rows in enumerate(adaptive(p,budgets)):
                for r,plan in rows.items():
                    x=plan["partial"]
                    expected=direct(p.tolist(),budgets[:j+1],r)
                    np.testing.assert_allclose([x["effort"],x["absolute"]],expected,rtol=0,atol=.00000051)
                    assert x["effort"]==plan["completion"]["safe"]["effort"] and x["maxBias"]==0
                    checks+=1
    print("PASS exact synthetic plans",checks)

if __name__=="__main__":
    check()
    totals=[0,0,0]
    for g in [*load("section_errors.js").values(),load("section_middle.js")]:
        for axis in g["shared"]:
            for rec in axis:
                for plan in rec["adaptive"].values():
                    partial=plan["partial"]
                    base=plan["completion"]["safe"]
                    assert partial["effort"]==base["effort"] and partial["maxBias"]==0
                    assert partial["absolute"]+.000001>=rec["average"]
                    delta=partial["absolute"]-base["absolute"]
                    totals[0 if delta<0 else 1 if delta>0 else 2]+=1
    print("Lower, higher, unchanged",totals)
