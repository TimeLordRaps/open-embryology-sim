"""Reproduce candidate tissue overlaps from pinned public files in memory."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen

import nibabel as nib
import numpy as np

ROOT = Path(__file__).parent.parent
VIEW = (ROOT / "src/brain_atlas.js").read_text(encoding="utf8")
BASE = re.search(r'const base="([^"]+)"', VIEW)[1]
TABLE = "https://raw.githubusercontent.com/MIRTK/DrawEM/d2ff4e307638727d66aff3ece25496677bbd8df1/label_names/ALBERT/"
COMPANION = {
    30:"048d0563c11d0c993324c78c88826cee749336af75b0c72571103b8a295dd2ae",
    34:"63e97c8b32e5e85ba544a0e885fa9cdf675a23070d262a1d28b01382ff5310c0",
    38:"7d0ee3ff17a1e9b1dfdac1dcaf6bc9435c920fb9e84a95b3fcb51886c2e054af",
}
# Explicit comparison sets. No assignment of ambiguous callosum or background to white matter.
GROUPS = [[83],[*range(5,17),*range(20,40)],list(range(51,83)),[84,85],
          [49,50],[17,18],[*range(40,48),86,87],[19],[1,2,3,4]]


def fetch(url, digest):
    with urlopen(url,timeout=25) as stream:
        data=stream.read(4000000)
    if hashlib.sha256(data).hexdigest()!=digest:
        raise ValueError(url)
    return data


def image(week,kind,digest):
    raw=fetch(BASE+f"Atlas_{week}w_{kind}_labels.nii.gz",digest)
    return nib.as_closest_canonical(nib.Nifti1Image.from_bytes(gzip.decompress(raw)))


def audit():
    fetch(TABLE+"all_labels.csv","b948a509c143fbf0bc2fcc389afafa5143d198f7276b908d7d7a5f476cffaf68")
    fetch(TABLE+"tissue_labels.csv","06fb4a1144c5ecd7dfd275dea700acf519e311794fd91d1558080fd680561686")
    report={}
    for week,digest in COMPANION.items():
        pin=re.search(str(week)+r':"([a-f0-9]{64})"',VIEW)[1]
        a=image(week,"tissue",pin)
        b=image(week,"all",digest)
        if a.shape!=b.shape or not np.allclose(a.affine,b.affine,rtol=0,atol=1e-5):
            raise ValueError("Grid mismatch")
        x,y=np.asarray(a.dataobj),np.asarray(b.dataobj)
        if not np.array_equal(np.unique(x),np.arange(10)) or not np.isin(y,np.arange(88)).all():
            raise ValueError("Unexpected codes")
        rows=[]
        for code,group in enumerate(GROUPS,1):
            tissue=x==code
            regions=np.isin(y,group)
            overlap=int((tissue & regions).sum())
            counts=np.bincount(y[tissue].astype(int))
            top=int(counts.argmax())
            rows.append([overlap,int(tissue.sum()),int(regions.sum()),top,int(counts[top])])
        report[week]=dict(pin=pin,rows=rows)
    return report


if __name__=="__main__":
    report=audit()
    path=ROOT/"src/brain_overlap.js"
    output="const brainOverlap="+json.dumps(report,separators=(",",":"))+";\n"
    if sys.argv[1:]==["--initialize"]:
        with path.open("x",encoding="utf8") as f:
            f.write(output)
    if path.read_text(encoding="utf8")!=output:
        raise ValueError("Stored overlap differs")
    print("Matched 27 tissue comparisons across three canonical grids")

