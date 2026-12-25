"""Cross-check the one- or five-second specimen 836 browser scan using paired images."""
from atlas_tail import ROOT,load,fetch,json,PAIRS,hashes,re,subprocess,sha256
from atlas_6524 import Image,io,np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import expm_multiply
import sys
case='CS13-836'
folder=ROOT/sys.argv[1]
seconds=5 if '--five' in sys.argv else 1
g=load('src/guided_catalog.js')['catalog'][PAIRS[case][0]]
study=json.loads((ROOT/'atlas_tail.json').read_text())
assert study['source']==hashes()
rows=study['cases'][case]['rows']
scans=[json.loads((folder/f'{case}_{i}.json').read_text()) for i in range(2)]
raw=fetch(case,'am')
header,data=raw.split(b'\n# Data section follows\n@1\n',1)
size=int(re.search(rb'byte Labels \} @1\(HxByteRLE,(\d+)\)',header)[1])
program=r"""
const {indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {slices}=require('./slice_decode');
const {dims,entries,indices}=JSON.parse(process.argv[1]);
const {result}=indexSections(require('fs').readFileSync(0),dims,entries,slices);
const graph=middleComponents(result,dims);
for(const i of indices)process.stdout.write(Buffer.from(graph.locations[i].buffer));
"""
blob=subprocess.check_output(['node','-e',program,json.dumps(dict(g,indices=[r['edgeIndex'] for r in rows]))],input=data[:size],cwd=ROOT)
w,h,d=g['dims']
grid=np.empty((d,h,w),np.uint8)
with Image.open(io.BytesIO(fetch(case,'tif'))) as image:
    assert [*image.size,image.n_frames]==g['dims']
    for z in range(d):
        image.seek(z)
        grid[z]=np.asarray(image)
mask=np.isin(grid,list(map(int,g['entries'])))
labels=grid[mask]
ids=np.full(grid.shape,-1,np.int32)
ids[mask]=np.arange(len(labels),dtype=np.int32)
positions=[]
for r,s in zip(rows,scans,strict=True):
    assert s['params']==dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=seconds)
    assert s['pitches']==r['pitches']==rows[0]['pitches'] and s['selected']==r['selected']
    n=r['total']
    assert s['faces']==n and s['edgeIndex']==r['edgeIndex']
    packed=np.frombuffer(blob[:8*n],dtype='<f8').astype(np.int64)
    blob=blob[8*n:]
    assert len(np.unique(packed))==n
    p=packed//3
    q=p-np.array([1,w,w*h])[packed%3]
    assert np.all(q>=0) and np.all((p%w>0)|(packed%3!=0)) and np.all((p//w%h>0)|(packed%3!=1))
    a,b=ids.ravel()[p],ids.ravel()[q]
    assert min(a.min(),b.min())>=0
    assert np.all(np.minimum(labels[a],labels[b])==r['pair'][0])
    assert np.all(np.maximum(labels[a],labels[b])==r['pair'][1])
    positions.append(np.where(labels[a]==r['selected'],b,a))
assert not blob
edges=[]
for axis in [2,1,0]:
    v=np.moveaxis(ids,axis,0)
    a,b=v[:-1],v[1:]
    valid=(a>=0)&(b>=0)
    edges.append((a[valid],b[valid]))
i,j=[np.concatenate(parts) for parts in zip(*edges)]
initial=np.column_stack([labels==r['selected'] for r in rows]).astype(float)
checks=[]
for key,pitch in rows[0]['pitches'].items():
    weights=np.concatenate([np.full(len(a),1/h) for (a,b),h in zip(edges,pitch,strict=True)])
    upper=coo_matrix((weights,(i,j)),shape=(len(labels),)*2).tocsr()
    op=upper+upper.T
    op.setdiag(-np.asarray(op.sum(axis=1)).ravel())
    field=expm_multiply(seconds*op,initial)
    drift=abs(field.sum(axis=0)-initial.sum(axis=0))/initial.sum(axis=0)
    assert drift.max()<1e-9 and field.min()>=0 and field.max()<=1+1e-12
    for col,(s,pos) in enumerate(zip(scans,positions,strict=True)):
        values=field[pos,col]
        b=s['bounds'][key]
        c=s['cases'][key]
        actual=set(np.flatnonzero((values<b['low'])|(values>b['high']))+1)
        found={v['face'] for v in c['outside']}
        possible={v['face'] for v in c['ambiguous']}
        assert found<=actual<=found|possible and not found&possible
        for v in c['outside']+c['ambiguous']:
            assert 1<=v['face']<=len(values) and v['low']<=values[v['face']-1]<=v['high']
        checks.append(dict(source=s['selected'],spacing=key,faces=len(values),outside=len(found),
                           ambiguous=len(possible),referenceOutside=len(actual),relativeDrift=float(drift[col])))
        print(checks[-1],flush=True)
files=['src/envelope_view.js','src/envelope_scan.js','src/middle_view.js','src/envelope_836_check.py','tests/envelope_view_test.py','atlas_tail.json','pages/anatomy.html']
out=dict(inputs=PAIRS[case],checks=checks,scans=scans,files={n:sha256((ROOT/n).read_bytes()).hexdigest() for n in files})
target=ROOT/('envelope_836_five.json' if seconds==5 else 'envelope_836.json')
text=json.dumps(out,sort_keys=True,indent=1)+'\n'
if target.exists():
    if target.read_text()!=text:raise ValueError('Evidence changed')
else:
    with target.open('x',newline='\n') as f:f.write(text)
