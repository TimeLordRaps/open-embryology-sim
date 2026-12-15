"""Reference component counts on three pinned grids. All coordinates are zero-based."""
import subprocess
import numpy as np
from scipy.ndimage import label
from atlas_boundary import fetch, ROOT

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

def reference(case, dims, point):
    script = "process.stdout.write(require('./amira_volume').decodeAmira(require('fs').readFileSync(0)).values)"
    data = subprocess.check_output(['node','-e',script],cwd=ROOT,input=fetch(case,'am'))
    grid = np.frombuffer(data,dtype=np.uint8).reshape(dims[::-1])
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
    script = """
    const output=Buffer.alloc(972*1636*956/8);
    require('./slice_decode').stage18(require('fs').readFileSync(0),(plane,z)=>{
      for(let i=0;i<plane.length;i++)if(plane[i]===1){
        const k=z*plane.length+i;
        output[k>>>3]|=1<<(k%8);
      }
    });
    process.stdout.write(output);
    """
    packed = subprocess.check_output(['node','-e',script],cwd=ROOT,input=read('am'))
    bits = np.frombuffer(packed,dtype=np.uint8).reshape(956,-1)
    previous = None
    sizes, edges, crop = [], [], []
    offset = 0
    for z in range(0,956,16):
        slab,n = label(np.unpackbits(bits[z:z+16],bitorder='little').reshape(-1,1636,972))
        sizes.extend(np.bincount(slab.ravel(),minlength=n+1)[1:])
        if previous is not None:
            touching = (previous>0)&(slab[0]>0)
            edges.append(np.unique(previous[touching].astype(np.int64)*2**32+slab[0][touching]+offset))
        previous = np.where(slab[-1]>0,slab[-1]+offset,0)
        for j in range(len(slab)):
            if abs(z+j-404)<=15:
                area=slab[j,356:387,827:858]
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
        for z in range(0,956,16):
            slab,n=label(np.unpackbits(bits[z:z+16],bitorder='little').reshape(-1,1636,972))
            lookup=np.r_[False,ids[offset:offset+n]==selected]
            for j,plane in enumerate(slab):
                yield z+j,lookup[plane]
            offset+=n
    return [pieces,len(np.unique(local[inside])),int(inside.sum()),int(np.array(sizes)[ids==selected].sum()),count]+block_reference(planes)

if __name__=='__main__':
    for case,dims,point,expected in [
        ('CS13-836',(347,540,247),(141,238,244),[10,2,10027,6038677,10331,55122,5,9,4]),
        ('CS23-9226',(626,703,208),(336,688,200),[1,1,2443,16724825,7879,64720,9,11,4]),
    ]:
        result=reference(case,dims,point)
        assert result==expected,(case,result)
        print(case,result,flush=True)
    result=middle_reference()
    assert result==[1,1,25413,302340499,35595,73410,16,26,15],result
    print('CS18-6524',result,flush=True)
