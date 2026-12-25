"""Independent six-neighbor labeling and face counts on synthetic grids."""
import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.ndimage import label

source="""
const {compartmentGrid}=require('./src/oxygen_network');
const input=JSON.parse(require('fs').readFileSync(0));
const output=input.map(({values,dims})=>{
 const counts=new Uint32Array(65536);
 for(const v of values)counts[v]++;
 const {grid,...graph}=compartmentGrid(Uint16Array.from(values),dims,counts,[9]);
 return {...graph,grid:Array.from(grid)};
});
console.log(JSON.stringify(output));
"""
rng=np.random.default_rng(9226)
cases=[rng.choice([0,1,2,301,9],size=(n,7,11)) for n in range(2,13)]
large=np.ones((40,42,44),dtype=np.uint16)
large[20:30,10:20,5:12]=301
cases.extend([large,np.indices((10,10,10)).sum(0)%2+1])
payload=[dict(values=a.ravel().tolist(),dims=a.shape[::-1]) for a in cases]
outputs=json.loads(subprocess.check_output(["node","-e",source],input=json.dumps(payload),text=True,cwd=Path(__file__).resolve().parent.parent))
for a,result in zip(cases,outputs):
    groups=[]
    for v in np.unique(a):
        if v in (0,9):
            continue
        tags,n=label(a==v)
        for k in range(1,n+1):
            idx=np.flatnonzero(tags==k)
            groups.append((idx[0],v,idx))
    grid=np.zeros(a.shape,dtype=int)
    assert len(groups)==len(result["labels"])
    for i,(seed,v,idx) in enumerate(sorted(groups)):
        grid.flat[idx]=i+1
        assert result["seeds"][i]==list(np.unravel_index(seed,a.shape)[::-1])
        assert result["labels"][i]==v and result["counts"][i]==len(idx)
    np.testing.assert_array_equal(grid.ravel(),result["grid"])
    expected={}
    for axis in range(3):
        planes=np.moveaxis(grid,2-axis,0)
        for x,y in zip(planes,planes[1:]):
            mask=(x!=y)&(x!=0)&(y!=0)
            for u,v in zip(x[mask],y[mask]):
                key=tuple(sorted((u-1,v-1)))
                expected.setdefault(key,[0,0,0])[axis]+=1
    assert expected=={(e["i"],e["j"]):e["faces"] for e in result["edges"]}
print(len(cases),"component grids matched")
