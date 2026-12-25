"""Build weekly atlas statistics from the fixed upstream revision without saving maps."""
from brain_overlap import BASE, ROOT, GROUPS
import gzip, hashlib, json, sys
from urllib.request import urlopen
import nibabel as nib
import numpy as np

# The template grid (size and step) of the CHN atlas is not written here (licence not cleared,
# docs/grounding_sources.md section 15): it is read from each file's own NIfTI-1 header, and every
# pinned map must share the grid of the first one read.
GRID={}

def read(week,kind):
    with urlopen(BASE+f"Atlas_{week}w_{kind}_labels.nii.gz",timeout=20) as response:
        raw=response.read(4000000)
    payload=gzip.decompress(raw)
    im=nib.Nifti1Image.from_bytes(payload)
    shape=tuple(int(n) for n in im.header.get_data_shape())
    if kind=="tissue":
        assert len(raw)<=130000 and len(shape)==3 and len(payload)==352+int(np.prod(shape)) and im.header.get_data_dtype()==np.uint8
        assert im.header["sform_code"] and im.header.endianness=="<" and im.affine[2,2]>0
        assert np.array_equal(np.frombuffer(payload,np.uint8,offset=352),np.asarray(im.dataobj).ravel(order="F"))
    grid=nib.as_closest_canonical(im)
    assert len(grid.shape)==3 and grid.header.get_xyzt_units()[0]=="mm"
    assert GRID.setdefault("shape",grid.shape)==grid.shape, "the pinned maps do not share one grid"
    step=float(grid.affine[0,0])
    assert step>0 and abs(GRID.setdefault("step",step)-step)<=.00001, "the pinned maps do not share one step"
    # Isotropic, axis-aligned, with the origin at the middle of the grid.
    expected=np.diag([step,step,step,1])
    expected[:3,3]=-step*(np.array(grid.shape)-1)/2
    np.testing.assert_allclose(grid.affine,expected,rtol=0,atol=.00001)
    return np.asarray(grid.dataobj),hashlib.sha256(raw).hexdigest(),step

def derive(week):
    x,pin,step=read(week,"tissue")
    assert np.array_equal(np.unique(x),np.arange(10))
    record=dict(pin=pin,step=step,counts=np.bincount(x.ravel()).tolist())
    if week in (30,34,38):
        return record
    y,digest,_=read(week,"all")
    if not np.isin(y,np.arange(88)).all():
        raise ValueError((week,np.unique(y)))
    y=y.astype(np.int32)
    matrix=np.bincount((x.astype(np.int32)*88+y).ravel(),minlength=880).reshape(10,88)
    rows=[]
    for code,group in enumerate(GROUPS,1):
        top=matrix[code].argmax()
        rows.append([int(v) for v in (matrix[code,group].sum(),matrix[code].sum(),matrix[:,group].sum(),top,matrix[code,top])])
    coords=np.nonzero(y)
    codes=y[coords]
    count=np.bincount(codes,minlength=88)
    sums=np.array([np.bincount(codes,weights=v,minlength=88) for v in coords])
    centres={i:(sums[:,i]/count[i]).tolist() for i in range(1,88) if count[i]}
    record.update(rows=rows,companion=digest,centres=centres)
    return record

if __name__=="__main__":
    result={}
    for week in range(23,39):
        result[week]=derive(week)
        print(week,len(result[week].get("centres",{})),flush=True)
    text="const brainWeeks="+json.dumps(result,separators=(",",":"))+";\n"
    path=ROOT/"src/brain_weeks.js"
    if sys.argv[1:]==["--initialize"]:
        with path.open("x",encoding="utf8") as f:
            f.write(text)
    if path.read_text(encoding="utf8")!=text:
        raise ValueError("Weekly atlas mismatch")
