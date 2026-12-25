"""Shadow evaluation of local screening, separate from random validation."""
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from pathlib import Path
import json, subprocess, hashlib
from atlas_6524 import read,PINS
from atlas_boundary import ROOT,load
from atlas_spacing import scenarios
base=json.loads((ROOT/'middle_exception_panel.json').read_text())
assert base['inputs']==PINS
for name,digest in base['files'].items():
    assert hashlib.sha256(resolve(name).read_bytes()).hexdigest()==digest
raw=read('am')
g=load('src/guided_middle.js')['catalog'][PINS['am']]
g['pitches']={k:list(v) for k,v in scenarios(raw,g['dims'],'CS18-6524').items()}
assert g['pitches']==base['pitches']
program=r"""
const {middleComponents}=require('./middle_components');
const {middlePayload,indexSections}=require('./middle_index');
const {slices}=require('./slice_decode');
const {middleCrop,middleInterfaces}=require('./middle_gradient');
const {middleAdaptiveSurvey}=require('./middle_survey');
const {middleAdaptive,middleContactRange}=require('./middle_bounds');
const {middleTailSites}=require('./middle_tail');
const {dims,entries,pitches}=JSON.parse(process.argv[1]);
const {result}=indexSections(middlePayload(require('fs').readFileSync(0)),dims,entries,slices);
const graph=middleComponents(result,dims),selected=74;
const {index}=middleInterfaces(graph,selected)[0];
const locations=graph.locations[index];
const training=middleAdaptiveSurvey(locations,dims,pitches).sites.map(s=>s.face);
const omit=new Set(training);
// Reserve the entire old systematic panel, including all nonexceptions.
for(let i=256;i<=locations.length;i+=512)omit.add(i);
const params={a:1,b:0,ka:0,kb:0,speed:1,seconds:5};
const crop=(face,w)=>middleCrop(result,dims,graph,selected,w,index,face);
const receiver=r=>r.intervals.find(t=>t.label!==selected);
const search=middleTailSites(locations.length,omit,face=>
 receiver(middleContactRange(crop(face,7),dims,selected,pitches.table,params)));
for(const row of search.sites){
 const get=w=>crop(row.face,w);
 const {centre,axis,pair}=get(7);
 const {cases}=middleAdaptive(get,dims,selected,pitches,params);
 Object.assign(row,{centre,axis,pair,cases:{}});
 for(const [key,r] of Object.entries(cases)){
   const {low,high}=receiver(r.history.at(-1));
   row.cases[key]={low,high,status:r.status};
 }
}
console.log(JSON.stringify({selected,index,training,params,...search}));
"""
out=json.loads(subprocess.check_output(['node','-e',program,json.dumps(g)],input=raw,cwd=ROOT))
for key in ('training','params','index','selected'):
    assert out[key]==base[key]
rows=out.pop('sites')
assert len(set(r['face'] for r in rows))==len(rows)==24
for r in rows:
    assert r['face']%512!=256 and r['face'] not in base['training']
    r['outside']=[]
    for k,v in r['cases'].items():
        b=base['bounds'][k]
        if v['high']<b['low'] or v['low']>b['high']:
            r['outside'].append(k)
for k in base['bounds']:
    print(k,min(r['cases'][k]['high'] for r in rows),max(r['cases'][k]['low'] for r in rows),
          sum(k in r['outside'] for r in rows))
print('screened',out['screened'])
out.update({k:base[k] for k in ('inputs','bounds','pitches','files')})
out['files'].update({n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in ('src/middle_tail.js','src/middle_tail.py')})
out.update(exceptions=[r for r in rows if r['outside']],remaining=[r for r in rows if not r['outside']],
           scope='Targeted synthetic search only. No prevalence inference. Concentrations in micromoles per litre.')
path=ROOT/'middle_tail.json'
content=json.dumps(out,indent=2,sort_keys=True)+'\n'
if path.exists():
    if path.read_text()!=content:raise ValueError('Search changed')
else:
    with path.open('x',newline='\n') as f:f.write(content)
