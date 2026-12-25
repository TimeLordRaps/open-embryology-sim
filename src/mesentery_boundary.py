"""Count distinct target cells touching other labels across in-grid faces only."""
import io
from itertools import chain
from statistics import median
import numpy as np
from PIL import Image, ImageSequence
from atlas_boundary import load
from atlas_6524 import read
from atlas_stream import fetch
from mesentery_components import NAME


def boundary(planes, code):
    previous = current = None
    counts = np.zeros(256, dtype=np.int64)
    total = exposed = multiple = 0
    for following in chain(planes, [None]):
        if following is not None:
            if following.ndim != 2 or following.dtype != np.uint8:
                raise ValueError('expected unsigned byte image')
            if current is not None and following.shape != current.shape:
                raise ValueError('geometry changed')
        if current is not None:
            y,x = np.nonzero(current == code)
            total += len(x)
            if len(x):
                padded = np.pad(current, 1, constant_values=code)
                neighbours = [padded[y+1+dy,x+1+dx] for dy,dx in ((0,1),(0,-1),(1,0),(-1,0))]
                neighbours.extend(p[y,x] for p in (previous,following) if p is not None)
                ordered = np.sort(np.stack(neighbours), axis=0)
                first = ordered != code
                first[1:] &= ordered[1:] != ordered[:-1]
                distinct = first.sum(axis=0)
                exposed += np.count_nonzero(distinct)
                multiple += np.count_nonzero(distinct > 1)
                counts += np.bincount(ordered[first], minlength=256)
        previous,current = current,following
    return total, exposed, multiple, {int(k):int(counts[k]) for k in counts.argsort()[::-1] if counts[k]}


if __name__ == '__main__':
    for case,rows in load('atlas_convention.js')['cases'].items():
        code = load('atlas_identity.js')[case]['rows'][NAME]['code']
        raw = read('tif') if case=='CS18-6524' else fetch(case,'tif')
        with Image.open(io.BytesIO(raw)) as image:
            result = boundary((np.array(page) for page in ImageSequence.Iterator(image)),code)
        if result[0] != rows[NAME]['code']:
            raise ValueError('reference mismatch')
        implied = rows[NAME]['volume']/median(r['volume']/r['code'] for n,r in rows.items() if n!=NAME)
        print(case, 'signed excess',result[0]-implied,'total, exposed, multiple, interfaces',result,flush=True)
