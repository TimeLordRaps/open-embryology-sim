"""Compare browser face counts with array differences on two local atlas pairs."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import numpy as np
from PIL import Image, ImageSequence

def interfaces(labels):
    result=np.zeros((256,256,3),dtype=np.int64)
    for k in range(3):
        slices=np.moveaxis(labels,2-k,0)
        for x,y in zip(slices[:-1],slices[1:]):
            edge=(x!=y)&(x!=0)&(y!=0)
            u,v=x[edge],y[edge]
            np.add.at(result[:,:,k],(np.minimum(u,v),np.maximum(u,v)),1)
    return result

def check(am,tif):
    js="""const bytes=require("fs").readFileSync(0);
    const a=require('./src/amira_volume').decodeAmira(bytes);
    const hash=require("crypto").createHash("sha256").update(bytes).digest("hex");
    const {reference,names}=require('./src/palette_evidence').paletteEvidence(hash,a);
    const lookup=require('./src/adjacency').labelInterfaces(a.values,a.dims);
    const pairs=[];
    for(const [i,x] of names)for(const [j,y] of names)if(i<j)pairs.push([i,j,x,y,lookup(i,j)]);
    console.log(JSON.stringify({reference,pairs}));"""
    record=json.loads(subprocess.check_output(["node","-e",js],input=am,cwd=Path(__file__).resolve().parent.parent))
    if hashlib.sha256(tif).hexdigest()!=record["reference"]:
        raise ValueError("Mismatched palette reference")
    with Image.open(io.BytesIO(tif)) as image:
        counts=interfaces(np.stack([np.asarray(page).copy() for page in ImageSequence.Iterator(image)]))
    pairs={}
    for i,j,x,y,actual in record["pairs"]:
        np.testing.assert_array_equal(counts[i,j],actual)
        pairs[tuple(sorted((x,y)))]=sum(actual)
    return pairs

if __name__=="__main__":
    if sys.argv[1:] == ["--atlas"]:
        from atlas_stream import compare
        first,second=compare(check)
    elif len(sys.argv)==5:
        a,b,c,d=[Path(arg).read_bytes() for arg in sys.argv[1:]]
        first,second=check(a,b),check(c,d)
    else:
        print("SKIP adjacency_reference_test: use --atlas or provide two local Amira and image-stack pairs")
        raise SystemExit(0)
    common=first.keys()&second.keys()
    print("Pairs in A, B, shared",len(first),len(second),len(common))
    for x,y in [(True,True),(True,False),(False,True),(False,False)]:
        group=[k for k in common if bool(first[k])==x and bool(second[k])==y]
        print(x,y,len(group))

