"""Compare extrapolated tissue grids with later templates, scoring only after prediction."""
import subprocess
import numpy as np
from brain_joint_time_test import invariants
from brain_time_test import template,root,dice,GRID_JS

script=GRID_JS+r"""
const fs=require('fs'),vm=require('vm');
for(const name of ['brain_centres','brain_weeks','brain_trend','brain_scale','brain_field','brain_points','brain_constrain'])
 vm.runInThisContext((Object.hasOwn(require('./src/derived_registry'),name+'.js')?require('./src/derived').derivedSource(name+'.js'):fs.readFileSync('src/'+name+'.js','utf8')));
const w=+process.argv[1],h=+process.argv[2];
const result=forecastTissue(new Uint8Array(fs.readFileSync(0)),i=>{
 if(i>w)throw Error('Future access');
 return (brainCentres[i]??brainWeeks[i]).centres;
},w,h,brainWeeks[w].step);
const hist=new Uint32Array(10);
let changes=0;
result.data.forEach((v,i)=>{hist[v]++;changes+=+(v!==result.uniform[i])});
require('node:assert/strict').deepEqual(hist,result.counts);
require('node:assert/strict').equal(changes,result.changed);
process.stdout.write(Buffer.from(new Float64Array([result.factor]).buffer));
process.stdout.write(result.uniform);
process.stdout.write(result.data);
"""
if __name__=='__main__':
    maps={w:template(w) for w in range(26,39)}
    for h in (1,2,4):
        scores=[]
        for w in range(26,39-h):
            a=maps[w]
            raw=subprocess.check_output(['node','-e',script,str(w),str(h)],input=a.tobytes(),cwd=root)
            factor=np.frombuffer(raw,'<f8',count=1)[0]
            b,local=np.frombuffer(raw,np.uint8,offset=8).reshape(2,*a.shape)
            assert invariants(a)==invariants(local)
            indices=[]
            for n in a.shape:
                centre=(n-1)/2
                j=np.floor(centre+(np.arange(n)-centre)/factor+.5).astype(int)
                assert set(np.diff(j))<={0,1}
                indices.append(j)
            np.testing.assert_array_equal(a[np.ix_(*indices)],b)
            truth=maps[w+h]
            scores.append([[dice(v==c,truth==c) for v in (a,b,local)] for c in range(1,10) if c!=4])
        values=np.array(scores)
        print(h,values.mean(axis=(0,1)),len(scores),"windows, worse cases",np.sum(values[:,:,2]<values[:,:,1]),flush=True)
