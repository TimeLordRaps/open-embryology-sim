"""Build a separate fine lattice, merge coarse cells, and compare every source average."""
from pathlib import Path
import json
import subprocess
import numpy as np
from scipy.sparse import coo_matrix, diags

def lattice(mask, labels, marked, pitch, diffusivity=10, subdivisions=4):
    shape=mask.shape
    fine=np.kron(np.arange(mask.size).reshape(shape),np.ones((subdivisions,)*3,int))
    # Distinct child identifiers on refined cells, shared identifiers elsewhere.
    group=np.where(marked.flat[fine],mask.size+np.arange(fine.size).reshape(fine.shape),fine)
    group=np.where(mask.flat[fine],group,-1)
    _,ids,volumes=np.unique(group[group>=0],return_inverse=True,return_counts=True)
    nodes=np.full(group.shape,-1)
    nodes[group>=0]=ids.ravel()
    source=np.zeros(len(volumes),int)
    source[ids.ravel()]=fine[group>=0]
    volumes=volumes/subdivisions**3
    graph=diags(np.zeros(len(source)),format="csr")
    for axis,h in enumerate(pitch[::-1]):
        a,b=[slice(None)]*3,[slice(None)]*3
        a[axis]=slice(1,None)
        b[axis]=slice(None,-1)
        i,j=nodes[tuple(a)],nodes[tuple(b)]
        keep=(i>=0)&(j>=0)&(i!=j)
        i,j=i[keep],j[keep]
        distances=(np.cbrt(volumes[i])+np.cbrt(volumes[j]))*h/2
        graph+=coo_matrix((diffusivity/(subdivisions**2*h*distances),(i,j)),shape=graph.shape).tocsr()
    graph=graph+graph.T
    laplace=diags(1/volumes)@(graph-diags(np.asarray(graph.sum(axis=1)).ravel()))
    return laplace,source,volumes

def check(mask, labels, marked, pitch, steps=64, subdivisions=4):
    shape=mask.shape
    laplace,source,volumes=lattice(mask,labels,marked,pitch,subdivisions=subdivisions)
    state=np.ones(len(volumes))
    half=np.exp(-.05*(labels.flat[source]==2)/steps)
    for _ in range(steps):
        state*=half
        slope=laplace@state
        state+=(slope+laplace@(state+slope/steps))/(2*steps)
        state*=half
    expected=np.bincount(source,weights=state*volumes,minlength=mask.size)
    job=[mask.ravel().tolist(),labels.ravel().tolist(),shape[::-1],pitch,2,marked.ravel().tolist(),steps]
    if subdivisions!=4:job.extend([None,10,False,.1,subdivisions])
    script="""const {adaptiveStation}=require('./src/voxel_transport');
const r=adaptiveStation(...JSON.parse(require('fs').readFileSync(0,'utf8')));
console.log(JSON.stringify({...r,mean:Array.from(r.mean)}));"""
    result=json.loads(subprocess.check_output(["node","-e",script],cwd=Path(__file__).parent.parent,input=json.dumps(job).encode()))
    np.testing.assert_allclose(result["mean"],expected,atol=1e-12,rtol=0)
    assert result["activeCells"]==len(volumes)
    assert abs(result["residualAttomoles"])<mask.sum()*np.prod(pitch)*1e-12

if __name__=="__main__":
    z,y,x=np.indices((3,4,5))
    mask=(x!=2)|(y!=1)
    labels=np.where(x+y+z<5,2,1)
    for marked in [mask,~mask,x<2,y<2,z==1,(x+y+z)%2==0]:
        check(mask,labels,marked,[6,9,14])
        check(mask,labels,marked,[6,9,14],subdivisions=2)
    check(mask,np.full(mask.shape,2),x<3,[14,9,6])
    print("PASS thirteen independent adaptive lattice comparisons")
