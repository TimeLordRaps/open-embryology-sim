"""Independent one-step check of registration, common coverage and diffusion."""
import json
import subprocess
import numpy as np

dims=[12,10,8]
spacing=np.array([1.,1.2,1.5])
xyz=np.indices(dims[::-1])[::-1].reshape(3,-1).T
first=1+((xyz>=3)&(xyz<7)).all(axis=1).astype(int)
second=np.roll(first.reshape(dims[::-1]),1,axis=2).ravel()
second[40:55]=0
a=np.array([[1,1,1],[7,1,1],[1,6,1],[1,1,6],[7,6,6]],float)
b=a+[1,0,0]
b[-1]+=[1.3,-.7,.4]
rows=["fit "+" ".join(map(str,p)) for p in np.c_[a,b]]
rows.append("check 4 4 4 5 4 4")
script="""
const {registrationTransport}=require('./src/voxel_transport');
const {checkLandmarkPairs}=require('./src/landmark');
const [dims,spacing,a,b,text]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const fit=checkLandmarkPairs(text,dims,spacing);
let fields;
const result=registrationTransport(a,b,dims,2,new Set([0]),fit,1,.25,.01,0,"euler",1,f=>fields=f);
console.log(JSON.stringify([result,Array.from(fields.mask),Array.from(fields.parent),Array.from(fields.children)]));
"""
args=[dims,spacing.tolist(),first.tolist(),second.tolist(),"\n".join(rows)]
r,mask,full,worst=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode()))
samples=[]
for omit in [-1,0,1,2,3,4]:
    keep=np.arange(len(a))!=omit
    p,q=a[keep]*spacing,b[keep]*spacing
    ca,cb=p.mean(0),q.mean(0)
    u,s,v=np.linalg.svd((p-ca).T@(q-cb))
    rotation=u@np.diag([1,1,np.linalg.det(u@v)])@v
    mapped=np.floor(((xyz*spacing-ca)@rotation+cb)/spacing+.5).astype(int)
    valid=((mapped>=0)&(mapped<dims)).all(1)
    data=np.zeros(len(first),int)
    data[valid]=second[np.ravel_multi_index(mapped[valid].T,dims,order="F")]
    samples.append(data)
common=np.all(np.array(samples)>0,axis=0)
np.testing.assert_array_equal(mask,common)
assert 0<r["included"]==common.sum()<len(first)
assert r["steps"]==1
initial=np.where(common,np.where(first==2,1.,3.),0)
grid=np.arange(len(first)).reshape(dims[::-1])
solutions=[]
for sample,record in zip(samples,r["records"],strict=True):
    coeff=np.where(sample==2,1.,.25)
    field=initial.copy()
    for axis,step in enumerate(spacing[::-1]):
        slices=np.moveaxis(grid,axis,0)
        i,j=slices[:-1],slices[1:]
        active=common[i]&common[j]
        flux=.02*(initial[j]-initial[i])*active/((1/coeff[i]+1/coeff[j])*step**2)
        field[i]+=flux
        field[j]-=flux
    solutions.append(field)
    np.testing.assert_allclose(record["selectedAttomoles"],field[first==2].sum()*spacing.prod()*.001)
    assert record["assigned"]==np.count_nonzero(common&(sample==2))
np.testing.assert_allclose(full,solutions[0],atol=1e-13)
change=np.max(abs(np.array(solutions)-solutions[0]),axis=0)
np.testing.assert_allclose(abs(np.array(worst)-full),change,atol=1e-13)
assert r["maximum"]>0
print("Common cells",r["included"],"of",len(first),"maximum",r["maximum"])

