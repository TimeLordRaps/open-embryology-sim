"""Enumerate all inland section sets. Only aggregate counts leave memory."""
from shared_paths import scan,load,ROOT,fetch,read,classify,np,json

def score(items,g):
    full=(1<<(g-1))-1
    hits=[0]*(full+1)
    hits[-1]=len(items)
    private=[0]*g
    for _,m in items:
        if classify(m) in ('kept','lost'):
            private[-1]+=1
            continue
        upper=np.ones_like(m)
        upper[0],upper[-1]=m[0],m[-1]
        first=g-1
        for bits in range(1,full):
            for k in range(1,g):
                upper[k]=m[k] if bits & (1<<(k-1)) else True
            if classify(upper) in ('absent','bridge'):
                hits[bits]+=1
                first=min(first,bits.bit_count())
        private[first]+=1
    return dict(hits=hits,private=private)

def verify(data,base):
    assert data.keys()==base.keys()
    for case,groups in data.items():
        assert groups.keys()==base[case].keys()
        for gap,rows in groups.items():
            g=int(gap)
            for r,b in zip(rows,base[case][gap],strict=True):
                h=r['hits']
                assert r['start']==b['start'] and len(h)==2**(g-1)
                assert h[0]==0 and h[-1]==sum(b['labels'].values())==sum(r['private'])
                for i,n in enumerate(h):
                    assert n<=sum(r['private'][:i.bit_count()+1])
                    assert all(n<=h[i|(1<<j)] for j in range(g-1))
                for p in b['plans'].values():
                    for budget in range(1,g):
                        bits=sum(1<<(k-1) for k in p['order'][:budget])
                        assert h[bits]==sum(sum(v[:budget]) for v in p['bins'].values())

if __name__=='__main__':
    pair=load('section_errors.js')
    pair['CS18-6524']=load('section_middle.js')
    out={}
    for name,meta in pair.items():
        print(name,flush=True)
        out[name]=scan(read('tif') if name.endswith('6524') else fetch(name,'tif'),meta,score)
    verify(out,load('shared_paths.js'))
    (ROOT/'src/subset_paths.js').write_text('const subsetPaths='+json.dumps(out,separators=(',',':'))+';\n')
