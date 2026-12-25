"""Landmark-guided section placement in fractional file coordinates."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from itertools import permutations, product
from section_target import ROOT, load, profiles, boundaries, evaluate, np, json, sha256

PAIRS=[{'Heart_lumen','Myocardium'},{'Neural_tube','Neural_canal'}]

def anchors(names,target):
    skip=next((pair for pair in PAIRS if target in pair),{target})
    return sorted(set(names)-skip)

def centre(axes):
    return np.array([((np.arange(len(p))+.5)@p)/(len(p)*p.sum()) for p in axes])

def fit(a,b):
    if a.shape!=b.shape or a.ndim!=2 or a.shape[1]!=3 or len(a)<4 or not np.isfinite([a,b]).all():
        raise ValueError('invalid landmarks')
    if min(np.linalg.matrix_rank(t-t.mean(0)) for t in (a,b))<3:
        raise ValueError('degenerate landmarks')
    candidates=[]
    for order in permutations(range(3)):
        for sign in product([1,-1],repeat=3):
            delta=b-a[:,order]*sign
            shift=delta.mean(0)
            candidates.append((float(np.sum((delta-shift)**2)),order,sign,shift))
    candidates.sort(key=lambda x:x[0])
    if candidates[1][0]-candidates[0][0]<1e-12:
        raise ValueError('ambiguous orientation')
    return candidates[0][1:]

def project(p,direction,offset,n):
    # Transport cell-centre mass linearly to neighbouring grid centres.
    x=((np.arange(len(p))+.5)/len(p)*direction+offset)*n-.5
    outside=float(p[(x<-.5)|(x>n-.5)].sum()/p.sum())
    x=np.clip(x,0,n-1)
    lo=x.astype(int)
    frac=x-lo
    out=np.bincount(lo,p*(1-frac),minlength=n)+np.bincount(np.minimum(lo+1,n-1),p*frac,minlength=n)
    if not np.isclose(out.sum(),p.sum(),rtol=1e-12):raise ArithmeticError('lost mass')
    return out,outside

def plan(training,landmarks,name,dims):
    keep=anchors(landmarks,name)
    b=np.stack([landmarks[k] for k in keep])
    mapped=[[],[],[]]
    predictions=[]
    clipped=[]
    for src in training:
        order,sign,shift=fit(np.stack([centre(src[k]) for k in keep]),b)
        c=centre(src[name])
        predictions.append([c,c[list(order)]*sign+shift])
        for i,n in enumerate(dims):
            p,loss=project(src[name][order[i]],sign[i],shift[i],n)
            mapped[i].append(p)
            clipped.append(loss)
    return [boundaries(m,n) for m,n in zip(mapped,dims)],np.mean(predictions,axis=0),max(clipped)

def main():
    grids={**load('section_errors.js'),'CS18-6524':load('section_middle.js')}
    baseline=load('section_target.js')
    data={key:profiles(key,g) for key,g in grids.items()}
    scores={}
    for key,g in grids.items():
        scores[key]={}
        train=[v for k,v in data.items() if k!=key]
        for name,axes in data[key].items():
            landmarks={k:centre(data[key][k]) for k in anchors(data[key],name)}
            cuts,pred,clip=plan(train,landmarks,name,g['dims'])
            original=[evaluate(p,boundaries([s[name][i] for s in train],len(p))) for i,p in enumerate(axes)]
            if original!=baseline['scores'][key][name]:raise ArithmeticError('baseline drift')
            scores[key][name]=dict(axes=[evaluate(p,c) for p,c in zip(axes,cuts)],
                distance=np.linalg.norm(pred-centre(axes),axis=1).round(8).tolist(),
                landmarks=len(landmarks),outside=round(clip,8))
    out=dict(input=sha256(derived_bytes('section_target.js')).hexdigest(),sources=baseline['sources'],scores=scores)
    (ROOT/'src/section_registration.js').write_text('const sectionRegistration='+json.dumps(out,separators=(',',':'))+';\n')

if __name__=='__main__':main()
