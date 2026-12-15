"""Reflecting unit sphere. Compare with a continuum radial diffusion mode."""
import subprocess
import numpy as np
from scipy.optimize import brentq

# j0'(k)=0 at unit radius. Radius and spacing in micrometres.
k=brentq(lambda x:x*np.cos(x)-np.sin(x),np.pi,1.5*np.pi)
script="""
const n=Number(process.argv[1]),size=2*n+2,N=size**3;
const buf=require('fs').readFileSync(0);
const initial=new Float64Array(buf.buffer,buf.byteOffset,N);
const mask=Uint8Array.from(initial,x=>x>0);
const r=require('./src/voxel_transport').diffuseField(initial,mask,[size,size,size],
 [1/n,1/n,1/n],1,.01,0,"heun",Number(process.argv[2]));
process.stdout.write(Buffer.from(r.field.buffer));
"""

for offset in [(0,0,0),(.33,-.19,.42)]:
    errors=[]
    for n in (5,10,20):
        axis=np.arange(2*n+2)-n-.5
        z,y,x=np.ogrid[:len(axis),:len(axis),:len(axis)]
        radius=np.sqrt(sum((axis[i]-v)**2 for i,v in zip((x,y,z),offset)))/n
        inside=radius<=1
        mode=np.sinc(k*radius/np.pi)
        initial=np.where(inside,2+mode,0.)
        exact=2+mode[inside]*np.exp(-k*k*.01)
        def run(refine):
            raw=subprocess.check_output(["node","-e",script,str(n),str(refine)],input=initial.tobytes())
            result=np.frombuffer(raw,dtype=np.float64).reshape(initial.shape)
            assert np.all(result[~inside]==0)
            np.testing.assert_allclose(result.sum(),initial.sum(),rtol=1e-12)
            return result[inside]
        field=run(1)
        error=abs(field-exact)
        boundary=radius[inside]>1-1/n
        errors.append(np.sqrt(np.mean(error**2)))
        print(offset,n,"root mean square, outer layer maximum, overall maximum",
              errors[-1],error[boundary].max(),error.max())
        if n==20:
            change=np.max(abs(run(2)-field))
            print("time step halving maximum change",change)
            assert change<error.max()/10
    assert errors[2]<errors[1]<errors[0]


# One Euler step from 1 to 3 across one face. Halving spacing quadruples
# the face weight, but only four of the eight children touch the interface.
subprocess.run(["node","-e","""
const assert=require('node:assert/strict');
const {compareTransportGrid}=require('./src/voxel_transport');
for(let axis=0;axis<3;axis++){
  const dims=[1,1,1],spacing=[1,2,3];
  dims[axis]=2;
  const solve=d=>compareTransportGrid([1,3],[1,1],dims,spacing,d,.01,0,'euler',1);
  const result=solve([1,1]),expected=.02/spacing[axis]**2;
  assert.equal(result.steps,1);
  assert(Math.abs(result.maximum-expected)<1e-14);
  assert(Math.abs(result.rootMeanSquare-expected)<1e-14);
  assert.equal(solve([0,1]).maximum,0);
}
"""],check=True)
