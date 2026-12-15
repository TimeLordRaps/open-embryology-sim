"""Retrospective fit across synthetic kidney trees with fixed counts or bounded spread."""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.optimize import milp, LinearConstraint, Bounds
from kidney_balance import balance, summarize

class InfeasibleFit(RuntimeError):
    """The solver returned infeasible for this constraint set."""

def joint(source, *, extra=None, ordered=True, regions=(0,1), minimize_spread=True, lock_first=False, inner_targets=None):
    inner_targets=inner_targets or {}
    systems=[balance(l,system=True,ordered=ordered,regions=regions,
                     inner_target=inner_targets.get(k)) for k,l in source.items()]
    width=sum(size for _,_,size in systems)
    slack=sum(4*(len(bins[0])-1) for bins,_,_ in systems[:-1])
    eye=np.eye(width+slack)
    constraints=[]
    offset=0
    current=width
    prior={}
    blocks=[]
    spreads=[]
    for lobes,(bins,local,size) in zip(source.values(),systems):
        basis=eye[offset:offset+size]
        offset+=size
        for c in local:
            constraints.append(LinearConstraint(c.A@basis,c.lb,c.ub))
        block=bins@basis
        blocks.append(block)
        spreads.append(basis[-1])
        if extra is not None:
            constraints.append(LinearConstraint(basis[-1],0,np.ptp(list(map(len,lobes)))+extra))
        forks={}
        for i,region in enumerate(block):
            count=len(lobes[i])
            if extra is None:
                constraints.append(LinearConstraint(region.sum(axis=0),count,count))
            if lock_first and len(blocks)==1:
                hist=[lobes[i].count(d) for d in range(2,len(region)+2)]
                constraints.append(LinearConstraint(region,hist,hist))
            # Fork counts with the common 2**(depth-2) term omitted.
            f=0
            for d,row in enumerate(region[:-1],2):
                f=2*f-row
                forks[i,d]=f
        for key,f in prior.items():
            constraints.append(LinearConstraint(f-forks[key]-eye[current],-np.inf,0))
            current+=1
        prior=forks
    losses=eye[width:].sum(axis=0)
    # Total spread cannot exceed the sum of all stage tip counts.
    objective=losses
    if extra and minimize_spread:
        objective=(1+sum(summarize(l)[0] for l in source.values()))*losses+sum(spreads)
    result=milp(objective,integrality=1,bounds=Bounds(0,np.inf),
                constraints=constraints,options={"time_limit":90,"mip_rel_gap":0})
    if result.status==2:
        raise InfeasibleFit(result.message)
    if not result.success:
        raise RuntimeError(result.message)
    out={}
    for (k,old),block in zip(source.items(),blocks):
        plan=[np.repeat(np.arange(2,len(r)+2),np.rint(r@result.x).astype(int)).tolist() for r in block]
        required=[0,1,2]+[3+i for i in regions]
        expected=list(summarize(old))
        if k in inner_targets:
            expected[4]=inner_targets[k]
        if (any(summarize(plan)[i]!=expected[i] for i in required) or np.ptp(list(map(len,plan)))>np.ptp(list(map(len,old)))+(extra or 0)
                or (extra is None and list(map(len,plan))!=list(map(len,old)))
                or any(sum(2**-d for d in l)!=.25 for l in plan)):
            raise ValueError(k)
        out[k]=plan
    return out,round(losses@result.x)

if __name__=="__main__":
    path=Path(__file__).with_name("kidney_balanced.js")
    source=json.loads(path.read_text().split("=",1)[1].strip().rstrip(";"))
    flexible='--flexible' in sys.argv
    extra=max(summarize(l)[0] for l in source.values()) if flexible else None
    if '--same-range' in sys.argv:
        extra=0
    out,cost=joint(dict(sorted(source.items(),key=lambda pair:int(pair[0]))),extra=extra)
    print("Ordered removals",cost)
    print("Subtree spreads",[int(np.ptp(list(map(len,l)))) for l in out.values()])
    if "--export" in sys.argv and extra!=0:
        path.with_name("kidney_flexible.js" if flexible else "kidney_joint.js").write_text(
            ("const kidneyFlexible=" if flexible else "const kidneyJoint=")+json.dumps(out,separators=(",",":"))+";\n")
