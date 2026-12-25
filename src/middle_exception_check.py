"""Recheck exploratory exceptions using paired images and sparse matrix exponentials."""
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_6524 import read,Image,io,np,PINS
from atlas_boundary import ROOT,load,json,sha256
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import expm_multiply

import argparse
options=argparse.ArgumentParser()
options.add_argument('--tail',action='store_true')
tail=options.parse_args().tail
record=json.loads((ROOT/('middle_tail.json' if tail else 'middle_exception_panel.json')).read_text())
assert record['inputs']==PINS
for name,digest in record['files'].items():
    assert sha256(resolve(name).read_bytes()).hexdigest()==digest
catalog=load('src/guided_middle.js')['catalog'][PINS['am']]
dims=np.array(catalog['dims'])
selected=record['selected']
candidate=list(map(int,catalog['entries']))
rows=record['exceptions']
assert rows
with Image.open(io.BytesIO(read('tif'))) as image:
    for row in sorted(rows,key=lambda r:r['centre'][2]):
        assert row['face'] not in record['training'] and (row['face']%512==256)!=tail
        origin=np.clip(np.array(row['centre'])-9,0,dims-19)
        x,y,z=origin
        planes=[]
        for i in range(z,z+19):
            image.seek(int(i))
            planes.append(np.array(image.crop((int(x),int(y),int(x+19),int(y+19)))))
        data=np.stack(planes)
        data[~np.isin(data,candidate)]=0
        point=np.array(row['centre'])-origin
        other=point.copy()
        other[row['axis']]-=1
        sites=[tuple(point[::-1]),tuple(other[::-1])]
        assert sorted(data[s] for s in sites)==sorted(row['pair'])
        receiver=next(s for s in sites if data[s]!=selected)
        grid=np.arange(data.size).reshape(data.shape)
        for key,pitch in record['pitches'].items():
            adj=coo_matrix((data.size,data.size)).tocsr()
            loss=np.zeros(data.shape)
            for axis,h in enumerate(pitch[::-1]):
                r=np.moveaxis(grid,axis,0)
                a,b=r[:-1],r[1:]
                valid=(data.ravel()[a]>0)&(data.ravel()[b]>0)
                adj+=coo_matrix((np.full(valid.sum(),1/h),(a[valid],b[valid])),shape=adj.shape)
                cut=np.moveaxis(loss,axis,0)
                if origin[2-axis]>0:cut[0]+=1/h
                if origin[2-axis]+19<dims[2-axis]:cut[-1]+=1/h
            adj=adj+adj.T
            op=adj-diags(np.asarray(adj.sum(axis=0)).ravel()+loss.ravel())
            initial=np.column_stack([data.ravel()==selected,(data.ravel()!=0)&(data.ravel()!=selected)]).astype(float)
            low,comp=expm_multiply(record['params']['speed']*record['params']['seconds']*op,initial)[grid[receiver]]
            high=1-comp
            observed=row['cases'][key]
            assert observed['low']-1e-9<=low<=high+1e-9 and high<=observed['high']+1e-9
            if key in row['outside']:
                bounds=record['bounds'][key]
                assert high<bounds['low'] or low>bounds['high']
                print(row['face'],key,low,high,flush=True)
print('PASS',len(rows),'paired exceptions')
