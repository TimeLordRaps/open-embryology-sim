"""Audit competing palette indices. No source geometry, names or colours are saved."""
from atlas_stream import PAIRS, fetch
from atlas_6524 import read, PINS
from atlas_836_check import palette_audit
from scipy.optimize import linear_sum_assignment
from PIL import Image
import io, json, re, sys
from local_data import derived_json
import numpy as np

def audit(case):
    middle=case=='CS18-6524'
    am,tif=[read(k) if middle else fetch(case,k) for k in ('am','tif')]
    with Image.open(io.BytesIO(tif)) as image:
        palette=np.array(image.getpalette()).reshape(-1,3)
    block=am[:262144].split(b'# Data section follows')[0].decode('latin1').split('    Materials {\n')[1].split('\n    }')[0]
    entries=re.findall(r'^        ([^{}\n]+) \{\n([^{}]*)\}',block,re.M)
    n=len(entries)
    # The material count is checked against data/derived/atlas_identity.js (built earlier by
    # build_local_data.py; licence not cleared, so the counts are not written here).
    assert n==derived_json('atlas_identity.js')[case]['materials'],(case,n)
    _,_,unique=palette_audit(am,palette,np.arange(n))
    match=np.eye(n,dtype=bool)
    for i,(_,body) in enumerate(entries):
        colour=re.search(r'^ +Color ([0-9.eE+ -]+),?$',body,re.M)
        if i and not colour: raise ValueError('Missing colour')
        if colour:
            rgb=np.array(colour[1].split(),dtype=float)*255
            match[i]=(abs(palette[:n]-rgb)<=1).all(axis=1)
    assert match.diagonal().all()
    records={}
    for k in range(1,n):
        if k in unique:continue
        incoming=np.flatnonzero(match[:,k]).tolist()
        outgoing=np.flatnonzero(match[k]).tolist()
        possible=[]
        for j in incoming:
            rest=np.delete(np.delete(match,j,axis=0),k,axis=1)
            a,b=linear_sum_assignment(~rest)
            if rest[a,b].all():possible.append(j)
        assert k in possible
        records[k]=[incoming,outgoing,possible]
    print(case,'code one',records.get(1),'unique',len(unique),'ambiguous',len(records),
          'conditional singletons',sum(len(row[2])==1 for row in records.values()),flush=True)
    digest,ref=(PINS['am'],PINS['tif']) if middle else PAIRS[case]
    return digest,dict(reference=ref,size=n,rows=records)

if __name__=='__main__':
    from pathlib import Path
    data=dict(audit(k) for k in ('CS13-836','CS18-6524','CS23-9226'))
    output='"use strict";\n// Derived index sets only. Reproduce with stage_palette_audit.py.\nconst stagePaletteAudit='+json.dumps(data,separators=(',',':'))+';\nif(typeof module!=="undefined")module.exports=stagePaletteAudit;\n'
    path=Path(__file__).with_suffix('.js')
    if sys.argv[1:]==['--write']:
        with path.open('x',encoding='ascii') as f:f.write(output)
    else:
        assert path.read_text(encoding='ascii')==output
        print('PASS exact palette audit replay')
