"""Check size-adjusted fits against pair distances and singular value decomposition."""
from stage_geometry_test import data,ROOT,load,json,np,subprocess,anchors,fit
catalog={**load('guided_catalog.js')['catalog'],**load('guided_middle.js')['catalog']}
grids=sorted(catalog.values(),key=lambda g:g['specimen'])
meta=load('atlas_spacing.js')['cases']
js="""const labels=JSON.parse(require('fs').readFileSync(0));
const {stageComparison}=require('./src/stage_geometry');
const output=[];
for(const match of [false,true])for(const mode of ['pair','rotation']){
  const rows=labels.map((g,i)=>Object.fromEntries(Object.keys(g).map(n=>[n,stageComparison(labels,n,i,mode,match)])));
  output.push(rows);
}
console.log(JSON.stringify(output))"""
def spread(a):
    return np.linalg.norm(a[:,None,:]-a[None,:,:])
def predict(a,b,x,continuous):
    ratio=spread(b)/spread(a)
    if continuous:
        u,_,vt=np.linalg.svd((a-a.mean(0)).T@(b-b.mean(0)))
        rotation=vt.T@np.diag([1,1,np.sign(np.linalg.det(vt.T@u.T))])@u.T
        return ratio*rotation@(x-a.mean(0))+b.mean(0),ratio
    order,sign,shift=fit(a*ratio,b)
    return x[list(order)]*sign*ratio+shift,ratio
for model in ('centres','edges','table'):
    ext=np.array([np.array(g['dims'])*meta[g['specimen']]['pitches'][model] for g in grids])
    ext=ext/np.cbrt(np.prod(ext,axis=1,keepdims=True))
    labels=[{k:dict(centre=(v['centre']*ext[i]).tolist()) for k,v in g.items()} for i,g in enumerate(data)]
    trials=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(labels).encode(),cwd=ROOT))
    metrics=[]
    for t,trial in enumerate(trials):
        rows=[]
        for i,dest in enumerate(labels):
            for name in dest:
                keys=anchors(dest,name)
                for j,src in enumerate(labels):
                    if i==j:continue
                    r=trial[i][name][j]
                    rows.append([r['error'],r['variants'][0]['move']])
                    if t<2:continue
                    for v in [dict(omit=None,point=r['c'],fit=r['fit']),*r['variants']]:
                        a,b=[np.array([g[k]['centre'] for k in keys if k!=v['omit']]) for g in (src,dest)]
                        point,ratio=predict(a,b,np.array(src[name]['centre']),t==3)
                        np.testing.assert_allclose(v['point'],point,atol=1e-10,rtol=0)
                        assert abs(v['fit']['factor']-ratio)<1e-12
        metrics.append(np.array(rows))
    for i,m in enumerate(('pair','rotation')):
        before,after=metrics[i],metrics[i+2]
        print(model,m,'mean',before.mean(0).round(6),after.mean(0).round(6),'better',np.sum(after<before-1e-9,0),'worst',after.max(0).round(5),flush=True)
