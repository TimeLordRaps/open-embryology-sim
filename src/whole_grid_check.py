"""Check both computational and browser intervals against the paired whole grid."""
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from whole_grid import ROOT,rows,study,PAIRS,case,json,np,scipy,sha256
import sys

def verify(values,sites,k):
    index=np.array([s['face'] for s in sites])-1
    assert index.min()>=0 and index.max()<values.size and len(np.unique(index))==len(index)
    intervals=[s['cases'][k] for s in sites]
    assert all(v['status']=='WITHIN_TARGET' and 0<=v['low']<=v['high']<=1 for v in intervals)
    low=np.array([v['low'] for v in intervals])
    high=np.array([v['high'] for v in intervals])
    margin=np.minimum(values[index]-low,high-values[index])
    assert margin.min()>=0,(k,index[margin.argmin()]+1,margin.min())
    return float(margin.min())

def envelope(values,sites,k):
    low=min(s['cases'][k]['low'] for s in sites)
    high=max(s['cases'][k]['high'] for s in sites)
    return dict(low=low,high=high,below=int((values<low).sum()),above=int((values>high).sum()))

def check(folder):
    plans=json.loads((ROOT/'coverage_extension.json').read_text())['results']
    runs=json.loads((folder/'runs.json').read_text())
    result=[]
    for j,(row,run,plan) in enumerate(zip(rows,runs,plans,strict=True)):
        browser=json.loads((folder/('browser_'+str(row['edgeIndex'])+'.json')).read_text())
        for item in [run,browser]:
            assert item['plan']==plan['extension']
            assert [s['face'] for s in item['sites']]==plan['extension']['faces']
            for name in ['edgeIndex','selected','params','pitches']:
                assert item[name]==row[name]
        base=[dict(face=f,cases=v) for f,v in zip(row['training'],row['baseline'],strict=True)]
        extended=base+browser['sites']
        cases={}
        for k in row['pitches']:
            with np.load(folder/(k+str(j)+'.npz')) as f:
                values=f['values']
                error=float(f['error'])
            assert values.shape==(row['total'],) and np.all((values>=0)&(values<=1)) and 0<=error<1e-9
            margin={name:verify(values,sites,k) for name,sites in
                    [('baseline',base),('targeted',row['sites']),('browser',browser['sites']),('node',run['sites'])]}
            ranges={name:envelope(values,sites,k) for name,sites in
                    [('baseline',base),('extended',extended),('combined',extended+row['sites'])]}
            cases[k]=dict(relativeDrift=error,minimumMargin=margin,ranges=ranges,
                minimum=float(values.min()),maximum=float(values.max()),
                firstMinimumFace=int(values.argmin())+1,firstMaximumFace=int(values.argmax())+1,
                valuesDigest=sha256(values.tobytes()).hexdigest())
            print(row['pair'],k,margin['browser'],[(a['below'],a['above']) for a in ranges.values()])
        result.append(dict(pair=row['pair'],faces=row['total'],added=len(browser['sites']),cases=cases))
    files=['src/whole_grid.py','src/whole_grid_run.py','src/whole_grid_check.py','tests/atlas_tail_view_test.py',
           'coverage_extension.json','src/coverage_extension.js','src/coverage_view.js','atlas_tail.json','src/middle_view.js']
    return dict(specimen=case,inputs=PAIRS[case],results=result,scipy=scipy.__version__,numpy=np.__version__,
        files={name:sha256(resolve(name).read_bytes()).hexdigest() for name in files},
        scope='Synthetic receiving concentration in micromoles per litre. Face counts, no area weighting. Independent numerical solution under shared assumptions. No certified roundoff bound.')

if __name__=='__main__':
    report=check(ROOT/sys.argv[1])
    target=ROOT/'whole_grid.json'
    text=json.dumps(report,sort_keys=True,indent=2)+'\n'
    if target.exists():
        if target.read_text()!=text:raise ValueError('Evidence changed')
    else:
        with target.open('x',newline='\n') as f:f.write(text)
