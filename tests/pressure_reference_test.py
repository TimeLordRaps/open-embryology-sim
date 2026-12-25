"""Solve for three flows and junction pressure in metres, pascals and seconds."""
import json
import subprocess
import numpy as np

rng=np.random.default_rng(712)
cases=[[10,1,[7,4,5],[500]*3],[0,1,[7,4,5],[500]*3]]
for _ in range(100):
    cases.append([rng.uniform(.1,30),rng.uniform(.5,5),
                  rng.uniform(1,12,3).tolist(),rng.uniform(300,2000,3).tolist()])
script="""
const {pressureBranches:solve}=require('./src/voxel_transport');
const assert=require('node:assert/strict');
const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));
for(const bad of [[-1,1],[1,0],[NaN,1],[1,Infinity]])
 assert.throws(()=>solve(...bad,[1,1,1],[10,10,10]));
for(const r of [[1,1],[0,1,1],[1,NaN,1],[1,1e6,.01]])
 assert.throws(()=>solve(1,1,r,[10,10,10]));
console.log(JSON.stringify(cases.map(c=>solve(...c))));
"""
results=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(cases).encode()))
for (pressure,viscosity,radii,lengths),res in zip(cases,results,strict=True):
    r=np.array(radii)*1e-6
    length=np.array(lengths)*1e-6
    resistance=8*(viscosity/1000)*length/(np.pi*r**4)
    # Scale unknown flow by 10^-18 cubic metres per second for conditioning.
    f,a,b=resistance*1e-18
    matrix=np.array([[f,0,0,1],[0,a,0,-1],[0,0,b,-1],[1,-1,-1,0]])
    expected=np.linalg.solve(matrix,[pressure,0,0,0])
    actual=[res["total"],*res["branchCubicMicrometresPerSecond"],res["junctionAboveOutletPascals"]]
    np.testing.assert_allclose(actual,expected,rtol=1e-10,atol=1e-11)
    np.testing.assert_allclose(res["feederDropPascals"]+actual[-1],pressure)
    assert np.isclose(res["split"]*res["total"],actual[1])
print(len(results),"networks matched independent continuity and pressure equations")
print(results[0])

