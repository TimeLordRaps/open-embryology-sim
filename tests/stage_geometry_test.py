"""Cross-check runtime fits against Python and previously computed profile errors."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_boundary import ROOT,load,fetch,json,np,subprocess
from atlas_6524 import read
from section_registration import anchors,fit
from hashlib import sha256
grids={**load('guided_catalog.js')['catalog'],**load('guided_middle.js')['catalog']}
prior=load('section_registration.js')
data=[]
for digest,g in sorted(grids.items(),key=lambda x:x[1]['specimen']):
    key=g['specimen']
    raw=read('am') if key=='CS18-6524' else fetch(key,'am')
    assert sha256(raw).hexdigest()==digest==prior['sources'][key]
    js="""global.slices=require('./src/slice_decode').slices;global.indexSections=require('./src/middle_index').indexSections;
const labels=require('./src/stage_geometry').stageCloud(require('fs').readFileSync(0),JSON.parse(process.argv[1]));
for(const v of Object.values(labels)){
 if(v.points.length!==3*Math.min(6000,v.count)||!v.points.every(x=>x>0&&x<1))throw Error('point range');
 delete v.points;
}
console.log(JSON.stringify(labels))"""
    data.append(json.loads(subprocess.check_output(['node','-e',js,json.dumps(g)],input=raw,cwd=ROOT)))
    print(key,'extracted',flush=True)
js="""const labels=JSON.parse(require('fs').readFileSync(0));
const {stageComparison}=require('./src/stage_geometry');
console.log(JSON.stringify(labels.map((g,i)=>Object.fromEntries(Object.keys(g).map(n=>[n,stageComparison(labels,n,i)])))))"""
results=json.loads(subprocess.check_output(['node','-e',js],input=json.dumps(data).encode(),cwd=ROOT))
for ref,target in enumerate(data):
    key=sorted(prior['sources'])[ref]
    for name,record in target.items():
        scores=results[ref][name]
        mapped=[]
        for j,source in enumerate(data):
            if j==ref:continue
            r=scores[j]
            keep=anchors(source,name)
            assert keep==r['keys']
            def apply(keys,variant=None):
                a,b=[np.array([g[k]['centre'] for k in keys]) for g in (source,target)]
                order,sign,shift=fit(a,b)
                if variant is not None:
                    changed=list(order)!=r['fit']['order'] or list(sign)!=r['fit']['sign']
                    assert changed==variant['changed']
                return np.array(source[name]['centre'])[list(order)]*sign+shift
            np.testing.assert_allclose(apply(keep),r['c'],atol=1e-12)
            mapped.append(r['c'])
            assert sorted(v['omit'] for v in r['variants'])==keep
            for v in r['variants']:
                x=apply([k for k in keep if k!=v['omit']],v)
                np.testing.assert_allclose(x,v['point'],atol=1e-12)
                assert abs(np.linalg.norm(x-r['c'])-v['move'])<1e-12
        dist=np.linalg.norm(np.mean(mapped,axis=0)-record['centre'])
        assert abs(dist-prior['scores'][key][name]['distance'][1])<5.1e-9
changes=[(r['variants'][0]['move'],i,n,j,r['variants'][0]['omit']) for i,g in enumerate(results) for n,rows in g.items() for j,r in enumerate(rows) if i!=j]
print('PASS',len(changes),'directed fits. Largest change',max(changes),'median',np.median([x[0] for x in changes]))
