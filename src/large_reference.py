"""Independent Chebyshev action on a paired image region with a finite propagation margin."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import json,subprocess,math,io
from hashlib import sha256
import numpy as np
from scipy.sparse import coo_matrix
from scipy.special import ive
from PIL import Image
from atlas_6524 import read,PINS
from atlas_tail import ROOT,load
from atlas_spacing import scenarios

ORDER=32
def solve(labels,edges,pitch,seconds,source,order=ORDER):
    # B = I + generator / rate is symmetric stochastic. Its spectrum lies in [-1,1].
    rate=2*sum(1/h for h in pitch)
    mean=rate*seconds
    if not 0<=mean<=6:raise ValueError('unsupported jump mean')
    n=len(labels)
    i,j=[np.concatenate(parts) for parts in zip(*edges)]
    weights=np.concatenate([np.full(len(a),1/(rate*h)) for (a,b),h in zip(edges,pitch,strict=True)])
    upper=coo_matrix((weights,(i,j)),shape=(n,n)).tocsr()
    del weights,i,j
    op=upper+upper.T
    del upper
    diagonal=1-np.asarray(op.sum(axis=1)).ravel()
    assert diagonal.min()>=-1e-14
    op.setdiag(diagonal)
    del diagonal
    coeff=ive(np.arange(order+1),mean)
    a=(labels==source).astype(float)
    b=op@a
    value=coeff[0]*a+2*coeff[1]*b
    for k in range(2,order+1):
        c=op@b
        c*=2
        c-=a
        value+=2*coeff[k]*c
        a,b=b,c
    return value

def remainder(mean,dimension,order=ORDER):
    # Bound I_k(x) by its positive series, then sum by a geometric majorant.
    if not 0<=mean<=6 or order<4 or dimension<1:raise ValueError('invalid bound')
    k=order+1
    first=(mean/2)**k/math.factorial(k)*math.exp(mean**2/(4*(k+1))-mean)
    return 2*math.sqrt(dimension)*first/(1-mean/(2*(k+1)))

program=r"""
const {scanByDepth}=require('./envelope_view');
const {middlePayload,indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {slices}=require('./slice_decode');
const {dims,entries,edgeIndex,selected,pitches,params,bounds}=JSON.parse(process.argv[1]);
const {result:records}=indexSections(middlePayload(require('fs').readFileSync(0)),dims,entries,slices);
const locations=middleComponents(records,dims).locations[edgeIndex];
const buf={};
for(const k of Object.keys(pitches))buf[k]=new Float64Array(2*locations.length);
const result=scanByDepth({dims,records,locations,selected,pitches,params,bounds},(k,i,a,b)=>{
 buf[k][2*i]=a; buf[k][2*i+1]=b;
});
process.stdout.write(Buffer.from(locations.buffer));
for(const k of Object.keys(pitches))process.stdout.write(Buffer.from(buf[k].buffer));
process.stdout.write(JSON.stringify(result));
"""
def region(address,dims,entries):
    w,h,d=dims
    p=address//3
    assert len(np.unique(address))==len(p) and p.min()>=0 and p.max()<w*h*d
    xyz=np.column_stack([p%w,p//w%h,p//(w*h)])
    other=xyz-np.eye(3,dtype=int)[address%3]
    assert other.min()>=0
    origin=np.maximum(0,other.min(axis=0)-ORDER)
    end=np.minimum(dims,xyz.max(axis=0)+ORDER+1)
    x,y,z=map(int,origin)
    X,Y,Z=map(int,end)
    data=np.empty((Z-z,Y-y,X-x),np.uint8)
    with Image.open(io.BytesIO(read('tif'))) as im:
        assert [*im.size,im.n_frames]==dims
        for k in range(z,Z):
            im.seek(k)
            data[k-z]=np.asarray(im.crop((x,y,X,Y)))
    mask=np.isin(data,list(map(int,entries)))
    labels=data[mask]
    ids=np.full(data.shape,-1,np.int32)
    ids[mask]=np.arange(len(labels),dtype=np.int32)
    del data,mask
    a,b=[ids[tuple((v-origin).T[::-1])] for v in [xyz,other]]
    assert min(a.min(),b.min())>=0
    assert np.all(np.minimum(labels[a],labels[b])==74) and np.all(np.maximum(labels[a],labels[b])==75)
    receivers=np.where(labels[a]==75,a,b)
    edges=[]
    for axis in [2,1,0]:
        v=np.moveaxis(ids,axis,0)
        a,b=v[:-1],v[1:]
        valid=(a>=0)&(b>=0)
        edges.append((a[valid],b[valid]))
    return labels,edges,receivers,dict(origin=origin.tolist(),endExclusive=end.tolist(),cells=len(labels))

def main():
    rec=json.loads((ROOT/'envelope_large_five.json').read_text())
    assert rec['input']==PINS['am'] and all(sha256(resolve(f).read_bytes()).hexdigest()==v for f,v in rec['files'].items())
    g=load('src/guided_middle.js')['catalog'][PINS['am']]
    scan=rec['scan']
    raw=read('am')
    assert scan['selected']==74 and scan['params']==dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=5)
    assert scan['pitches']==scenarios(raw,g['dims'],'CS18-6524')
    args=dict(g,**{k:scan[k] for k in ('edgeIndex','selected','pitches','params','bounds')})
    blob=subprocess.check_output(['node','-e',program,json.dumps(args)],input=raw,cwd=ROOT)
    n=scan['faces']
    packed=np.frombuffer(blob,dtype='<f8',count=n).astype(np.int64)
    replay=json.loads(blob[56*n:])
    print('Replayed',n,'addresses',flush=True)
    labels,edges,receivers,box=region(packed,g['dims'],g['entries'])
    print(box,flush=True)
    checks={}
    for j,(key,pitch) in enumerate(scan['pitches'].items()):
        c=scan['cases'][key]
        r=replay['cases'][key]
        assert r['counts']==c['counts'] and not c['ambiguous'] and not r['ambiguous']
        assert [v['face'] for v in c['outside']]==[v['face'] for v in r['outside']]
        low,high=np.frombuffer(blob,dtype='<f8',offset=(8+16*j)*n,count=2*n).reshape(n,2).T
        field=solve(labels,edges,pitch,5,74)
        values=field[receivers]
        tail=remainder(10*sum(1/h for h in pitch),math.prod(g['dims']))
        margin=np.minimum(values-low,high-values)
        assert np.all(margin>tail),(key,margin.min(),tail)
        b=scan['bounds'][key]
        outside=np.flatnonzero((values<b['low'])|(values>b['high']))+1
        assert outside.tolist()==[v['face'] for v in c['outside']]
        assert all(v['low']<=values[v['face']-1]<=v['high'] for v in c['outside'])
        clearance=min(abs(values-b['low']).min(),abs(values-b['high']).min())
        assert clearance>tail
        checks[key]=dict(inside=n-len(outside),outside=len(outside),minimumMargin=float(margin.min()),
            minimumThresholdDistance=float(clearance),polynomialTail=tail,
            minimum=float(values.min()),maximum=float(values.max()),firstMin=int(values.argmin())+1,
            firstMax=int(values.argmax())+1,digest=sha256(values.tobytes()).hexdigest())
        print(key,checks[key],flush=True)
    files=['src/large_reference.py','envelope_large_five.json','src/guided_middle.js','src/slice_decode.js','src/atlas_6524.py','src/atlas_spacing.py']
    result=dict(files={f:sha256(resolve(f).read_bytes()).hexdigest() for f in files},inputs=PINS,region=box,
        order=ORDER,checks=checks,scope='Synthetic micromoles per litre. Polynomial truncation only. Floating-point error uncertified.')
    target=ROOT/'large_reference.json'
    text=json.dumps(result,sort_keys=True,indent=1)+'\n'
    if target.exists():
        if target.read_text()!=text:raise ValueError('Reference drift')
    else:
        with target.open('x',newline='\n') as f:f.write(text)
if __name__=='__main__':main()
