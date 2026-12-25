"""Time tracing only. Sources and decoded grids remain in memory."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import re, json, subprocess, sys
from atlas_boundary import ROOT,fetch
from atlas_6524 import read

script=r"""
const {indexSections}=require('./middle_index'),{slices}=require('./slice_decode');
const {obliqueFrame}=require('./stage_oblique'),assert=require('node:assert/strict');
const {dims,entries,specimen}=JSON.parse(process.argv[1]);
const runs=indexSections(require('fs').readFileSync(0),dims,entries,slices).result;
const tissues=Object.entries(runs).map(([code,runs])=>({code,runs}));
const settings={dims,extent:dims,tissues,keep:dims[2],yaw:.62,tilt:-.4};
function timed(skip,width=800,height=500){
 const start=performance.now();
 const frame=obliqueFrame({...settings,skip,width,height});
 return {frame,ms:Math.round(performance.now()-start)};
}
const fine=process.argv[3]==='fine';
const render=skip=>fine?timed(skip,2400,1500):timed(skip);
const base=render(false);
console.log(specimen,'baseline',base.ms,'milliseconds',base.frame.visible,'hits');
if(process.argv[2]==='compare'){
 const fast=render(true);
 function check(a,b){
   for(const field of ['codes','hits','distance'])
     assert.ok(Buffer.from(a.frame[field].buffer).equals(Buffer.from(b.frame[field].buffer)),field);
 }
 check(base,fast);
 const quick=[],slow=[];
 for(let i=0;i<3;i++){
   const a=render(i%2===0),b=render(i%2!==0);
   check(a,b);
   quick.push((i%2===0?a:b).ms);slow.push((i%2===0?b:a).ms);
 }
 console.log(specimen,'PASS identical frames, milliseconds',JSON.stringify({slow,quick}));
}
"""
if __name__=='__main__':
    for name in ('src/guided_catalog.js','src/guided_middle.js'):
        raw=resolve(name).read_text(encoding='utf8')
        catalog=json.JSONDecoder().raw_decode(raw[raw.index('{'):])[0]['catalog']
        for item in catalog.values():
            case=item['specimen']
            source=read('am') if case=='CS18-6524' else fetch(case,'am')
            header,payload=source.split(b'# Data section follows\n@1\n',1)
            length=int(re.search(rb'byte Labels.*HxByteRLE,(\d+)',header)[1])
            data=payload[:length]
            subprocess.run(['node','-e',script,json.dumps(item),'baseline' if '--baseline' in sys.argv else 'compare',
                            'fine' if '--fine' in sys.argv else 'standard'],
                           input=data,cwd=ROOT,check=True)
