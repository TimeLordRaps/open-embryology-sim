from pathlib import Path
import numpy as np, json, subprocess
from scipy.ndimage import label
js="""
const {bandPieces}=require('./src/stage_components'),{indexSections}=require('./src/middle_index');
const [w,h,d]=JSON.parse(process.argv[1]),data=require('fs').readFileSync(0);
const decode=(_,n,d,visit)=>{for(let z=0;z<d;z++)visit(data.subarray(z*n,(z+1)*n),z)};
const r=indexSections(null,[w,h,d],{1:{axis:2}},decode).result[1];
const {bands,flags}=bandPieces(r,[w,h,d]);
console.log(JSON.stringify([bands,Array.from(flags)]));
"""
rng=np.random.default_rng(7)
cases=[np.eye(5,dtype=np.uint8)[None,:,:],np.ones((7,1,1),np.uint8)]
for shape in [(3,1,8),(7,3,1),(8,7,9),(13,90,140)]:
    for p in [.18,.52,.93]:
        a=(rng.random(shape)<p).astype(np.uint8)
        a.flat[0]=1
        cases.append(a)
for a in cases:
    bands,flags=json.loads(subprocess.check_output(['node','-e',js,json.dumps(a.shape[::-1])],input=a.tobytes(),cwd=Path(__file__).parent.parent))
    expected=np.zeros(a.shape,int)
    for s in range(3):
        mask=np.arange(len(a))*3//len(a)==s
        idx,n=label(a[mask])
        sizes=np.bincount(idx.ravel(),minlength=1)[1:]
        biggest=int(max(sizes,default=0))
        assert bands[s]==dict(pieces=n,cells=int(a[mask].sum()),largest=biggest)
        if n:
            candidates=np.flatnonzero(sizes==biggest)+1
            expected[mask]=np.where(np.isin(idx,candidates),-1 if len(candidates)>1 else 0,1)
    m=int(a.sum())
    ranks=np.floor((np.arange(min(m,6000))+.5)*m/min(m,6000)).astype(int)
    truth=expected[a==1][ranks]
    assert np.all((truth==-1)|(truth==flags))
print('PASS',len(cases),'independent grids, full counts and non-tied sampled membership')
