"""Repartition the 6524 scan and check flagged cells on the paired stack."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_6524 import read,Image,io,np,PINS
from atlas_tail import ROOT,load,json,sha256,subprocess
from atlas_spacing import scenarios
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import expm_multiply
from functools import lru_cache

import sys
seconds=5 if '--five' in sys.argv else 1
record=json.loads((ROOT/('envelope_large_five.json' if seconds==5 else 'envelope_large.json')).read_text())
assert record['input']==PINS['am']
assert all(sha256(resolve(f).read_bytes()).hexdigest()==v for f,v in record['files'].items())
g=load('src/guided_middle.js')['catalog'][PINS['am']]
dims=np.array(g['dims'])
candidate=list(map(int,g['entries']))
scan=record['scan']
raw=read('am')
assert scan['pitches']==scenarios(raw,g['dims'],'CS18-6524')
assert scan['params']==dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=seconds)
program=r"""
const {scanByDepth}=require('./envelope_view');
const {middlePayload,indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {slices}=require('./slice_decode');
const {dims,entries,edgeIndex,selected,pitches,params,bounds}=JSON.parse(process.argv[1]);
const {result:records}=indexSections(middlePayload(require('fs').readFileSync(0)),dims,entries,slices);
const graph=middleComponents(records,dims),locations=graph.locations[edgeIndex];
const report=scanByDepth({dims,records,locations,selected,pitches,params,bounds},null,null,(params.seconds===5?96:80)*1024**2);
const addresses={};
for(const c of Object.values(report.cases))
 for(const hit of c.outside)addresses[hit.face]=locations[hit.face-1];
console.log(JSON.stringify({addresses,report}));
"""
args=dict(g,**{k:scan[k] for k in ('edgeIndex','selected','pitches','params','bounds')})
result=json.loads(subprocess.check_output(['node','-e',program,json.dumps(args)],input=raw,cwd=ROOT))
del raw
alt=result['report']
assert alt['depthScan']['corePlanes']!=scan['depthScan']['corePlanes']
assert alt['depthScan']['peakLabelBytes']<=(96 if seconds==5 else 80)*1024**2
outside={}
for key,c in scan['cases'].items():
    other=alt['cases'][key]
    assert other['counts']==c['counts'] and not other['ambiguous'] and not c['ambiguous']
    for a,b in zip(c['outside'],other['outside'],strict=True):
        assert a['face']==b['face'] and max(abs(a[f]-b[f]) for f in ('low','high'))<=1e-14
        outside.setdefault(a['face'],{})[key]=a
print('Repartitioned',alt['depthScan'],len(outside),'flagged faces',flush=True)
selected=scan['selected']
width=27 if seconds==5 else 19
checked=0
with Image.open(io.BytesIO(read('tif'))) as image:
    assert [*image.size,image.n_frames]==g['dims']
    @lru_cache(maxsize=20)
    def plane(z):
        image.seek(int(z))
        return np.array(image)
    for face,cases in sorted(outside.items()):
        p,axis=divmod(result['addresses'][str(face)],3)
        w,h,d=dims
        centre=np.array([p%w,p//w%h,p//(w*h)])
        origin=np.clip(centre-width//2,0,dims-width)
        x,y,z=origin
        data=np.stack([plane(i)[y:y+width,x:x+width] for i in range(z,z+width)])
        data[~np.isin(data,candidate)]=0
        point=centre-origin
        other=point.copy()
        other[axis]-=1
        sites=[tuple(point[::-1]),tuple(other[::-1])]
        assert sorted(data[s] for s in sites)==[74,75]
        receiver=next(s for s in sites if data[s]!=selected)
        grid=np.arange(data.size).reshape(data.shape)
        for key,hit in cases.items():
            pitch=scan['pitches'][key]
            adj=coo_matrix((data.size,data.size)).tocsr()
            loss=np.zeros(data.shape)
            for axis,h in enumerate(pitch[::-1]):
                r=np.moveaxis(grid,axis,0)
                a,b=r[:-1],r[1:]
                valid=(data.ravel()[a]>0)&(data.ravel()[b]>0)
                adj+=coo_matrix((np.full(valid.sum(),1/h),(a[valid],b[valid])),shape=adj.shape)
                cut=np.moveaxis(loss,axis,0)
                if origin[2-axis]>0:cut[0]+=1/h
                if origin[2-axis]+width<dims[2-axis]:cut[-1]+=1/h
            adj=adj+adj.T
            op=adj-diags(np.asarray(adj.sum(axis=0)).ravel()+loss.ravel())
            initial=np.column_stack([data.ravel()==selected,(data.ravel()!=0)&(data.ravel()!=selected)]).astype(float)
            low,comp=expm_multiply(seconds*op,initial)[grid[receiver]]
            high=1-comp
            assert low<=hit['high'] and high>=hit['low'] and low<=high+1e-12
            bounds=scan['bounds'][key]
            assert high<bounds['low'] or low>bounds['high'],(face,key,low,high)
            checked+=1
print('PASS',len(outside),'paired contacts',checked,'outside intervals')
