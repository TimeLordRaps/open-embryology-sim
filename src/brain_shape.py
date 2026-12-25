"""Retrospective shape comparisons only. The later mask defines the alignment."""
import math
from decimal import Decimal, localcontext
from brain_band import template,manifest,root,json,np,boundary,cKDTree

# The files written by this script, src/brain_rotation.py, src/brain_sectors.py and
# src/brain_ventricles.py are pinned by SHA-256 (src/derived_registry.js), so every computer must
# write the same bytes. Two rules make that so:
# - Steps whose last digits depend on the processor or on the BLAS and LAPACK builds (a BLAS
#   matrix product or norm, numpy's cube root, a LAPACK singular value decomposition, numpy's
#   arccos) are done with operations whose results do not depend on the processor or the BLAS
#   build: elementwise products and sums in a fixed order (moved), a cube root in decimal
#   arithmetic (cube_root), a sum of squares with math.fsum (shift), the rotation fit in plain
#   Python floats (brain_rotation.fit) and its angle from atan2 (brain_rotation.angle).
# - Every floating-point result is written rounded to PLACES decimal places, an absolute step of
#   1e-11 (fixed). The results are millimetres, degrees, volume ratios and rotation matrix
#   entries; the pages show them to 3 or 4 decimals and check the volume ratio to 1e-10, and the
#   tests recompute them independently to 1e-10 (1e-9 for angles), so the rounding error (at most
#   5e-12) stays at least 20 times below every tolerance. A step in absolute terms, not in
#   significant digits, keeps no noise digits for values near zero; -0.0 is written as 0.0.
PLACES=11

def fixed(value):
    """VALUE rounded to PLACES decimal places (Python's correctly rounded round()); -0.0 becomes 0.0."""
    return round(float(value),PLACES)+0.0

def cube_root(m,n):
    """The cube root of the count ratio m/n, from 40-digit decimal arithmetic (not numpy's cbrt)."""
    with localcontext() as context:
        context.prec=40
        return float((Decimal(int(m))/Decimal(int(n)))**(Decimal(1)/Decimal(3)))

def moved(points,rotation,factor,centre):
    """points @ rotation * factor + centre, with elementwise products and sums in a fixed order."""
    r=np.asarray(rotation,dtype=float)
    return (points[:,:1]*r[0]+points[:,1:2]*r[1]+points[:,2:3]*r[2])*factor+centre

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
    factor=cube_root(m,n)
    target=cKDTree(y)
    def distance(points):
        forward=target.query(points)[0]
        back=cKDTree(points).query(y)[0]
        return step*(forward.mean()+back.mean())/2
    shift=step*math.sqrt(math.fsum(float(d)*float(d) for d in a-b))
    return dict(shift=fixed(shift),factor=fixed(factor),
                centred=fixed(distance(x-a+b)),matched=fixed(distance((x-a)*factor+b)))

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
