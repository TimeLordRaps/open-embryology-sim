"""Check scaled centres, both fitting methods and every extra omission."""
from stage_geometry_test import data,results,ROOT,json,np,subprocess,anchors,load,fit
catalog={**load('guided_catalog.js')['catalog'],**load('guided_middle.js')['catalog']}
grids=sorted(catalog.values(),key=lambda g:g['specimen'])
meta=load('atlas_spacing.js')['cases']
js="""const {data,grids,meta,model,unit}=JSON.parse(require('fs').readFileSync(0));
const {stageExtent,scaledStage}=require('./src/stage_scale');
const {stageComparison}=require('./src/stage_geometry');
const ext=grids.map(g=>{
 const m=meta[g.specimen];
 return stageExtent(g,m.pitches.edges.map((x,j)=>x*g.dims[j]),m,model,unit);
});
const scaled=data.map((g,i)=>scaledStage(g,ext[i],''));
const out=['pair','rotation'].map(method=>scaled.map((g,i)=>Object.fromEntries(Object.keys(g).map(n=>[n,stageComparison(scaled,n,i,method)]))));
console.log(JSON.stringify({ext,out}));"""
def verify(a,b,x,method):
    if method==0:
        order,sign,shift=fit(a,b)
        return x[list(order)]*sign+shift
    u,_,vt=np.linalg.svd((a-a.mean(0)).T@(b-b.mean(0)))
    rotation=vt.T@np.diag([1,1,np.sign(np.linalg.det(vt.T@u.T))])@u.T
    return rotation@(x-a.mean(0))+b.mean(0)
for model in ('centres','edges','table'):
    for unit in ('shape','length'):
        inp=dict(data=data,grids=grids,meta=meta,model=model,unit=unit)
        obj=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(inp).encode(),cwd=ROOT))
        dims=np.array([g['dims'] for g in grids])
        lengths=dims*np.array([meta[g['specimen']]['pitches'][model] for g in grids])
        ext=lengths/(np.prod(lengths,axis=1,keepdims=True)**(1/3) if unit=='shape' else 1000)
        np.testing.assert_allclose(ext,obj['ext'],rtol=1e-12,atol=0)
        scores=[]
        for m,trial in enumerate(obj['out']):
            metrics=[]
            for i,ref in enumerate(data):
                for name in ref:
                    keys=anchors(ref,name)
                    for j,src in enumerate(data):
                        if i==j:continue
                        row=trial[i][name][j]
                        def predict(omit):
                            keep=[k for k in keys if k!=omit]
                            a,b=[np.array([data[t][k]['centre'] for k in keep])*ext[t] for t in (j,i)]
                            return verify(a,b,np.array(src[name]['centre'])*ext[j],m)
                        p=predict(None)
                        np.testing.assert_allclose(p,row['c'],atol=1e-9,rtol=0)
                        moves=[]
                        for v in row['variants']:
                            q=predict(v['omit'])
                            np.testing.assert_allclose(q,v['point'],atol=1e-9,rtol=0)
                            moves.append(np.linalg.norm(q-p))
                        metrics.append([np.linalg.norm(p-np.array(ref[name]['centre'])*ext[i]),max(moves)])
            scores.append(np.array(metrics))
        a,b=scores
        print(model,unit,'pair',a.mean(0).round(5),'rotation',b.mean(0).round(5),'improved',np.sum(b<a-1e-9,axis=0),flush=True)
