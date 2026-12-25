import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # derived files: data/derived/ (build_local_data.py), digest-checked
"""Compare three-stage and six-stage scale choices using shared atlas extraction."""
import json
import subprocess
import numpy as np
from sequence_frame_reference_test import ROOT, extract

SCRIPT = """
const data=JSON.parse(require('fs').readFileSync(0,'utf8'));
const models=new Map(data.map(m=>[m.case,m]));
const {sequenceFrame,sequenceCentreCheck,localExtentFrame}=require('./src/sequence_frame');
const shared=sequenceFrame(models,null,0).keys;
const out=[];
for(let i=1;i<data.length-1;i++){
 const id=data[i].case;
 for(const name of Object.keys(data[i].labels)){
   const local=localExtentFrame(data.slice(i-1,i+2),name);
   if(!local)continue;
   const check=(f,mode)=>sequenceCentreCheck(models,f,id,name,mode);
   out.push([id,name,local.keys,check(local,true),check(local,'relative'),
      shared.includes(name)?check(sequenceFrame(models,name,0),'relative'):null]);
 }
}
console.log(JSON.stringify(out));
"""


def reference(window, name, keys):
    stages = [int(m['case'][2:4]) for m in window]
    vectors = []
    for model in window:
        labels = model['labels']
        vector = np.array(labels[name]['extent'])
        if keys:
            assert name not in keys
            pts = np.array([labels[k]['centre'] for k in sorted(keys)])
            vector /= np.linalg.norm(pts[:, None]-pts[None, :])/(np.sqrt(2)*len(pts))
        vectors.append(vector)
    a, actual, b = vectors
    left, mid, right = stages
    predicted = np.array([np.interp(mid,[left,right],pair) for pair in zip(a,b)])
    distances = np.linalg.norm(np.array([predicted,a,b])-actual, axis=1)
    early = distances[1 if mid-left <= right-mid else 2]
    late = distances[2 if right-mid <= mid-left else 1]
    return actual, predicted, distances, early, late


def verify(window, name, keys, result):
    actual, predicted, distances, early, late = reference(window, name, keys)
    observed = [result[k] for k in ('linear','left','right','nearestEarly','nearestLate')]
    np.testing.assert_allclose(observed, [*distances,early,late], rtol=0, atol=1e-9)
    np.testing.assert_allclose([result['spreads'][k] for k in ('actual','prediction')],
                               [actual,predicted], rtol=0, atol=1e-9)
    return np.array([early,late])-distances[0]


def audit(models):
    rows = json.loads(subprocess.check_output(['node','-e',SCRIPT],cwd=ROOT,input=json.dumps(models).encode()))
    lookup = {(case,name):fields for case,name,*fields in rows}
    assert len(lookup)==len(rows)==105
    common = set.intersection(*(set(m['labels']) for m in models))
    assert len(common)==11
    changes = []
    for i in range(1,5):
        window = models[i-1:i+2]
        case = models[i]['case']
        eligible = set.intersection(*(set(m['labels']) for m in window))
        assert len(eligible)==[17,25,28,35][i-1]
        local_only = []
        for name in sorted(eligible):
            keys, raw, local, full = lookup[case,name]
            assert keys == sorted(eligible-{name})
            verify(window,name,None,raw)
            gain = verify(window,name,set(keys),local)
            if name in common:
                base = verify(window,name,common-{name},full)
                assert np.all(np.abs([base,gain])>1e-10)
                changed = (gain>0)!=(base>0)
                if changed.any():
                    print('Reversal',case,name,changed.tolist())
                changes.append(changed)
            else:
                assert full is None
                local_only.append(gain)
        print(case,'additional comparisons',len(local_only),'linear wins',np.sum(np.array(local_only)>0,axis=0))
    assert len(changes)==44
    print('105 raw and local comparisons, 44 global comparisons, changed winners',np.sum(changes,axis=0))


if __name__=='__main__':
    grids=[]
    for filename in ('src/intermediate_grids.js','src/sequence_grids.js'):
        text=resolve(filename).read_text(encoding='utf8')
        grids.extend(json.loads(text.split('=',1)[1].split(';',1)[0]))
    audit([extract(g) for g in sorted(grids,key=lambda g:g['case'])])
