"""Build only aggregate metadata for local reconstruction from pinned paired files."""
from stage_inputs import PINS,read
from stage_additional import eligible
import numpy as np
from PIL import Image,ImageSequence
from pathlib import Path
from hashlib import sha256
import re,json,subprocess,io
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parent.parent
def inspect(case,reader=read,pins=PINS):
    raw=reader(case,'am')
    head,payload=raw.split(b'# Data section follows\n@1\n',1)
    header=head.decode('latin1')
    dims=list(map(int,re.search(r'define Lattice (.*)',header)[1].split()))
    box=list(map(float,re.search(r'BoundingBox ([0-9eE.+ -]+)',header)[1].split()))
    entries=re.findall(r'^        ([^{}\n]+) \{\n([^{}]*)\}',header.split('    Materials {\n')[1].split('\n    }')[0],re.M)
    size=int(re.search(r'HxByteRLE,\s*(\d+)',header)[1])
    prob=re.search(r'byte Probability \} @2\(HxByteRLE,\s*(\d+)\)',header)
    if len(payload)!=size+1+(int(prob[1])+4 if prob else 0) or payload[size:size+1]!=b'\n' or payload[-1:]!=b'\n':raise ValueError('Framing')
    if prob and (payload[size+1:size+4]!=b'@2\n' or payload[-2]!=0):raise ValueError('Probability framing')
    print(case,len(raw),dims,len(entries),flush=True)
    digest=subprocess.check_output(['node','src/stage_digest.js',json.dumps(dims)],input=payload[:size],cwd=ROOT).decode().strip()
    other=sha256()
    counts=np.zeros(256,dtype=np.int64)
    with Image.open(io.BytesIO(reader(case,'tif'))) as im:
        palette=im.getpalette()
        names=eligible(entries,palette)
        for z,page in enumerate(ImageSequence.Iterator(im)):
            if page.size!=tuple(dims[:2]) or page.getpalette()!=palette:raise ValueError('Stack mismatch')
            plane=np.asarray(page)
            if plane.dtype!=np.uint8:raise ValueError('Invalid type')
            other.update(plane.tobytes())
            counts+=np.bincount(plane.ravel(),minlength=256)
    if z+1!=dims[2] or digest!=other.hexdigest() or counts[len(entries):].any():raise ValueError('Grid disagreement')
    labels={i:n for n,i in names.items() if i and counts[i]}
    print(case,'matched',z+1,'planes',len(labels),'candidates',flush=True)
    return dict(case=case,bytes=len(raw),dims=dims,box=box,size=size,offset=len(raw)-len(payload),counts=counts[:len(entries)].tolist(),names=labels,pins=pins[case],decoded=digest)
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:rows=list(pool.map(inspect,PINS))
    text='const intermediateGrids='+json.dumps(rows,separators=(',',':'))+';\n'
    path=ROOT/'src/intermediate_grids.js'
    if path.exists():
        if path.read_text()!=text:raise ValueError('Changed metadata')
    else:
        with path.open('x',newline='\n') as f:f.write(text)
