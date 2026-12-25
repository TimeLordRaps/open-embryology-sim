"""Run the browser search on the two largest distinct candidate pairs per specimen."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_spacing import scenarios,ROOT,load,json,sha256,fetch
from atlas_stream import PAIRS
import subprocess,re

program=r"""
const fs=require('fs'),vm=require('vm');
const {indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {middleAdaptiveSurvey}=require('./middle_survey');
const {slices}=require('./slice_decode');
const {dims,entries,pitches}=JSON.parse(process.argv[1]);
const {result:records}=indexSections(fs.readFileSync(0),dims,entries,slices);
const graph=middleComponents(records,dims);
const context=vm.createContext({});
for(const file of ['middle_gradient','middle_bounds','middle_tail','middle_tail_view'])
 vm.runInContext(fs.readFileSync(file+'.js','utf8'),context);
const params={a:1,b:0,ka:0,kb:0,speed:1,seconds:5};
const pairs=new Set(),rows=[];
const order=graph.edges.map((e,i)=>i).sort((a,b)=>graph.locations[b].length-graph.locations[a].length||a-b);
for(const index of order){
 const e=graph.edges[index],pair=[graph.labels[e.i],graph.labels[e.j]].sort((a,b)=>a-b);
 if(pairs.has(pair.join()))continue;
 pairs.add(pair.join());
 const selected=pair[0],locations=graph.locations[index];
 const survey=middleAdaptiveSurvey(locations,dims,pitches);
 const training=survey.sites.map(s=>s.face);
 const search=context.middleTailRun({records,graph,index,dims,pitches,selected,params,training});
 const baseline=training.map(face=>{
   const get=w=>context.middleCrop(records,dims,graph,selected,w,index,face);
   const {cases}=context.middleAdaptive(get,dims,selected,pitches,params);
   return Object.fromEntries(Object.entries(cases).map(([k,r])=>[k,
     {...r.history.at(-1).intervals.find(v=>v.label!==selected),status:r.status}]));
 });
 rows.push({...search,pair,training,baseline,total:locations.length,stop:survey.stop});
 if(rows.length===2)break;
}
console.log(JSON.stringify(rows));
"""
files=['src/atlas_tail.py','src/atlas_spacing.py','src/atlas_stream.py','src/guided_catalog.js','src/slice_decode.js',
       'src/middle_index.js','src/middle_components.js','src/middle_survey.js','src/middle_gradient.js',
       'src/middle_bounds.js','src/middle_tail.js','src/middle_tail_view.js']
def hashes():
    return {f:sha256(resolve(f).read_bytes()).hexdigest() for f in files}

def run():
    source=hashes()
    cases={}
    for specimen,(digest,_) in PAIRS.items():
        g=load('src/guided_catalog.js')['catalog'][digest]
        assert g['specimen']==specimen
        print(specimen,flush=True)
        raw=fetch(specimen,'am')
        g['pitches']=scenarios(raw,g['dims'],specimen)
        header,data=raw.split(b'\n# Data section follows\n@1\n',1)
        size=int(re.search(rb'byte Labels \} @1\(HxByteRLE,(\d+)\)',header)[1])
        assert data[size-1:size+1]==b'\0\n'
        rows=json.loads(subprocess.check_output(['node','-e',program,json.dumps(g)],input=data[:size],cwd=ROOT))
        assert len(rows)==2
        for row in rows:
            print(row['pair'],row['total'],row['stop'],len(row['training']),row['screened'],flush=True)
            row['comparison']={}
            for k in g['pitches']:
                base=[r[k] for r in row['baseline']]
                low=min(r['low'] for r in base)
                high=max(r['high'] for r in base)
                sample=[s['cases'][k] for s in row['sites']]
                c=dict(low=low,high=high,below=sum(r['high']<low for r in sample),
                       above=sum(r['low']>high for r in sample),
                       unresolved=sum(r['status']!='WITHIN_TARGET' for r in base+sample))
                print(k,c,flush=True)
                row['comparison'][k]=c
        cases[specimen]=dict(source=digest,dims=g['dims'],rows=rows)
    assert source==hashes()
    path=ROOT/'atlas_tail.json'
    content=json.dumps(dict(source=source,cases=cases),sort_keys=True,indent=1)+'\n'
    if path.exists():
        if path.read_text()!=content:raise ValueError('changed results')
    else:
        with path.open('x',newline='\n') as f:f.write(content)

if __name__=='__main__':run()
