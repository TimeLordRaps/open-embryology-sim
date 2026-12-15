"""Exhaustive joint check via dispersion from the three-grid mean."""
from stage_geometry_test import data,results,ROOT,json,np,subprocess,anchors
from itertools import permutations,product
js="""const labels=JSON.parse(require('fs').readFileSync(0));
const {stageComparison}=require('./src/stage_geometry');
console.log(JSON.stringify(labels.map((g,i)=>Object.fromEntries(Object.keys(g).map(n=>[n,stageComparison(labels,n,i,'joint')])))))"""
joint=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(data).encode(),cwd=ROOT))
mat=np.stack([np.eye(3)[list(p)]*np.array(s)[:,None] for p in permutations(range(3)) for s in product([-1,1],repeat=3)])
def oracle(ref,name,keys):
    ids=[ref]+[i for i in range(3) if i!=ref]
    raw=np.array([[data[i][k]['centre'] for k in keys] for i in ids])
    means=raw.mean(1)
    z=raw-means[:,None]
    a,b=[v@mat.transpose(0,2,1) for v in z[1:]]
    # Minimum dispersion about the common centroid maximizes its squared norm.
    score=np.square(z[0]+a[:,None]+b[None,:]).sum((2,3))
    pick=np.unravel_index(score.argmax(),score.shape)
    for j,i in enumerate(ids[1:]):
        yield i,mat[pick[j]]@(np.array(data[i][name]['centre'])-means[j+1])+means[0]
for ref,g in enumerate(data):
    for name in g:
        keep=anchors(g,name)
        for omit in [None,*keep]:
            for i,p in oracle(ref,name,[k for k in keep if k!=omit]):
                r=joint[ref][name][i]
                got=r['c'] if omit is None else next(v['point'] for v in r['variants'] if v['omit']==omit)
                np.testing.assert_allclose(p,got,rtol=0,atol=1e-12)
def metrics(rows):
    return np.array([[r['error'],r['variants'][0]['move'],sum(v['changed'] for v in r['variants'])] for g in rows for group in g.values() for r in group if r['variants']])
a,b=map(metrics,[results,joint])
for m in [a,b]:print('mean distance, mean peak, changes, max peak',*m.mean(0)[:2],m[:,2].sum(),m[:,1].max())
print('worse',((b-a)>1e-10).sum(0),'better',((a-b)>1e-10).sum(0))
print('specific',joint[0]['Neural_canal'][2]['variants'][0])
