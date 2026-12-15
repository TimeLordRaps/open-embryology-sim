"""Offline adversarial checks for additional atlas comparison."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from stage_additional import eligible,ROOT,subprocess,np
from stage_score import score
import unittest

class Checks(unittest.TestCase):
    def test_palette(self):
        colors=[('one',' Color 1 0 0'),('two',' Color 0 0 1')]
        palette=[255,0,0,0,0,255]
        self.assertEqual(eligible(colors,palette),{'one':0,'two':1})
        self.assertEqual(eligible(colors,[255,0,0,254,0,0]),{})
        self.assertEqual(eligible([colors[0],('two',' Color 1 0 0')],palette),{})
        self.assertEqual(eligible([colors[0],('one',colors[1][1])],palette),{})

    def test_stream(self):
        subprocess.run(['node','-e',"""
        const assert=require('node:assert/strict'),{stageDigest}=require('./src/stage_digest')
        const run=a=>stageDigest(Buffer.from(a),[2,1,3])
        const hash=require('node:crypto').createHash('sha256').update(Buffer.from([7,7,7,2,4,8])).digest('hex')
        assert.equal(run([3,7,131,2,4,8,0]),hash)
        for(const a of [[7,1,0],[6,1],[5,1,0],[6,1,0,0],[134,1,2,0],[128,0]])assert.throws(()=>run(a))
        """],cwd=ROOT,check=True)

    def test_degenerate_landmarks(self):
        common=set('abcdefg')
        data=[({k:np.ones(3) for k in common},np.full(3,8),np.ones(3))]*3
        with self.assertRaises((AssertionError,subprocess.CalledProcessError)):
            score(data,common)

if __name__=='__main__': unittest.main()
