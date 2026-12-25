"""Transfer normalized section locations between specimens. Export aggregate scores only."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_boundary import ROOT, load, fetch, np, json, subprocess
from atlas_6524 import read
from section_errors import fixed_count
from hashlib import sha256

def profiles(key,g):
    middle=key=='CS18-6524'
    raw=read('am') if middle else fetch(key,'am')
    if sha256(raw).hexdigest()!=(g['sources']['am'] if middle else g['source']):
        raise ValueError('source drift')
    names=sorted(g['labels'])
    js="""
    const [dims,codes,middle]=JSON.parse(process.argv[1]), [x,y,z]=dims;
    const raw=require('fs').readFileSync(0), lookup=new Int16Array(256).fill(-1);
    codes.forEach((c,i)=>lookup[c]=i);
    const p=dims.map(n=>codes.map(()=>Array(n).fill(0)));
    function page(plane,j){
      for(let i=0;i<plane.length;i++){
        const k=lookup[plane[i]];
        if(k>=0){p[0][k][i%x]++;p[1][k][Math.floor(i/x)]++;p[2][k][j]++;}
      }
    }
    if(middle)require('./slice_decode').stage18(raw,page);
    else{
      const a=require('./amira_volume').decodeAmira(raw);
      if(String(a.dims)!==String(dims))throw Error('dimensions');
      for(let j=0;j<z;j++)page(a.values.subarray(j*x*y,(j+1)*x*y),j);
    }
    console.log(JSON.stringify(p));"""
    args=[g['dims'],[g['labels'][n]['code'] for n in names],middle]
    axes=json.loads(subprocess.check_output(['node','-e',js,json.dumps(args)],input=raw,cwd=ROOT/'src'))
    out={}
    for i,name in enumerate(names):
        out[name]=[np.array(axis[i]) for axis in axes]
        for j,p in enumerate(out[name]):
            if fixed_count(p,4)!=g['labels'][name]['budget'][j][0]:
                raise ValueError((key,name,j,'baseline drift'))
    print(key,'baseline reproduced',flush=True)
    return out

def boundaries(training,n,k=4):
    if not 1<=k<=n or len(training)!=2:
        raise ValueError('invalid budget or training count')
    x=np.linspace(0,1,n+1)
    mass=x/2
    for p in training:
        if p.ndim!=1 or not np.isfinite(p).all() or p.min()<0 or p.sum()<=0:
            raise ValueError('invalid training profile')
        mass+=np.interp(x,np.linspace(0,1,len(p)+1),np.r_[0,p.cumsum()]/p.sum())/4
    cuts=[0]
    for j in range(1,k):
        nearest=int(np.argmin(abs(mass-j/k)))
        cuts.append(max(cuts[-1]+1,min(nearest,n-k+j)))
    return np.array(cuts+[n])

def evaluate(p,cuts):
    # Integrate over a common uniform fractional offset within each stratum.
    widths=np.diff(cuts)
    if cuts[0]!=0 or cuts[-1]!=len(p) or min(widths)<1 or p.min()<0 or p.sum()<=0:
        raise ValueError('invalid partition or evaluation profile')
    breaks=np.unique(np.concatenate([np.arange(w+1)/w for w in widths]))
    u=(breaks[1:]+breaks[:-1])/2
    indices=cuts[:-1]+(u[:,None]*widths).astype(int)
    estimate=p[indices]@widths
    weights=np.diff(breaks)
    if not np.isclose(weights@estimate,p.sum(),rtol=1e-12,atol=0):
        raise ArithmeticError('biased estimate')
    return [round(float(100*weights@abs(estimate/p.sum()-1)),6),
            round(float(100*weights@(estimate==0)),6)]

def main():
    grids={**load('src/section_errors.js'),'CS18-6524':load('src/section_middle.js')}
    data={key:profiles(key,g) for key,g in grids.items()}
    results={}
    for key,g in grids.items():
        results[key]={}
        for name,axes in data[key].items():
            scores=[]
            for axis,p in enumerate(axes):
                train=[d[name][axis] for other,d in data.items() if other!=key]
                scores.append(evaluate(p,boundaries(train,len(p))))
            results[key][name]=scores
    out=dict(inputs={f:sha256(resolve(f).read_bytes()).hexdigest() for f in ['src/section_errors.js','src/section_middle.js']},
             sources={key:g.get('source') or g['sources']['am'] for key,g in grids.items()},scores=results)
    (ROOT/'src/section_target.js').write_text('const sectionTarget='+json.dumps(out,separators=(',',':'))+';\n')

if __name__=='__main__':main()
