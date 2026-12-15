"""Derive companion region centres in canonical grid coordinates, in memory."""
import json
import re
import sys
import numpy as np
from brain_overlap import ROOT, VIEW, COMPANION, image

def derive():
    result={}
    reference=None
    for week,digest in COMPANION.items():
        pin=re.search(str(week)+r':"([a-f0-9]{64})"',VIEW)[1]
        tissue=image(week,"tissue",pin)
        regions=image(week,"all",digest)
        if reference is None:
            reference=tissue.affine
        for grid in (tissue,regions):
            if grid.shape!=(135,189,155) or grid.header.get_xyzt_units()[0]!="mm":
                raise ValueError("Invalid grid")
            np.testing.assert_allclose(grid.affine,reference,atol=1e-5,rtol=0)
        data=np.asarray(regions.dataobj)
        if not np.isin(data,np.arange(88)).all():
            raise ValueError("Unexpected region")
        coords=np.nonzero(data)
        codes=data[coords].astype(int)
        count=np.bincount(codes,minlength=88)
        sums=np.array([np.bincount(codes,weights=v,minlength=88) for v in coords])
        centres={i:(sums[:,i]/count[i]).tolist() for i in range(1,88) if count[i]}
        print(week,len(centres),"present, missing",sorted(set(range(1,88))-centres.keys()))
        result[week]=dict(pin=pin,companion=digest,centres=centres)
    return result

if __name__=="__main__":
    path=ROOT/"src/brain_centres.js"
    output="const brainCentres="+json.dumps(derive(),separators=(",",":"))+";\n"
    if sys.argv[1:]==["--initialize"]:
        with path.open("x",encoding="utf8") as f:
            f.write(output)
    if path.read_text(encoding="utf8")!=output:
        raise ValueError("Centre mismatch")
