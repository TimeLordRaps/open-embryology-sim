"""Check refined candidate contacts and intervals against paired image stacks."""
from atlas_tail import hashes,ROOT,json,load,PAIRS,fetch
from atlas_6524 import Image,io,np
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import expm_multiply

def check(image,record,dims,candidate):
    selected=record['selected']
    rows=record['sites']
    assert len(set(r['face'] for r in rows))==len(rows)==24
    assert len(record['training'])==len(record['baseline'])
    assert set(record['pitches'])=={'table','centres','edges'}
    for key,c in record['comparison'].items():
        baseline=[b[key] for b in record['baseline']]
        assert c['low']==min(b['low'] for b in baseline)
        assert c['high']==max(b['high'] for b in baseline)
        assert c['below']==sum(r['cases'][key]['high']<c['low'] for r in rows)
        assert c['above']==sum(r['cases'][key]['low']>c['high'] for r in rows)
    for row in sorted(rows,key=lambda r:r['centre'][2]):
        assert row['face'] not in record['training'] and row['face']%512!=256
        assert row['pair']==record['pair']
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

report=json.loads((ROOT/'atlas_tail.json').read_text())
assert report['source']==hashes() and report['cases'].keys()==PAIRS.keys()
for specimen,item in report['cases'].items():
    assert item['source']==PAIRS[specimen][0]
    g=load('guided_catalog.js')['catalog'][item['source']]
    assert item['dims']==g['dims'] and len(item['rows'])==2
    with Image.open(io.BytesIO(fetch(specimen,'tif'))) as image:
        assert [*image.size,image.n_frames]==g['dims']
        for record in item['rows']:
            check(image,record,np.array(g['dims']),list(map(int,g['entries'])))
            print('PASS',specimen,record['pair'],len(record['sites']),'paired sites',flush=True)
