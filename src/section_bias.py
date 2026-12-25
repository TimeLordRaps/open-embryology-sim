"""Shared landmark translation along the selected file axis. No grid clipping of landmarks."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from section_sensitivity import (ROOT,load,profiles,anchors,centre,plan,project,boundaries,
                                 evaluate,np,json,sha256,axis_for)
from section_registration import fit

OFFSETS=(-5,-3,-1,0,1,3,5)

def mappings(train,landmarks,name,axis):
    keys=anchors(landmarks,name)
    b=np.stack([landmarks[k] for k in keys])
    result=[]
    for source in train:
        order,sign,shift=fit(np.stack([centre(source[k]) for k in keys]),b)
        result.append((source[name][order[axis]],sign[axis],shift[axis]))
    return result

def partitions(transforms,n,percent):
    # Translation is fitted by mean residual. A shared shift adds exactly to it.
    shifted=[]
    spread=[]
    for p,sign,base in transforms:
        x=base+percent/100
        shifted.append(project(p,sign,x,n)[0])
        spread.append(np.mean([project(p,sign,x+v/100,n)[0] for v in range(-5,6)],axis=0))
    return boundaries(shifted,n),boundaries(spread,n)

def main():
    grids={**load('section_errors.js'),'CS18-6524':load('section_middle.js')}
    prior=load('section_sensitivity.js')
    data={k:profiles(k,g) for k,g in grids.items()}
    scores={}
    discrepancies=[]
    for key,g in grids.items():
        others=[k for k in grids if k!=key]
        train=[data[k] for k in others]
        scores[key]={}
        for name,axes in data[key].items():
            i=axis_for([grids[k] for k in others],name)
            p=axes[i]
            marks={k:centre(data[key][k]) for k in anchors(data[key],name)}
            transforms=mappings(train,marks,name,i)
            runs={}
            for v in OFFSETS:
                cuts,spread=partitions(transforms,len(p),v)
                measured={k:c+np.eye(3)[i]*v/100 for k,c in marks.items()}
                direct=plan(train,measured,name,g['dims'])[0][i]
                refit=mappings(train,measured,name,i)
                for (p0,s0,x0),(p1,s1,x1) in zip(transforms,refit):
                    np.testing.assert_array_equal(p0,p1)
                    assert s0==s1 and abs(x1-x0-v/100)<1e-12
                if not np.array_equal(cuts,direct):
                    discrepancies.append([key,name,v,int(max(abs(cuts-direct))),evaluate(p,direct)])
                runs[v]=[evaluate(p,cuts),evaluate(p,spread)]
            old=prior['scores'][key][name]
            if old['axis']!=i or old['aligned']!=runs[0][0]:raise ValueError('baseline drift')
            scores[key][name]=dict(axis=i,runs=runs)
        print(key,'checked',flush=True)
    result=dict(input=sha256(derived_bytes('section_sensitivity.js')).hexdigest(),
                discrepancies=discrepancies,sources=prior['sources'],scores=scores)
    (ROOT/'src/section_bias.js').write_text('const sectionBias='+json.dumps(result,separators=(',',':'))+';\n')

if __name__=='__main__':main()
