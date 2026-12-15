"""Known coordinate transforms and deliberately exchanged holdouts."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json, subprocess
from pathlib import Path
import numpy as np
from handedness import residuals

points=np.array([[0,0,0],[2,0,0],[0,3,0],[0,0,4],[2,3,1],[1,2,5]],float)
target=points[:,[1,2,0]]*3+[1,4,8]
mirror=target*[-1,1,1]
plane=points*[1,1,0]
pairs=[[points,target],[points,mirror],[plane,plane],[points[:4],target[:4]],[points*0,target]]
js="""const {handedness}=require('./src/landmark');
const pairs=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(pairs.map(handedness)));"""
plain,reflected,flat,small,collapsed=json.loads(subprocess.check_output(
    ["node","-e",js],cwd=Path(__file__).parent.parent,
    input=json.dumps([[a.tolist(),b.tolist()] for a,b in pairs]).encode()))
assert plain["scores"][0]<1e-10 and plain["scores"][1]>.1
assert reflected["scores"][1]<1e-10 and reflected["scores"][0]>.1
assert max(flat["scores"])<1e-10 and small is None and collapsed is None
for swap in [False,True]:
    changed=target.copy()
    if swap:changed[[4,5]]=changed[[5,4]]
    a,b=residuals(np.array([points,changed]),[4,5])
    assert (np.linalg.norm(a-b[::-1])<np.linalg.norm(a-b))==swap
    assert min(np.linalg.norm(a-b),np.linalg.norm(a-b[::-1]))<1e-10
print("PASS rotation, reflection, planar ambiguity, insufficient points, collapse and two-label exclusion")
