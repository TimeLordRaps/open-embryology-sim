"""Matched resampling and bounded landmark perturbations. Only aggregate errors leave memory."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from section_registration import ROOT, load, profiles, anchors, centre, plan, project, boundaries, evaluate, np, json, sha256

RUNS=32
SEED=6524836
LEVELS=(1,5)

def axis_for(training,name):
    return min(range(3),key=lambda i:max(g['labels'][name]['budget'][i][0][0] for g in training))

def control(train,name,axis,n):
    return boundaries([project(s[name][axis],1,0,n)[0] for s in train],n)

def jitter(centres,noise,percent):
    if set(centres)!=set(noise) or percent not in (0,*LEVELS):
        raise ValueError('invalid perturbation')
    return {k:np.clip(c+noise[k]*percent/100,0,1) for k,c in centres.items()}

def main():
    grids={**load('src/section_errors.js'),'CS18-6524':load('src/section_middle.js')}
    prior=load('src/section_registration.js')
    data={k:profiles(k,g) for k,g in grids.items()}
    rng=np.random.default_rng(SEED)
    out={}
    for key,g in grids.items():
        others=[k for k in grids if k!=key]
        train=[data[k] for k in others]
        names=sorted(data[key])
        fields=[{k:rng.uniform(-1,1,3) for k in names} for _ in range(RUNS)]
        out[key]={}
        for name in names:
            i=axis_for([grids[k] for k in others],name)
            p=data[key][name][i]
            landmarks={k:centre(data[key][k]) for k in anchors(names,name)}
            cuts,_,_=plan(train,landmarks,name,g['dims'])
            aligned=evaluate(p,cuts[i])
            if aligned!=prior['scores'][key][name]['axes'][i]:raise ValueError('alignment drift')
            row=dict(axis=i,matched=evaluate(p,control(train,name,i,len(p))),aligned=aligned)
            for level in LEVELS:
                runs=[]
                for field in fields:
                    b=jitter(landmarks,{k:field[k] for k in landmarks},level)
                    noisy,_,_=plan(train,b,name,g['dims'])
                    runs.append(evaluate(p,noisy[i]))
                row[str(level)]=np.mean(runs,axis=0).round(6).tolist()
            out[key][name]=row
        print(key,'finished',flush=True)
    result=dict(inputs={f:sha256(resolve(f).read_bytes()).hexdigest() for f in
                ['src/section_registration.js','src/section_target.js','src/section_errors.js','src/section_middle.js']},
                sources=prior['sources'],seed=SEED,runs=RUNS,scores=out)
    (ROOT/'src/section_sensitivity.js').write_text('const sectionSensitivity='+json.dumps(result,separators=(',',':'))+';\n')

if __name__=='__main__':main()
