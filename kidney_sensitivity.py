"""Retrospective sensitivity of the stage 21 to 22 transition."""
from kidney_joint import joint, InfeasibleFit
from kidney_balance import baseline, summarize

def earlier_median():
    source={k:baseline()[k] for k in ("21","22")}
    for target in (5,5.5,6):
        try:
            _,cost=joint(source,extra=125,ordered=False,minimize_spread=False,
                         inner_targets={"21":target})
        except InfeasibleFit:
            cost=None
        print("Stage 21 median",target,"infeasible" if cost is None else cost,flush=True)
        yield cost

def compare():
    source={k:baseline()[k] for k in ("21","22")}
    for ordered,regions in [(True,(0,1)),(False,(0,1)),(False,(0,)),(False,(1,)),(False,())]:
        trees,cost=joint(source,extra=125,ordered=ordered,regions=regions,minimize_spread=False)
        print(ordered,regions,cost,[summarize(t) for t in trees.values()],flush=True)
        yield ordered,regions,cost,trees

def sweep():
    from pathlib import Path
    import json
    path=Path(__file__).with_name("kidney_flexible.js")
    fitted=json.loads(path.read_text().split("=",1)[1].strip().rstrip(";"))
    source={k:fitted[k] for k in ("21","22")}
    export={}
    for target in (5,5.5,6,6.5,7):
        out,cost=joint(source,extra=125,lock_first=True,inner_targets={"22":target})
        if out["21"]!=source["21"]:
            raise ValueError("Earlier tree changed")
        export[str(target)]=out["22"]
        print(target,cost,list(map(len,out["22"])),flush=True)
    return export

if __name__=="__main__":
    import sys,json
    from pathlib import Path
    if list(earlier_median())!=[None,None,9]:
        raise ValueError("Earlier median feasibility changed")
    costs=[cost for _,_,cost,_ in compare()]
    if costs!=[9,9,0,9,0]:
        raise ValueError(costs)
    data=sweep()
    if "--export" in sys.argv:
        Path(__file__).with_name("kidney_sweep.js").write_text(
            "const kidneySweep="+json.dumps(data,separators=(",",":"))+";\n")
