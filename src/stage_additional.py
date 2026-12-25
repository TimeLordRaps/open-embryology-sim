from atlas_boundary import ROOT,load,json,subprocess,np,Image,ImageSequence,io
from stage_inputs import PINS,read
from section_registration import anchors
from hashlib import sha256
import re

def eligible(entries,palette):
    names=[k for k,v in entries]
    colors=np.full((len(names),3),np.nan)
    for i,(_,body) in enumerate(entries):
        match=re.search(r'^ +Color ([0-9.eE+ -]+)',body,re.M)
        if match: colors[i]=np.array(list(map(float,match[1].split())))*255
    matches=np.max(abs(colors[:,None]-np.reshape(palette,(-1,3))[:len(names)]),axis=2)<=1
    return {k:i for i,k in enumerate(names) if names.count(k)==1 and matches[i,i]
            and matches[i].sum()==matches[:,i].sum()==1}

def specimen(case,names):
    header,payload=read(case,'am').split(b'# Data section follows\n@1\n',1)
    header=header.decode('latin1')
    dims=list(map(int,re.search(r'define Lattice (.*)',header)[1].split()))
    box=list(map(float,re.search(r'BoundingBox ([0-9eE.+ -]+)',header)[1].split()))
    spans=np.diff(np.array(box).reshape(3,2),axis=1).ravel()
    entries=re.findall(r'^        ([^{}\n]+) \{\n([^{}]*)\}',header.split('    Materials {\n')[1].split('\n    }')[0],re.M)
    print(case,dims,len(entries),len(payload),[s for s in header.splitlines() if 'HxByteRLE' in s],flush=True)
    assert len(payload)==int(re.search(r'HxByteRLE,\s*(\d+)',header)[1])+1 and payload[-1:]==b'\n'
    digest=subprocess.check_output(['node','src/stage_digest.js',json.dumps(dims)],input=payload[:-1],cwd=ROOT).decode().strip()
    h=sha256()
    sums=np.zeros((4,256))
    with Image.open(io.BytesIO(read(case,'tif'))) as im:
        palette=im.getpalette()
        keys={k:i for k,i in eligible(entries,palette).items() if k in names}
        print(case,keys,flush=True)
        lookup=np.zeros(256,bool)
        lookup[list(keys.values())]=True
        for z,page in enumerate(ImageSequence.Iterator(im)):
            assert page.size==tuple(dims[:2]) and page.getpalette()==palette
            grid=np.asarray(page)
            assert grid.dtype==np.uint8 and grid.max()<len(entries)
            h.update(grid.tobytes())
            y,x=np.nonzero(lookup[grid])
            idx=grid[y,x]
            counts=np.bincount(idx,minlength=256)
            sums[0]+=counts
            sums[1]+=np.bincount(idx,x,minlength=256)
            sums[2]+=np.bincount(idx,y,minlength=256)
            sums[3]+=z*counts
    assert z+1==dims[2] and digest==h.hexdigest()
    print(case,'matched',digest,flush=True)
    return {k:(sums[1:,i]/sums[0,i]+.5)/dims for k,i in keys.items() if sums[0,i]},np.array(dims),spans

def check():
    pins=re.findall(r'^([0-9A-F]{64})  (\S+)$',(ROOT/'STAGE_ADDITIONAL.md').read_text(),re.M)
    assert len(pins)==5 and all(sha256((ROOT/path).read_bytes()).hexdigest().upper()==pin for pin,path in pins)
    assert __debug__
    names=set(load('src/section_middle.js')['labels'])
    data=[specimen(case,names) for case in PINS]
    from stage_score import score
    score(data,names)

if __name__=='__main__':check()
