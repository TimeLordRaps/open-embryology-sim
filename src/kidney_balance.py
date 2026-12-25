"""Minimize subtree count range while preserving the original fitted summaries."""
from pathlib import Path
from statistics import median
import json
import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp

def summarize(lobes):
    seq=sum(lobes,[])
    return (len(seq),max(seq),sum(seq),median(lobes[0]+lobes[3]),median(lobes[1]+lobes[2]))

def balance(original, *, system=False, ordered=True, regions=(0,1), inner_target=None):
    n,cap,total,polar,inner=summarize(original)
    if inner_target is not None:
        inner=inner_target
    depths=np.arange(2,cap+1)
    choices=[[(a,int(2*m-a)) for a in depths if a<=m and 2*m-a<=cap] for m in (polar,inner)]
    size=4*len(depths)+sum(map(len,choices))+1
    eye=np.eye(size)
    bins=eye[:4*len(depths)].reshape(4,len(depths),size)
    spread=eye[-1]
    constraints=[]
    def bound(expr,lo,hi):
        constraints.append(LinearConstraint(expr,lo,hi))
    for region in bins:
        bound(2**(cap-depths)@region,2**(cap-2),2**(cap-2))
    leaves=bins.sum(axis=0)
    bound(leaves.sum(axis=0),n,n)
    bound(leaves[-1],1,n)
    bound(depths@leaves,total,total)
    counts=bins.sum(axis=1)
    for i in range(4):
        for j in range(4):
            if i!=j:bound(counts[i]-counts[j]-spread,-np.inf,0)
    cursor=4*len(depths)
    for index,((i,j),options) in enumerate(zip([(0,3),(1,2)],choices)):
        if ordered:
            bound(counts[i]-counts[j],-np.inf,0)
        group=bins[i]+bins[j]
        flags=eye[cursor:cursor+len(options)]
        cursor+=len(options)
        if index not in regions:
            continue
        bound(flags.sum(axis=0),1,1)
        for (a,b),flag in zip(options,flags):
            for mask,end in [(depths<a,a),(depths>b,b)]:
                delta=2*group[mask].sum(axis=0)-counts[i]-counts[j]
                if a==b:
                    bound(delta+(n+1)*flag,-np.inf,n)
                else:
                    # Strictly fewer than half below a and above b.
                    # Exactly half at or below a and at or above b.
                    bound(delta+(n+1)*flag,-np.inf,n)
                    inclusive=delta+2*group[end-2]
                    bound(inclusive+n*flag,-np.inf,n)
                    bound(inclusive-n*flag,-n,np.inf)
    if system:
        return bins,constraints,size
    result=milp(spread,integrality=1,bounds=Bounds(0,n),constraints=constraints,
                options={"mip_rel_gap":0,"time_limit":45})
    if not result.success:
        raise RuntimeError(result.message)
    plan=[np.repeat(depths,np.rint(region@result.x).astype(int)).tolist() for region in bins]
    if summarize(plan)!=summarize(original) or any(sum(2**(cap-d) for d in l)!=2**(cap-2) for l in plan):
        raise ValueError("Invalid fitted depths")
    if abs(np.ptp(list(map(len,plan)))-result.fun)>1e-6:
        raise ValueError("Invalid objective")
    return plan

def baseline():
    return json.loads(Path(__file__).with_name("kidney_plans.js").read_text().split("=",1)[1].strip().rstrip(";"))

if __name__=="__main__":
    import sys
    out={}
    for k,lobes in baseline().items():
        out[k]=balance(lobes)
        print(k,list(map(len,lobes)),list(map(len,out[k])),flush=True)
    if "--export" in sys.argv:
        Path(__file__).with_name("kidney_balanced.js").write_text(
            "const kidneyBalanced="+json.dumps(out,separators=(",",":"))+";\n",encoding="utf-8")
