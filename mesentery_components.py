"""Test whether removing disconnected islands could reconcile same-atlas counts."""
import io
from statistics import median
import numpy as np
from scipy.ndimage import label
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image, ImageSequence
from atlas_boundary import load
from atlas_6524 import read
from atlas_stream import fetch

NAME = 'Surrounding_mesenchyme_and_mesentery'

def components(planes):
    """Sizes under shared-face connectivity, retaining only adjacent image planes."""
    sizes, edges, previous = [], [], None
    for mask in planes:
        current, n = label(mask)
        if previous is not None and previous.shape != current.shape:
            raise ValueError('plane dimensions changed')
        active = current > 0
        offset = len(sizes)
        sizes.extend(np.bincount(current[active], minlength=n+1)[1:])
        current[active] += offset
        if previous is not None:
            both = active & (previous > 0)
            edges.extend(set(zip(previous[both], current[both])))
        previous = current
    if not sizes:
        return []
    a,b = np.asarray(edges,dtype=np.int64).reshape(-1,2).T - 1
    graph = coo_matrix((np.ones(len(a)),(a,b)),shape=(len(sizes),len(sizes)))
    _, groups = connected_components(graph,directed=False)
    return sorted(map(int,np.bincount(groups,weights=sizes)),reverse=True)

def audit(case, rows):
    code = load('atlas_identity.js')[case]['rows'][NAME]['code']
    raw = read('tif') if case=='CS18-6524' else fetch(case,'tif')
    with Image.open(io.BytesIO(raw)) as im:
        parts = components(np.asarray(page)==code for page in ImageSequence.Iterator(im))
    target = rows[NAME]
    if sum(parts)!=target['code'] or len(rows)!=10:
        raise ValueError('reference mismatch')
    pitches = [r['volume']/r['code'] for name,r in rows.items() if name!=NAME]
    implied = target['volume']/median(pitches)
    print(case, 'label',code,'components',len(parts),'largest',parts[:5],
          'outside largest',sum(parts[1:]),'excess over implied',sum(parts)-implied,
          'largest minus implied',parts[0]-implied,flush=True)

if __name__=='__main__':
    for case,rows in load('atlas_convention.js')['cases'].items():
        audit(case,rows)
