"""Target boundary distances by tissue-relative grid octant. Retrospective only."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from brain_shape import describe, template, manifest, root, json, np, cKDTree, fixed, cube_root, moved

def sectors(points, centre, distances):
    index = (points >= centre) @ np.array([4, 2, 1])
    return [[int(part.size), fixed(part.mean()) if part.size else None]
            for k in range(8) for part in [distances[index == k]]]

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    rotation = derived_json('brain_rotation_data.js')
    assert rotation['pins'] == [manifest[str(w)]['pin'] for w in range(26,39)]
    maps = {w:template(w) for w in range(26,39)}
    for code in (1,2,3,5,6,7,8,9):
        shapes = {w:describe(grid,code) for w,grid in maps.items()}
        for horizon, windows in rotation['records'].items():
            for week, row in windows.items():
                w = int(week)
                t = w + int(horizon)
                step = manifest[week]['step']
                assert step == manifest[str(t)]['step'] and step > 0
                a,n,x = shapes[w]
                b,m,y = shapes[t]
                points = moved(x-a, row['rotation'], cube_root(m,n), b)
                distances = step * cKDTree(points).query(y)[0]
                row.setdefault('sectors',{})[code] = sectors(y,b,distances)
        print(code,flush=True)
    return rotation

if __name__ == '__main__':
    (root/'src/brain_sectors_data.js').write_text('const sectorAtlas='+json.dumps(build(),separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
