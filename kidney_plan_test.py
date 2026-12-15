"""Verify the export and exhaustively enumerate small two-lobe depth profiles."""
from statistics import median
from pathlib import Path
import json
from kidney_plan import solve,load

groups,_=load()
plans=json.loads(Path("kidney_plans.js").read_text().split("=",1)[1].strip().rstrip(";"))
for k in range(18,24):
    row=groups[k]
    lobes,medians=solve(row)
    assert lobes==plans[str(k)]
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
