"""Two touching unit cells and two isolated cells in one coarse block."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from math import exp
import unittest
from stage_adaptive_reference import verify_mixed

class ReferenceChecks(unittest.TestCase):
    def setUp(self):
        self.graph=dict(nodes=[dict(code=code,count=1,block=[x,y,y],sum=[x+.5,y+.5,y+.5])
                               for x,y,code in [(0,0,1),(1,0,2),(4,0,2),(5,1,2)]],
                        links=[[0,1,[1,0,0]]])
        # Normalized volumes 1/216 and interface area 1/36 give decay rate 1.2.
        moved=(1-exp(-.12))/2
        self.trial=dict(mapping=[2,0,3,1],volumes=[1/216]*4,refined=2,
                        codes=[2,2,1,2],source=[2],edges=[[0,2,1/36]],
                        values=[moved,0,1-moved,0])

    def check(self,**changes):
        return verify_mixed(self.graph,[6,6,6],1,{**self.trial,**changes})

    def test_permuted(self):
        points=[node['block'] for node in self.graph['nodes']]
        neighbours=[(i,j) for i,a in enumerate(points) for j,b in enumerate(points)
                    if i<j and sum(abs(x-y) for x,y in zip(a,b))==1]
        self.assertEqual(neighbours,[(0,1)])
        self.assertLess(self.check()[3],1e-14)

    def test_corruptions(self):
        for change in [dict(mapping=[2,0,3,3]),dict(edges=[[0,2,.99/36]]),
                       dict(edges=[[1,2,1/36]]),dict(source=[0]),dict(refined=1),
                       dict(volumes=[1/5]*4),dict(values=[.1,0,.9,0])]:
            with self.subTest(change=change),self.assertRaises(AssertionError):
                self.check(**change)

if __name__=='__main__':
    unittest.main()
