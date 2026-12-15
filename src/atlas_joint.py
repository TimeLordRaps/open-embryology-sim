"""Replay uncertainty across the three declared discrete spacing scenarios."""
from atlas_spacing import ROOT,extract,load,read,fetch,np,json,sha256,fingerprints
from atlas_transport import hashes
from numba import njit
from scipy.stats import skellam
from math import exp,sqrt

@njit
def paired(state,rates):
    # 0 absent, 1 present, 2 hidden. Both end faces must be known.
    n=state.size
    area=state.shape[1]*state.shape[2]
    flat=state.ravel()
    a=np.zeros(n)
    b=np.zeros(n)
    a[:area]=flat[:area]
    b[-area:]=flat[-area:]
    sources=a.sum()
    rate=2*rates.sum()
    weights=np.exp(-rate*np.array([1.,60.]))
    ans=np.zeros(2)
    strides=(area,state.shape[2],1)
    ii=np.empty(n*6,np.int64)
    jj=np.empty_like(ii)
    pp=np.empty(n*6)
    k=0
    for i in range(n):
        if not flat[i]:continue
        for d in range(3):
            c=(i//strides[d])%state.shape[d]
            for sign in (-1,1):
                if 0<=c+sign<state.shape[d]:
                    j=i+sign*strides[d]
                    if flat[j]:
                        ii[k],jj[k],pp[k]=i,j,rates[d]/rate
                        k+=1
    for t in range(901):
        ans+=weights*min(a[-area:].sum(),b[:area].sum())/sources
        weights[0]*=rate/(t+1)
        weights[1]*=60*rate/(t+1)
        if t+2>60*rate and weights.max()/(1-60*rate/(t+2))<1e-13:
            return ans
        u,v=a.copy(),b.copy()
        for e in range(k):
            i,j=ii[e],jj[e]
            if flat[j]==1 or a[j]>a[i]:u[i]+=pp[e]*(a[j]-a[i])
            if flat[j]==1 or b[j]>b[i]:v[i]+=pp[e]*(b[j]-b[i])
        a,b=u,v
    raise ValueError('tail')

def upper(state,pitch):
    rates=10/np.square(np.array(pitch[::-1],float))
    if not (0<rates.sum()*120<500):raise ValueError('rate')
    ratio=sqrt(state[-1].sum()/state[0].sum())
    half=rates.sum()*np.array([1.,60.])
    dist=2*skellam.sf(len(state)-2,half,half)
    return np.minimum(1,np.minimum(paired(state,rates),ratio*np.minimum(.5,dist))+1e-11)

def pins():
    return {f:sha256((ROOT/f).read_bytes()).hexdigest() for f in ('src/atlas_joint.py','src/atlas_spacing.js','src/atlas_transport.js')}

if __name__=='__main__':
    source=pins()
    sp=load('src/atlas_spacing.js')
    tr=load('src/atlas_transport.js')
    assert fingerprints()==sp['source'] and hashes()==tr['source']
    meta=load('src/section_errors.js')
    meta['CS18-6524']=load('src/section_middle.js')
    out={}
    for case,info in meta.items():
        print(case,flush=True)
        masks=extract(read('tif') if case.endswith('6524') else fetch(case,'tif'),info,load('src/atlas_paths.js')[case])
        c=sp['cases'][case]
        for (g,name,kind),mask in masks.items():
            a=c['values'][g][name][kind]
            replay=tr['cases'][case][g][name][kind]
            assert a['origin']==replay['origin']
            state=np.full(mask.shape,2,np.uint8)
            state[0],state[-1]=mask[0],mask[-1]
            steps=[]
            for step in replay['trace']:
                k=step['plane']
                if k is not None:state[k]=mask[k]
                bounds={}
                for key,pitch in c['pitches'].items():
                    ref=np.array(a['results'][key])
                    u=upper(state,pitch)
                    if not np.all(ref<=u+1e-12):raise ValueError((case,g,name,kind,k,key,ref,u))
                    if not (state==2).any() and not np.allclose(ref,u,atol=2e-11,rtol=0):raise ValueError('full grid')
                    if step['upper']==0:
                        if ref.max()>1e-12:raise ValueError('disconnection')
                        u[:]=0
                    bounds[key]=u.tolist()
                steps.append(dict(offset=k,bounds=bounds))
            out.setdefault(case,{}).setdefault(g,{}).setdefault(name,{})[kind]=dict(origin=a['origin'],steps=steps)
    assert source==pins()
    (ROOT/'src/atlas_joint.js').write_text('const atlasJoint='+json.dumps(dict(source=source,cases=out),separators=(',',':'))+';\n')
