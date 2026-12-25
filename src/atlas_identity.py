"""Audit the two identifier conventions and one-to-one palette assignments."""
from atlas_transport import fetch,read,ROOT,load,sha256,json,Image,io,np
from atlas_836_check import palette_audit
from atlas_stream import PAIRS
from atlas_6524 import PINS
import re

def thresholds(cost):
    # Diagonal assignment is feasible at one channel level. Any competing
    # permutation moving a row must contain a nontrivial cycle through it.
    if cost.ndim!=2 or cost.shape[0]!=cost.shape[1] or len(cost)<2 or not np.isfinite(cost).all() or cost.min()<0 or cost.diagonal().max()>1:
        raise ValueError('invalid baseline')
    reach=cost.copy()
    for k in range(len(cost)):
        reach=np.minimum(reach,np.maximum(reach[:,k,None],reach[None,k,:]))
    cycle=np.maximum(cost,reach.T)
    np.fill_diagonal(cycle,256)
    return np.maximum(1,cycle.min(axis=1))

def audit(am,tif,meta):
    block=am.split(b'# Data section follows',1)[0].decode('latin1').split('    Materials {\n')[1].split('\n    }')[0]
    entries=re.findall(r'^        ([^{}\n]+) \{\n([^{}]*)\}',block,re.M)
    names=[n for n,_ in entries]
    with Image.open(io.BytesIO(tif)) as image:
        palette=np.array(image.getpalette()).reshape(-1,3)
    _,_,unique=palette_audit(am,palette,np.arange(len(names)))
    colors=[]
    ids=[]
    for name,body in entries:
        keys=re.findall(r'^ +Id (\d+),?$',body,re.M)
        if len(keys)>1:raise ValueError('multiple identifiers')
        ids.append(int(keys[0]) if keys else None)
        if len(ids)>1:
            colors.append([float(c)*255 for c in re.search(r'^ +Color ([0-9.eE+ -]+),?$',body,re.M)[1].split()])
    cost=abs(np.array(colors)[:,None,:]-palette[None,1:len(names),:]).max(axis=2)
    limits=thresholds(cost)
    rows={}
    for name,label in meta['labels'].items():
        k=label['code']
        if k not in unique or names[k]!=name or names.count(name)!=1:
            raise ValueError('candidate drift')
        rows[name]=dict(code=k,declared=ids[k],claimants=[i for i,v in enumerate(ids) if v==k],
            error=float(cost[k-1,k-1]),alternative=float(limits[k-1]))
    return dict(materials=len(names),forced=int((limits>1).sum()),rows=rows,
        am=sha256(am).hexdigest(),tif=sha256(tif).hexdigest())

if __name__=='__main__':
    pair=load('section_errors.js')
    pair['CS18-6524']=load('section_middle.js')
    data={}
    for case,meta in pair.items():
        print(case,flush=True)
        get=read if case.endswith('6524') else lambda ext:fetch(case,ext)
        data[case]=audit(get('am'),get('tif'),meta)
        r=data[case]
        print(r['materials'],r['forced'],[(n,v['code'],v['declared'],v['claimants'],round(v['alternative'],2)) for n,v in r['rows'].items()],flush=True)
    (ROOT/'src/atlas_identity.js').write_text('const atlasIdentity='+json.dumps(data,separators=(',',':'))+';\n')
