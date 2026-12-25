"""Check consecutive-section forecast extrema from cell and adjacency histograms."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import hashlib
import json
import re
import subprocess
from pathlib import Path
import numpy as np

ROOT=Path(__file__).parent.parent
SCAN=r"""
const {dims:[w,h,d],entries}=JSON.parse(process.argv[1]);
const bytes=require("fs").readFileSync(0),mark=Buffer.from("# Data section follows\n@1\n");
const pos=bytes.indexOf(mark)+mark.length;
const n=Number(bytes.subarray(0,pos).toString("latin1").match(/byte Labels.*HxByteRLE,(\d+)/)[1]);
const ids=Object.keys(entries).sort((a,b)=>entries[a].name<entries[b].name?-1:1);
const size=ids.length,map=new Int16Array(256).fill(-1);
ids.forEach((key,i)=>map[key]=i);
const gaps=JSON.parse(process.argv[2]),lags=[1,...gaps.map(g=>g+1)];
const ring=Array.from({length:Math.max(...lags)+1},()=>new Int16Array(w*h));
const out=[];
require("./src/slice_decode").slices(bytes.subarray(pos,pos+n),w*h,d,(plane,z)=>{
 const now=ring[z%ring.length],back=lags.map(l=>z>=l?ring[(z-l)%ring.length]:null);
 const cells=new Uint32Array(size),counts=new Uint32Array((2+lags.length)*size*size);
 for(let i=0;i<now.length;i++){
   const a=now[i]=map[plane[i]];
   if(a<0)continue;
   cells[a]++;
   if(i%w&&now[i-1]>=0)counts[a*size+now[i-1]]++;
   if(i>=w&&now[i-w]>=0)counts[(size+a)*size+now[i-w]]++;
   for(let j=0;j<back.length;j++){
     const b=back[j]?.[i];
     if(b>=0)counts[((2+j)*size+a)*size+b]++;
   }
 }
 out.push([[...cells],[...counts]]);

});
console.log(JSON.stringify(out));
"""

def rebuild(cells,hist,gap,channel):
    d,k=cells.shape
    if not 1<=gap<=d-2:
        raise ValueError("Need two flanking planes")
    # Each row copies the left flank, right flank or closest flank.
    splits=[gap,0] if gap==1 else [gap,0,(gap+1)//2]
    z=np.repeat(np.arange(1,d-gap),len(splits))
    left=np.tile(splits,d-gap-1)
    right=gap-left
    def replace(values):
        cumulative=np.cumsum(values,axis=0)
        copies=values[z-1]*left.reshape((-1,)+(1,)*(values.ndim-1))
        copies+=values[z+gap]*right.reshape((-1,)+(1,)*(values.ndim-1))
        return cumulative[-1]-cumulative[z+gap-1]+cumulative[z-1]+copies,copies
    volume,copied=replace(cells)
    contacts=np.empty((len(z),3,k,k),dtype=np.int64)
    contacts[:,:2],_=replace(hist[:,:2])
    seams=np.cumsum(hist[:,2],axis=0)
    contacts[:,2]=seams[-1]-seams[z+gap]+seams[z-1]+hist[z+gap,channel]
    diag=np.arange(k)
    contacts[:,2,diag,diag]+=copied
    contacts=np.concatenate([hist[:,:3].sum(0,keepdims=True),contacts])
    volume=np.vstack([cells.sum(0),volume])
    surfaces=2*(volume[:,None,:]-contacts[:,:,diag,diag])
    a,b=np.triu_indices(k,1)
    shared=contacts[:,:,a,b]+contacts[:,:,b,a]
    bounds=surfaces[:,:,a]+surfaces[:,:,b]
    return shared,bounds,(volume>0).all(axis=1)

def profiles(raw,case,gaps=(1,)):
    stage=int(case["specimen"][2:4])
    rows=json.loads(subprocess.check_output(["node","-e",SCAN,json.dumps(case),json.dumps(gaps)],input=raw,cwd=ROOT))
    cells,counts=map(np.asarray,zip(*rows))
    d,k=cells.shape
    hist=counts.reshape(d,3+len(gaps),k,k)
    box=list(map(float,re.search(rb"BoundingBox ([-+0-9.eE ]+),",raw[:262144])[1].split()))
    result={}
    for channel,gap in enumerate(gaps,3):
        shared,bounds,valid=rebuild(cells,hist,gap,channel)
        for model in ("equal","edges","centres","table"):
            pitch=np.subtract(box[1::2],box[::2])/(np.array(case["dims"])-int(model!="edges"))
            if model=="equal": pitch[:]=1
            if model=="table": pitch[2]={13:15,18:10,23:120}[stage]
            weight=(np.prod(pitch)/pitch)[None,:,None]
            values=np.full((len(valid),shared.shape[-1]),np.nan)
            values[valid]=2*(weight*shared[valid]).sum(1)/(weight*bounds[valid]).sum(1)
            result[model if gap==1 else (model,gap)]=values
    return stage,result

def run(lengths=(1,)):
    from atlas_boundary import fetch
    from atlas_6524 import read
    cases={}
    for name in ("src/guided_catalog.js","src/guided_middle.js"):
        text=resolve(name).read_text(encoding="utf8")
        cases.update(json.JSONDecoder().raw_decode(text[text.index("{"):])[0]["catalog"])
    data={}
    for code in ("CS13-836","CS18-6524","CS23-9226"):
        raw=read("am") if code=="CS18-6524" else fetch(code,"am")
        stage,result=profiles(raw,cases[hashlib.sha256(raw).hexdigest()],lengths)
        data[stage]=result
    for model in data[13]:
        for changed in data:
            early,base,end=[data[s][model][1:] if s==changed else data[s][model][0] for s in data]
            trend=np.clip(2*base-early,0,1)
            gaps=100*(np.abs(trend-end)-np.abs(base-end)).mean(1)
            if isinstance(model,tuple):
                valid=np.isfinite(gaps)
                if not valid.any():
                    print(model,changed,"all unknown")
                    continue
                def extreme(i):
                    return (round(float(gaps[i]),8),int(i//3+2),("left","right","nearest")[i%3])
                print(model,changed,len(gaps),"unknown",int((~valid).sum()),"trend wins",int((gaps<0).sum()),
                      extreme(np.nanargmin(gaps)),extreme(np.nanargmax(gaps)),flush=True)
                continue
            def describe(i):
                plane=i//2+2
                return (float(gaps[i]),int(plane),int(plane+2*(i%2)-1))
            print(model,changed,len(gaps),describe(gaps.argmin()),describe(gaps.argmax()),flush=True)

if __name__=="__main__":
    import sys
    run((1,2,4,8,16,32) if "--blocks" in sys.argv else (1,))
