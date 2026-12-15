"""Synthetic stage 21 kidneys. Tip counts and cap ranks are constructed assumptions."""
import json
from pathlib import Path
from statistics import mean, median, stdev
import numpy as np
from scipy.optimize import LinearConstraint, milp
from kidney_reference import load

def cohort(row, pooled):
    counts=np.array([52,56,62,66,72,76,82,86,92,97])
    caps=[8,8]+[9]*8
    if row.organs!=len(counts) or row.regional!=(6.5,5):
        raise ValueError("Unexpected stage")
    for values,center,spread in [(counts.tolist(),row.branch_tips,row.branching_spreads[0]),
                                 (caps,row.max_depth,row.branching_spreads[2])]:
        if round(mean(values),1)!=center or round(stdev(values),1)!=spread:
            raise ValueError("Count or cap moments changed")
    depths=np.arange(2,10)
    bins=np.eye(320).reshape(10,4,8,320)
    constraints=[]
    def bound(x,a,b):
        constraints.append(LinearConstraint(x,a,b))
    average=np.zeros(320)
    for tree,n,cap in zip(bins,counts,caps):
        for lobe in tree:
            bound(2**(9-depths)@lobe,128,128)
        hist=tree.sum(axis=0)
        bound(hist.sum(axis=0),n,n)
        bound(hist[cap-2],1,n)
        if cap<9:
            bound(hist[-1],0,0)
        average+=depths@hist/n/len(counts)
    if not pooled:
        for i,tree in enumerate(bins):
            for group,target in [(tree[0]+tree[3],6 if i<5 else 7),(tree[1]+tree[2],5 if i<6 else 6)]:
                if i>=6 and target==6:continue
                for sub in (group[:target-2],group[target-1:]):
                    bound(2*sub.sum(axis=0)-group.sum(axis=0),-np.inf,-1)
    else:
        polar=bins[:,[0,3]].sum(axis=(0,1))
        inner=bins[:,[1,2]].sum(axis=(0,1))
        bound(2*polar[:5].sum(axis=0)-polar.sum(axis=0),0,0)
        for d in (6,7):
            bound(polar[d-2],1,741)
        for sub in (inner[:3],inner[4:]):
            bound(2*sub.sum(axis=0)-inner.sum(axis=0),-np.inf,-1)
    result=milp(average,integrality=1,constraints=constraints,options={"time_limit":20,"mip_rel_gap":0})
    print(result.message,result.fun)
    if not result.success:
        raise RuntimeError(result.message)
    return [[np.repeat(depths,np.rint(lobe@result.x).astype(int)).tolist() for lobe in tree] for tree in bins]

def generate(row):
    data={}
    for key in ("pooled","kidneys"):
        trees=cohort(row,key=="pooled")
        tips=[sum(t,[]) for t in trees]
        for t in trees:
            if any(sum(2**-d for d in l)!=.25 for l in t):
                raise ValueError("Invalid subtree")
        groups=[[t[a]+t[b] for t in trees] for a,b in [(0,3),(1,2)]]
        pooled=[median(sum(g,[])) for g in groups]
        kidneys=[median(map(median,g)) for g in groups]
        if tuple(pooled if key=="pooled" else kidneys)!=row.regional:
            raise ValueError("Regional mismatch")
        means=list(map(mean,tips))
        data[key]=dict(trees=trees,pooled=pooled,kidneys=kidneys,center=mean(means),spread=stdev(means))
        print(key,pooled,kidneys,mean(means),stdev(means))
    return data

if __name__=="__main__":
    import sys
    data=generate(load()[0][21])
    if "--export" in sys.argv:
        Path(__file__).with_name("kidney_cohort.js").write_text(
            "const kidneyCohort="+json.dumps(data,separators=(",",":"))+";\n")
