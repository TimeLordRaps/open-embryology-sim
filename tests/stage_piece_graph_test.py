import json,subprocess
from pathlib import Path
import numpy as np
from scipy.linalg import expm
from scipy.ndimage import label
js="""
const {indexSections}=require('./src/middle_index'),{bandPieces}=require('./src/stage_components');
const {pieceGraph,pieceSolve}=require('./src/stage_piece_graph');
const [w,h,d]=JSON.parse(process.argv[1]),data=require('fs').readFileSync(0);
const decode=(_,n,d,visit)=>{for(let z=0;z<d;z++)visit(data.subarray(z*n,(z+1)*n),z)};
const r=indexSections(null,[w,h,d],{1:{axis:2},2:{axis:2}},decode).result;
const g=pieceGraph(r,[w,h,d],bandPieces);
const net={volumes:g.nodes.map(n=>n.count),codes:g.nodes.map(n=>n.code),source:[0],
 edges:g.links.map(([i,j,f])=>[i,j,f.reduce((s,x)=>s+x,0)])};
console.log(JSON.stringify([g.nodes,g.links,[1,2].map(k=>Array.from(g.pieces[k].sampleIds)),pieceSolve(net,.5,.3,.6)]))
"""
rng=np.random.default_rng(12)
for a in [np.array([[[1,2,0,1]]],dtype='uint8'),rng.integers(0,3,(7,5,7),dtype='uint8'),rng.integers(1,3,(5,4,6),dtype='uint8')]:
    nodes,links,ids,state=json.loads(subprocess.check_output(['node','-e',js,json.dumps(a.shape[::-1])],input=a.tobytes(),cwd=Path(__file__).parent.parent))
    grid=np.full(a.shape,-1)
    for code in (1,2):
        grid[a==code]=ids[code-1]
        for b in range(3):
            mask=(a==code)&((np.arange(len(a))*3//len(a))[:,None,None]==b)
            groups,n=label(mask)
            assert n==len(np.unique(grid[mask]))
            for k in range(1,n+1):
                idx=np.unique(grid[groups==k])
                assert len(idx)==1 and nodes[idx[0]]==dict(code=code,band=b,count=int((groups==k).sum()),
                    sumDepth=float((np.nonzero(groups==k)[0]+.5).sum()))
    faces={}
    for axis in range(3):
        for p in np.ndindex(a.shape):
            q=list(p);q[axis]+=1
            if q[axis]>=a.shape[axis]:continue
            i,j=sorted([grid[p],grid[tuple(q)]])
            if i>=0 and i!=j:faces.setdefault((i,j),[0,0,0])[2-axis]+=1
    assert faces=={(i,j):f for i,j,f in links}
    v=np.array([n['count'] for n in nodes])
    m=np.zeros((len(v),len(v)))
    for (i,j),f in faces.items():
        m[i,j]=m[j,i]=sum(f)*(.6 if nodes[i]['code']==nodes[j]['code'] else .3)
    m-=np.diag(m.sum(1))
    truth=expm(.5*m/v[:,None])[:,0]
    err=max(abs(truth-state['concentration']))
    print(len(v),'pieces',len(faces),'links',err)
    assert err<1e-5 and state['residual']<1e-10
    if len(v)==3:assert state['concentration'][1]==0
