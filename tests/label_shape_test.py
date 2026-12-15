"""Compare region counts, location picks and six-neighbour layers with SciPy."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json
import subprocess
import sys

import numpy as np
from scipy import ndimage

script="""
const {auditLabelShape}=require('./src/palette_evidence');
const {deepStrictEqual,throws}=require('node:assert');
const row={label:1,value:3,voxels:2,status:'CONDITIONAL'};
throws(()=>auditLabelShape([1,1,1],[3,1,1],row,row));
throws(()=>auditLabelShape([1,1],[2,1,1],row,{status:'UNKNOWN'}));
const results=JSON.parse(require('fs').readFileSync(0,'utf8')).map(([dims,data,n])=>{
 const values=Uint8Array.from(data);
 const result=auditLabelShape(values,dims,{...row,voxels:n}, {...row,value:1,voxels:1,cell:'Q16'});
 deepStrictEqual(Array.from(values),data);
 return result;
});
console.log(JSON.stringify(results));
"""
rng=np.random.default_rng(57)
cases=[np.ones((1,1,1),bool),np.eye(7,dtype=bool)[None],np.ones((5,6,7),bool)]
for _ in range(50):
    mask=rng.random(tuple(rng.integers(1,15,3)))<rng.uniform(.02,.98)
    mask.flat[rng.integers(mask.size)]=True
    cases.append(mask)
args=[[a.shape[::-1],a.astype(int).ravel().tolist(),int(a.sum())] for a in cases]
results=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode()))
for a,r in zip(cases,results,strict=True):
    comp,n=ndimage.label(a)
    sizes=np.bincount(comp.ravel())[1:]
    assert n==r["components"]
    interfaces=[np.count_nonzero(np.diff(a,axis=k)) for k in [2,1,0]]
    assert sum(interfaces)==sum(sum(v["facesXYZ"]) for v in r["contacts"])
    for contact in r["contacts"]:
        assert contact["facesXYZ"]==interfaces and contact["label"]==0
        x=contact["insideXYZ"]
        y=contact["outsideXYZ"]
        assert a[tuple(x[::-1])] and not a[tuple(y[::-1])]
        assert sum(abs(u-v) for u,v in zip(x,y))==1
    assert r["eroded"]==ndimage.binary_erosion(a).sum()
    assert r["dilated"]==ndimage.binary_dilation(a).sum()
    assert r["targetCellsAtReferenceRatio"]==3
    assert r["oneLayerBracketsTarget"]==(r["eroded"]<=3<=r["dilated"])
    assert [p["cells"] for p in r["largest"]]==sorted(sizes,reverse=True)[:3]
    picked=set()
    for part in r["largest"]:
        region=comp[tuple(part["indexXYZ"][::-1])]
        assert region and region not in picked and sizes[region-1]==part["cells"]
        picked.add(region)
print(len(cases),"synthetic cases passed")
if "--atlas" in sys.argv:
    import atlas_stream
    for spec,labels,dims in [('CS13-836',[4,54],(247,540,347)),('CS23-9226',[83,61],(208,703,626))]:
        raw=atlas_stream.fetch(spec,'am')
        decoder="process.stdout.write(require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0)).values)"
        data=np.frombuffer(subprocess.check_output(['node','-e',decoder],input=raw),np.uint8).reshape(dims)
        for label in labels:
            coords=np.where(data==label)
            area=tuple(slice(max(0,v.min()-1),v.max()+2) for v in coords)
            mask=data[area]==label
            comp,n=ndimage.label(mask)
            target,expected={4:(3,1305),54:(53,83560),83:(82,532),61:(84,855)}[label]
            other=data[area]==target
            faces=0
            for axis in range(3):
                a=np.moveaxis(mask,axis,0)
                b=np.moveaxis(other,axis,0)
                faces+=np.count_nonzero(a[1:]&b[:-1])+np.count_nonzero(b[1:]&a[:-1])
            assert faces==expected,(label,target,faces)
            print("contact",label,target,faces)
            print(spec,label,n,np.bincount(comp.ravel())[1:].max(),
                  ndimage.binary_erosion(mask).sum(),ndimage.binary_dilation(mask).sum())
