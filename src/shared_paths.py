"""Shared section replay. One read exposes every eligible window in a slab."""
import numpy as np
from atlas_path import classify, schedule, load, ROOT, fetch, read
from PIL import Image, ImageSequence
from collections import deque, Counter
import io,json

def plan(g,faces,policy):
    left,right=0,g
    fixed=schedule(g,None,policy) if policy!='vote' else []
    result=[]
    while right-left>1:
        if policy=='vote':
            lower,upper=faces(left),faces(right)
            balance=int(np.sign(lower-upper).sum())
            if balance<=0:
                left+=1
                result.append(left)
            else:
                right-=1
                result.append(right)
        else:
            return fixed
    return result

def slab(items,g):
    labels=Counter(name for name,m in items)
    masks=np.stack([m for name,m in items])
    area=lambda k: masks[:,k].sum((1,2),dtype=np.int32)
    out={'labels':dict(labels),'plans':{}}
    for policy in ('vote','alternate','middle'):
        order=plan(g,area,policy)
        bins={name:[0]*(g-1) for name in labels}
        for name,m in items:
            # Score after fixing the order. A column through the whole stack
            # guarantees connection, hence resolution only at full reveal.
            if m.all(axis=0).any():
                bins[name][-1]+=1
                continue
            upper=np.ones_like(m)
            upper[0],upper[g]=m[0],m[g]
            for j,k in enumerate(order):
                upper[k]=m[k]
                if j==g-2 or classify(upper) in ('bridge','absent'):
                    bins[name][j]+=1
                    break
        out['plans'][policy]={'order':order,'bins':bins}
    return out

def scan(raw,meta,score=slab):
    pages=deque(maxlen=9)
    result={}
    with Image.open(io.BytesIO(raw)) as im:
        if [*im.size,im.n_frames]!=meta['dims']:
            raise ValueError('dimensions')
        for z,page in enumerate(ImageSequence.Iterator(im)):
            pages.append(np.array(page))
            g=z%16
            if g not in (2,4,8):
                continue
            tiles=np.lib.stride_tricks.sliding_window_view(
                np.stack(list(pages)[-g-1:]),(11,11),axis=(1,2))[:,::22,::22]
            items=[]
            for name,info in meta['labels'].items():
                code=info['code']
                hits=(tiles[0]==code).any((-2,-1)) & (tiles[-1]==code).any((-2,-1))
                for y,x in zip(*np.where(hits)):
                    items.append((name,tiles[:,y,x]==code))
            if items:
                result.setdefault(str(g),[]).append(dict(start=z-g,**score(items,g)))
    return result

def verify(data,baseline):
    assert data.keys()==baseline.keys()
    for case,groups in data.items():
        assert groups.keys()==baseline[case].keys()
        for gap,slabs in groups.items():
            g=int(gap)
            assert len({s['start'] for s in slabs})==len(slabs)
            for s in slabs:
                assert s['start']%16==0 and set(s['labels'])<=baseline[case][gap].keys()
                for p in s['plans'].values():
                    assert sorted(p['order'])==list(range(1,g))
                    assert p['bins'].keys()==s['labels'].keys()
                    for name,bins in p['bins'].items():
                        assert len(bins)==g-1 and min(bins)>=0 and sum(bins)==s['labels'][name]
            for name,row in baseline[case][gap].items():
                for policy in ('alternate','middle'):
                    totals=[sum(s['plans'][policy]['bins'].get(name,[0]*(g-1))[i] for s in slabs) for i in range(g-1)]
                    assert totals==row.get('replay',{}).get(policy,[0]*(g-1))

if __name__=='__main__':
    pair=load('section_errors.js')
    pair['CS18-6524']=load('section_middle.js')
    out={}
    for name,meta in pair.items():
        print(name,flush=True)
        out[name]=scan(read('tif') if name.endswith('6524') else fetch(name,'tif'),meta)
    verify(out,load('atlas_paths.js'))
    (ROOT/'src/shared_paths.js').write_text('const sharedPaths='+json.dumps(out,separators=(',',':'))+';\n')
