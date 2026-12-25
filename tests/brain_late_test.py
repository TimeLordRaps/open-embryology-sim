"""Two-week midpoint and four-week stress test beyond the viewer limit. No extrapolation to individuals."""
import subprocess
import numpy as np
from brain_time_test import template, dice, root, GRID_JS

SCRIPT = GRID_JS+r"""
const fs=require('fs'),vm=require('vm');
for(const file of ['src/brain_constrain.js','src/brain_joint_time.js','src/brain_replay.js'])
 vm.runInThisContext(fs.readFileSync(file,'utf8'));
const raw=fs.readFileSync(0),n=raw.length/2;
const a=new Uint8Array(raw.subarray(0,n)),b=new Uint8Array(raw.subarray(n));
for(const settle of [false,true]){
 const f=atlasReplay(a,b,brainGrid().width,brainGrid().height,settle);
 process.stdout.write(f(Number(process.argv[1]),40).data);
}
"""

def trial(a, b, truth, tick):
    # Only the endpoints cross the process boundary.
    out = subprocess.check_output(["node","-e",SCRIPT,str(tick)], cwd=root,
                                  input=a.tobytes()+b.tobytes())
    old, new = np.frombuffer(out, dtype=np.uint8).reshape(2,*a.shape)
    for prediction in (old,new):
        assert np.all((prediction==a)|(prediction==b))
    if tick==20:
        np.testing.assert_array_equal(old,new)
    changed = old!=new
    assert np.all(old[changed]==a[changed]) and np.all(new[changed]==b[changed])
    gained = np.count_nonzero(changed & (new==truth))
    lost = np.count_nonzero(changed & (old==truth))
    errors = np.count_nonzero(new!=truth)
    impossible = np.count_nonzero((truth!=a)&(truth!=b))
    assert impossible<=errors and errors+gained-lost==np.count_nonzero(old!=truth)
    scores = [[dice(v==c,truth==c) for v in (old,new)] for c in range(1,10) if c!=4]
    return np.array(scores), [gained,lost,impossible,errors]

if __name__=="__main__":
    maps = {w:template(w) for w in range(23,39)}
    for offset,tick in [(1,20),(3,30)]:
        print("Weeks between endpoints",offset+1)
        scores, counts = [], []
        for w in range(23+offset,38):
            result, cells = trial(maps[w-offset],maps[w+1],maps[w],tick)
            scores.extend(result)
            counts.append(cells)
            print(w,result.mean(axis=0),cells,flush=True)
        values = np.array(scores)
        print("Original and extended mean Dice overlap",values.mean(axis=0))
        print("Lower, equal, higher",np.unique(np.sign(values[:,1]-values[:,0]),return_counts=True))
        print("Corrected, introduced, unreachable, total errors",np.sum(counts,axis=0))
