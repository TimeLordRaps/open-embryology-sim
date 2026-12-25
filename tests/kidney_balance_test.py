"""Check balanced exports and small cases by exhaustive subtree splitting."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
from pathlib import Path
from statistics import median
from kidney_balance import baseline,balance,summarize

def gap(lobes):
    sizes=list(map(len,lobes))
    return max(sizes)-min(sizes)

def exhaustive(original):
    n,cap,total,outer,inner=summarize(original)
    profiles={1:{(2,)}}
    for count in range(2,n-2):
        profiles[count]={tuple(sorted(seq[:j]+(d+1,d+1)+seq[j+1:]))
                         for seq in profiles[count-1] for j,d in enumerate(seq) if d<cap}
    def pairs(target):
        options={}
        for a in profiles:
            for b in range(a,min(n-a-1,n-2)):
                for left in profiles[a]:
                    for right in profiles[b]:
                        points=left+right
                        if median(points)==target:
                            options.setdefault((a+b,sum(points)),set()).add((a,b,max(points)))
        return options
    inside=pairs(inner)
    return min(max(b,d)-min(a,c)
               for (count,depth),options in pairs(outer).items()
               for a,b,x in options
               for c,d,y in inside.get((n-count,total-depth),())
               if max(x,y)==cap)

export=json.loads((Path(__file__).resolve().parent.parent / "src" / "kidney_balanced.js").read_text().split("=",1)[1].strip().rstrip(";"))
for k,original in baseline().items():
    plan=export[k]
    assert summarize(plan)==summarize(original)
    assert all(sum(2**(-d) for d in l)==.25 for l in plan)
    assert gap(plan)==gap(balance(original))<=gap(original)
    if int(k)<=19:
        assert gap(plan)==exhaustive(original)
    print(k,gap(original),gap(plan))
print("PASS preserved summaries and prefix weights, rerun objectives, exhaustive stages 18 and 19")
