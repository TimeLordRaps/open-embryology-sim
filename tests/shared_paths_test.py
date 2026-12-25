"""Independent shared replay checks using a flood from the lower face."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from scipy.ndimage import binary_propagation
from shared_paths import np,load,verify,slab

data=load('shared_paths.js')
verify(data,load('atlas_paths.js'))
rng=np.random.default_rng(891)
for g in (2,4,8):
    for i in range(24):
        items=[]
        for j in range(7):
            m=rng.random((g+1,3,3))<rng.uniform(.1,.9)
            m[0,0,0]=m[g,2,2]=True
            items.append((str(j%3),m))
        result=slab(items,g)
        for policy,p in result['plans'].items():
            known={0,g}
            counts={name:0 for name in result['labels']}
            for t,k in enumerate(p['order']):
                if policy=='vote':
                    left=min(set(range(g+1))-known)-1
                    right=max(set(range(g+1))-known)+1
                    votes=[(int(m[left].sum()),int(m[right].sum())) for _,m in items]
                    assert k==(left+1 if sum(a<b for a,b in votes)>=sum(a>b for a,b in votes) else right-1)
                known.add(k)
                for name in counts:
                    counts[name]+=p['bins'][name][t]
                    determined=0
                    for label,m in items:
                        if label!=name:
                            continue
                        answers=[]
                        for default in (False,True):
                            filled=np.full_like(m,default)
                            filled[list(known)]=m[list(known)]
                            seed=np.zeros_like(m)
                            seed[0]=m[0]
                            answers.append(binary_propagation(seed,mask=filled)[-1].any())
                        determined+=int(answers[0]==answers[1])
                    assert determined==counts[name]
print('PASS independent flood and vote checks')
for g in ('4','8'):
    groups=[s for case in data.values() for s in case[g]]
    for policy in ('vote','alternate','middle'):
        bins=[row for s in groups for row in s['plans'][policy]['bins'].values()]
        print(g,policy,len(groups),sum(sum(row[:2]) for row in bins),sum(sum(row[2:]) for row in bins))
