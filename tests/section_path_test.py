"""Independent voxel graph and matrix exponential comparison for sparse paths."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_path import shape_fill
from pathlib import Path
import json,subprocess
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import expm_multiply
from scipy.ndimage import label

js="""
const {sectionPath}=require('./src/section_path');
const {diffuseField}=require('./src/voxel_transport');
const data=JSON.parse(require("fs").readFileSync(0,"utf8"));
console.log(JSON.stringify(data.map(args=>sectionPath(...args,diffuseField))));
"""
cases=[]
def add(vol,axis=2,spacing=(2,3,4),planes=None):
    size=vol.shape[::-1]
    cases.append([vol.ravel().tolist(),size,[v//2 for v in size],1,axis,
                  [0,size[axis]-1] if planes is None else planes,spacing])

add(np.array([[[1]],[[0]],[[1]]]))
add(np.array([[[1,0,0]],[[1,1,1]],[[0,0,1]]]))
add(np.array([[[1,1]],[[1,0]],[[1,0]]]))
rng=np.random.default_rng(74)
for a in range(3):
    for b in range(10):
        v=rng.integers(0,2,(5,4,3))
        v[:,0,0]=v[0,:,0]=v[0,0,:]=1
        add(v,a)
known=len(cases)
add(np.ones((3,1,1)),spacing=None)
add(np.ones((3,1,1)),planes=[0])
add(np.ones((18,1,1)))
add(np.array([[[1]],[[1]],[[0]]]))
rows=json.loads(subprocess.check_output(["node","-e",js],cwd=Path(__file__).parent.parent,input=json.dumps(cases),text=True))
assert len(rows)==len(cases)
assert all(r["status"]=="UNKNOWN" for r in rows[known:])
assert rows[0]["lowerTie"]["connected"] and not rows[0]["reference"]["connected"]
assert not rows[1]["upperTie"]["connected"] and rows[1]["reference"]["connected"]
assert rows[2]["lowerTie"]["fine"]["fraction"]!=rows[2]["upperTie"]["fine"]["fraction"]
errors=[]
for args,row in zip(cases[:known],rows):
    values,dims,pos,_,a,planes,spacing=args
    vol=np.array(values).reshape(dims[::-1])
    coord=np.indices(vol.shape)[2-a]
    last=dims[a]-1
    for name in ("reference","lowerTie","upperTie","shape"):
        mask=vol if name=="reference" else np.take(vol,np.where(2*np.arange(last+1)+(name=="upperTie")>last,last,0),axis=2-a)
        if name=="shape":
            ends=np.moveaxis(vol,2-a,0).astype(bool)
            mask=np.moveaxis(shape_fill(ends[0],ends[-1],last),0,2-a).astype(int)
        labels,_=label(mask)
        start=(coord==0)&(mask==1)
        end=(coord==last)&(mask==1)
        result=row[name]
        assert result["connected"]==bool(set(labels[start])&set(labels[end]))
        op=np.zeros((mask.size,mask.size))
        for i,j in zip(*np.where(mask.reshape(-1,1)*mask.reshape(1,-1))):
            delta=abs(np.array(np.unravel_index(i,mask.shape))-np.unravel_index(j,mask.shape))
            if delta.sum()==1:
                rate=10/spacing[2-delta.argmax()]**2
                op[i,j]=rate
                op[i,i]-=rate
        exact=expm_multiply(csr_matrix(op),start.ravel().astype(float))[end.ravel()].sum()/start.sum()
        envelope=row["evidence"]["transport"]
        assert envelope["lower"]-1e-12<=exact<=envelope["upper"]+1e-12
        errors.append(abs(result["fine"]["fraction"]-exact))
        assert abs(result["fine"]["residualAttomoles"])<1e-10
        assert result["refinement"]=="WITHIN_TOLERANCE" and errors[-1]<1e-5
print("PASS",len(errors),"solutions, maximum absolute fraction error",max(errors))
