"""Construct illustrative full binary trees constrained by the two published depth tables."""
from itertools import combinations_with_replacement
from statistics import median
import json
from pathlib import Path
import numpy as np
from scipy.optimize import milp, LinearConstraint, Bounds
from kidney_reference import load

def solve(row):
    n=int(row.branch_tips+.5)
    cap=int(row.max_depth+.5)
    depths=np.arange(2,cap+1)
    choices=list(combinations_with_replacement(depths,2))
    # Two leaf histograms, two sets of median selectors and absolute depth-sum error.
    width=len(depths)+len(choices)
    size=2*width+1
    eye=np.eye(size)
    loss=eye[-1].copy()
    constraints=[]
    def add(weights,lo,hi):
        constraints.append(LinearConstraint(weights,lo,hi))
    hist=[]
    for i,target in enumerate(row.regional):
        group=eye[i*width:i*width+len(depths)]
        hist.append(group)
        selectors=eye[i*width+len(depths):(i+1)*width]
        add(2**(cap-depths)@group,2**(cap-1),2**(cap-1))
        add(selectors.sum(0),1,1)
        total=group.sum(0)
        for (a,b),flag in zip(choices,selectors):
            # One half-generation of median error outweighs every allowed depth error.
            loss+=flag*abs(a+b-2*target)*(n+1)
            if a==b:
                for mask in (depths<a,depths>a):
                    add(2*group[mask].sum(0)-total+(n+1)*flag,-np.inf,n)
            else:
                # Two distinct central order statistics require an exact half on each side.
                for mask,end in ((depths<=a,a),(depths>=b,b)):
                    delta=2*group[mask].sum(0)-total
                    add(delta+n*flag,-np.inf,n)
                    add(delta-n*flag,-n,np.inf)
                    add(group[end-2]-flag,0,np.inf)
    leaves=sum(hist)
    add(leaves.sum(0),n,n)
    add(leaves[-1],1,n)
    for sign in (-1,1):
        add(sign*(depths@leaves)-eye[-1],-np.inf,sign*row.mean_depth*n)
    # Try the theoretical optimum first. Fixing the median and depth targets
    # removes irrelevant binary choices on the larger trees.
    for exact in (True,False):
        upper=np.full(size,float(n))
        upper[-1]=.07*n
        extra=[]
        if exact:
            upper[loss>1]=0
            nearest=round(row.mean_depth*n)
            extra=[LinearConstraint(depths@leaves,nearest,nearest)]
        result=milp(loss,integrality=[1]*(size-1)+[0],bounds=Bounds(0,upper),
                    constraints=constraints+extra,options={"mip_rel_gap":0,"time_limit":30})
        if result.status!=2:
            break
    if not result.success:
        raise RuntimeError(result.message)
    halves=[]
    for group in hist:
        counts=np.rint(group@result.x).astype(int)
        seq=np.repeat(depths,counts).tolist()
        assert sum(2**(cap-d) for d in seq)==2**(cap-1)
        cut=0
        mass=0
        while mass<2**(cap-2):
            mass+=2**(cap-seq[cut])
            cut+=1
        assert mass==2**(cap-2)
        halves.append([seq[:cut],seq[cut:]])
    # Outer lobes at opposite ends of the synthetic vertical axis.
    lobes=[halves[0][0],*halves[1],halves[0][1]]
    plan=sum(lobes,[])
    assert len(plan)==n and max(plan)==cap and abs(sum(plan)/n-row.mean_depth)<=.07000001
    medians=[median(sum(pair,[])) for pair in halves]
    expected=(n+1)*sum(2*abs(a-b) for a,b in zip(medians,row.regional))+abs(sum(plan)-row.mean_depth*n)
    assert abs(result.fun-expected)<1e-5
    return lobes,medians

if __name__=="__main__":
    import sys
    groups,_=load()
    plans={}
    for k in range(18,24):
        row=groups[k]
        lobes,medians=solve(row)
        plans[k]=lobes
        seq=sum(lobes,[])
        print(k,list(map(len,lobes)),medians,row.regional,sum(seq)/len(seq),flush=True)
    if "--export" in sys.argv:
        Path(__file__).with_name("kidney_plans.js").write_text(
            "const kidneyPlans="+json.dumps(plans,separators=(",",":"))+";\n",encoding="utf-8")
