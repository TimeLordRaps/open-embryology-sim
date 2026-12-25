"""Compare atlas examples with the local tracer. Never write voxel grids."""
from atlas_path import ROOT,JS,load,fetch,read,Image,io,np,json,subprocess,classify,fraction
from collections import defaultdict
from hashlib import sha256

def extract(raw,meta,groups):
    requests=defaultdict(list)
    masks={}
    for gap,group in groups.items():
        for name,row in group.items():
            for kind,ex in row['examples'].items():
                x,y,z=ex['origin']
                key=(gap,name,kind)
                masks[key]=np.empty((int(gap)+1,11,11),bool)
                for k in range(int(gap)+1):
                    requests[z+k].append((key,k,x,y,meta['labels'][name]['code']))
    with Image.open(io.BytesIO(raw)) as im:
        if [*im.size,im.n_frames]!=meta['dims']:
            raise ValueError('dimensions')
        for z in sorted(requests):
            im.seek(z)
            a=np.array(im)
            for key,k,x,y,code in requests[z]:
                masks[key][k]=a[y:y+11,x:x+11]==code
    return masks

def audit(masks,groups):
    data=[m.astype(int).ravel().tolist() for m in masks.values()]
    runs=json.loads(subprocess.check_output(['node','-e',JS],input=json.dumps(data),text=True,cwd=ROOT))
    out={}
    for ((gap,name,kind),m),r in zip(masks.items(),runs,strict=True):
        ex=groups[gap][name]['examples'][kind]
        if classify(m)!=kind or r['model']!='section-tracer-7':
            raise ValueError('geometry or solver drift')
        ref=fraction(m)
        if abs(ref-r['reference']['fine']['fraction'])>1e-5 or abs(ref-ex['results'][0][0])>1e-5:
            raise ValueError('reference mismatch')
        e=r['evidence']
        trace=[]
        filled=np.ones_like(m)
        filled[0],filled[-1]=m[0],m[-1]
        for step in [e]+e['adaptive']:
            plane=step.get('plane')
            if plane is not None:
                filled[plane]=m[plane]
            t=step['transport']
            witness=fraction(filled)
            if not (t['lower']-1e-12<=ref<=t['upper']+1e-12 and witness<=t['upper']+1e-12):
                raise ValueError('outside range')
            if 'staticMaximum' in t and abs(t['staticMaximum']['lower']-witness)>3e-11:
                raise ValueError('witness mismatch')
            trace.append(dict(plane=plane,lower=t['lower'],upper=t['upper'],full=witness))
        out.setdefault(gap,{}).setdefault(name,{})[kind]=dict(origin=ex['origin'],reference=ref,
            previous=e['transport']['relaxedUpper'],trace=trace)
    return out

def hashes():
    return {p:sha256((ROOT/p).read_bytes()).hexdigest() for p in (
        'src/atlas_paths.js','src/section_path.js','src/voxel_transport.js','src/atlas_path.py','src/atlas_transport.py',
        'src/section_errors.js','src/section_middle.js','src/atlas_stream.py','src/atlas_6524.py')}

if __name__=='__main__':
    source=hashes()
    pair=load('src/section_errors.js')
    pair['CS18-6524']=load('src/section_middle.js')
    baseline=load('src/atlas_paths.js')
    out={}
    for case,meta in pair.items():
        print(case,flush=True)
        raw=read('tif') if case.endswith('6524') else fetch(case,'tif')
        masks=extract(raw,meta,baseline[case])
        del raw
        out[case]=audit(masks,baseline[case])
    if hashes()!=source:
        raise ValueError('source changed during replay')
    (ROOT/'src/atlas_transport.js').write_text('const atlasTransport='+json.dumps(dict(source=source,cases=out),separators=(',',':'))+';\n')
