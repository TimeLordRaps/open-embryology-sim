"""Compare incremental coverage with independent nearest-neighbour queries."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_tail import ROOT,load,fetch,json,PAIRS,hashes,re,subprocess
import numpy as np
from scipy.spatial import cKDTree
from hashlib import sha256
program=r"""
const {indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {slices}=require('./slice_decode');
const {dims,entries,indices}=JSON.parse(process.argv[1]);
const {result}=indexSections(require('fs').readFileSync(0),dims,entries,slices);
const graph=middleComponents(result,dims);
for(const i of indices)process.stdout.write(Buffer.from(graph.locations[i].buffer));
"""
case='CS23-9226'
ref=load('src/guided_catalog.js')['catalog'][PAIRS[case][0]]
study=json.loads((ROOT/'atlas_tail.json').read_text())
assert study['source']==hashes()
rows=study['cases'][case]['rows']
raw=fetch(case,'am')
header,data=raw.split(b'\n# Data section follows\n@1\n',1)
size=int(re.search(rb'byte Labels \} @1\(HxByteRLE,(\d+)\)',header)[1])
g=dict(ref,indices=[r['edgeIndex'] for r in rows])
blob=subprocess.check_output(['node','-e',program,json.dumps(g)],input=data[:size],cwd=ROOT)
w,h,d=g['dims']
results=[]
for r in rows:
    n=r['total']
    packed,blob=blob[:8*n],blob[8*n:]
    args=[g['dims'],r['pitches'],r['training']]
    js="""const b=require('fs').readFileSync(0);
    console.log(JSON.stringify(require('./coverage_extension').extendCoverage(
        new Float64Array(b.buffer,b.byteOffset,b.length/8),...JSON.parse(process.argv[1]))));"""
    result=json.loads(subprocess.check_output(['node','-e',js,json.dumps(args)],input=packed,cwd=ROOT))
    a=np.frombuffer(packed,dtype='<f8').astype(np.int64)
    p=a//3
    xyz=np.column_stack((p%w,p//w%h,p//(w*h)))-np.eye(3)[a%3]/2
    ids=r['training']+result['faces']
    assert len(ids)==len(set(ids)) and min(ids)>=1 and max(ids)<=n
    checks={}
    for key,pitch in {**r['pitches'],'maximum':result['pitch']}.items():
        points=xyz*pitch
        def check(sites):
            distance=cKDTree(points[np.array(sites)-1]).query(points)[0]
            return dict(radius=float(distance.max()),gaps=int((distance>250).sum()))
        checks[key]=dict(before=check(r['training']),after=check(ids))
        assert checks[key]['after']['gaps']==0
    assert checks['maximum']['before']['gaps']==result['before'] and result['remaining']==0
    print(r['pair'],len(ids),checks,flush=True)
    results.append(dict(edge=r['edgeIndex'],extension=result,checks=checks))
assert not blob
out=dict(results=results,files={f:sha256(resolve(f).read_bytes()).hexdigest() for f in ['atlas_tail.json','src/coverage_extension.js','src/coverage_extension_check.py']})
path=ROOT/'coverage_extension.json'
text=json.dumps(out,indent=1,sort_keys=True)+'\n'
if path.exists():
    assert path.read_text()==text
else:
    with path.open('x',newline='\n') as f:f.write(text)
