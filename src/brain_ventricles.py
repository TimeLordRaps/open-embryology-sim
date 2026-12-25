"""Ventricular sensitivity to later-mask sampling and one-layer label changes."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from itertools import product
from scipy.ndimage import label, binary_dilation, binary_erosion, distance_transform_edt, shift
from brain_shape import describe, template, manifest, root, json, np, cKDTree, fixed, cube_root, moved

def variants(mask):
    points=np.argwhere(mask)
    if not len(points):
        raise ValueError("Empty ventricular mask")
    low=points.min(0)-3
    high=points.max(0)+4
    if (low<0).any() or (high>mask.shape).any():
        raise ValueError("Insufficient grid margin")
    local=mask[tuple(map(slice,low,high))]
    yield local
    yield binary_erosion(local)
    yield binary_dilation(local)
    field=distance_transform_edt(local)-distance_transform_edt(~local)
    for offset in list(product([0,.5],repeat=3))[1:]:
        sampled=shift(field,offset,order=1,cval=-1)
        # Avoid arbitrary sign flips from interpolation roundoff at ties.
        yield sampled>1e-12
        yield sampled>=-1e-12

def measure(source,target,rotation,step):
    a,n,x=source
    b,m,y=describe(target,1)
    # Recentring cancels both crop origin and subcell grid origin.
    points=moved(x-a,rotation,cube_root(m,n),b)
    return fixed(step*cKDTree(points).query(y)[0].mean())

def dominant(mask):
    groups,count=label(mask)
    sizes=np.bincount(groups.ravel())[1:]
    if not count or np.count_nonzero(sizes==sizes.max())!=1:
        raise ValueError("No unique largest face-connected region")
    return groups==1+sizes.argmax(),dict(parts=count,total=int(sizes.sum()),kept=int(sizes.max()))

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    atlas=derived_json('brain_rotation_data.js')
    assert atlas['pins']==[manifest[str(w)]['pin'] for w in range(26,39)]
    records={}
    earlier=template(26)
    for w in range(26,38):
        later=template(w+1)
        step=manifest[str(w)]['step']
        assert step==manifest[str(w+1)]['step'] and step>0
        rotation=atlas['records']['1'][str(w)]['rotation']
        source=describe(earlier,5)
        primary,origin=dominant(earlier==5)
        reduced=describe(primary,1)
        gaps,regions=[],[]
        for v in variants(later==5):
            gaps.append(measure(source,v,rotation,step))
            main,stats=dominant(v)
            stats['gap']=measure(reduced,main,rotation,step)
            regions.append(stats)
        records[w]=dict(rotation=rotation,gaps=gaps,step=step,origin=origin,regions=regions)
        print(w,*(round(x,4) for x in [*gaps[:3],min(gaps[3:]),max(gaps[3:])]))
        earlier=later
    return dict(pins=atlas['pins'],companions=atlas['companions'],records=records)

if __name__=='__main__':
    (root/'src/brain_ventricles_data.js').write_text('const ventricleAtlas='+json.dumps(build(),allow_nan=False,separators=(',',':'))+';\n',encoding='utf8')
