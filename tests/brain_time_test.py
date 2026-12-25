"""Withhold each interior template. Evaluate the same interpolation used in the viewer."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
from pathlib import Path
import json
import os
import subprocess
import numpy as np
from scipy.ndimage import binary_erosion,binary_dilation
from scipy.spatial import cKDTree
from brain_weeks import read

root=Path(__file__).parent.parent
manifest=derived_json('brain_weeks.js')

# The CHN template grid size is not written in the repository: it comes from each file's own
# header (brain_weeks.read). template() records it in SIM_BRAIN_GRID for the node scripts, which
# set it with GRID_JS before using the brain modules (src/brain_grid.js).
GRID_JS="require('./src/brain_grid').setBrainGrid(JSON.parse(process.env.SIM_BRAIN_GRID));"

def template(w):
    x,pin,_=read(w,"tissue")
    assert pin==manifest[str(w)]["pin"]
    os.environ["SIM_BRAIN_GRID"]=json.dumps([int(n) for n in x.shape])
    return x.ravel(order="F").reshape(x.shape[::-1])

def distances(m,coords):
    # Only boundary cells can be nearest to a query of opposite membership.
    outer=binary_dilation(m)^m
    inner=m^binary_erosion(m,border_value=1)
    inside=m[tuple(coords.T)]
    result=np.zeros(len(coords))
    for where,edge in [(inside,outer),(~inside,inner)]:
        result[where]=cKDTree(np.argwhere(edge)).query(coords[where])[0]
    return result

def predict(a,b,code):
    script=GRID_JS+"""const {atlasTransition}=require('./src/brain_time');
    const bytes=require('fs').readFileSync(0),n=bytes.length/2;
    const f=atlasTransition(new Uint8Array(bytes.subarray(0,n)),new Uint8Array(bytes.subarray(n)),Number(process.argv[1]));
    process.stdout.write(f(.5));"""
    raw=subprocess.check_output(["node","-e",script,str(code)],input=a.tobytes()+b.tobytes(),cwd=root)
    return np.frombuffer(raw,np.uint8).reshape(a.shape).astype(bool)

def dice(x,y):
    return 2*(x&y).sum()/(x.sum()+y.sum())

if __name__=="__main__":
    a,truth=template(23),template(24)
    scores=[]
    for week in range(24,38):
        b=template(week+1)
        code=6
        x,y,z=[v==code for v in (a,b,truth)]
        predicted=predict(a,b,code)
        coordinates=np.argwhere(x^y)
        left,right=distances(x,coordinates),distances(y,coordinates)
        expected=x.copy()
        q=tuple(coordinates.T)
        expected[q]=np.where(x[q],left>right,right>left)
        np.testing.assert_array_equal(expected,predicted)
        step=manifest[str(week)]["step"]  # grid step in millimetres, built data (brain_weeks.js)
        scores.append([dice(x,z),dice(y,z),dice(predicted,z),abs(int(predicted.sum())-int(z.sum()))*step**3/1000])
        print(week,np.round(scores[-1],4),flush=True)
        a,truth=truth,b
    rows=np.array(scores)
    print("Mean earlier, later, interpolated, absolute cubic centimetre error",rows.mean(axis=0))
    print("Better than both",sum(rows[:,2]>rows[:,:2].max(axis=1)),"worse than both",sum(rows[:,2]<rows[:,:2].min(axis=1)))
