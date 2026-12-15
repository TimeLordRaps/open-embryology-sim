"""Independent radius-two check by enumerating offsets on five image planes."""
from collections import deque
from itertools import chain, product
from mesentery_boundary import np, read, fetch, load, NAME, Image, ImageSequence, io, median


def layers(planes, code, physical=None):
    window = deque([None]*4, maxlen=5)
    counts = np.zeros((3,2), dtype=np.int64)
    total = 0
    for p in chain(planes,[None,None]):
        window.append(None if p is None else np.pad(p==code,2,constant_values=True))
        if window[2] is None:
            continue
        y,x = np.nonzero(window[2][2:-2,2:-2])
        if not len(y):
            continue
        total += len(y)
        exposed = np.zeros((3,2,len(y)), dtype=bool)
        if physical is not None:
            distances = {key:np.full(len(y),np.inf) for key in physical}
        for z,j,i in product(range(-2,3),repeat=3):
            radius = abs(z)+abs(j)+abs(i)
            if not 1<=radius<=2 or window[2+z] is None:
                continue
            outside = ~window[2+z][y+j+2,x+i+2]
            if physical is not None:
                for key,(pitch,_) in physical.items():
                    distance = abs(i)*pitch[0]+abs(j)*pitch[1]+abs(z)*pitch[2]
                    np.minimum(distances[key],distance,out=distances[key],where=outside)
            exposed[0,radius-1:] |= outside
            if z==0:
                exposed[1,radius-1:] |= outside
            if i==j==0:
                exposed[2,radius-1:] |= outside
        if physical is not None:
            for key,(pitch,bins) in physical.items():
                if min(pitch)*3<=max(bins):
                    raise ValueError('two steps insufficient')
                for cutoff in bins:
                    bins[cutoff]+=np.count_nonzero(distances[key]<=cutoff)
        counts += exposed.sum(axis=2)
    return total, counts


if __name__=='__main__':
    for case,rows in load('atlas_convention.js')['cases'].items():
        code = load('atlas_identity.js')[case]['rows'][NAME]['code']
        raw = read('tif') if case=='CS18-6524' else fetch(case,'tif')
        physical = None
        if case=='CS18-6524':
            physical = {key:(pitch,dict.fromkeys([9,10,11],0)) for key,pitch in
                        load('atlas_spacing.js')['cases'][case]['pitches'].items()}
        with Image.open(io.BytesIO(raw)) as image:
            total,counts = layers((np.asarray(page) for page in ImageSequence.Iterator(image)),code,physical)
        if physical: print(physical,flush=True)
        if total!=rows[NAME]['code']:
            raise ValueError('reference mismatch')
        implied = rows[NAME]['volume']/median(r['volume']/r['code'] for n,r in rows.items() if n!=NAME)
        print(case,total,counts.tolist(),(total-counts-implied).round().tolist(),flush=True)
