"""Estimate one proper rotation per atlas pair, then score each centred, volume-matched boundary."""
from brain_shape import describe,template,manifest,root,json,np,cKDTree

def fit(a,b):
    if a.shape!=b.shape or a.ndim!=2 or a.shape[1]!=3 or not np.isfinite([a,b]).all():
        raise ValueError("Invalid landmark sets")
    cross=(a-a.mean(0)).T@(b-b.mean(0))
    if np.linalg.matrix_rank(cross)<3:
        raise ValueError("Degenerate landmark configuration")
    u,_,vt=np.linalg.svd(cross)
    if np.linalg.det(u@vt)<0:
        u[:,-1]*=-1
    return u@vt

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    extra=json.loads((root/'src/brain_centres.js').read_text().split('=',1)[1].strip()[:-1])
    weeks=range(26,39)
    refs={w:extra.get(str(w),manifest[str(w)]) for w in weeks}
    assert all(refs[w]['pin']==manifest[str(w)]['pin'] for w in weeks)
    # Convert landmark coordinates from x,y,z to the array's z,y,x order.
    centres={w:np.array([refs[w]['centres'][str(c)] for c in [*range(1,83),86,87]])[:,::-1] for w in weeks}
    maps={w:template(w) for w in weeks}
    records={h:{} for h in [1,2,4]}
    for h,windows in records.items():
        for w in range(26,39-h):
            rot=fit(centres[w],centres[w+h])
            angle=np.degrees(np.arccos(np.clip((rot.trace()-1)/2,-1,1)))
            windows[w]=dict(angle=angle,rotation=rot.tolist(),distances={})
    for c in [1,2,3,5,6,7,8,9]:
        shapes={w:describe(maps[w],c) for w in weeks}
        for h,windows in records.items():
            for w,row in windows.items():
                a,n,x=shapes[w]
                b,m,y=shapes[w+h]
                moved=((x-a)@row['rotation'])*np.cbrt(m/n)+b
                d=cKDTree(moved).query(y)[0].mean()+cKDTree(y).query(moved)[0].mean()
                row['distances'][c]=manifest[str(w)]['step']*d/2
        print(c,flush=True)
    return dict(pins=[refs[w]['pin'] for w in weeks],companions=[refs[w]['companion'] for w in weeks],records=records)

if __name__=='__main__':
    data=build()
    (root/'src/brain_rotation_data.js').write_text('const rotationAtlas='+json.dumps(data,separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
