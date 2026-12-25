"""Independent face counts from successive differences in the paired image stack."""
from atlas_6524 import read, Image, ImageSequence, io, np


def counts(planes):
    result = np.zeros((3,256,256),dtype=np.int64)
    def add(axis,a,b):
        changed = a!=b
        pairs = a[changed].astype(np.int32)*256 + b[changed]
        np.add.at(result[axis].reshape(-1),pairs,1)
    prior = None
    for page in planes:
        if page.dtype!=np.uint8 or page.ndim!=2 or (prior is not None and prior.shape!=page.shape):
            raise ValueError('expected matching byte planes')
        add(0,page[:,:-1],page[:,1:])
        add(1,page[:-1],page[1:])
        if prior is not None:
            add(2,prior,page)
        prior = page.copy()
    return result + result.swapaxes(1,2)


def reference():
    with Image.open(io.BytesIO(read('tif'))) as image:
        return counts(np.asarray(page) for page in ImageSequence.Iterator(image))
