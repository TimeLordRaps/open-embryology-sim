"""Generate contact histories for pairs whose presence changes across pinned maps."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import json
import numpy as np
from scipy.spatial import cKDTree
from brain_time_test import template, manifest, root

def faces(grid, wanted=None):
    result={}
    for axis in range(3):
        lo=np.take(grid,range(grid.shape[axis]-1),axis=axis)
        hi=np.take(grid,range(1,grid.shape[axis]),axis=axis)
        points=np.argwhere(lo!=hi)
        idx=tuple(points.T)
        keys=10*np.minimum(lo[idx],hi[idx])+np.maximum(lo[idx],hi[idx])
        for pair in np.unique(keys):
            if wanted is not None and pair not in wanted:
                continue
            centers=points[keys==pair].astype(float)
            centers[:,axis]+=.5
            result.setdefault(int(pair),[]).append(centers)
    return {p:np.concatenate(parts) for p,parts in result.items()}

def matches(a,b):
    if a is None or b is None:
        return None
    def count(x,y):
        return int(np.count_nonzero(cKDTree(y).query(x)[0]<=1))
    return [count(a,b),count(b,a)]

def marginals(grid):
    # Same occupancy mixture as brain_warp.js, with array axes in reverse order.
    mask=grid!=0
    if not mask.any():
        raise ValueError("Empty map")
    axes=[]
    for axis,n in enumerate(grid.shape):
        mass=np.moveaxis(mask,axis,0).reshape(n,-1).sum(axis=1)
        edges=np.arange(n+1)
        axes.append(.99*np.r_[0,mass.cumsum()]/mass.sum()+.01*edges/n)
    return axes

def project(points,source,target):
    # Cell centres have integer coordinates. Bin edges are half a cell away.
    out=np.empty_like(points,dtype=float)
    for axis,(a,b) in enumerate(zip(source,target)):
        edges=np.arange(len(a))-.5
        q=np.interp(points[:,axis],edges,a)
        out[:,axis]=np.interp(q,b,edges)
    return out

def aligned(a,b,left,right):
    if a is None or b is None:
        return None
    return [matches(project(a,left,right),b)[0],matches(project(b,right,left),a)[0]]

def local_support(a,b,left,right,centres,next_centres,step):
    if a is None or b is None:
        return None
    codes=[str(i) for i in range(1,88) if i not in (83,84,85)]
    def points(table):
        return np.array([table[k] for k in codes])[:,::-1]
    anchors=project(points(centres),left,right)
    residual=points(next_centres)-anchors
    moved=project(a,left,right)
    weights=np.exp(-.5*np.sum((moved[:,None]-anchors)**2,axis=2)*(step/12)**2)
    shift=weights@residual
    divisor=np.maximum(1+weights.sum(axis=1),np.linalg.norm(shift,axis=1)*step/3)
    tree=cKDTree(b)
    global_hit=tree.query(moved)[0]<=1
    local_hit=tree.query(moved+shift/divisor[:,None])[0]<=1
    return [int(local_hit.sum()),int((local_hit!=global_hit).sum())]

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    weeks=range(23,39)
    grids=[template(w) for w in weeks]
    sets=[set(faces(g)) for g in grids]
    pairs=sorted(set.union(*sets)-set.intersection(*sets))
    maps=[faces(g,pairs) for g in grids]
    axes=[marginals(g) for g in grids]
    extra=derived_json('brain_centres.js')
    refs=[extra.get(str(w),manifest[str(w)]) for w in weeks]
    assert all(r["pin"]==manifest[str(w)]["pin"] for w,r in zip(weeks,refs))
    rows={}
    for pair in pairs:
        series=[m.get(pair) for m in maps]
        counts=[0 if x is None else len(x) for x in series]
        nearby=[matches(a,b) for a,b in zip(series,series[1:])]
        adjusted=[aligned(a,b,axes[i],axes[i+1]) for i,(a,b) in enumerate(zip(series,series[1:]))]
        local=[local_support(a,b,axes[i],axes[i+1],refs[i]["centres"],refs[i+1]["centres"],
                             manifest[str(24+i)]["step"]) for i,(a,b) in enumerate(zip(series,series[1:]))]
        rows[pair]=dict(counts=counts,nearby=nearby,adjusted=adjusted,local=local)
    return dict(companions=[r["companion"] for r in refs],pins=[manifest[str(w)]["pin"] for w in weeks],rows=rows)

if __name__=="__main__":
    data=build()
    (root/"src/brain_contact_data.js").write_text("const contactHistory="+json.dumps(data,separators=(",",":"))+";\n",encoding="utf8")
    for pair,row in data["rows"].items():
        print(pair,row["counts"])
