"""Compare cell-centre samples with a reflecting-box cosine mode and masked matrix exponential."""
import sys
import json
method="heun" if "--heun" in sys.argv else "euler"
import subprocess
import numpy as np
from scipy.linalg import expm

def solve(a, mask, spacing, D, time, loss):
    args = [a.flatten().tolist(), mask.flatten().tolist(), a.shape[::-1], spacing, D, time, loss,method]
    script = """const args=JSON.parse(require('fs').readFileSync(0,'utf8'));
    const r=require('./src/voxel_transport').diffuseField(...args);
    console.log(JSON.stringify({...r,field:Array.from(r.field)}));"""
    result = json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode()))
    field = np.array(result["field"]).reshape(a.shape)
    assert field.min() >= 0
    np.testing.assert_allclose(result["initial"],a.sum()*np.prod(spacing)/1000)
    np.testing.assert_allclose(result["remaining"]+result["consumed"],result["initial"])
    return field

errors=[]
for n in [8,16,32]:
    z,y,x=(np.indices((n,n,n))+.5)/n
    mode=np.cos(np.pi*x)*np.cos(np.pi*y)*np.cos(np.pi*z)
    lengths=np.array([1.,1.5,2.])
    result=solve(2+mode,np.ones_like(mode),(lengths/n).tolist(),.1,.4,.2)
    exact=(2+mode*np.exp(-.04*np.pi**2*sum(lengths**-2)))*np.exp(-.08)
    errors.append(float(np.max(abs(result-exact))))
print("Maximum absolute errors in micromoles per litre",errors)
assert all(3.4<a/b<4.6 for a,b in zip(errors,errors[1:]))

rng=np.random.default_rng(21)
shape=(3,4,5)
spacing=[1.,2.,3.]
mask=rng.random(shape)>.35
initial=rng.random(shape)*mask
matrix=np.zeros((initial.size,initial.size))
for p in np.ndindex(shape):
    if not mask[p]: continue
    i=np.ravel_multi_index(p,shape)
    for axis,s in enumerate(spacing[::-1]):
        q=list(p)
        q[axis]+=1
        if q[axis]>=shape[axis] or not mask[tuple(q)]:continue
        j=np.ravel_multi_index(tuple(q),shape)
        matrix[i,j]=matrix[j,i]=1/s**2
matrix-=np.diag(matrix.sum(axis=1)+.2)
exact=expm(matrix*.001)@initial.flatten()
observed=solve(initial,mask,spacing,1,.001,.2)
assert np.all(observed[~mask]==0)
error=np.max(abs(observed.flatten()-exact))
print("Masked one-step maximum absolute error",error)
assert error<5e-6

# Two reflecting layers with matched concentration and flux at x=1.
# Eigenvalue pi^2/4 on both sides. The right amplitude cancels the
# factor of two in diffusivity times wave number at the interface.
layer_errors=[]
for n in (8,16,32,64):
    x=(np.arange(3*n)+.5)/n
    mode=np.where(x<1,np.cos(np.pi*x/2),-.5*np.cos(np.pi*(3-x)/4))
    a=(2+mode).reshape(1,1,-1)
    field=solve(a,np.ones_like(a),[1/n,1,1],np.where(x<1,1.,4.).tolist(),.05,0)
    exact=2+mode*np.exp(-.05*np.pi**2/4)
    layer_errors.append(float(np.max(abs(field.ravel()-exact))))
print("Two-layer maximum absolute errors",layer_errors)
assert all(3.4<a/b<4.6 for a,b in zip(layer_errors,layer_errors[1:]))

# One open face with unequal half-cell resistances in every orientation.
for axis in range(3):
    pair=np.array([1.,3.]).reshape(tuple(2 if k==axis else 1 for k in (2,1,0)))
    for materials in ([1,4],[4,1],[0,4],[1,0],[0,0]):
        field=solve(pair,np.ones_like(pair),spacing,materials,.01,0)
        weight=.01*(1.6 if all(materials) else 0)/spacing[axis]**2
        transfer=2*weight*(1-weight if method=="heun" else 1)
        np.testing.assert_allclose(field.ravel(),[1+transfer,3-transfer],rtol=0,atol=1e-14)

# Reject malformed fields before computing an apparently valid result.
subprocess.run(["node","-e","""
const {diffuseField}=require('./src/voxel_transport'),assert=require('node:assert/strict');
const run=d=>diffuseField([1,3],[1,1],[2,1,1],[1,1,1],d,.1,.05);
for(const d of [[1],[-1,1],[NaN,1],[1,Infinity],null,[1,1,1]])
  assert.throws(()=>run(d),RangeError);
assert.deepEqual(run(1),run([1,1]));
"""],check=True)
