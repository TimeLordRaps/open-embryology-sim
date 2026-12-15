"""Run production extension and extract all interface addresses for cross-format comparison."""
from whole_grid import *
from atlas_tail import subprocess,re
program=r"""
const fs=require('fs'),vm=require('vm');
const {indexSections}=require('./middle_index');
const {middleComponents}=require('./middle_components');
const {slices}=require('./slice_decode');
const {dims,entries}=JSON.parse(process.argv[1]);
const {result:records}=indexSections(fs.readFileSync(0),dims,entries,slices);
const graph=middleComponents(records,dims);
const context=vm.createContext({postMessage:()=>{}});
for(const file of ['middle_gradient','middle_bounds','coverage_extension','coverage_view'])
 vm.runInContext(fs.readFileSync(file+'.js','utf8'),context);
const rows=JSON.parse(fs.readFileSync('atlas_tail.json')).cases['CS23-9226'].rows;
for(const r of rows)process.stdout.write(Buffer.from(graph.locations[r.edgeIndex].buffer));
const result=rows.map(r=>context.solveExtension({graph,records,index:r.edgeIndex,dims,selected:r.selected,
  params:r.params,pitches:r.pitches,training:r.training}));
process.stdout.write(JSON.stringify(result));
"""
def production():
    raw=fetch(case,'am')
    header,data=raw.split(b'\n# Data section follows\n@1\n',1)
    size=int(re.search(rb'byte Labels \} @1\(HxByteRLE,(\d+)\)',header)[1])
    blob=subprocess.check_output(['node','-e',program,json.dumps(catalog)],input=data[:size],cwd=ROOT)
    addresses=[]
    for r in rows:
        n=8*r['total']
        addresses.append(np.frombuffer(blob[:n],dtype='<f8').astype(np.int64))
        blob=blob[n:]
    return addresses,json.loads(blob)

def collect(ids,labels):
    addresses,extended=production()
    result=[]
    for r,packed,x in zip(rows,addresses,extended,strict=True):
        assert len(np.unique(packed))==r['total']
        w,h,d=catalog['dims']
        p=packed//3
        q=p-np.array([1,w,w*h])[packed%3]
        assert np.all(q>=0) and np.all((p%w>0)|(packed%3!=0)) and np.all((p//w%h>0)|(packed%3!=1))
        a,b=ids.ravel()[p],ids.ravel()[q]
        assert min(a.min(),b.min())>=0
        assert np.all(np.minimum(labels[a],labels[b])==r['pair'][0])
        assert np.all(np.maximum(labels[a],labels[b])==r['pair'][1])
        result.append(np.where(labels[a]==r['selected'],b,a))
        runs.append(x)
    return result

runs=[]
if __name__=='__main__':
    import sys
    target=ROOT/sys.argv[1]
    for k,sets in compute(collect):
        for j,(values,error) in enumerate(sets):
            np.savez(target/(k+str(j)),values=values,error=error)
        if not (target/'runs.json').exists():
            (target/'runs.json').write_text(json.dumps(runs))
