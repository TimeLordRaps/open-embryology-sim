"""Retrospective shape comparisons only. The later mask defines the alignment."""
from brain_band import template,manifest,root,json,np,boundary,cKDTree

def describe(grid,code):
    cells=np.argwhere(grid==code)
    if not len(cells):
        raise ValueError("Empty tissue")
    return cells.mean(axis=0),len(cells),boundary(grid,code)

def compare(earlier,later,step):
    a,n,x=earlier
    b,m,y=later
    if min(n,m)<=0 or not np.isfinite(step) or step<=0:
        raise ValueError("Invalid geometry")
    factor=np.cbrt(m/n)
    target=cKDTree(y)
    def distance(points):
        forward=target.query(points)[0]
        back=cKDTree(points).query(y)[0]
        return step*(forward.mean()+back.mean())/2
    return dict(shift=step*np.linalg.norm(a-b),factor=factor,
                centred=distance(x-a+b),matched=distance((x-a)*factor+b))

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    weeks=range(26,39)
    maps={w:template(w) for w in weeks}
    records={h:{w:{} for w in range(26,39-h)} for h in (1,2,4)}
    for code in (1,2,3,5,6,7,8,9):
        shapes={w:describe(grid,code) for w,grid in maps.items()}
        for h,windows in records.items():
            for w,row in windows.items():
                step=manifest[str(w)]["step"]
                assert step==manifest[str(w+h)]["step"]
                row[code]=compare(shapes[w],shapes[w+h],step)
        print(code,flush=True)
    return dict(pins=[manifest[str(w)]["pin"] for w in weeks],records=records)

if __name__=="__main__":
    data=build()
    (root/"src/brain_shape_data.js").write_text("const shapeAtlas="+json.dumps(data,separators=(",",":"),allow_nan=False)+";\n",encoding="utf8")
