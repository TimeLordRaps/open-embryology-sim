"""Compare two local downloads for specimen 836 or 9226 without retaining decoded data."""
from pathlib import Path
import hashlib
import re


def palette_audit(raw, palette, occupied):
    """Compare displayed eight-bit channels, allowing one level of rounding."""
    text=raw.split(b"# Data section follows",1)[0].decode("latin1")
    block=text.split("    Materials {\n")[1].split("\n    }")[0]
    entries=re.findall(r"^        ([^{}\n]+) \{\n([^{}]*)\}",block,re.M)
    if len(entries)!=len(occupied) or list(occupied)!=list(range(len(entries))):
        raise ValueError("Incomplete material table")
    hits={}
    declared=0
    for k,(_,body) in enumerate(entries):
        color=re.search(r"^ +Color ([0-9.eE+ -]+),?$",body,re.M)
        if not color:
            if k==0:
                continue
            raise ValueError("Missing color")
        rgb=np.array(color[1].split(),dtype=float)*255
        if rgb.shape!=(3,) or not np.isfinite(rgb).all():
            raise ValueError("Invalid color")
        ids=np.flatnonzero((abs(palette[occupied]-rgb)<=1).all(axis=1)).tolist()
        if k not in ids:
            raise ValueError("Palette disagrees with material order")
        key=int(re.search(r"^ +Id (\d+)",body,re.M)[1])
        declared+=key in ids
        hits[k]=ids
    unique=[k for k,ids in hits.items() if ids==[k] and sum(k in other for other in hits.values())==1]
    return len(hits),declared,unique

import subprocess
import sys
import numpy as np
import amira_header
from PIL import Image, ImageSequence

if __name__ == "__main__":
    am,tif=map(Path,sys.argv[1:])
    # label file SHA-256 -> image stack SHA-256; the grid size comes from the pinned label file's header
    known={
        "d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7":
          "f72d07b20ce13baeaf5e3f4f728eed2b36350c5ea3df313de1ecc58efd46176b",
        "900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e":
          "c38835c0c2552669ca5f951bdc50723bbb611617cef3fbc4aba92c8270a1dd5c"}
    raw=am.read_bytes()
    expected=known[hashlib.sha256(raw).hexdigest()]
    dims=amira_header.lattice(raw)
    reference=tif.read_bytes()
    if hashlib.sha256(reference).hexdigest()!=expected:
        raise ValueError("Observed file fingerprint differs")
    import io
    js="""const a=require('./amira_volume').decodeAmira(require('fs').readFileSync(0));
    if(a.names.size||!a.mapping.conflict||a.declared.get(1)!=='Exterior'||a.declared.get(2)!=='Skin'||a.dims.join()!==process.argv[1])throw Error();
    process.stdout.write(a.values)"""
    decoded=subprocess.check_output(["node","-e",js,",".join(map(str,dims))],input=raw,cwd=Path(__file__).resolve().parent)
    labels=np.frombuffer(decoded,dtype="u1").reshape(dims[::-1])
    with Image.open(io.BytesIO(reference)) as image:
        if image.n_frames!=dims[2] or image.size!=dims[:2] or image.mode!="P":
            raise ValueError("Unexpected reference layout")
        palette=np.asarray(image.getpalette(),dtype=int).reshape(-1,3)
        for i,page in enumerate(ImageSequence.Iterator(image)):
            np.testing.assert_array_equal(palette,np.asarray(page.getpalette()).reshape(-1,3))
            np.testing.assert_array_equal(labels[i],np.asarray(page))
    print("Equal samples",labels.size)
    ordered,declared,unique=palette_audit(raw,palette,np.flatnonzero(np.bincount(labels.ravel())))
    verify="""const a=require('./amira_volume').decodeAmira(require('fs').readFileSync(0));
    const evidence=require('./palette_evidence').paletteEvidence(process.argv[1],a);
    if(evidence.reference!==process.argv[2]||[...evidence.names.keys()].join()!==process.argv[3])throw Error();
    for(const [id,name] of evidence.names)if(name!==a.ordered.get(id))throw Error();"""
    subprocess.run(["node","-e",verify,hashlib.sha256(raw).hexdigest(),expected,",".join(map(str,unique))],
                   input=raw,cwd=Path(__file__).resolve().parent,check=True)
    print("Ordered matches, identifier matches and unique matches",ordered,declared,len(unique))
