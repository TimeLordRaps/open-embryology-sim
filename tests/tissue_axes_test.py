"""Independent principal spread checks against direct cell enumeration."""
from pathlib import Path
import json,subprocess
import numpy as np
rng=np.random.default_rng(3512)
cases=[]
expected=[]
extents=[]
for i in range(40):
    mask=rng.random((5,6,7))<.3
    coords=np.argwhere(mask)[:,::-1]
    step=rng.uniform(.1,10,3)
    centered=(coords-coords.mean(axis=0))*step
    cov=centered.T@centered/len(coords)+np.diag(step**2/12)
    expected.append(np.sqrt(np.linalg.eigvalsh(cov)[::-1]/np.trace(cov)))
    extents.append(np.sqrt(np.linalg.eigvalsh(cov)[::-1]))
    cells=mask.astype(int).flatten().tolist()
    cases.append([cells,step.tolist()])
script="""
const {sampleIntermediate}=require('./src/intermediate_sample');
const {tissueAxes}=require('./src/specimen3512');
const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(([cells,step])=>{
 const bytes=[];
 for(let i=0;i<cells.length;){
  let j=i+1;
  while(j<cells.length&&cells[j]===cells[i]&&j-i<127)j++;
  bytes.push(j-i,cells[i]);i=j;
 }
 const size=bytes.length+1,n=cells.reduce((a,b)=>a+b,0);
 const decoded=sampleIntermediate(Uint8Array.from([...bytes,0,10]).buffer,{offset:0,dims:[7,6,5],size,counts:[210-n,n]});
 const m=decoded.moments[1],axes=tissueAxes(m,n,step);
 return [axes,tissueAxes(m,n,step.map(x=>x*13)),tissueAxes(m,n,step,false),tissueAxes(m,n,step.map(x=>x*13),false)];
})));
"""
actual=np.array(json.loads(subprocess.check_output(['node','-e',script],input=json.dumps(cases).encode(),cwd=Path(__file__).resolve().parent.parent)))
np.testing.assert_allclose(actual[:,2],extents,rtol=1e-12)
np.testing.assert_allclose(actual[:,3],13*np.array(extents),rtol=1e-12)
error=np.max(np.abs(actual[:,:2]-np.array(expected)[:,None,:]))
assert error<1e-12,error
print('40 irregular anisotropic masks, two scales, maximum absolute difference',error)
