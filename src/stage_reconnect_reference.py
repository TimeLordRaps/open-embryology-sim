"""Reference component counts on three pinned grids. All coordinates are zero-based.

Grid sizes come from each file's own header. The reference point of each grid (the voxel that
tests/stage_view_test.py reaches from the atlas viewer) and the expected counts are values of
atlas files whose licence is not cleared (docs/grounding_sources.md section 15), so they are
identified by SHA-256 pins instead of being written here: the point is the code-1 voxel whose
coordinates match the pins, and the counts must match their pin. The run prints both.
"""
import hashlib, json
import subprocess
import numpy as np
from scipy.ndimage import label
from atlas_boundary import fetch, ROOT
import amira_header
from local_data import pin

# case: (pin of the point's plane index z, pin of [x, y, z], pin of the result list)
PINS={
    'CS13-836':('82c01ce15b431d420eb6a1febfba7d7a2b69e5bcdcb929cb42cd3e9179d43fc4',
                'a815fc3a3489fe46baac0a638ca5720699bbf07a9638174c108f88e88c8c9729',
                '4bcec4347aeafd9c3ca9cb1201ba56e4c600b80ae94dc601404ac194e19b3d79'),
    'CS23-9226':('27badc983df1780b60c2b3fa9d3a19a00e46aac798451f0febdca52920faaddf',
                 '57340991a7b7d24e56584515a91af10c9adfc99defcaf8d3ed59af52a69aef9a',
                 'f3019874f2ebd84b71cd4038b741741ce62cadc28d1dfc9816751c7b667e8152'),
    'CS18-6524':('6b3c238ebcf1f3c07cf0e556faa82c6b8fe96840ff4b6b7e9962a2d855843a0b',
                 '74aca4f7c344c50fb371465ae847cbb2905451ae4bf31837a07149a67c979f55',
                 '44390ee14c925a10afca1cfdd26f50f964f00e5495ab1ec876646d10780fd9a1'),
}

def locate(depth, plane, case):
    """The pinned point: plane z from its pin, then the code-1 cell (x, y) of that plane whose [x, y, z] matches."""
    plane_pin, point_pin, _ = PINS[case]
    found=[z for z in range(depth) if pin(z)==plane_pin]
    if len(found)!=1:raise ValueError(f'{case}: no single plane matches the pinned reference plane')
    z=found[0]
    hits=[(int(x),int(y),z) for y,x in np.argwhere(plane(z)) if pin([int(x),int(y),z])==point_pin]
    if len(hits)!=1:raise ValueError(f'{case}: no code-1 cell of plane {z} matches the pinned reference point')
    return hits[0]

