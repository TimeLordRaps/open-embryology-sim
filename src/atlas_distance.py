"""Conditional six-face travel budgets. One integer tick is 10^-6 assumed micrometres."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_boundary import CASE, ROOT, GROUPS, load, fetch, Image, ImageSequence, io, np, ndi, json
from hashlib import sha256

UNIT = 10**6
LIMIT = 500

def capacity(grid, label, partners, grow, xyz, limit):
    weights = [round(x*UNIT) for x in xyz[::-1]]
    if len(weights)!=3 or min(weights)<=0 or limit<0:
        raise ValueError('spacing or budget')
    mask = grid == label
    other = ~mask if partners is None else np.isin(grid, partners) & ~mask
    seed, target = (mask, other) if grow else (other, mask)
    blocked = ~(seed | target)
    cap = limit*UNIT
    dist = np.where(seed, 0, cap+1).astype(np.int64)
    for _ in range(cap//min(weights)):
        new = dist.copy()
        for axis, w in enumerate(weights):
            a,b = (np.moveaxis(arr,axis,0) for arr in (dist,new))
            np.minimum(b[1:],a[:-1]+w,out=b[1:])
            np.minimum(b[:-1],a[1:]+w,out=b[:-1])
        new[blocked] = cap+1
        if np.array_equal(new,dist):
            break
        dist = new
    d,n = np.unique(dist[target & (dist<=cap)],return_counts=True)
    return [[int(x),int(y)] for x,y in zip(d,n.cumsum())]

def calculate(grid):
    base = load('src/atlas_boundary.js')
    pitches = load('src/atlas_spacing.js')['cases'][CASE]['pitches']
    regions = ndi.find_objects(grid)
    results = {}
    for cell, codes in GROUPS.items():
        label = codes[cell]
        grow = cell=='AY36'
        pad = max(13,1+LIMIT*UNIT//min(round(x*UNIT) for p in pitches.values() for x in p))
        crop = grid[tuple(slice(max(0,s.start-pad),s.stop+pad) for s in regions[label-1])]
        g = base['groups'][cell]
        count = int((crop==label).sum())
        if count!=g['parts'][cell]['count']:
            raise ValueError('label count drift')
        curves = {}
        for j, partners in enumerate((None,sorted(set(codes.values())-{label}))):
            unit = dict(capacity(crop,label,partners,grow,[1]*3,12))
            change = 0
            for level,row in enumerate(g['layers']):
                change = unit.get(level*UNIT,change)
                if abs(count-row[2*j+int(grow)])!=change:
                    raise ValueError('layer disagreement')
            for key,p in pitches.items():
                curves.setdefault(key,[]).append(capacity(crop,label,partners,grow,p,LIMIT))
        results[cell] = dict(grow=grow,curves=curves,count=count)
    return dict(source={f:sha256(resolve(f).read_bytes()).hexdigest() for f in ('src/atlas_boundary.js','src/atlas_spacing.js')},
                tif=base['tif'],pitches=pitches,unit=UNIT,limit=LIMIT,groups=results)

if __name__=='__main__':
    raw = fetch(CASE,'tif')
    if sha256(raw).hexdigest()!=load('src/atlas_boundary.js')['tif']:
        raise ValueError('source mismatch')
    with Image.open(io.BytesIO(raw)) as im:
        grid = np.stack([np.array(page) for page in ImageSequence.Iterator(im)])
    result = calculate(grid)
    (ROOT/'src/atlas_distance.js').write_text('const atlasDistance='+json.dumps(result,separators=(',',':'))+';\n')
