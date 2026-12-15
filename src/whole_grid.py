"""Independent whole candidate-grid tracer solution from paired label images."""
from atlas_tail import ROOT,load,fetch,json,PAIRS,hashes
from atlas_6524 import Image,io,np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import expm_multiply
from hashlib import sha256
import scipy
case='CS23-9226'
catalog=load('guided_catalog.js')['catalog'][PAIRS[case][0]]
study=json.loads((ROOT/'atlas_tail.json').read_text())
assert study['source']==hashes()
rows=study['cases'][case]['rows']
assert [r['selected'] for r in rows]==[99,61]
assert all(r['params']==dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=5) and r['pitches']==rows[0]['pitches'] for r in rows)
def grid():
    w,h,d=catalog['dims']
    data=np.empty((d,h,w),np.uint8)
    with Image.open(io.BytesIO(fetch(case,'tif'))) as img:
        assert [*img.size,img.n_frames]==[w,h,d]
        for i in range(d):
            img.seek(i)
            data[i]=np.asarray(img)
    mask=np.isin(data,list(map(int,catalog['entries'])))
    labels=data[mask]
    ids=np.full(mask.shape,-1,np.int32)
    ids[mask]=np.arange(labels.size,dtype=np.int32)
    edges=[]
    for axis in [2,1,0]:
        v=np.moveaxis(ids,axis,0)
        a,b=v[:-1],v[1:]
        valid=(a>=0)&(b>=0)
        edges.append((a[valid],b[valid]))
    return ids,labels,edges

def solve(labels,edges,pitch,initial):
    n=len(labels)
    i,j=[np.concatenate(parts) for parts in zip(*edges)]
    weights=np.concatenate([np.full(len(a),5/h) for (a,b),h in zip(edges,pitch,strict=True)])
    upper=coo_matrix((weights,(i,j)),shape=(n,n)).tocsr()
    del i,j,weights
    op=upper+upper.T
    del upper
    op.setdiag(-np.asarray(op.sum(axis=1)).ravel())
    assert np.abs(op.sum(axis=1)).max()<1e-12
    return expm_multiply(op,initial)

def compute(receivers):
    ids,labels,edges=grid()
    initial=np.column_stack([labels==r['selected'] for r in rows]).astype(float)
    print('Active cells',len(labels),'links',[len(a) for a,b in edges],flush=True)
    positions=receivers(ids,labels)
    for k,pitch in rows[0]['pitches'].items():
        field=solve(labels,edges,pitch,initial)
        residual=abs(field.sum(axis=0)-initial.sum(axis=0))/initial.sum(axis=0)
        assert np.isfinite(field).all() and field.min()>=-1e-12 and field.max()<=1+1e-12 and residual.max()<1e-9
        print(k,'relative inventory drift',residual,flush=True)
        yield k,[(field[pos,j],float(residual[j])) for j,pos in enumerate(positions)]
        del field
