"""Replay radial predictions on viewer samples with a separate numerical check."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_boundary import ROOT,fetch,load,json,np,subprocess
from atlas_6524 import read
from scipy.optimize import isotonic_regression
from hashlib import sha256

def node(code,data,*args):
    return subprocess.check_output(['node','-e',code,*args],input=data,cwd=ROOT)

def cloud(g,phases=None):
    raw=read('am') if g['specimen']=='CS18-6524' else fetch(g['specimen'],'am')
    samples=json.loads(node(r"""
const fs=require('fs'),ctx={TextDecoder,...require('./src/middle_index'),...require('./src/slice_decode')};
require('vm').runInNewContext(fs.readFileSync('src/stage_geometry.js','utf8'),ctx);
const bytes=fs.readFileSync(0),grid=JSON.parse(process.argv[1]);
const samples=JSON.parse(process.argv[2]).map(phase=>{
const labels=ctx.stageCloud(bytes,grid,phase);
for(const item of Object.values(labels))item.points=Array.from(item.points);
return labels;
});
console.log(JSON.stringify(samples));
""",raw,json.dumps(g),json.dumps([0.5] if phases is None else phases)))
    return samples[0] if phases is None else samples

def normalize(v):
    return v/np.linalg.norm(v)*np.sqrt(v.size)

def profile(label,extent):
    points=np.reshape(label['points'],(-1,3))
    distances=np.linalg.norm((points-label['centre'])*extent,axis=1)
    return normalize(
                     np.sort(distances)[((2*np.arange(1000)+1)*len(points))//2000])

def directions(stage,target,extent):
    centre=np.array(stage[target]['centre'])
    points=(np.reshape(stage[target]['points'],(-1,3))-centre)*extent
    axes=(np.array([stage[k]['centre'] for k in sorted(stage) if k!=target])-centre)*extent
    axes/=np.linalg.norm(axes,axis=1)[:,None]
    projected=axes@points.T/np.sqrt(np.mean(np.sum(points**2,axis=1)))
    return np.sort(projected,axis=1)[:,((2*np.arange(200)+1)*len(points))//400]

grids=sorted([g for f in ('guided_catalog.js','guided_middle.js') for g in load(f)['catalog'].values()],
             key=lambda g:g['specimen'])
spacing=load('atlas_spacing.js')['cases']
def extent(i,model):
    g=grids[i]
    if model=='cube':return [1,1,1]
    return (np.array(g['dims'])*spacing[g['specimen']]['pitches'][model]/1000).tolist()

if __name__=="__main__":
    first,middle=map(cloud,grids[:2])
    assert set(first)==set(middle) and len(first)==10
    predictions={}
    for mode in ('cube','edges','centres','table'):
        payload=[first,middle,extent(0,mode),extent(1,mode)]
        predictions[mode]=node(r"""
    const [a,b,e,f]=JSON.parse(require('fs').readFileSync(0));
    const {scaledStage}=require('./src/stage_scale'),{predictRadii}=require('./src/stage_radial');
    const output={};
    const {predictProjections}=require('./src/stage_projection');
    for(const k of Object.keys(a)){
     const first=scaledStage(a,e,k),middle=scaledStage(b,f,k);
     output[k]={...predictRadii(first[k],middle[k]),directions:predictProjections(first,middle,k)};
    }
    console.log(JSON.stringify(output));
    """,json.dumps(payload).encode())
        print(mode,sha256(predictions[mode]).hexdigest(),flush=True)

    late=cloud(grids[2])
    assert set(late)==set(first)
    for mode,raw in predictions.items():
        results=json.loads(node(r"""
    const [pred,l,e]=JSON.parse(require('fs').readFileSync(0));
    const {scaledStage}=require('./src/stage_scale'),{scoreRadii}=require('./src/stage_radial');
    const {scoreProjections}=require('./src/stage_projection');
    for(const k of Object.keys(pred)){
     const late=scaledStage(l,e,k);
     pred[k]=scoreRadii(pred[k],late[k]);
     pred[k].scores=scoreProjections(pred[k].directions,late,k);
    }
    console.log(JSON.stringify(pred));
    """,b'['+raw+b','+json.dumps(late).encode()+b','+json.dumps(extent(2,mode)).encode()+b']'))
        errors=[]
        directional=[]
        for name in first:
            a,b,c=[profile(g[name],extent(i,mode)) for i,g in enumerate((first,middle,late))]
            trend=normalize(np.maximum(0,isotonic_regression(2*b-a).x))
            r=results[name]
            np.testing.assert_allclose([b,trend,c],[r['baseline'],r['trend'],r['observed']],rtol=0,atol=1e-12)
            scores=np.sqrt(np.mean((np.stack([b,trend])-c)**2,axis=1))
            np.testing.assert_allclose(scores,[r['baselineError'],r['trendError']],rtol=0,atol=1e-12)
            errors.append(scores)
            d,e,f=[directions(g,name,extent(i,mode)) for i,g in enumerate((first,middle,late))]
            projected=np.stack([isotonic_regression(row).x for row in 2*e-d])
            dirs,actual=r['directions'],r['scores']
            assert dirs['keys']==sorted(set(first)-{name})
            np.testing.assert_allclose([e,projected,f],[dirs['baseline'],dirs['trend'],actual['observed']],rtol=0,atol=1e-12)
            by_axis=np.sqrt(np.mean((np.stack([e,projected,np.mean([d,e],axis=0)])-f)**2,axis=2))
            np.testing.assert_allclose(by_axis,[actual['retained'],actual['projected'],actual['averaged']],rtol=0,atol=1e-12)
            overall=np.sqrt(np.mean(by_axis**2,axis=1))
            np.testing.assert_allclose(overall,[actual['baselineError'],actual['trendError'],actual['pooledError']],rtol=0,atol=1e-12)
            directional.append(overall)
            if name=='Liver':print('Direction liver',mode,*overall,flush=True)
            if name=='Liver':print(mode,name,*scores,flush=True)
        x,y=np.array(errors).T
        print('PASS',mode,x.mean(),y.mean(),sum(y<x),[name for name,i,j in zip(first,x,y) if j<i],flush=True)

        x,y,z=np.array(directional).T
        print('Mean',mode,z.mean(),sum(z<x),[name for name,i,j in zip(first,x,z) if j<i],flush=True)
        print('Directional',mode,x.mean(),y.mean(),sum(y<x),[name for name,i,j in zip(first,x,y) if j<i],flush=True)
