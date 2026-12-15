"""Retrospective path audit. Keep image data in memory."""
import io, json, subprocess
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageSequence
from scipy.ndimage import label
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import expm_multiply
from section_shared_test import load
from atlas_stream import fetch
from atlas_6524 import read

ROOT = Path(__file__).parent.parent
JS = """
const {sectionPath}=require('./src/section_path'), {diffuseField}=require('./src/voxel_transport');
console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(a=>{
 const g=a.length/121-1;
 return sectionPath(a,[11,11,g+1],[5,5,g/2],1,2,[0,g],[2,2,2],diffuseField);
})))
"""

def classify(m):
    components,_ = label(m)
    full = bool(set(components[0].flat) & set(components[-1].flat) - {0})
    filled = bool((m[0] & m[-1]).any())
    return ('bridge','kept','absent','lost')[2*int(not filled)+int(full)]

def fraction(m):
    ids = np.arange(m.size).reshape(m.shape)
    edges = []
    for axis in range(3):
        a,b = (np.moveaxis(v,axis,0) for v in (ids,m))
        ok = b[:-1] & b[1:]
        edges.append([a[:-1][ok],a[1:][ok]])
    i,j = np.concatenate(edges,axis=1)
    v = np.full(len(i),2.5)
    op = coo_matrix((np.r_[v,v,-v,-v],(np.r_[i,j,i,j],np.r_[j,i,i,j])),shape=(m.size,m.size))
    x = np.zeros(m.shape)
    x[0] = m[0]/m[0].sum()
    return float(expm_multiply(op.tocsr(),x.ravel())[-121:].sum())

def check(examples):
    data = [m.astype(int).ravel().tolist() for row,key,m in examples]
    runs = json.loads(subprocess.check_output(['node','-e',JS],input=json.dumps(data),text=True,cwd=ROOT))
    for (row,key,m),run in zip(examples,runs,strict=True):
        g = len(m)-1
        result = []
        for k,name in enumerate(['reference','lowerTie','upperTie']):
            r = run[name]
            expected = key in (('kept','lost') if k==0 else ('kept','bridge'))
            if expected != r['connected']:
                raise ValueError('connectivity mismatch')
            a = m if not k else m[np.where(2*np.arange(g+1)+(k-1)>g,g,0)]
            f = r['fine']['fraction']
            error = abs(fraction(a)-f)
            if not error<=1e-5 or r['refinement']!='WITHIN_TOLERANCE':
                raise ValueError((name,error))
            result.append([f,error])
        row['examples'][key]['results'] = result

def shape_fill(lower, upper, gap):
    """Linear blend of signed distances in transverse grid units."""
    from scipy.ndimage import distance_transform_edt
    def signed(face):
        # The outside of the cropped tile is background.
        a = np.pad(face,1)
        return (distance_transform_edt(a)-distance_transform_edt(~a))[1:-1,1:-1]
    t = np.arange(gap+1)[:,None,None]
    return (gap-t)*signed(lower)+t*signed(upper)>=0

