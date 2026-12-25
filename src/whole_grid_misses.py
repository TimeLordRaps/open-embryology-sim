"""Retain every remaining counterexample for exact face replay."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from whole_grid import ROOT,rows,sha256,np,json
import sys
source=ROOT/'whole_grid.json'
audit=json.loads(source.read_text())
assert all(sha256(resolve(f).read_bytes()).hexdigest()==v for f,v in audit['files'].items())
misses=[]
for j,(row,r) in enumerate(zip(rows,audit['results'],strict=True)):
    assert r['pair']==row['pair']
    for k,c in r['cases'].items():
        with np.load(ROOT/sys.argv[1]/(k+str(j)+'.npz')) as f:
            v=f['values']
        assert sha256(v.tobytes()).hexdigest()==c['valuesDigest']
        bounds=c['ranges']['combined']
        for side,test in [('below',v<bounds['low']),('above',v>bounds['high'])]:
            assert int(test.sum())==bounds[side]
            for i in np.flatnonzero(test):
                misses.append(dict(pair=row['pair'],edge=row['edgeIndex'],face=int(i)+1,spacing=k,side=side,value=float(v[i])))
print(len(misses),'face and spacing combinations',len({(m['edge'],m['face']) for m in misses}),'unique faces')
out=ROOT/'whole_grid_misses.json'
text=json.dumps(dict(source=sha256(source.read_bytes()).hexdigest(),misses=misses),indent=1)+'\n'
if out.exists():
    assert out.read_text()==text
else:
    with out.open('x',newline='\n') as f:f.write(text)
