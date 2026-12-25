"""Verify the export and exhaustively enumerate small two-lobe depth profiles."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from statistics import median
from pathlib import Path
import json
from kidney_plan import solve,load

groups,_=load()
plans=json.loads(Path("src/kidney_plans.js").read_text().split("=",1)[1].strip().rstrip(";"))
def objective(row,lobes):
    a,b=lobes[0]+lobes[3],lobes[1]+lobes[2]
    n=int(row.branch_tips+.5)
    return (round(abs(median(a)-row.regional[0])+abs(median(b)-row.regional[1]),9),
            round(abs(sum(a+b)-row.mean_depth*n),9))
def valid(row,lobes):
    leaves=[d for lobe in lobes for d in lobe]
    # A full binary tree: Kraft sum exactly one, the published tip count and maximum depth.
    return (len(leaves)==int(row.branch_tips+.5) and max(leaves)==int(row.max_depth+.5)
            and sum(2.0**-d for d in leaves)==1.0)
for k in range(18,24):
    row=groups[k]
    lobes,medians=solve(row)
    exported=plans[str(k)]
    # The MILP has tied optima at some stages, and which one HiGHS returns depends on the
    # SciPy version. The export must be a valid tree with the same optimal objective.
    assert valid(row,lobes) and valid(row,exported),k
    assert objective(row,lobes)==objective(row,exported),(k,objective(row,lobes),objective(row,exported))
    if k>19:continue
    cap=int(row.max_depth+.5)
    n=int(row.branch_tips+.5)
    profiles={2:{(2,2)}}
    for size in range(3,n-1):
        profiles[size]={tuple(sorted(seq[:i]+(d+1,d+1)+seq[i+1:]))
                        for seq in profiles[size-1] for i,d in enumerate(seq) if d<cap}
    def cost(a,b):
        return (abs(median(a)-row.regional[0])+abs(median(b)-row.regional[1]),
                abs(sum(a+b)-row.mean_depth*n))
    best=min(cost(a,b) for i in range(2,n-1) for a in profiles[i] for b in profiles[n-i]
             if max(a+b)==cap and abs(sum(a+b)/n-row.mean_depth)<=.07)
    assert cost(lobes[0]+lobes[3],lobes[1]+lobes[2])==best
print("PASS regenerated six plans and exhaustive objective check at stages 18 and 19")
