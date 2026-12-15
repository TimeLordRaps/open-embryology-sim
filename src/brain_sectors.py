"""Target boundary distances by tissue-relative grid octant. Retrospective only."""
from brain_shape import describe, template, manifest, root, json, np, cKDTree

def sectors(points, centre, distances):
    index = (points >= centre) @ np.array([4, 2, 1])
    return [[int(part.size), float(part.mean()) if part.size else None]
            for k in range(8) for part in [distances[index == k]]]

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    rotation = json.loads((root/'src/brain_rotation_data.js').read_text().split('=',1)[1].strip()[:-1])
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
                moved = ((x-a) @ row['rotation']) * np.cbrt(m/n) + b
                distances = step * cKDTree(moved).query(y)[0]
                row.setdefault('sectors',{})[code] = sectors(y,b,distances)
        print(code,flush=True)
    return rotation

if __name__ == '__main__':
    (root/'src/brain_sectors_data.js').write_text('const sectorAtlas='+json.dumps(build(),separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
