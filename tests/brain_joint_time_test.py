"""Withhold intermediate weeks. Compare joint label maps to independently decoded templates."""
import subprocess
import numpy as np
from scipy.ndimage import distance_transform_cdt,label,generate_binary_structure
from brain_time_test import template,dice,root,GRID_JS

def invariants(data):
    pairs=set()
    for axis in range(3):
        grid=np.moveaxis(data,axis,0)
        a,b=grid[:-1],grid[1:]
        diff=a!=b
        pairs.update(np.unique(10*np.minimum(a[diff],b[diff])+np.maximum(a[diff],b[diff])))
    result=[]
    for code in range(10):
        mask=data==code if code else data>0
        result.append((label(mask)[1],label(~mask,generate_binary_structure(3,3))[1]))
    return pairs,result

def trial(a,b):
    script=GRID_JS+"""
    const fs=require('fs'),vm=require('vm');
    for(const file of ['src/brain_constrain.js','src/brain_joint_time.js'])vm.runInThisContext(fs.readFileSync(file,'utf8'));
    const raw=fs.readFileSync(0),n=raw.length/2,a=new Uint8Array(raw.subarray(0,n)),b=new Uint8Array(raw.subarray(n));
    const f=jointAtlasTime(a,b);
    const depth=labelDepth(a,brainGrid().width,brainGrid().height);
    process.stdout.write(Buffer.from(depth.buffer));
    process.stdout.write(f(20,40).data);
    """
    out=subprocess.check_output(["node","-e",script],input=a.tobytes()+b.tobytes(),cwd=root)
    depth=np.frombuffer(out,dtype="<u2",count=a.size).reshape(a.shape)
    result=np.frombuffer(out,dtype=np.uint8,offset=2*a.size).reshape(a.shape)
    for code in range(10):
        mask=a==code
        expected=distance_transform_cdt(mask,metric="taxicab")
        np.testing.assert_array_equal(depth[mask],expected[mask])
    assert np.all((result==a)|(result==b))
    assert invariants(a)==invariants(result)
    return result

if __name__=="__main__":
    a,truth=template(23),template(24)
    scores=[]
    for week in range(24,38):
        b=template(week+1)
        result=trial(a,b)
        values=[[dice(v==code,truth==code) for v in (a,b,result)] for code in range(1,10) if code!=4]
        scores.append(values)
        print(week,np.mean(values,axis=0),flush=True)
        a,truth=truth,b
    rows=np.array(scores).reshape(-1,3)
    print("Earlier, later, joint",rows.mean(axis=0),"better than both",sum(rows[:,2]>rows[:,:2].max(axis=1)),
          "worse than both",sum(rows[:,2]<rows[:,:2].min(axis=1)))