def compare(m,key,stats):
    g = len(m)-1
    filled = shape_fill(m[0],m[-1],g)
    connected = classify(filled) in ('kept','lost')
    actual = key in ('kept','lost')
    if connected!=actual:
        stats['bridge' if connected else 'lost'] += 1
    if connected != (key in ('bridge','kept')):
        stats['fixed' if connected==actual else 'introduced'] += 1
    stats['cells'] += m[1:-1].size
    stats['shape'] += int(np.count_nonzero(m!=filled))
    stats['nearest'] += int(np.count_nonzero(m[:g//2+1]!=m[0])+np.count_nonzero(m[g//2+1:]!=m[-1]))

def observe(m,key,stats):
    # A single observed internal plane splits two otherwise unconstrained slabs.
    g = len(m)-1
    for k in sorted({1,g//2,g-1}):
        counts = stats.setdefault(k, dict(connected=0,disconnected=0,unknown=0,bridgesExcluded=0))
        if g==2:
            possible = key in ('kept','lost')
        elif k==1:
            possible = (m[0]&m[k]).any()
        elif k==g-1:
            possible = (m[g]&m[k]).any()
        else:
            possible = m[k].any()
        if not possible and key in ('kept','lost'):
            raise ValueError('excluded a real grid path')
        counts['disconnected' if not possible else 'connected' if g==2 else 'unknown'] += 1
        counts['bridgesExcluded'] += int(not possible and key=='bridge')

def schedule(g,area,policy):
    left,right=0,g
    if policy=='middle':
        return sorted(range(1,g),key=lambda k: (-((k & -k)),k))
    order=[]
    while right-left>1:
        lower = area(left)<=area(right) if policy=='adaptive' else len(order)%2==0
        if lower:
            left+=1
            order.append(left)
        else:
            right-=1
            order.append(right)
    return order

def replay(m,key,stats):
    g=len(m)-1
    areas=m.sum(axis=(1,2)).tolist()
    for policy in ('adaptive','alternate','middle'):
        order=schedule(g,areas.__getitem__,policy)
        counts=stats.setdefault(policy,[0]*(g-1))
        # Score after selection. Even a single hidden slice precludes proving
        # connection. A true path survives every maximum completion.
        if key in ('kept','lost'):
            counts[-1]+=1
            continue
        upper=np.ones_like(m)
        upper[0],upper[-1]=m[0],m[-1]
        for j,k in enumerate(order):
            upper[k]=m[k]
            if classify(upper) in ('absent','bridge'):
                counts[j]+=1
                break
        else:
            raise ValueError('full reveal missed disconnection')

def audit(raw,meta):
    w,h,d = meta['dims']
    rows,examples = {},[]
    pages = deque(maxlen=9)
    with Image.open(io.BytesIO(raw)) as im:
        if im.size!=(w,h) or im.n_frames!=d:
            raise ValueError(im.size)
        for z,page in enumerate(ImageSequence.Iterator(im)):
            pages.append(np.array(page))
            g = z%16
            if g not in (2,4,8):
                continue
            tiles = np.lib.stride_tricks.sliding_window_view(
                np.stack(list(pages)[-g-1:]),(11,11),axis=(1,2))[:,::22,::22]
            for name,item in meta['labels'].items():
                row = rows.setdefault(g,{}).setdefault(name,dict(total=0,bridge=0,lost=0,kept=0,absent=0,examples={},comparison=dict(bridge=0,lost=0,fixed=0,introduced=0,cells=0,shape=0,nearest=0)))
                code = item['code']
                hits = (tiles[0]==code).any((-2,-1)) & (tiles[-1]==code).any((-2,-1))
                row['total'] += hits.size
                for y,x in zip(*np.where(hits)):
                    m = tiles[:,y,x]==code
                    key = classify(m)
                    row[key] += 1
                    replay(m,key,row.setdefault("replay",{}))
                    observe(m,key,row.setdefault("observations",{}))
                    compare(m,key,row["comparison"])
                    if key not in row['examples']:
                        row['examples'][key] = dict(origin=[int(x)*22,int(y)*22,z-g])
                        examples.append((row,key,m))
    check(examples)
    return rows

if __name__=='__main__':
    pair = load('section_errors.js')
    pair['CS18-6524'] = load('section_middle.js')
    out = {}
    for name,meta in pair.items():
        print(name,flush=True)
        out[name] = audit(read('tif') if name.endswith('6524') else fetch(name,'tif'),meta)
    baseline = load('atlas_paths.js')
    for specimen,groups in out.items():
        for gap,group in groups.items():
            for name,r in group.items():
                old = baseline[specimen][str(gap)][name]
                serialized=json.loads(json.dumps(r))
                if any(serialized[k]!=v for k,v in old.items()):
                    raise ValueError(('baseline changed',specimen,gap,name))
    (ROOT/'src/atlas_paths.js').write_text('const atlasPaths='+json.dumps(out)+';\n')
