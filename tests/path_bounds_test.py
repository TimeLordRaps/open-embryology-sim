"""Exhaust all binary two-column stacks through four intervals."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from itertools import product
from atlas_path import schedule, replay, classify, observe, load, ROOT
import json, subprocess
import numpy as np

js = """
const {sectionPath}=require('./src/section_path'),{diffuseField}=require('./src/voxel_transport');
console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(([a,d])=>
 sectionPath(a,[2,1,d],[0,0,1],1,2,[0,d-1],[2,2,2],diffuseField).evidence)))
"""
# Every choice must depend only on already revealed faces.
for gap in (2,4,8):
    for areas in product((1,2),repeat=gap+1):
        remaining=set(range(1,gap))
        order=schedule(gap,areas.__getitem__,'adaptive')
        for i,k in enumerate(order):
            left,right=min(remaining)-1,max(remaining)+1
            assert k==(left+1 if areas[left]<=areas[right] else right-1)
            alternate=list(areas)
            for hidden in remaining:
                alternate[hidden]=3-areas[hidden]
            assert schedule(gap,alternate.__getitem__,'adaptive')[:i+1]==order[:i+1]
            remaining.remove(k)
        assert not remaining
assert schedule(8,None,'middle')==[4,2,6,1,3,5,7]
assert schedule(8,None,'alternate')==[1,7,2,6,3,5,4]
cases=[]
truth={}
for d in range(2,6):
    for a in product((0,1),repeat=2*d):
        if not any(a[:2]) or not any(a[-2:]):
            continue
        m=np.array(a,bool).reshape(d,1,2)
        key=classify(m)
        stats={}
        if d in (3,5):
            observe(m,key,stats)
        keys=[]
        for k in [None,*range(1,d-1)]:
            identity=(d,a[:2],a[-2:],k,a[2*k:2*k+2] if k else None)
            truth.setdefault(identity,set()).add(key in ('kept','lost'))
            keys.append(identity)
        cases.append((a,d,keys,stats))
rows=json.loads(subprocess.check_output(['node','-e',js],cwd=ROOT,text=True,
    input=json.dumps([c[:2] for c in cases])))
for (a,d,keys,stats),r in zip(cases,rows,strict=True):
    if d>2:
        m=np.array(a,bool).reshape(d,1,2)
        bins={}
        replay(m,classify(m),bins)
        seen={0,d-1}
        left,right=0,d-1
        for step in r['adaptive']:
            l,h=m[left].sum(),m[right].sum()
            assert (step['lowerCells'],step['upperCells'])==(l,h)
            if l<=h:
                left+=1
                assert step['plane']==left
            else:
                right-=1
                assert step['plane']==right
            seen.add(step['plane'])
            possible=set()
            for bits in product((0,1),repeat=2*(d-len(seen))):
                trial=m.copy()
                trial[[i for i in range(d) if i not in seen]]=np.array(bits).reshape(-1,1,2)
                possible.add(classify(trial) in ('kept','lost'))
            assert step['status']==('UNKNOWN' if len(possible)>1 else 'CONNECTED' if True in possible else 'DISCONNECTED')
        assert r['adaptive'][-1]['status']!='UNKNOWN'
        assert all(t['status']=='UNKNOWN' for t in r['adaptive'][:-1])
        assert bins['adaptive'][len(r['adaptive'])-1]==1
    assert [x['plane'] for x in r['oneMore']]==list(range(1,d-1))
    for identity,status in zip(keys,[r['endpoints']]+[x['status'] for x in r['oneMore']],strict=True):
        possible=truth[identity]
        expected='UNKNOWN' if len(possible)>1 else 'CONNECTED' if True in possible else 'DISCONNECTED'
        assert status==expected,(identity,status,expected)
        k=identity[3]
        if k in stats:
            assert stats[k][expected.lower()]==1
print('PASS',len(cases),'stacks',len(truth),'distinct observations')
for g in ['2','4','8']:
    rows=[r for groups in load('atlas_paths.js').values() for r in groups[g].values()]
    print(g,sum(r['bridge'] for r in rows),[(k,sum(r.get('observations',{}).get(k,{}).get('bridgesExcluded',0) for r in rows)) for k in sorted({'1',str(int(g)//2),str(int(g)-1)})])
