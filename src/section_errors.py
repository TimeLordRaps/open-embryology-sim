"""Sparse parallel section experiment on two fingerprinted atlas label volumes."""
import json
from pathlib import Path
import subprocess
import sys
import math
import numpy as np
from atlas_stream import fetch, PAIRS

def metrics(profile,step):
    total=int(profile.sum())
    if total<=0 or not 1<=step<=len(profile):
        raise ValueError("Absent label or invalid spacing")
    estimates=[int(profile[i::step].sum())*step for i in range(step)]
    if sum(estimates)!=step*total:
        raise ArithmeticError("Phase average mismatch")
    errors=[abs(n-total) for n in estimates]
    return [round(100*sum(errors)/(step*total),4),round(100*max(errors)/total,4),estimates.count(0)]

BUDGETS=(4,8,16,32,64,128)

def fixed_count(profile,k):
    """Equal-probability systematic sections, all grid phases, no replacement."""
    n=len(profile)
    if not 1<=k<=n or np.any(profile<0) or profile.sum()<=0:
        raise ValueError("Invalid section budget or profile")
    total=int(profile.sum())
    planes=(np.arange(k)*n+np.arange(n)[:,None])//k
    sampled=profile[planes].sum(axis=1)
    if sampled.sum()!=k*total:
        raise ArithmeticError("Unequal inclusion")
    residual=np.abs(n*sampled-k*total)
    return [round(100*residual.mean()/(k*total),6),
            round(100*int(residual.max())/(k*total),6),int(np.count_nonzero(sampled==0))]

def shared(profile,k):
    """Same phase and same planes for every structure. Rows are candidate labels."""
    m,n=profile.shape
    totals=profile.sum(axis=1)
    if m<1 or not 1<=k<=n or np.any(profile<0) or np.any(totals<=0):
        raise ValueError("Invalid shared section data")
    planes=(np.arange(k)*n+np.arange(n)[:,None])//k
    samples=profile[:,planes].sum(axis=2)
    missing=(samples==0).sum(axis=0)
    errors=np.abs(samples*n/(k*totals[:,None])-1)*100
    return dict(misses=np.bincount(missing,minlength=m+1).tolist(),
                average=round(float(errors.mean()),6),
                worstLabelMean=round(float(errors.max(axis=0).mean()),6))

def shared_grid(profiles):
    from section_adaptive import adaptive
    axes=[]
    for profile in profiles:
        plans=adaptive(profile,BUDGETS)
        rows=[]
        for k,plan in zip(BUDGETS,plans):
            base=shared(profile,k)
            if plan[1]["incomplete"]!=len(profile[0])-base["misses"][0]:
                raise ArithmeticError("Shared and cyclic plans disagree")
            rows.append(dict(**base,adaptive=plan))
        axes.append(rows)
    return axes

def read(specimen):
    js="""const bytes=require("node:fs").readFileSync(0);
    const a=require("./amira_volume").decodeAmira(bytes);
    const hash=require("crypto").createHash("sha256").update(bytes).digest("hex");
    const {paletteEvidence,atlasVolumeRows}=require("./palette_evidence");
    const {names}=paletteEvidence(hash,a);
    const chosen=atlasVolumeRows.map(r=>{
      const ids=[...names].filter(([i,name])=>name===r[1]);
      if(ids.length!==1)throw Error("Missing label "+r[1]);
      return [ids[0][0],r[1]];
    });
    process.stdout.write(JSON.stringify([a.dims,chosen,a.bounds])+"\\n");
    process.stdout.write(Buffer.from(a.values));"""
    raw=subprocess.check_output(["node","-e",js],input=fetch(specimen,"am"),cwd=Path(__file__).parent.parent)
    header,values=raw.split(b"\n",1)
    dims,labels,bounds=json.loads(header)
    spans=[bounds[i+1]-bounds[i] for i in (0,2,4)]
    centres=[v/(n-1) for v,n in zip(spans,dims)]
    published={"CS13-836":15,"CS23-9226":120}[specimen]
    pitches=dict(centres=centres,edges=[v/n for v,n in zip(spans,dims)],
                 published=centres[:2]+[published])
    targets=[120,240,480,960,1920]
    steps=[[1,2,4,8,16,32] for _ in dims]
    for pitch in pitches.values():
        for i,dx in enumerate(pitch):
            if not math.isfinite(dx) or dx<=0:raise ValueError("Invalid spacing")
            for target in targets:
                s=max(1,math.floor(target/dx+.5))
                if s<=dims[i] and s not in steps[i]:steps[i].append(s)
    print(pitches,steps,flush=True)
    grid=np.frombuffer(values,dtype=np.uint8).reshape(dims[::-1])
    print(specimen,dims,flush=True)
    out={}
    stack=[[] for _ in dims]
    for code,name in labels:
        mask=grid==code
        profiles=[mask.sum(axis=tuple(i for i in range(3) if i!=axis)) for axis in (2,1,0)]
        for a,p in zip(stack,profiles):a.append(p)
        out[name]=dict(code=code,budget=[[fixed_count(p,k) for k in BUDGETS] for p in profiles],
                       axes=[[metrics(p,s) for s in strides] for p,strides in zip(profiles,steps)])
    return dict(shared=shared_grid(map(np.array,stack)),dims=dims,budgets=BUDGETS,bounds=bounds,pitches=pitches,steps=steps,targets=targets,source=PAIRS[specimen][0],labels=out)

if __name__=="__main__":
    result={k:read(k) for k in PAIRS}
    if "--export" in sys.argv:
        Path(__file__).with_name("section_errors.js").write_text(
            "const sectionErrors="+json.dumps(result,separators=(",",":"))+";\n")
