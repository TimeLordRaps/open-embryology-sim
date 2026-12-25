"""Independent masked-array face counts and closed-form linear system reference."""
import json,subprocess
from pathlib import Path
import numpy as np
from scipy.linalg import expm

js="""
const {observeContact,contactTrial}=require('./src/section_contact');
const {oxygenTrial}=require('./src/oxygen_balance');
const {grid,dims,cases,spacing,geometry}=JSON.parse(require("fs").readFileSync(0,"utf8"));
const base=oxygenTrial(geometry,{a:1,b:3,ka:.2,kb:.05,speed:.1,seconds:2});
console.log(JSON.stringify(cases.map(([axis,indices,pair])=>{
 const o=observeContact(grid,dims,axis,indices,1,2,pair);
 return contactTrial(o,spacing,base,oxygenTrial);
})));
"""
def counts(grid,mask):
    values=np.where(mask,grid,0)
    cells=[int((values==v).sum()) for v in (1,2)]
    faces=[]
    for axis in (2,1,0):
        a=np.moveaxis(values,axis,0)
        faces.append(int(((a[1:]*a[:-1])==2).sum()))
    return np.array(cells),np.array(faces)

def check(grid):
    dims=grid.shape[::-1]
    spacing=np.array([2.,3.,5.])
    cells,faces=counts(grid,True)
    area=30/spacing
    geometry=dict(selectionLabel=1,contextLabel=2,selectionVolume=int(30*cells[0]),
                  contextVolume=int(30*cells[1]),sharedArea=float(area@faces))
    cases=[]
    for axis,n in enumerate(dims):
        for k in range(1,n+1):
            for paired in (False,True):
                for start in range(n):
                    cases.append([axis,[(start+i*n//k)%n for i in range(k)],paired])
    data=dict(grid=grid.ravel().tolist(),dims=dims,cases=cases,spacing=spacing.tolist(),geometry=geometry)
    rows=json.loads(subprocess.check_output(["node","-e",js],input=json.dumps(data),text=True,cwd=Path(__file__).parent.parent))
    assert len(rows)==len(cases)
    known=0
    for (axis,indices,paired),result in zip(cases,rows):
        n=dims[axis]
        hit=np.zeros(n,dtype=bool)
        hit[indices]=True
        if paired:hit|=np.roll(hit,1)
        mask=hit[np.indices(grid.shape)[2-axis]]
        a,b=counts(grid,mask)
        obs=result["observation"]
        assert obs["cells"]==a.tolist() and obs["faces"]==b.tolist()
        pairs=int(np.sum(hit[:-1]&hit[1:]))
        assert pairs==obs["pairs"]
        if not min(a) or (n>1 and not pairs) or (not b.any() and not hit.all()):
            assert result["status"]=="UNKNOWN" and "fine" not in result
            continue
        known+=1
        weights=np.full(3,n/hit.sum())
        if n>1:
            exposed=sum(np.roll(hit,s)[:2].all() for s in range(n))
            weights[axis]=n/exposed
        surface=(b*weights)@area
        x,y=a*30*n/hit.sum()
        g=result["geometry"]
        np.testing.assert_allclose([g["selectionVolume"],g["contextVolume"],g["sharedArea"]],[x,y,surface])
        u,v=.1*surface/x,.1*surface/y
        matrix=np.array([[-.2-u,v,0,0],[u,-.05-v,0,0],[.2,0,0,0],[0,.05,0,0]])
        truth=expm(2*matrix)@np.array([x,3*y,0,0])*.001
        fine=result["fine"]
        assert np.max(abs(truth-(fine["remaining"]+fine["consumed"])))<1e-5*sum(truth)
        if hit.all():assert abs(result["consumedChange"])<1e-10
    print(dims,len(rows),"plans",known,"solved",len(rows)-known,"unknown")
check(np.random.default_rng(23).integers(0,3,(5,6,7)))
check(np.array([[[1,0,2],[1,0,2]]]))
check(np.array([[[1,2]],[[0,0]],[[2,1]]]))
