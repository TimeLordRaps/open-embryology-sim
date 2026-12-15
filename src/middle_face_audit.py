"""Exhaustive specimen 6524 face address and component audit. No atlas files saved."""
from collections import defaultdict
import hashlib
import io
import json
import subprocess

import numpy as np
from PIL import Image, ImageSequence
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import label

from atlas_6524 import read, PINS
from atlas_boundary import ROOT, load

PROGRAM = """
const {middleComponents}=require('./middle_components');
const {indexSections,middlePayload}=require('./middle_index');
const {slices}=require('./slice_decode');
const {dims,entries}=JSON.parse(process.argv[1]);
const {result}=indexSections(middlePayload(require('fs').readFileSync(0)),dims,entries,slices);
const {locations,...graph}=middleComponents(result,dims);
process.stdout.write(JSON.stringify(graph)+'\\n');
for(const a of locations)process.stdout.write(Buffer.from(a.buffer));
"""


def reference(planes, dims, candidates, seeds):
    """Label two-dimensional islands, then link them by equal-valued depth contacts."""
    w,h,d=dims
    lookup=np.zeros(256,np.uint8)
    for k in candidates:
        lookup[int(k)]=int(k)
    anchors=defaultdict(list)
    for i,(x,y,z) in enumerate(seeds):
        if not (0<=x<w and 0<=y<h and 0<=z<d):
            raise ValueError('seed outside stack')
        anchors[z].append((i,x,y))
    nodes=np.zeros(len(seeds),np.int64)
    ids=[0]
    sizes=[0]
    links=[]
    faces=[]
    prior=None
    depth=0
    for z,page in enumerate(planes):
        if page.shape!=(h,w) or page.dtype!=np.uint8:
            raise ValueError('plane geometry')
        image=lookup[page]
        regions,n=label(image,connectivity=1,return_num=True)
        counts=np.bincount(regions.ravel(),minlength=n+1)
        sizes.extend(counts[1:])
        first=np.full(n+1,image.size,np.int64)
        occupied=np.flatnonzero(image)
        np.minimum.at(first,regions.ravel()[occupied],occupied)
        ids.extend(image.ravel()[first[1:]])
        regions[image!=0]+=len(sizes)-n-1
        for i,x,y in anchors[z]:
            nodes[i]=regions[y,x]
        for axis in range(3):
            if axis==2 and prior is None:
                continue
            if axis==0:
                left,right=image[:,:-1],image[:,1:]
            elif axis==1:
                left,right=image[:-1],image[1:]
            else:
                left,right=prior,image
                same=(left==right)&(right!=0)
                pairs=previous[same].astype(np.int64)*len(sizes)+regions[same]
                unique=np.unique(pairs)
                links.append(np.divmod(unique,len(sizes)))
            y,x=np.nonzero((left!=0)&(right!=0)&(left!=right))
            if not len(x):
                continue
            if axis==0:x+=1
            if axis==1:y+=1
            high=regions[y,x]
            low=previous[y,x] if axis==2 else regions[y-(axis==1),x-(axis==0)]
            faces.append(np.stack((3*((z*h+y)*w+x)+axis,low,high)))
        previous,prior=regions,image
        depth+=1
    if depth!=d or not nodes.all():
        raise ValueError('missing seed or plane')
    u,v=np.concatenate(links,axis=1) if links else ([],[])
    graph=coo_matrix((np.ones(len(u)),(u,v)),shape=(len(sizes),)*2)
    count,groups=connected_components(graph,directed=False)
    if count!=len(nodes)+1 or np.unique(groups[nodes]).size!=len(nodes):
        raise ValueError('component seed correspondence')
    order=np.full(count,-1)
    order[groups[nodes]]=np.arange(len(nodes))
    totals=np.bincount(groups,weights=sizes)[groups[nodes]]
    addr,lo,hi=np.concatenate(faces,axis=1)
    return np.asarray(ids)[nodes],totals,addr,order[groups[lo]],order[groups[hi]]


def check(graph,packed,ref,dims):
    labels,counts,addr,lo,hi=ref
    np.testing.assert_array_equal(graph['labels'],labels)
    np.testing.assert_array_equal(graph['counts'],counts)
    if packed.size!=addr.size or not np.isfinite(packed).all() or np.any(packed!=np.floor(packed)):
        raise ValueError('face cardinality or address')
    order=np.lexsort((addr,labels[hi],addr//(3*dims[0]*dims[1]),np.maximum(lo,hi),np.minimum(lo,hi)))
    offset=0
    for edge in graph['edges']:
        n=sum(edge['faces'])
        idx=order[offset:offset+n]
        if not n or not np.all((np.minimum(lo[idx],hi[idx])==edge['i'])&(np.maximum(lo[idx],hi[idx])==edge['j'])):
            raise ValueError('incorrect component pair')
        actual=packed[offset:offset+n]
        if actual[0]!=edge['position']*3+edge['axis']:
            raise ValueError('first face mismatch')
        np.testing.assert_array_equal(np.bincount(addr[idx]%3,minlength=3),edge['faces'])
        np.testing.assert_array_equal(actual,addr[idx])
        offset+=n
    if offset!=len(addr):
        raise ValueError('unassigned faces')


if __name__=='__main__':
    digest,g=next(iter(load('guided_middle.js')['catalog'].items()))
    if digest!=PINS['am']:
        raise ValueError('catalog mismatch')
    raw=subprocess.check_output(['node','-e',PROGRAM,json.dumps(g)],input=read('am'),cwd=ROOT)
    header,_,payload=raw.partition(b'\n')
    graph=json.loads(header)
    packed=np.frombuffer(payload,dtype='=f8')
    print('Indexed',len(packed),flush=True)
    with Image.open(io.BytesIO(read('tif'))) as image:
        ref=reference((np.asarray(p) for p in ImageSequence.Iterator(image)),g['dims'],g['entries'],graph['seeds'])
    check(graph,packed,ref,g['dims'])
    print('PASS components, interfaces, face addresses',len(graph['labels']),len(graph['edges']),len(packed))
    print('Ordered packed addresses, SHA-256',hashlib.sha256(payload).hexdigest())
