"""Dense reference checks for adaptive reverse walks on small non-atlas grids."""
import json,subprocess
from pathlib import Path
import numpy as np
from scipy.linalg import expm
ROOT=Path(__file__).resolve().parent.parent
program=r"""
const {scanEnvelope}=require('./src/envelope_scan');
const {indexSections}=require('./src/middle_index');
const jobs=JSON.parse(require('fs').readFileSync(0,'utf8'));
const results=jobs.map(job=>{
 const {result:records}=indexSections(job.grid,job.dims,{1:{axis:0},2:{axis:1},3:{axis:2}},
    (grid,n,d,f)=>{for(let i=0;i<d;i++)f(grid.slice(i*n,(i+1)*n),i)});
 const spans={centres:[],edges:[],table:[]};
 const answer=scanEnvelope({...job,records},(k,i,low,high)=>spans[k].push([low,high]));
 return {spans,cases:answer.cases};
});
console.log(JSON.stringify(results));
"""
def execute(jobs):
    return json.loads(subprocess.check_output(['node','-e',program],cwd=ROOT,input=json.dumps(jobs).encode(),stderr=subprocess.PIPE))

rng=np.random.default_rng(812)
jobs=[]
refs=[]
for trial in range(48):
    w,h,d=4,3,3
    n=w*h*d
    grid=rng.integers(0,4,n)
    grid[:4]=[1,2,0,3]
    source=1+trial%2
    contacts=[]
    links=[]
    recipients=[]
    for i in range(n):
        for axis,(stride,extent) in enumerate([(1,w),(w,h),(w*h,d)]):
            j=i-stride
            if (i//stride)%extent==0 or not grid[i] or not grid[j]:continue
            links.append((i,j,axis))
            if (grid[i]==source)!=(grid[j]==source):
                contacts.append(3*i+axis)
                recipients.append(j if grid[i]==source else i)
    pitches=dict(centres=[3.,3.,3.],edges=[8.,2.,12.],table=[9.,7.,4.])
    seconds=0 if trial==0 else (1 if trial<24 else 3)
    params=dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=seconds)
    bounds={}
    ref={}
    for key,pitch in pitches.items():
        op=np.zeros((n,n))
        for i,j,axis in links:
            op[i,j]=op[j,i]=1/pitch[axis]
        op-=np.diag(op.sum(axis=1))
        values=(expm(seconds*op)@(grid==source))[recipients]
        ref[key]=values
        low,high=[(0.,1.),(.08,.28),(float(values[0]),float(values[0]))][trial%3]
        bounds[key]=dict(low=low,high=high)
    jobs.append(dict(grid=grid.tolist(),dims=[w,h,d],locations=contacts,selected=source,
                     params=params,pitches=pitches,bounds=bounds))
    refs.append(ref)
count=0
for j,(job,ref,answer) in enumerate(zip(jobs,refs,execute(jobs),strict=True)):
    for key,v in ref.items():
        low,high=np.array(answer['spans'][key]).T
        assert np.all((low<=v)&(v<=high))
        b=job['bounds'][key]
        c=answer['cases'][key]
        outside=set(np.flatnonzero((high<b['low'])|(low>b['high']))+1)
        inside=set(np.flatnonzero((low>=b['low'])&(high<=b['high']))+1)
        assert outside=={s['face'] for s in c['outside']}
        assert set(range(1,len(v)+1))-outside-inside=={s['face'] for s in c['ambiguous']}
        assert sum(c['counts'])==len(v) and len(c['counts'])==(17 if j<24 else 25)
        if j%3==2:assert 1 in {s['face'] for s in c['ambiguous']}
        if j%3==0:assert c['counts'][1]==len(v)
        count+=len(v)
for patch,reason in [(dict(locations=[0]),b'Invalid contact'),
                     (dict(params=dict(jobs[1]['params'],seconds=5)),b'mean jump count'),
                     (dict(selected=0),b'Unsupported grid')]:
    try:execute([{**jobs[1],**patch}])
    except subprocess.CalledProcessError as error:
        assert reason in error.stderr
        continue
    raise AssertionError('invalid input accepted')
print('PASS',count,'dense interval comparisons, threshold ambiguity and early stops')
