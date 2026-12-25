"""Run without reference concentrations. Compare only after the child exits."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_tail import ROOT,load,fetch,json,PAIRS,hashes,re,subprocess
from hashlib import sha256
import numpy as np
import sys
program=r"""
const fs=require('fs');
const {indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {slices}=require('./slice_decode');
const {scanEnvelope}=require('./envelope_scan');
const {dims,entries,jobs}=JSON.parse(process.argv[1]);
const {result:records}=indexSections(fs.readFileSync(0),dims,entries,slices);
const graph=middleComponents(records,dims);
const reports=[];
for(const job of jobs){
 const locations=graph.locations[job.index],buf={};
 for(const k of Object.keys(job.pitches))buf[k]=new Float64Array(2*locations.length);
 reports.push(scanEnvelope({...job,records,dims,locations},(k,i,a,b)=>{
    buf[k][2*i]=a;buf[k][2*i+1]=b;
 }));
 for(const k of ["centres","edges","table"])process.stdout.write(Buffer.from(buf[k].buffer));
}
process.stdout.write(JSON.stringify(reports));
"""
case='CS23-9226'
folder=ROOT/sys.argv[1]
g=load('src/guided_catalog.js')['catalog'][PAIRS[case][0]]
study=json.loads((ROOT/'atlas_tail.json').read_text())
assert study['source']==hashes()
rows=study['cases'][case]['rows']
jobs=[]
for r in rows:
    extra=json.loads((folder/f"browser_{r['edgeIndex']}.json").read_text())
    assert all(extra[k]==r[k] for k in ['params','selected','edgeIndex','pitches'])
    bounds={}
    for k in r['pitches']:
        values=[s[k] for s in r['baseline']]+[s['cases'][k] for s in r['sites']+extra['sites']]
        bounds[k]=dict(low=min(v['low'] for v in values),high=max(v['high'] for v in values))
    jobs.append(dict(bounds=bounds,index=r['edgeIndex'],selected=r['selected'],params=r['params'],pitches=r['pitches']))
raw=fetch(case,'am')
header,data=raw.split(b'\n# Data section follows\n@1\n',1)
size=int(re.search(rb'byte Labels \} @1\(HxByteRLE,(\d+)\)',header)[1])
blob=subprocess.check_output(['node','-e',program,json.dumps(dict(g,jobs=jobs))],input=data[:size],cwd=ROOT)
print('Search finished. Opening reference values.',flush=True)
ref=json.loads((ROOT/'whole_grid.json').read_text())
assert all(sha256(resolve(f).read_bytes()).hexdigest()==v for f,v in ref['files'].items())
offset=16*3*sum(r['total'] for r in rows)
reports=json.loads(blob[offset:])
pos=0
for j,(r,report) in enumerate(zip(rows,reports,strict=True)):
    assert report['faces']==r['total']
    for k in ['centres','edges','table']:
        c=report['cases'][k]
        base=ref['results'][j]['cases'][k]
        with np.load(folder/(k+str(j)+'.npz')) as f:v=f['values']
        assert sha256(v.tobytes()).hexdigest()==base['valuesDigest']
        low,high=np.frombuffer(blob,dtype='<f8',offset=pos,count=2*len(v)).reshape(-1,2).T
        pos+=16*len(v)
        margin=np.minimum(v-low,high-v)
        assert np.all(margin>=0) and sum(c['counts'])==len(v)
        b=report['bounds'][k]
        assert all(b[q]==base['ranges']['combined'][q] for q in ('low','high'))
        actual=set(np.flatnonzero((v<b['low'])|(v>b['high']))+1)
        found={s['face'] for s in c['outside']}
        possible={s['face'] for s in c['ambiguous']}
        assert found<=actual<=found|possible
        c['referenceMinimumMargin']=float(margin.min())
        c['referenceMisses']=len(actual-found)
        print(r['pair'],k,len(actual),len(found),len(possible),c['counts'],flush=True)
assert pos==offset
files=['src/envelope_scan.js','src/envelope_scan_check.py','whole_grid.json','atlas_tail.json']
out=dict(reports=reports,files={n:sha256((ROOT/n).read_bytes()).hexdigest() for n in files})
path=ROOT/'envelope_scan.json'
text=json.dumps(out,sort_keys=True,indent=1)+'\n'
if path.exists():
    if path.read_text()!=text:raise ValueError('Evidence changed')
else:
    with path.open('x',newline='\n') as f:f.write(text)
