"""Offline geometry checks with known indices and uneven block boundaries."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import hashlib,io,unittest
from copy import deepcopy
import numpy as np
from PIL import Image
from stage_geometry_reference import check

class Geometry(unittest.TestCase):
    def setUp(self):
        self.grid=dict(dims=[7,8,10],entries={'1':{},'2':{}})
        cells=np.zeros((10,8,7),np.uint8)
        ids=np.zeros(cells.shape,dtype='<u2')
        nodes=[]
        # First two pieces share a face at the depth cut. The last cell
        # of label 1 touches the first only diagonally in the same block.
        for i,(x,y,z,code,block) in enumerate([
            (0,0,3,1,[0,0,0]),(0,0,4,1,[0,0,1]),
            (1,0,4,2,[0,0,1]),(1,1,3,1,[0,0,0])]):
            cells[z,y,x]=code
            ids[z,y,x]=i+1
            nodes.append(dict(code=code,block=block,count=1,first=z*56+y*7+x,
                              sum=[x+.5,y+.5,z+.5]))
        cells[0,0,0]=99
        pages=[Image.fromarray(p) for p in cells]
        output=io.BytesIO()
        pages[0].save(output,format='TIFF',save_all=True,append_images=pages[1:])
        self.stack=output.getvalue()
        self.graph=dict(nodes=nodes,links=[[0,1,[0,0,1]],[1,2,[1,0,0]]],
                        digest=hashlib.sha256(ids).hexdigest())

    def test_reference(self):
        check(self.stack,self.grid,3,self.graph)

    def test_corruptions(self):
        for alter in [lambda g:g.update(digest='0'*64),
                      lambda g:g['nodes'][0].update(count=2),
                      lambda g:g['nodes'][2].update(sum=[0,0,0]),
                      lambda g:g['links'].pop(),
                      lambda g:g['links'][0][2].reverse()]:
            graph=deepcopy(self.graph)
            alter(graph)
            with self.assertRaises(ValueError):
                check(self.stack,self.grid,3,graph)

if __name__=='__main__':
    unittest.main()
