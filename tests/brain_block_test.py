"""Forward comparison for all adjacent weeks, using stored regional centres."""
import subprocess,json
import numpy as np
from brain_time_test import template,root,GRID_JS

script=GRID_JS+r"""
const fs=require("fs"),vm=require("vm"),assert=require("node:assert/strict");
for(const name of ["brain_weeks","brain_centres","brain_warp","brain_points"])
 vm.runInThisContext((Object.hasOwn(require('./src/derived_registry'),name+'.js')?require('./src/derived').derivedSource(name+'.js'):fs.readFileSync('src/'+name+'.js',"utf8")));
const w=Number(process.argv[1]),raw=fs.readFileSync(0),half=raw.length/2;
const from=atlasMarginals(raw.subarray(0,half)),to=atlasMarginals(raw.subarray(half));
const ref=i=>brainCentres[i]??brainWeeks[i];
for(const i of [w,w+1])assert.equal(ref(i).pin,brainWeeks[i].pin);
const a=ref(w).centres,b=ref(w+1).centres;
const run=targets=>atlasCentreErrors(a,targets,from,to,brainWeeks[w+1].step);
const rows=run(b);
assert.equal(rows.length,84);
const middle=brainGrid().dims.map(n=>(n-1)/2);  // grid centre; the grid from the file header
const side=code=>a[code].map((x,i)=>x>=middle[i]).join(",");
let sensitive=0;
for(const block of new Set(rows.map(r=>side(r.code)))){
 const members=rows.filter(r=>side(r.code)===block);
 const changed={...b};
 for(const r of members.slice(1))changed[r.code]=[1,1,1];
 const probe=members[0],test=run(changed).find(r=>r.code===probe.code);
 assert.equal(test.blocked,probe.blocked);
 if(test.local!==probe.local)sensitive++;
}
assert.ok(sensitive>0);
console.log(JSON.stringify(rows.map(r=>[r.after,r.local,r.buffered,r.blocked])));
"""
if __name__=="__main__":
    a=template(23)
    rows=[]
    for w in range(23,38):
        b=template(w+1)
        raw=subprocess.check_output(["node","-e",script,str(w)],cwd=root,input=a.tobytes()+b.tobytes())
        rows.append(json.loads(raw))
        a=b
    values=np.array(rows,dtype=float)
    assert values.shape==(15,84,4) and np.isfinite(values).all()
    print("Global, individual, radius, octant mean millimetres",values.mean(axis=(0,1)))
    print("Worse than global",np.sum(values>values[:,:,:1],axis=(0,1)))
    means=values.mean(axis=1)
    print("Weeks with lower mean",np.sum(means<means[:,:1],axis=0))
