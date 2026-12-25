from atlas_boundary import ROOT,json,np,subprocess
from section_registration import anchors
from scipy.spatial.distance import pdist
from scipy.special import softmax
js="""const labels=JSON.parse(require('fs').readFileSync(0));
const {stageComparison}=require('./stage_geometry');
const out=['rotation','regional'].map(m=>labels.map((g,i)=>Object.fromEntries(Object.keys(g).map(n=>
 [n,stageComparison(labels,n,i,m).map(r=>[r.c,...r.variants.map(v=>[v.omit,v.point])])]))));
console.log(JSON.stringify(out))"""
def predict(a,b,x):
    ac=a-a.mean(0)
    u,_,vt=np.linalg.svd(ac.T@(b-b.mean(0)))
    rotation=vt.T@np.diag([1,1,np.sign(np.linalg.det(vt.T@u.T))])@u.T
    q=rotation@(x-a.mean(0))+b.mean(0)
    c=ac@rotation.T+b.mean(0)
    residual=b-c
    variance=(ac**2).sum()/len(a)
    bound=pdist(c).max()*pdist(residual).max()/(4*variance)
    weights=softmax(-((c-q)**2).sum(1)/(2*variance))
    return q,q+weights@residual/max(1,2*bound)

def score(samples,names):
    common=sorted(names.intersection(*(set(g) for g,_,_ in samples)))
    print('excluded',sorted(names-set(common)))
    assert len(samples)==3 and common
    for model in ('centres','edges','cube'):
        ext=np.array([s*d/(d-1) if model=='centres' else s if model=='edges' else np.ones(3) for _,d,s in samples])
        ext=ext/np.cbrt(np.prod(ext,axis=1,keepdims=True))
        labels=[{k:dict(centre=(g[k]*ext[i]).tolist()) for k in common} for i,(g,_,_) in enumerate(samples)]
        trials=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(labels).encode(),cwd=ROOT/'src'))
        metrics=[]
        for i,dest in enumerate(labels):
            for name in dest:
                keys=anchors(dest,name)
                for j,src in enumerate(labels):
                    if i==j:continue
                    rows=[trial[i][name][j] for trial in trials]
                    values=[]
                    for omit in [None,*keys]:
                        keep=[k for k in keys if k!=omit]
                        a,b=[np.array([g[k]['centre'] for k in keep]) for g in (src,dest)]
                        assert len(keep)>=4 and all(np.linalg.matrix_rank(p-p.mean(0))==3 for p in (a,b))
                        points=predict(a,b,np.array(src[name]['centre']))
                        for row,p in zip(rows,points):
                            np.testing.assert_allclose(row[0] if omit is None else dict(row[1:])[omit],p,rtol=0,atol=1e-10)
                        values.append(points)
                    d=np.linalg.norm(values[0]-np.array(dest[name]['centre']),axis=1)
                    shifts=np.linalg.norm(np.array(values[1:])-values[0],axis=2).max(0)
                    metrics.append([d,shifts])
        m=np.array(metrics)
        assert m.shape==(6*len(common),2,2) and np.isfinite(m).all()
        print(model,len(m),'mean',m.mean(0).round(7).tolist(),'worse',(m[:,:,1]>m[:,:,0]).sum(0),'worst',m.max(0).round(7).tolist(),flush=True)
