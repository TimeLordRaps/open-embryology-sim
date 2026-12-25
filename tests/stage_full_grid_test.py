"""Full occupied-cell directional replay for all ten shared tissues."""
from stage_radial_test import grids, extent, fetch, read, node, json, np, directions
from scipy.optimize import isotonic_regression

TARGETS = tuple(sorted(item['name'] for item in grids[0]['entries'].values()))
assert len(set(TARGETS))==10
MODES = ('cube', 'edges', 'centres', 'table')

def extract(g, targets=TARGETS):
    raw = read('am') if g['specimen']=='CS18-6524' else fetch(g['specimen'],'am')
    data = node(r"""
const fs=require('fs'),raw=fs.readFileSync(0),g=JSON.parse(process.argv[1]);
global.slices=require('./src/slice_decode').slices;
global.indexSections=require('./src/middle_index').indexSections;
const labels=require('./src/stage_geometry').stageCloud(raw,g);
const targets=JSON.parse(process.argv[2]),lookup=Array(256),[w,h,d]=g.dims;
for(const [code,{name}] of Object.entries(g.entries)){
 if(targets.includes(name))lookup[code]={ids:new Uint32Array(labels[name].count),used:0};
}
function page(plane,z){
 for(let i=0;i<plane.length;i++){
   const v=lookup[plane[i]];
   if(v)v.ids[v.used++]=z*w*h+i;
 }
}
if(g.specimen==='CS18-6524')require('./src/slice_decode').stage18(raw,page);
else{
 const a=require('./src/amira_volume').decodeAmira(raw);
 if(String(a.dims)!==String(g.dims))throw Error('grid');
 for(let z=0;z<d;z++)page(a.values.subarray(z*w*h,(z+1)*w*h),z);
}
for(const v of Object.values(labels))delete v.points;
process.stdout.write(JSON.stringify(labels)+'\n');
for(const name of targets){
 const v=lookup[Object.keys(g.entries).find(k=>g.entries[k].name===name)];
 if(!v.used||v.used!==v.ids.length)throw Error('count');
 process.stdout.write(Buffer.from(v.ids.buffer));
}
""",raw,json.dumps(g),json.dumps(targets))
    end=data.index(b'\n')
    header,body=data[:end],memoryview(data)[end+1:]
    stage=json.loads(header)
    ids=np.frombuffer(body,dtype=np.uint32)
    for name in targets:
        n=stage[name]['count']
        subset,ids=ids[:n],ids[n:]
        assert len(subset)==n and np.all(subset[1:]>subset[:-1])
        stage[name]['indices']=subset
        print(g['specimen'],name,n,flush=True)
    assert not len(ids)
    return stage

def coordinates(stage,name,dims):
    ids=stage[name].pop('indices')
    xyz=np.empty((len(ids),3),dtype=np.uint16)
    assert max(dims)<=65536
    for start in range(0,len(ids),500000):
        chunk=ids[start:start+500000]
        xyz[start:start+len(chunk)]=np.column_stack(np.unravel_index(chunk,dims[::-1])[::-1])
    np.testing.assert_allclose((xyz.mean(axis=0)+0.5)/dims,stage[name]['centre'],rtol=0,atol=1e-14)
    return xyz

def full(stage,name,scale,xyz,dims):
    centre=np.array(stage[name]['centre'])
    offsets=[((np.arange(n)+0.5)/n-centre[j])*scale[j] for j,n in enumerate(dims)]
    radius=np.sqrt(sum(np.bincount(x,minlength=len(v))@(v*v) for x,v in zip(xyz.T,offsets))/len(xyz))
    ranks=((2*np.arange(200)+1)*len(xyz))//400
    profiles=[]
    values=np.empty(len(xyz))
    for key in sorted(set(stage)-{name}):
        delta=(stage[key]['centre']-centre)*scale
        a,b,c=[v*w for v,w in zip(offsets,delta/np.linalg.norm(delta))]
        for start in range(0,len(xyz),500000):
            x,y,z=xyz[start:start+500000].T
            values[start:start+len(x)]=a[x]+b[y]+c[z]
        values.sort()
        profiles.append(values[ranks]/radius)
    result=np.array(profiles)
    assert result.shape==(9,200) and np.isfinite(result).all()
    return result

def replay():
    profiles={}
    for i,g in enumerate(grids):
        stage=extract(g)
        for name in TARGETS:
            xyz=coordinates(stage,name,g['dims'])
            if i==0:
                stage[name]['points']=(xyz+0.5)/g['dims']
            for mode in MODES:
                scale=extent(i,mode)
                result=full(stage,name,scale,xyz,g['dims'])
                if i==0:
                    np.testing.assert_allclose(result,directions(stage,name,scale),rtol=0,atol=1e-11)
                profiles.setdefault((name,mode),[]).append(result)
            stage[name].pop('points',None)
            del xyz
        del stage
    scores={}
    for key,(a,b,c) in profiles.items():
        trend=np.stack([isotonic_regression(row).x for row in 2*b-a])
        errors=np.sqrt(np.mean((np.stack([b,(a+b)/2,trend])-c)**2,axis=(1,2)))
        scores[key]=errors
        print(*key,*errors,flush=True)
    check_table(scores)

def check_table(scores):
    # The page lists the 40 tissue and grid rows, but not the errors: they are computed from the atlas
    # files, whose derived values are not redistributed (licence not cleared). This prints them instead.
    from pathlib import Path
    import xml.etree.ElementTree as ET
    html=(Path(__file__).resolve().parent.parent / 'pages' / 'stage_view.html').read_text(encoding='utf-8')
    start=html.index('<table id="fullGridScores">')
    rows=ET.fromstring(html[start:html.index('</table>',start)+8]).findall('tbody/tr')
    assert len(rows)==40 and set(scores)=={(name,mode) for name in TARGETS for mode in MODES}
    for key,errors in scores.items():
        name,mode=key
        title='Heart muscle' if name=='Myocardium' else name.replace('_',' ')
        matches=[row for row in rows if [cell.text for cell in row][:2]==[title,mode]]
        assert len(matches)==1 and matches[0].get('data-tissue')==name and len(matches[0])==5,(title,mode)
        lowest=['keep stage 18','two-stage mean','extrapolate'][int(np.argmin(errors))]
        print('full grid',title,mode,*[f'{value:.6f}' for value in errors],'lowest:',lowest,flush=True)
    print('PASS all 120 full-grid errors computed; the page lists the same 40 tissue and grid rows')

if __name__=='__main__':
    replay()
