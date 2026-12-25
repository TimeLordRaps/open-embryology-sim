"""In-memory cross-format check of stage 15 specimen 3512."""
import hashlib,io,re,subprocess
from pathlib import Path
from PIL import Image,ImageSequence
import numpy as np
import amira_header
ROOT=Path(__file__).resolve().parent.parent
from stage_inputs import read as pinned_read
def read(ext):
    return pinned_read('CS15-3512',ext)
def audit():
    raw=read('am')
    header,marker,tail=raw.partition(b'\n# Data section follows\n@1\n')
    print('Header',len(header),header[-240:],len(tail),flush=True)
    print(re.findall(rb'BoundingBox [^\n]+',header)[:1],flush=True)
    materials=header.split(b'    Materials {\n')[1].split(b'\n    }')[0]
    print('Materials',materials.count(b'{'),'Ids',materials.count(b' Id '),flush=True)
    if not marker or len(header)>16000000:raise ValueError('Unsupported header')
    n=int(re.search(rb'byte Labels \} @1\(HxByteRLE,(\d+)\)',header)[1])
    w,h,d=amira_header.lattice(raw)  # grid size from the pinned file's own header
    code="""const {slices}=require('./src/slice_decode');
    slices(require('fs').readFileSync(0),"""+f"{w}*{h},{d}"+""",p=>console.log(require('crypto').createHash('sha256').update(p).digest('hex')))"""
    hashes=subprocess.check_output(['node','-e',code],cwd=ROOT,input=tail[:n]).decode().splitlines()
    print('Amira planes',len(hashes),flush=True)
    counts=np.zeros(256,dtype=np.int64)
    with Image.open(io.BytesIO(read('tif'))) as image:
        palette=image.getpalette()
        for i,page in enumerate(ImageSequence.Iterator(image)):
            if page.size!=(w,h) or page.getpalette()!=palette:raise ValueError('Geometry or palette drift')
            plane=np.asarray(page)
            if hashlib.sha256(plane).hexdigest()!=hashes[i]:raise ValueError(f'Slice mismatch {i}')
            counts+=np.bincount(plane.ravel(),minlength=256)
    if i+1!=d or len(hashes)!=d:raise ValueError('Missing slices')
    print('Matched planes',i+1,'samples',counts.sum(),'nonempty codes',np.flatnonzero(counts),flush=True)
    entries=re.findall(rb'^        ([^{}\n]+) \{\n([^{}]*)\}',materials,re.M)
    from stage_additional import eligible
    candidates=eligible([(name.decode('latin1'),body.decode('latin1')) for name,body in entries],palette)
    if set(np.flatnonzero(counts))!=set(range(66))-{43}:raise ValueError('Label occupancy changed')
    if 47 in candidates.values():raise ValueError('Unexpected myocardium resolution')
    for k in (8,11,40,45,48,52,53,57,63):
        name=entries[k][0].decode('latin1')
        if candidates.get(name)!=k:raise ValueError(f'Ambiguous candidate {name}')
        print(k,name,counts[k])
if __name__=='__main__':audit()
