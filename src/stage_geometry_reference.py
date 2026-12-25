"""Check viewer piece graphs against separately decoded atlas image stacks."""
import hashlib,io,json,subprocess,sys
import numpy as np
from PIL import Image,ImageSequence
from scipy import ndimage
from atlas_boundary import ROOT,fetch,load
from atlas_6524 import read

def check(stack,grid,side,graph):
    w,h,d=grid['dims']
    nodes=graph['nodes']
    by_first={n['first']:i+1 for i,n in enumerate(nodes)}
    if len(by_first)!=len(nodes):
        raise ValueError('Duplicate piece origin')
    lookup=np.zeros(256,np.uint8)
    for k in grid['entries']:
        lookup[int(k)]=int(k)
    digest=hashlib.sha256()
    contacts={}
    def count(a,b,k):
        mask=(a!=b)&(a!=0)&(b!=0)
        u,v=a[mask],b[mask]
        pairs=(np.minimum(u,v).astype(np.int64)<<16)+np.maximum(u,v)
        keys,counts=np.unique(pairs,return_counts=True)
        for key,n in zip(keys,counts):
            pair=(int(key>>16)-1,int(key&65535)-1)
            contacts.setdefault(pair,[0,0,0])[k]+=int(n)
    def cuts(size):
        bounds=np.searchsorted(np.arange(size)*side,np.arange(side+1)*size)
        return list(zip(bounds[:-1],bounds[1:]))
    prev=None
    with Image.open(io.BytesIO(stack)) as image:
        pages=iter(ImageSequence.Iterator(image))
        for bz,(z0,z1) in enumerate(cuts(d)):
            slab=np.empty((z1-z0,h,w),np.uint8)
            for layer in slab:
                page=np.asarray(next(pages))
                if page.shape!=(h,w) or page.dtype!=np.uint8:
                    raise ValueError('Invalid stack')
                layer[:]=lookup[page]
            ids=np.zeros(slab.shape,dtype='<u2')
            for by,(y0,y1) in enumerate(cuts(h)):
                for bx,(x0,x1) in enumerate(cuts(w)):
                    block=slab[:,y0:y1,x0:x1]
                    dest=ids[:,y0:y1,x0:x1]
                    for code,box in enumerate(ndimage.find_objects(block),1):
                        if box is None:
                            continue
                        labels,_=ndimage.label(block[box]==code)
                        for number,region in enumerate(ndimage.find_objects(labels),1):
                            mask=labels[region]==number
                            z,y,x=np.nonzero(mask)
                            z+=z0+box[0].start+region[0].start
                            y+=y0+box[1].start+region[1].start
                            x+=x0+box[2].start+region[2].start
                            first=int((z[0]*h+y[0])*w+x[0])
                            idx=by_first.pop(first)
                            node=nodes[idx-1]
                            if (node['code']!=code or node['block']!=[bx,by,bz] or node['count']!=len(x)
                                or node['sum']!=[float(t.sum()+len(t)/2) for t in (x,y,z)]):
                                raise ValueError('Piece geometry mismatch')
                            dest[box][region][mask]=idx
            digest.update(ids)
            for plane in ids:
                count(plane[:,:-1],plane[:,1:],0)
                count(plane[:-1],plane[1:],1)
                if prev is not None:
                    count(prev,plane,2)
                prev=plane
            prev=prev.copy()
            del slab,ids,block,dest
        if next(pages,None) is not None:
            raise ValueError('Extra pages')
    if by_first or digest.hexdigest()!=graph['digest']:
        raise ValueError('Membership mismatch')
    for i,j,faces in graph['links']:
        if contacts.pop((i,j),None)!=faces:
            raise ValueError('Face mismatch')
    if contacts:
        raise ValueError('Missing links')

def run(grid):
    case=grid['specimen']
    get=read if case=='CS18-6524' else lambda ext:fetch(case,ext)
    graphs=json.loads(subprocess.check_output(['node','stage_geometry_probe.js',json.dumps(grid)],input=get('am'),cwd=ROOT))
    print('Indexed',case,flush=True)
    stack=get('tif')
    for side,graph in graphs.items():
        check(stack,grid,int(side),graph)
        print('PASS',case,side,len(graph['nodes']),len(graph['links']),flush=True)

if __name__=='__main__':
    for catalog in ['guided_catalog.js','guided_middle.js']:
        for grid in load(catalog)['catalog'].values():
            run(grid)
