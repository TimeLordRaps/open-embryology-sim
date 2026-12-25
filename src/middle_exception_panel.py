"""Deterministic exploratory panel. Never counted as an independent random check."""
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import hashlib, json, subprocess
from atlas_6524 import read, PINS
from atlas_boundary import ROOT,load
from atlas_spacing import scenarios

program=r"""
const {middleComponents}=require('./middle_components');
const {middlePayload,indexSections}=require('./middle_index');
const {slices}=require('./slice_decode');
const {middleCrop,middleInterfaces}=require('./middle_gradient');
const {middleAdaptiveSurvey}=require('./middle_survey');
const {middleAdaptive}=require('./middle_bounds');
const {dims,entries,pitches}=JSON.parse(process.argv[1]);
const {result}=indexSections(middlePayload(require('fs').readFileSync(0)),dims,entries,slices);
const graph=middleComponents(result,dims),selected=74;
const {index}=middleInterfaces(graph,selected)[0];
const locations=graph.locations[index];
const survey=middleAdaptiveSurvey(locations,dims,pitches);
const params={a:1,b:0,ka:0,kb:0,speed:1,seconds:5};
function probe(face){
 const extract=w=>middleCrop(result,dims,graph,selected,w,index,face);
 const {axis,centre,pair}=extract(7);
 const adaptive=middleAdaptive(extract,dims,selected,pitches,params);
 const cases={};
 for(const [key,row] of Object.entries(adaptive.cases)){
   const last=row.history.at(-1);
   const r=last.intervals.find(t=>t.label!==selected);
   cases[key]={low:r.low,high:r.high,width:last.shape[0],status:row.status};
 }
 return {face,centre,axis,pair,cases};
}
const reference=survey.sites.map(s=>probe(s.face)),bounds={};
for(const key of Object.keys(pitches)){
 const r=reference.map(x=>x.cases[key]);
 bounds[key]={low:Math.min(...r.map(t=>t.low)),high:Math.max(...r.map(t=>t.high))};
}
const excluded=new Set(reference.map(r=>r.face));
const exceptions=[];
let checked=0,ambiguous=0;
for(let face=256;face<=locations.length;face+=512){
 if(excluded.has(face))continue;
 checked++;
 const row=probe(face);
 let possible=false;
 const outside=[];
 for(const [key,b] of Object.entries(bounds)){
   const r=row.cases[key];
   if(r.low>b.high||r.high<b.low)outside.push(key);
   if(r.low<b.low||r.high>b.high)possible=true;
 }
 if(outside.length)exceptions.push({...row,outside});
 else if(possible)ambiguous++;
}
console.log(JSON.stringify({selected,index,params,pitches,total:locations.length,training:reference.map(s=>s.face),
 bounds,checked,ambiguous,exceptions}));
"""
raw=read('am')
g=load('src/guided_middle.js')['catalog'][PINS['am']]
g['pitches']={key:list(v) for key,v in scenarios(raw,g['dims'],'CS18-6524').items()}
print('Indexing and probing fixed face ordinals',flush=True)
record=json.loads(subprocess.check_output(['node','-e',program,json.dumps(g)],input=raw,cwd=ROOT))
record['scope']='Exploratory synthetic tracer. Start at face 256, stride 512, omit geometric sites. No prevalence inference. Concentrations in micromoles per litre.'
record['inputs']=PINS
record['files']={name:hashlib.sha256(resolve(name).read_bytes()).hexdigest() for name in
 ['src/middle_components.js','src/middle_index.js','src/middle_gradient.js','src/middle_survey.js','src/middle_bounds.js','src/guided_middle.js','src/slice_decode.js','src/middle_exception_panel.py']}
print(record['bounds'],record['checked'],record['ambiguous'],len(record['exceptions']),record['exceptions'][:1],flush=True)
path=ROOT/'middle_exception_panel.json'
content=json.dumps(record,sort_keys=True,indent=2)+'\n'
if path.exists():
    if path.read_text()!=content:
        raise ValueError('panel changed')
else:
    with path.open('x',encoding='utf8',newline='\n') as output:
        output.write(content)
