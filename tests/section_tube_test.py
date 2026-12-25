"""Synthetic depth profiles compared to slice resistances in series."""
import json
import subprocess
import numpy as np

rng = np.random.default_rng(45)
cases = []
expected = []
for _ in range(64):
    dx, dy, dz = rng.uniform(.1, 6, 3)
    sizes = rng.integers(1, 8, size=(10, 2))
    data = np.zeros((12, 10, 10), int)
    for z, (a, b) in enumerate(sizes, 1):
        data[z, 1:a+1, 1:b+1] = 1
    areas = sizes.prod(axis=1)*dx*dy
    expected.append((areas, sum(8*np.pi*dz/areas**2)))
    cases.append([data.flatten().tolist(), data.shape[::-1], [dx, dy, dz], 1])

for defect in ('gap', 'hole', 'edge', 'island', 'shift', 'short', 'diagonal'):
    data = np.zeros((3, 10, 10), int)
    data[:, 1:4, 1:4] = 1
    if defect == 'gap': data[1] = 0
    if defect == 'hole': data[1, 2, 2] = 0
    if defect == 'edge': data[1, 1, 0] = 1
    if defect == 'island': data[2, 7, 7] = 1
    if defect == 'shift': data[1] = np.roll(data[1], 4, axis=0)
    if defect == 'short': data[1:] = 0
    if defect == 'diagonal': data[1, 4, 4] = 1
    cases.append([data.flatten().tolist(), data.shape[::-1], [1, 1, 1], 1])

script = """
const {sectionTube}=require('./src/voxel_transport');
console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(args=>{
  try{return sectionTube(...args)}catch(e){return null}
})));
"""
results = json.loads(subprocess.check_output(['node','-e',script],input=json.dumps(cases),text=True))
assert len(results)==len(cases)
for result, (areas, resistance) in zip(results, expected):
    np.testing.assert_allclose(result['areasSquareMicrometres'], areas)
    assert result['narrowestDepthIndex']==1+areas.argmin()
    actual=8*result['lengthMicrometres']/(np.pi*result['effectiveRadiusMicrometres']**4)
    np.testing.assert_allclose(actual,resistance,rtol=1e-12,atol=0)
assert results[len(expected):]==[None]*7
print('64 series comparisons passed and 7 malformed profiles rejected')

# Exact rectangle areas after four-neighbour contraction and expansion.
script = """
const {sectionTube,pressureBranches,sectionSensitivity}=require('./src/voxel_transport');
const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(([data,dims,spacing])=>{
 const profiles=[1,2].map(label=>sectionTube(data,dims,spacing,label));
 const base=pressureBranches(10,1,[7,...profiles.map(p=>p.effectiveRadiusMicrometres)],
   [500,...profiles.map(p=>p.lengthMicrometres)]);
 base.sectionProfiles=profiles;
 return sectionSensitivity(data,dims,spacing,base).rows;
})));
"""
cases, references = [], []
for _ in range(24):
    data = np.zeros((5, 16, 32), int)
    sizes = rng.integers(3, 10, size=(2, 5, 2))
    spacing = rng.uniform(.4, 3, 3)
    for k, x in enumerate([3, 18]):
        for z, (a, b) in enumerate(sizes[k]):
            data[z, 3:3+a, x:x+b] = k+1
    cases.append([data.flatten().tolist(),data.shape[::-1],spacing.tolist()])
    for k in range(2):
        a, b = sizes[k].T
        for changed in ((a-2)*(b-2), a*b+2*(a+b)):
            counts = sizes.prod(axis=2)
            counts[k] = changed
            area = counts*spacing[0]*spacing[1]
            g = 1/(8*np.pi*.001*spacing[2]*(1/area**2).sum(axis=1))
            feeder = np.pi*7**4/(8*.001*500)
            references.append([g[0]/g.sum(),10/(1/feeder+1/g.sum())])
for x in (1, 7):
    data = np.zeros((5, 16, 32), int)
    data[:, 3:8, x:x+5] = 1
    data[:, 3:8, 12:17] = 2
    cases.append([data.flatten().tolist(),data.shape[::-1],[1,1,1]])
results = json.loads(subprocess.check_output(['node','-e',script],input=json.dumps(cases),text=True))
actual = [[r['firstConductanceFraction'],r['totalCubicMicrometresPerSecond']]
          for group in results[:-2] for r in group]
np.testing.assert_allclose(actual,references,rtol=1e-12,atol=0)
assert 'edge' in results[-2][1]['reason']
assert 'overlap' in results[-1][1]['reason']
print('96 boundary scenarios matched rectangle references, edge and collision rejected')
