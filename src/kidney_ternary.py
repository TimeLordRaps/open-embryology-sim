"""Stage 21 feasibility test with hypothetical three-child forks at generation two."""
import json
from pathlib import Path
from statistics import mean, stdev, median
import numpy as np
from scipy.optimize import LinearConstraint, milp, Bounds
from kidney_reference import load

def solve():
    counts=[52,56,62,66,72,76,82,86,92,97]
    eye=np.eye(360)
    hist=eye[:320].reshape(10,4,8,360)
    flags=eye[320:].reshape(10,4,360)
    depths=np.arange(2,10)
    rules=[]
    def add(row,low,high):
        rules.append(LinearConstraint(row,low,high))
    for i,(tree,n) in enumerate(zip(hist,counts)):
        for lobe,f in zip(tree,flags[i]):
            add(f,0,1)
            add(2**(9-depths)@lobe-64*f,128,128)
            add(lobe[0]+f,0,1)
        tips=tree.sum(axis=0)
        add(tips.sum(axis=0),n,n)
        add(tips[6 if i<2 else 7],1,n)
        if i<2:add(tips[7],0,0)
    polar=hist[:,[0,3]].sum(axis=(0,1))
    inner=hist[:,[1,2]].sum(axis=(0,1))
    add(2*polar[:5].sum(axis=0)-polar.sum(axis=0),0,0)
    for d in (6,7):add(polar[d-2],1,741)
    for sub in (inner[:3],inner[4:]):
        add(2*sub.sum(axis=0)-inner.sum(axis=0),-np.inf,-1)
    all_tips=polar+inner
    add(depths@all_tips,4632,4705)
    # Centered sum of squares differs from the true sum by at most 741*.05².
    add((10*depths-63)**2@all_tips,97865,115810)
    res=milp(flags.sum(axis=(0,1)),integrality=1,bounds=Bounds(0,100),
             constraints=rules,options={"time_limit":25,"mip_rel_gap":0})
    print(res.message,res.fun)
    if not res.success:raise RuntimeError(res.message)
    return [[np.repeat(depths,np.rint(lobe@res.x).astype(int)).tolist() for lobe in tree] for tree in hist]

def generate(row):
    trees=solve()
    sets=[sum(t,[]) for t in trees]
    tips=sum(sets,[])
    groups=[[t[i]+t[j] for t in trees] for i,j in [(0,3),(1,2)]]
    pooled=[median(sum(g,[])) for g in groups]
    if tuple(pooled)!=row.regional or len(sets)!=row.organs:
        raise ValueError("Wrong regional medians or organ count")
    for values,center,spread in zip([list(map(len,sets)),tips,list(map(max,sets))],
            [row.branch_tips,row.mean_depth,row.max_depth],row.branching_spreads):
        if round(mean(values),1)!=center or round(stdev(values),1)!=spread:
            raise ValueError("Moment mismatch")
    means=list(map(mean,sets))
    print("Pooled",mean(tips),stdev(tips),pooled,"Kidneys",mean(means),stdev(means))
    return dict(trees=trees,pooled=pooled,kidneys=[median(map(median,g)) for g in groups],
                center=mean(means),spread=stdev(means))

if __name__=="__main__":
    import sys
    data=generate(load()[0][21])
    if "--export" in sys.argv:
        Path(__file__).with_name("kidney_ternary.js").write_text(
            "const kidneyTernary="+json.dumps(data,separators=(",",":"))+";\n")
