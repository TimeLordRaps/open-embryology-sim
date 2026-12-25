"""Retrospective stage-level kidney forecast. Fit transitions using earlier stages only."""
from math import exp,isfinite,log,sqrt
from statistics import mean
from kidney_reference import load

def estimate(x,y,next_x):
    center=mean(x)
    denom=sum((v-center)**2 for v in x)
    if denom<=1e-12:
        raise ValueError("Insufficient predictor variation")
    slope=sum((v-center)*w for v,w in zip(x,y))/denom
    z=mean(y)+slope*(next_x-center)
    if not isfinite(z):
        raise ValueError("Nonfinite estimate")
    return 100/(1+exp(-z)) if z>=0 else 100*exp(z)/(1+exp(z))

def predict(history,target):
    if target<18 or sorted(history)!=list(range(14,target)):
        raise ValueError("Require at least three complete earlier transitions")
    rows=[history[k] for k in sorted(history)]
    if any(r.branch_tips is None or not isfinite(r.branch_tips) or r.branch_tips<=0
           or not 0<r.percent<100 for r in rows):
        raise ValueError("Missing or invalid history")
    # Earlier-stage predictor paired with next-stage response.
    tips=[log(r.branch_tips) for r in rows]
    logits=[log(r.percent/(100-r.percent)) for r in rows[1:]]
    return (rows[-1].percent,estimate(list(range(14,target-1)),logits,target-1),
            estimate(tips[:-1],logits,tips[-1]))

def replay(groups):
    rows=[]
    for k in range(18,24):
        past={j:groups[j] for j in range(14,k)}
        forecasts=predict(past,k)
        actual=groups[k]
        variance=actual.spread**2*(actual.organs-1)/actual.organs
        rows.append(dict(stage=k,tips=past[k-1].branch_tips,embryos=actual.embryos,
                         priorRegion=past[k-1].regional,observedRegion=actual.regional,
                         priorDepth=[past[k-1].mean_depth,past[k-1].max_depth],
                         observedDepth=[actual.mean_depth,actual.max_depth],
                         organs=actual.organs,observed=actual.percent,observedTips=actual.branch_tips,forecasts=forecasts,
                         squared=[variance+(p-actual.percent)**2 for p in forecasts]))
    return rows

def summary(rows):
    return [sqrt(mean(row["squared"][i] for row in rows)) for i in range(3)]

def transition(groups,parts):
    """Describe the observed split only after forecasting."""
    from kidney_reference import pooled
    if [n for n,_,_ in parts]!=[6,4] or not all(0<m<100 and s>=0 for n,m,s in parts):
        raise ValueError("Unexpected stage 23 subgroups")
    count,center,spread=pooled(parts)
    row=groups[23]
    if count!=row.organs or abs(center-row.percent)>.05 or abs(spread-row.spread)>.05:
        raise ValueError("Subgroups disagree with published summary")
    within=sum((n-1)*s*s for n,m,s in parts)
    between=sum(n*(m-center)**2 for n,m,s in parts)
    return dict(total=count,expanded=parts[1][0],means=[m for n,m,s in parts],
                betweenShare=between/(within+between),previous=groups[22].percent)

def render(rows,split=None):
    import json
    source="const kidneyRows="+json.dumps(rows,allow_nan=False,indent=2)+";\n"

    if split is not None:
        source+="const kidneySplit="+json.dumps(split,allow_nan=False,indent=2)+";\n"
    return source

if __name__=="__main__":
    import sys
    from pathlib import Path
    groups,parts=load()
    rows=replay(groups)
    if "--export" in sys.argv:
        Path(__file__).with_name("kidney_data.js").write_text(render(rows,transition(groups,parts)),encoding="utf-8")
    for row in rows:
        print(row["stage"],row["observed"],row["forecasts"])
    print("All",summary(rows),"Without last stage",summary(rows[:-1]))
