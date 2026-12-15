"""Check paired omission scores against independent singular value decompositions."""
import json
from pathlib import Path
import subprocess
import numpy as np
from landmark_reference_test import reference

def audit(pair,names):
    solver="""
const {multiAlign,influenceStudy}=require('./src/landmark');
const [pair,names]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const ids=new Map(names.map((n,i)=>[n,i]));
const volumes=pair.map(centers=>({centers,ids,dims:[100,100,100],steps:[1,1,1]}));
console.log(JSON.stringify(influenceStudy(volumes,names,multiAlign(volumes,names))));
"""
    rows=json.loads(subprocess.check_output(["node","-e",solver],
        input=json.dumps([pair.tolist(),names]),text=True,cwd=Path(__file__).resolve().parent.parent))
    base=np.array(reference(pair))
    def scales(points):
        return np.array([np.linalg.norm(np.delete(points,i,0).std(axis=0)) for i in range(len(points))])
    for j,row in enumerate(rows):
        smaller=np.delete(pair,j,1)
        ratios=scales(smaller[1])/np.delete(scales(pair[1]),j)
        expected=np.column_stack([np.delete(base,j,0),np.array(reference(smaller))*ratios[:,None]])
        keys=['original','originalBaseline','refit','baseline']
        assert [r['target'] for r in row['tests']]==names[:j]+names[j+1:]
        np.testing.assert_allclose([[r[k] for k in keys] for r in row['tests']],expected,atol=1e-10,rtol=1e-10)
        np.testing.assert_allclose([row[k] for k in keys],np.sqrt(np.mean(expected**2,axis=0)),atol=1e-10,rtol=1e-10)
    return rows

if __name__=="__main__":
    for n in [5,14,25]:
        pair=np.random.default_rng(n).normal(size=(2,n,3))
        pair[1,0]*=8
        audit(pair,list(map(str,range(n))))
    print("Influence comparisons passed")
