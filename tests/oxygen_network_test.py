"""Compare synthetic compartment networks against direct linear evolution."""
from pathlib import Path
import json
import subprocess
import numpy as np
from scipy.linalg import expm

rng=np.random.default_rng(836)
cases=[]
def case(counts,edges,speed=1,spacing=(1,1,1)):
    n=len(counts)
    graph=dict(labels=list(range(1,n+1)),counts=counts,
               edges=[dict(i=i,j=j,faces=f) for i,j,f in edges])
    cases.append([graph,spacing,n,dict(a=1,b=10,ka=.2,kb=.05,speed=speed,seconds=5)])

case([36**3-28**3,28**3-16**3,16**3],[(0,1,[1568]*3),(1,2,[512]*3)])
case([1,2,3],[(0,1,[1,0,0])])
case([1,2,3],[(0,1,[1,0,0]),(1,2,[0,1,0])],10)
for n in [3,5,9,14]:
    for _ in range(8):
        edges=[(i,j,rng.integers(1,6,3).tolist()) for i in range(n)
               for j in range(i+1,n) if j==i+1 or rng.random()<.2]
        case(rng.integers(50,300,n).tolist(),edges,spacing=rng.uniform(.6,3,3).tolist())

js="""const {networkTrial,solveNetwork}=require('./src/oxygen_network');
const cases=JSON.parse(require('fs').readFileSync(0));
console.log(JSON.stringify(cases.map(args=>[networkTrial(...args),solveNetwork(...args,1024)])))"""
results=json.loads(subprocess.check_output(["node","-e",js],input=json.dumps(cases),
    text=True,cwd=Path(__file__).resolve().parent.parent))
errors=[]
for (graph,spacing,selected,p),(trial,refined) in zip(cases,results):
    n=len(graph["labels"])
    volumes=np.array(graph["counts"])*np.prod(spacing)
    rates=np.full(n,p["kb"])
    rates[-1]=p["ka"]
    initial=volumes*p["b"]*.001
    initial[-1]=volumes[-1]*p["a"]*.001
    matrix=np.zeros((2*n,2*n))
    matrix[:n,:n]=-np.diag(rates)
    matrix[n:,:n]=np.diag(rates)
    for e in graph["edges"]:
        i,j=e["i"],e["j"]
        conductance=np.dot(e["faces"],np.prod(spacing)/np.array(spacing))*p["speed"]
        for a,b in [(i,j),(j,i)]:
            matrix[a,a]-=conductance/volumes[a]
            matrix[b,a]+=conductance/volumes[a]
    exact=expm(matrix*p["seconds"])@np.r_[initial,np.zeros(n)]
    row=[]
    for result in (trial["fine"],refined):
        state=np.array([v[key] for key in ["remaining","consumed"] for v in result["nodes"]])
        assert state.min()>=0
        np.testing.assert_allclose(state.sum(),initial.sum(),rtol=1e-11)
        transfers=np.zeros(n)
        for link in result["links"]:
            transfers[link["first"]-1]+=link["netToFirst"]
            transfers[link["second"]-1]-=link["netToFirst"]
        np.testing.assert_allclose(state[:n]+state[n:]-initial,transfers,atol=1e-10)
        row.append(np.max(abs(exact-state))/initial.sum())
    errors.append(row)
errors=np.array(errors)
assert errors[1].max()<1e-12
assert np.all(errors[3:,1]<errors[3:,0])
assert errors[0,0]<1e-5
assert results[2][0]["refinement"]=="UNRESOLVED"
print(len(cases),"networks, fixture",errors[0],"rapid",errors[2],results[2][0]["refinement"],"random maxima",errors[3:].max(axis=0))
