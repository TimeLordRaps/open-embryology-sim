"""Outer bound for the sample spread of kidney mean depths, ignoring regional constraints."""
from itertools import product
from statistics import stdev
import json
from pathlib import Path
from kidney_reference import load

def bounds(n,cap):
    # State is available nodes and tips still required, at this generation.
    states={(4,n):(0,0)}
    for d in range(2,cap+1):
        next_states={}
        for (nodes,left),(low,high) in states.items():
            for tips in range(nodes+1):
                children=2*(nodes-tips)
                remaining=left-tips
                if d==cap:
                    if children or remaining or not tips: continue
                elif not children or not children<=remaining<=children*2**(cap-d-1):
                    continue
                key=children,remaining
                a,b=next_states.get(key,(float("inf"),-1))
                next_states[key]=min(a,low+tips*d),max(b,high+tips*d)
        states=next_states
    return tuple(x/n for x in states[0,0])

if __name__=="__main__":
    data=json.loads(Path(__file__).with_name("kidney_cohort.js").read_text().split("=",1)[1].strip()[:-1])
    row=load()[0][21]
    for fit in data.values():
        tips=[sum(t,[]) for t in fit["trees"]]
        limits=[bounds(len(t),max(t)) for t in tips]
        assert all(lo<=sum(t)/len(t)<=hi for t,(lo,hi) in zip(tips,limits))
        # Variance is convex in each coordinate. Some maximum is at a corner.
        maximum=max(map(stdev,product(*limits)))
        # Clip the box at the upper rounding limit of the reported mean.
        # New vertices have at most one coordinate away from its endpoints.
        ceiling=(row.mean_depth+.05)*len(limits)
        candidates=[v for v in product(*limits) if sum(v)<=ceiling]
        for i,(lo,hi) in enumerate(limits):
            for v in product(*(limits[:i]+limits[i+1:])):
                x=ceiling-sum(v)
                if lo<=x<=hi:
                    candidates.append((*v,x))
        clipped=max(map(stdev,candidates))
        print("Unrestricted",maximum,"with mean ceiling",clipped)
        assert clipped<row.branching_spreads[1]-.05
