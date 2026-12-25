"""Compare continuous and axis-preserving rotations with independent matrix solvers."""
from stage_geometry_test import data,results,ROOT,json,np,subprocess,anchors
from itertools import permutations,product
js="""const labels=JSON.parse(require('fs').readFileSync(0));
const {stageComparison}=require('./src/stage_geometry');
console.log(JSON.stringify(['proper','rotation'].map(method=>labels.map((g,i)=>Object.fromEntries(
 Object.keys(g).map(n=>[n,stageComparison(labels,n,i,method)]))))))"""
trials=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(data).encode(),cwd=ROOT))
mat=np.stack([np.eye(3)[list(p)]*np.array(s)[:,None] for p in permutations(range(3)) for s in product([-1,1],repeat=3)])
mat=mat[np.linalg.det(mat)>0]
assert len(mat)==24
def verify(ref,src,name,keys,fit,point,continuous):
    a,b=[np.array([g[k]['centre'] for k in keys]) for g in (src,ref)]
    x,y=a-a.mean(0),b-b.mean(0)
    if continuous:
        u,_,vt=np.linalg.svd(x.T@y)
        correction=np.diag([1,1,np.sign(np.linalg.det(vt.T@u.T))])
        rotation=vt.T@correction@u.T
        got=np.array(fit['matrix'])
    else:
        rotation=mat[np.square(x@mat.transpose(0,2,1)-y).sum((1,2)).argmin()]
        got=np.eye(3)[fit['order']]*np.array(fit['sign'])[:,None]
    np.testing.assert_allclose(got,rotation,atol=1e-10,rtol=0)
    np.testing.assert_allclose(np.linalg.det(got),1,atol=1e-12,rtol=0)
    predicted=rotation@(np.array(src[name]['centre'])-a.mean(0))+b.mean(0)
    np.testing.assert_allclose(point,predicted,atol=1e-11,rtol=0)
    return got
for continuous,trial in enumerate(trials):
    for i,ref in enumerate(data):
        for name in ref:
            keys=anchors(ref,name)
            for j,src in enumerate(data):
                if i==j:continue
                row=trial[i][name][j]
                base=verify(ref,src,name,keys,row['fit'],row['c'],continuous)
                assert sorted(v['omit'] for v in row['variants'])==keys
                for v in row['variants']:
                    current=verify(ref,src,name,[k for k in keys if k!=v['omit']],v['fit'],v['point'],continuous)
                    if continuous:
                        degrees=np.rad2deg(np.arccos(np.clip((np.trace(current@base.T)-1)/2,-1,1)))
                        assert abs(degrees-v['degrees'])<1e-6
def metrics(rows):
    return np.array([[r['error'],r['variants'][0]['move']] for g in rows for group in g.values() for r in group if r['variants']])
base=metrics(results)
for method,trial in zip(['pair','proper','rotation'],[results,*trials]):
    m=metrics(trial)
    print(method,'mean',m.mean(0),'worst',m.max(0),'worse',((m-base)>1e-9).sum(0),'better',((m-base)<-1e-9).sum(0))
    print('Neural canal',trial[0]['Neural_canal'][2]['error'],trial[0]['Neural_canal'][2]['variants'][0])
