"""Compare analytic completion statistics to exact enumeration of both decision outcomes."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from fractions import Fraction as F
import numpy as np
from section_adaptive import adaptive
from section_shared_test import load

def enumerate_cases(p,cap,r,mode):
    n=len(p[0])
    k=cap[-1]
    m=len(p)
    effort=negative=worse=absolute=F(0)
    bias=[F(0)]*m
    for start in range(n):
        def counts(b):
            return [[row[(start+j*n//b)%n] for j in range(b)] for row in p]
        for b in cap:
            sample=counts(b)
            if all(sum(x>0 for x in a)>=r for a in sample):break
        prob=F(k-b,k) if mode=="safe" else F(int(mode),100)
        full=counts(k)
        for audit,weight in [(False,1-prob),(True,prob)]:
            if not weight:continue
            effort+=weight*(k if audit else b)
            invalid=False
            for i,row in enumerate(p):
                early=F(sum(sample[i])*n,b)
                value=early
                if audit and mode=="safe":
                    value=F((sum(full[i])-sum(sample[i]))*n,k-b)
                elif audit:
                    value=(F(sum(full[i])*n,k)-(1-prob)*early)/prob
                invalid|=value<0
                delta=value-sum(row)
                bias[i]+=weight*delta
                absolute+=weight*abs(delta)/sum(row)
                worse+=weight*(abs(delta)>abs(early-sum(row)))
            negative+=weight*invalid
    assert not any(bias)
    return [effort/n,100*absolute/(n*m),100*negative/n,100*worse/(n*m)]

def check():
    rng=np.random.default_rng(98)
    negative=False
    for n in (8,9,13,16,21,31):
        p=rng.integers(0,12,(3,n))
        p[p<7]=0
        p[:,0]=3
        budgets=(2,4,8)
        for j,rows in enumerate(adaptive(p,budgets)):
            for r,row in rows.items():
                for mode,result in row["completion"].items():
                    expected=enumerate_cases(p.tolist(),budgets[:j+1],r,mode)
                    actual=[result[key] for key in ("effort","absolute","negative","worse")]
                    np.testing.assert_allclose(actual,list(map(float,expected)),rtol=0,atol=.00000051)
                    negative|=result["negative"]>0
                    assert result["maxBias"]==0
    assert negative
    print("PASS 288 exact synthetic comparisons")

if __name__=="__main__":
    check()
    for g in [*load("section_errors.js").values(),load("section_middle.js")]:
        for axis in g["shared"]:
            for k,rec in zip(g["budgets"],axis):
                for plan in rec["adaptive"].values():
                    for mode,v in plan["completion"].items():
                        assert v["maxBias"]==0 and plan["effort"]<=v["effort"]<=k
                        assert v["absolute"]+.000001>=rec["average"]
                        if mode=="safe":assert v["negative"]==0
    print("PASS 864 atlas comparisons")