def block_reference(planes):
    """Reduce the dense mask independently along each file axis."""
    lower=np.full(3,10**6)
    upper=np.zeros(3,dtype=int)
    for z,mask in planes():
        rows=np.flatnonzero(mask.any(axis=1))
        if not len(rows):
            continue
        cols=np.flatnonzero(mask.any(axis=0))
        lower=np.minimum(lower,[cols[0],rows[0],z])
        upper=np.maximum(upper,[cols[-1]+1,rows[-1]+1,z+1])
    step=(upper-lower+63)//64
    x,y,z0=lower
    w,h,d=upper
    blocks=np.zeros(tuple(((upper-lower+step-1)//step)[::-1]),dtype=bool)
    for z,mask in planes():
        if z0<=z<d:
            rows=np.logical_or.reduceat(mask[y:h,x:w],np.arange(0,h-y,step[1]),axis=0)
            blocks[(z-z0)//step[2]] |= np.logical_or.reduceat(rows,np.arange(0,w-x,step[0]),axis=1)
    return [int(blocks.sum()),*map(int,step)]

def reference(case):
    raw = fetch(case,'am')
    dims = amira_header.lattice(raw)
    script = "process.stdout.write(require('./amira_volume').decodeAmira(require('fs').readFileSync(0)).values)"
    data = subprocess.check_output(['node','-e',script],cwd=ROOT,input=raw)
    grid = np.frombuffer(data,dtype=np.uint8).reshape(dims[::-1])
    point = locate(dims[2],lambda z:grid[z]==1,case)
    print(case,'reference point',point,flush=True)
    centre = point[::-1]
    assert grid[centre] == 1
    crop = tuple(slice(max(0,v-15),v+16) for v in centre)
    local, pieces = label(grid[crop]==1)
    full, count = label(grid==1)
    selected = full[centre]
    inside = full[crop]==selected
    def planes():
        for z,plane in enumerate(full):
            yield z,plane==selected
    return [pieces,len(np.unique(local[inside])),int(inside.sum()),int((full==selected).sum()),count]+block_reference(planes)

def middle_reference():
    """Label 16-plane slabs and join face contacts with a sparse graph."""
    from atlas_6524 import read
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    raw = read('am')
    w,h,d = amira_header.lattice(raw)
    script = """
    const raw=require('fs').readFileSync(0),{stage18,stage18Frame}=require('./slice_decode');
    const output=Buffer.alloc(Math.ceil(stage18Frame(raw).dims.reduce((a,b)=>a*b)/8));
    stage18(raw,(plane,z)=>{
      for(let i=0;i<plane.length;i++)if(plane[i]===1){
        const k=z*plane.length+i;
        output[k>>>3]|=1<<(k%8);
      }
    });
    process.stdout.write(output);
    """
    packed = subprocess.check_output(['node','-e',script],cwd=ROOT,input=raw)
    del raw
    bits = np.frombuffer(packed,dtype=np.uint8).reshape(d,-1)
    px,py,pz = locate(d,lambda z:np.unpackbits(bits[z],bitorder='little').reshape(h,w)==1,'CS18-6524')
    print('CS18-6524','reference point',(px,py,pz),flush=True)
    previous = None
    sizes, edges, crop = [], [], []
    offset = 0
    for z in range(0,d,16):
        slab,n = label(np.unpackbits(bits[z:z+16],bitorder='little').reshape(-1,h,w))
        sizes.extend(np.bincount(slab.ravel(),minlength=n+1)[1:])
        if previous is not None:
            touching = (previous>0)&(slab[0]>0)
            edges.append(np.unique(previous[touching].astype(np.int64)*2**32+slab[0][touching]+offset))
        previous = np.where(slab[-1]>0,slab[-1]+offset,0)
        for j in range(len(slab)):
            if abs(z+j-pz)<=15:
                area=slab[j,py-15:py+16,px-15:px+16]
                crop.append(np.where(area>0,area+offset,0))
        offset+=n
    links=np.concatenate(edges)
    graph=coo_matrix((np.ones(len(links)),(links//2**32-1,links%2**32-1)),shape=(offset,offset))
    count,ids=connected_components(graph,directed=False)
    grid=np.stack(crop)
    assert grid[15,15,15]>0
    selected=ids[grid[15,15,15]-1]
    inside=(grid>0)&(ids[grid-1]==selected)
    local,pieces=label(grid>0)
    def planes():
        offset=0
        for z in range(0,d,16):
            slab,n=label(np.unpackbits(bits[z:z+16],bitorder='little').reshape(-1,h,w))
            lookup=np.r_[False,ids[offset:offset+n]==selected]
            for j,plane in enumerate(slab):
                yield z+j,lookup[plane]
            offset+=n
    return [pieces,len(np.unique(local[inside])),int(inside.sum()),int(np.array(sizes)[ids==selected].sum()),count]+block_reference(planes)

def pinned(result):
    """SHA-256 of the result list: the counts are computed from the atlas files and are not written here
    (licence not cleared, docs/grounding_sources.md section 15); the run prints them."""
    return hashlib.sha256(json.dumps([int(x) for x in result],separators=(',',':')).encode()).hexdigest()

if __name__=='__main__':
    for case in ('CS13-836','CS23-9226'):
        result=reference(case)
        print(case,result,flush=True)
        assert pinned(result)==PINS[case][2],(case,result)
    result=middle_reference()
    print('CS18-6524',result,flush=True)
    assert pinned(result)==PINS['CS18-6524'][2],result
