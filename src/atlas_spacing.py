"""Sensitivity analysis only. File length unit and section alignment are unknown."""
from atlas_transport import extract,load,ROOT,read,fetch,np,json,sha256
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import expm_multiply
import re
from local_data import derived_json
# SHA-256 of the chapter PDF that holds Table S1 (de Bakker thesis, chapter 2.2; a file digest).
TABLE_HASH='b018547ed4155cb95fb48b19eafba57cd3297022df4e8ef6765b767650d37568'

def table(case):
    """(captured sections, calculated depth in micrometres) of Table S1 for one specimen.

    The table has no licence statement, so its values are not written here: they are read from
    data/derived/table_s1.js (build_local_data.py, docs/obtaining_data.md); LocalDataMissing when
    it is not built."""
    if case not in ('CS13-836','CS18-6524','CS23-9226'):raise KeyError(case)
    row=derived_json('table_s1.js')[case]
    return row['sections'],row['depth']

def solve(mask,pitch):
    ids=np.arange(mask.size).reshape(mask.shape)
    edges=[]
    for d,h in enumerate(pitch[::-1]):
        a,b=(np.moveaxis(v,d,0) for v in (ids,mask))
        valid=b[:-1]&b[1:]
        edges.append((a[:-1][valid],a[1:][valid],10/h**2))
    i,j=[np.concatenate([e[k] for e in edges]) for k in (0,1)]
    v=np.concatenate([np.full(len(a),r) for a,b,r in edges])
    op=coo_matrix((np.r_[v,v,-v,-v],(np.r_[i,j,i,j],np.r_[j,i,i,j])),shape=(mask.size,mask.size)).tocsr()
    x=np.zeros(mask.shape)
    x[0]=mask[0]/mask[0].sum()
    result=[]
    for time in (1,60):
        y=expm_multiply(op*time,x.ravel())
        if abs(y.sum()-1)>1e-10 or y.min()<-1e-12:
            raise ValueError('mass or positivity')
        result.append(float(y.reshape(mask.shape)[-1].sum()))
    return result

def scenarios(raw,dims,case):
    header=raw[:262144].split(b'# Data section follows')[0].decode('latin1')
    if 'CoordType "uniform"' not in header or list(map(int,re.search(r'define Lattice (.*)',header)[1].split()))!=dims:
        raise ValueError('grid changed')
    box=list(map(float,re.search(r'BoundingBox ([\d. ]+)',header)[1].split()))
    spans=[b-a for a,b in zip(box[::2],box[1::2],strict=True)]
    if len(spans)!=3 or min(spans)<=0:raise ValueError('bounds')
    centres=[s/(n-1) for s,n in zip(spans,dims)]
    edges=[s/n for s,n in zip(spans,dims)]
    return dict(centres=centres,edges=edges,table=centres[:2]+[table(case)[1]])

def fingerprints():
    return {f:sha256((ROOT/f).read_bytes()).hexdigest() for f in ['src/atlas_spacing.py','src/atlas_transport.py','src/atlas_paths.js','src/section_middle.js','src/section_errors.js','src/atlas_stream.py','src/atlas_6524.py']}

if __name__=='__main__':
    pair=load('src/section_errors.js')
    pair['CS18-6524']=load('src/section_middle.js')
    base=load('src/atlas_paths.js')
    source=fingerprints()
    out={}
    for case,meta in pair.items():
        print(case,flush=True)
        get=read if case.endswith('6524') else lambda ext:fetch(case,ext)
        pitches=scenarios(get('am'),meta['dims'],case)
        masks=extract(get('tif'),meta,base[case])
        values={}
        for (g,name,kind),m in masks.items():
            results={k:solve(m,p) for k,p in pitches.items()}
            values.setdefault(g,{}).setdefault(name,{})[kind]=dict(origin=base[case][g][name]['examples'][kind]['origin'],results=results)
        out[case]=dict(planes=meta['dims'][2],sections=table(case)[0],pitches=pitches,values=values)
    if fingerprints()!=source:raise ValueError('inputs changed')
    (ROOT/'src/atlas_spacing.js').write_text('const atlasSpacing='+json.dumps(dict(source=source,tableHash=TABLE_HASH,cases=out),separators=(',',':'))+';\n')
