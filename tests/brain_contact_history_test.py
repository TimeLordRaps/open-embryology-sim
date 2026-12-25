import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
"""Check contact history with integer half-grid coordinates and direct set membership."""
import itertools,json,subprocess,bisect
from scipy.spatial.distance import cdist
import numpy as np
from brain_time_test import template,manifest,root,GRID_JS

def scan(x):
    out={}
    for axis in range(3):
        g=np.moveaxis(x,axis,0)
        z,y,w=np.nonzero(g[1:]!=g[:-1])
        a,b=g[z,y,w],g[z+1,y,w]
        codes=10*np.minimum(a,b)+np.maximum(a,b)
        for c in np.unique(codes):
            key=int(c)
            out.setdefault(key,set())
            if key not in pairs:
                continue
            for i in np.flatnonzero(codes==c):
                p=[2*int(y[i]),2*int(w[i])]
                p.insert(axis,2*int(z[i])+1)
                out[key].add(tuple(p))
    return out

offsets=[d for d in itertools.product(range(-2,3),repeat=3) if sum(v*v for v in d)<=4]
def count(a,b):
    return sum(any((x+i,y+j,z+k) in b for i,j,k in offsets) for x,y,z in a)

def reference_axes(grid):
    js=GRID_JS+"""const {atlasMarginals}=require('./src/brain_warp');
    const axes=atlasMarginals(require('fs').readFileSync(0));
    console.log(JSON.stringify(axes.reverse().map(a=>Array.from(a))));"""
    return json.loads(subprocess.check_output(["node","-e",js],cwd=root,input=grid.tobytes()))

def projected_count(a,b,left,right):
    def coord(x,source,target):
        # Input and output measured in half grid steps.
        k=(x+1)//2
        q=source[k] if x%2 else (source[k]+source[k+1])/2
        j=bisect.bisect_right(target,q)-1
        return 2*(j+(q-target[j])/(target[j+1]-target[j]))-1
    moved=[[coord(v,l,r) for v,l,r in zip(point,left,right)] for point in a]
    return int((cdist(moved,list(b)).min(axis=1)<=2).sum())

def check_local(a,b,i,axes):
    js=r"""
    const fs=require('fs'),vm=require('vm');
    for(const name of ['brain_points','brain_centres','brain_weeks'])
        vm.runInThisContext((Object.hasOwn(require('./src/derived_registry'),name+'.js')?require('./src/derived').derivedSource(name+'.js'):fs.readFileSync('src/'+name+'.js','utf8')));
    const [week,left,right,faces]=JSON.parse(fs.readFileSync(0,'utf8'));
    const ref=w=>brainCentres[w]??brainWeeks[w];
    const rows=[];
    for(let code=1;code<=87;code++)if(code<83||code>85)
        rows.push({code,moved:mapAtlasPoint(ref(week).centres[code],left,right),target:ref(week+1).centres[code]});
    const coords=faces.map(p=>{
        const moved=mapAtlasPoint(p,left,right);
        const local=localAtlasPrediction({code:-1,moved},rows,brainWeeks[week+1].step,0);
        return [moved,local??moved];
    });
    console.log(JSON.stringify(coords));
    """
    payload=[23+i,axes[i][::-1],axes[i+1][::-1],(np.array(list(a))[:,::-1]/2).tolist()]
    coords=np.array(json.loads(subprocess.check_output(["node","-e",js],cwd=root,input=json.dumps(payload).encode())))
    target=np.array(list(b))[:,::-1]/2
    x,y=[cdist(c,target).min(axis=1)<=1 for c in coords.transpose(1,0,2)]
    return [int(y.sum()),int((x!=y).sum())]

if __name__=="__main__":
    data=derived_json('brain_contact_data.js')
    assert data["pins"]==[manifest[str(w)]["pin"] for w in range(23,39)]
    extra=derived_json('brain_centres.js')
    assert data["companions"]==[extra.get(str(w),manifest[str(w)])["companion"] for w in range(23,39)]
    pairs=set(map(int,data["rows"]))
    grids=[template(w) for w in range(23,39)]
    maps=[scan(x) for x in grids]
    axes=[reference_axes(x) for x in grids]
    comparisons=[]
    keys=list(map(set,maps))
    assert pairs==set.union(*keys)-set.intersection(*keys)
    events=[]
    for p in pairs:
        row=data["rows"][str(p)]
        series=[m.get(p,set()) for m in maps]
        assert row["counts"]==list(map(len,series))
        for i,(a,b) in enumerate(zip(series,series[1:])):
            near=[count(a,b),count(b,a)] if a and b else None
            assert near==row["nearby"][i]
            local=adjusted=None
            if a and b:
                adjusted=[projected_count(a,b,axes[i],axes[i+1]),projected_count(b,a,axes[i+1],axes[i])]
                local=check_local(a,b,i,axes)
                comparisons.append((near[0],adjusted[0],len(a),*local))
            assert local==row["local"][i],(p,i,local,row["local"][i])
            assert adjusted==row["adjusted"][i],(p,i,adjusted)
            if i and a and not series[i-1]:
                events.append((bool(b),bool(near and near[0]),bool(adjusted and adjusted[0]),bool(local and local[0])))
    print("New, repeated, nearby, adjusted, local",len(events),np.sum(events,axis=0))
    values=np.array(comparisons)
    print("Repeated pair intervals, fixed, adjusted, faces, local, disagreement",len(values),values.sum(axis=0))
    print("Lower, equal, higher",np.unique(np.sign(values[:,1]-values[:,0]),return_counts=True))
    print("Local lower, equal, higher",np.unique(np.sign(values[:,3]-values[:,1]),return_counts=True))
