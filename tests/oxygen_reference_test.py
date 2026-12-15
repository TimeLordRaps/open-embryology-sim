"""Independent matrix exponential for a closed, linear synthetic inventory."""
from pathlib import Path
import json
import subprocess
import numpy as np
from scipy.linalg import expm

cases=[]
def add(x,y,area,a,b,ka,kb,speed,time):
    cases.append([dict(selectionVolume=x,contextVolume=y,sharedArea=area),
                  dict(a=a,b=b,ka=ka,kb=kb,speed=speed,seconds=time)])

add(57600,46247*30,9120,1,3,.2,.05,1,5)
add(1000,1000,100,1,3,0,0,1,5)
add(1000,2000,0,1,3,.2,.1,1,5)
add(1000,2000,100,1,3,.2,.1,1,0)
add(1000,2000,100,0,0,.2,.1,1,5)
add(1,1,3,10,1,1,0,10,5)
rng=np.random.default_rng(836)
for _ in range(60):
    add(*rng.uniform(100,2000,2),rng.uniform(0,400),*rng.uniform(0,10,2),
        *rng.uniform(0,1,2),rng.uniform(0,2),rng.uniform(.1,5))
js="""const {oxygenTrial,oxygenBalance}=require('./src/oxygen_balance');
const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(([g,p])=>[oxygenTrial(g,p),oxygenBalance(g,p,1024)])));"""
actual=json.loads(subprocess.check_output(["node","-e",js],input=json.dumps(cases),text=True,cwd=Path(__file__).resolve().parent.parent))
errors=[]
for (g,p),(trial,refined) in zip(cases,actual):
    x,y=g["selectionVolume"],g["contextVolume"]
    c=g["sharedArea"]*p["speed"]
    a,b=p["ka"],p["kb"]
    matrix=np.array([[-a-c/x,c/y,0,0],[c/x,-b-c/y,0,0],[a,0,0,0],[0,b,0,0]])
    start=np.array([x*p["a"],y*p["b"],0,0])*1e-3
    exact=expm(matrix*p["seconds"])@start
    row=[]
    for r in [trial["coarse"],trial["fine"],refined]:
        state=np.array(r["remaining"]+r["consumed"])
        assert np.min(state)>=0
        np.testing.assert_allclose(state.sum(),start.sum(),rtol=1e-11)
        np.testing.assert_allclose(state[0]+state[2]-start[0],r["netIntoSelection"],atol=1e-10)
        row.append(np.max(abs(state-exact))/(start.sum() or 1))
    errors.append(row)
errors=np.array(errors)
assert errors[1:5].max()<1e-12
assert errors[0,1]<errors[0,0]/3 and errors[0,2]<errors[0,1]/50
assert actual[5][0]["refinement"]=="UNRESOLVED"
assert np.all(errors[6:,2]<errors[6:,1])
print("Cases",len(cases),"fixture errors",errors[0],"rapid exchange",errors[5],"random maximum",errors[6:].max(axis=0))
