"""Paired evaluation of midpoint alternatives on withheld weekly templates."""
import subprocess
import numpy as np
from brain_joint_time_test import template, dice, root, invariants
from brain_time_test import GRID_JS

script = GRID_JS+r"""
const fs=require('fs'),vm=require('vm');
for(const file of ['src/brain_constrain.js','src/brain_joint_time.js','src/brain_replay.js','src/brain_spatial.js'])
 vm.runInThisContext(fs.readFileSync(file,'utf8'));
const raw=fs.readFileSync(0),n=raw.length/2;
const result=spatialMidpoint(new Uint8Array(raw.subarray(0,n)),new Uint8Array(raw.subarray(n)));
require('node:assert/strict').equal(result.difference.reduce((x,y)=>x+y),result.changed);
process.stdout.write(result.base);
process.stdout.write(result.data);
"""

def trial(a,b,truth):
    raw=subprocess.check_output(['node','-e',script],input=a.tobytes()+b.tobytes(),cwd=root)
    old,new=np.frombuffer(raw,dtype=np.uint8).reshape(2,*a.shape)
    changed=old!=new
    assert np.all((old==a)|(old==b))
    assert np.all((new[changed]!=a[changed]) & (new[changed]!=b[changed]))
    assert invariants(a)==invariants(new)
    gained=np.count_nonzero(changed & (new==truth))
    lost=np.count_nonzero(changed & (old==truth))
    assert np.count_nonzero(new!=truth)==np.count_nonzero(old!=truth)+lost-gained
    return [[dice(v==c,truth==c) for v in (old,new)] for c in range(1,10) if c!=4], [int(changed.sum()),gained,lost]

if __name__=='__main__':
    scores,counts=[],[]
    a,truth=template(23),template(24)
    for week in range(24,38):
        b=template(week+1)
        pair,cells=trial(a,b,truth)
        print(week,cells,flush=True)
        scores.extend(pair)
        counts.append(cells)
        a,truth=truth,b
    values=np.array(scores)
    print("Mean overlap",values.mean(axis=0),"worse",sum(values[:,1]<values[:,0]))
    print("Changed, corrected, introduced",np.sum(counts,axis=0))
