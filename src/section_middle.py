"""Third-specimen evaluation. Export aggregate numerical errors only."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import io,json,re,subprocess,sys
import amira_header
from pathlib import Path
from PIL import Image,ImageSequence
import numpy as np
from atlas_6524 import read,PINS
from atlas_836_check import palette_audit
from section_errors import fixed_count,BUDGETS,shared_grid

def choose(a,b):
    # Lower worst mean error on the two endpoints. Break ties by axis index.
    return min(range(3),key=lambda i:max(a[i],b[i]))

def main():
    root=Path(__file__).parent.parent
    endpoints=derived_json('section_errors.js')
    first,last=endpoints.values()
    assert first["budgets"]==last["budgets"]==list(BUDGETS)
    am=read("am")
    tif=read("tif")
    header=am.split(b"# Data section follows",1)[0].decode("latin1")
    block=header.split("    Materials {\n")[1].split("\n    }")[0]
    names=re.findall(r"^        ([^{}\n]+) \{\n",block,re.M)
    dims=list(amira_header.lattice(am))  # grid size from the pinned file's own header
    with Image.open(io.BytesIO(tif)) as image:
        palette=np.array(image.getpalette()).reshape(-1,3)
        _,_,unique=palette_audit(am,palette,np.arange(len(names)))
        codes={name:names.index(name) for name in first["labels"] if name in last["labels"]
               and names.count(name)==1 and names.index(name) in unique}
        if not codes:raise ValueError("No shared candidates")
        print(codes,flush=True)
        lookup=np.full(256,-1,dtype=int)
        for i,c in enumerate(codes.values()):lookup[c]=i
        profiles=[np.zeros((len(codes),n),dtype=np.int64) for n in dims]
        for z,page in enumerate(ImageSequence.Iterator(image)):
            if page.size!=tuple(dims[:2]) or not np.array_equal(palette,np.array(page.getpalette()).reshape(-1,3)):
                raise ValueError("Stack geometry or palette changed")
            labels=lookup[np.asarray(page)]
            y,x=np.nonzero(labels>=0)
            index=labels[y,x]
            for axis,coords in enumerate((x,y)):
                n=dims[axis]
                profiles[axis]+=np.bincount(index*n+coords,minlength=n*len(codes)).reshape(-1,n)
            profiles[2][:,z]=np.bincount(index,minlength=len(codes))
        assert z+1==dims[2]
    js="""const {stage18,stage18Frame}=require('./slice_decode');
    const codes=JSON.parse(process.argv[1]),lookup=new Int16Array(256).fill(-1);
    codes.forEach((c,i)=>lookup[c]=i);
    const raw=require('fs').readFileSync(0),dims=stage18Frame(raw).dims,w=dims[0];
    const p=dims.map(n=>codes.map(()=>Array(n).fill(0)));
    stage18(raw,(plane,z)=>{
      for(let i=0;i<plane.length;i++){
        const k=lookup[plane[i]];
        if(k>=0){p[0][k][i%w]++;p[1][k][Math.floor(i/w)]++;p[2][k][z]++;}
      }
    });
    console.log(JSON.stringify(p));"""
    other=json.loads(subprocess.check_output(["node","-e",js,json.dumps(list(codes.values()))],input=am,cwd=root/"src"))
    for a,b in zip(profiles,other):np.testing.assert_array_equal(a,b)
    out={}
    hits=0
    for i,(name,code) in enumerate(codes.items()):
        axes=[[fixed_count(profile[i],k) for k in BUDGETS] for profile in profiles]
        out[name]=dict(code=code,budget=axes)
        for j,k in enumerate(BUDGETS):
            a,b=([axis[j][0] for axis in g["labels"][name]["budget"]] for g in (first,last))
            pick=choose(a,b)
            test=[axis[j][0] for axis in axes]
            hits+=test[pick]==min(test)
            print(name,k,"XYZ"[pick],test[pick],min(test))
    print("Matched",hits,"of",len(out)*len(BUDGETS))
    if "--export" in sys.argv:
        data=dict(shared=shared_grid(profiles),dims=dims,sources=PINS,labels=out,budgets=BUDGETS)
        (root/"src/section_middle.js").write_text("const sectionMiddle="+json.dumps(data,separators=(",",":"))+";\n")

if __name__=="__main__":
    main()
