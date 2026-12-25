import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
"""Independent axis fits and held-out label overlap for uniform and directional expansion."""
from brain_time_test import root,manifest,template,json,np,subprocess,GRID_JS

script=GRID_JS+"""
const fs=require('fs'),vm=require('vm');
for(const file of ['brain_centres','brain_weeks','brain_trend','brain_scale'])
 vm.runInThisContext((Object.hasOwn(require('./src/derived_registry'),file+'.js')?require('./src/derived').derivedSource(file+'.js'):fs.readFileSync('src/'+file+'.js','utf8')));
const w=+process.argv[1],h=+process.argv[2],input=new Uint8Array(fs.readFileSync(0));
for(const mode of [false,true]){
 const r=forecastTissue(input,i=>{
   if(i>w||i<w-3)throw Error('Outside forecast history');
   return (brainCentres[i]??brainWeeks[i]).centres;
 },w,h,null,mode);
 process.stdout.write(Buffer.from(new Float64Array(mode?r.factors:[r.factor]).buffer));
 process.stdout.write(r.data);
}
"""

def run():
    extra=derived_json('brain_centres.js')
    refs={w:extra.get(str(w),manifest[str(w)]) for w in range(23,39)}
    centres={w:np.array([r['centres'][str(i)] for i in [*range(1,83),86,87]]) for w,r in refs.items()}
    maps={w:template(w) for w in range(26,39)}
    for h in (1,2,4):
        scores=[]
        for w in range(26,39-h):
            a=maps[w]
            raw=subprocess.check_output(['node','-e',script,str(w),str(h)],input=a.tobytes(),cwd=root)
            factors=np.frombuffer(raw,'<f8',offset=8+a.size,count=3)
            data=np.frombuffer(raw,np.uint8,offset=32+a.size).reshape(a.shape)
            uniform=np.frombuffer(raw,np.uint8,offset=8,count=a.size).reshape(a.shape)
            x=centres[w]-(np.array(a.shape[::-1])-1)/2  # grid centre; the grid from the file header
            history=np.stack([centres[i] for i in range(w-3,w+1)])
            trend=np.polyfit(range(4),history.reshape(4,-1),1)[0].reshape(x.shape)
            expected=1+h*(x*trend).sum(0)/(x*x).sum(0)
            np.testing.assert_allclose(factors,expected,atol=1e-12,rtol=0)
            indices=[]
            for n,f in zip(a.shape,expected[::-1]):
                mid=(n-1)/2
                j=np.floor(mid+(np.arange(n)-mid)/f+.5).astype(int)
                assert set(np.diff(j))<={0,1}
                indices.append(j)
            # Each occupied source slice must survive, in order, on every axis.
            for axis,j in enumerate(indices):
                occupied=np.where(a.any(axis=tuple(i for i in range(3) if i!=axis)))[0]
                assert np.isin(occupied,j).all()
            np.testing.assert_array_equal(data,a[np.ix_(*indices)])
            truth=maps[w+h]
            def overlaps(grid):
                matrix=np.bincount((grid*10+truth).ravel(),minlength=100).reshape(10,10)
                return (2*matrix.diagonal()/(matrix.sum(0)+matrix.sum(1)))[[1,2,3,5,6,7,8,9]]
            scores.append([overlaps(uniform),overlaps(data)])
        values=np.array(scores)
        print(h,values.mean(axis=(0,2)),(values[:,1]>values[:,0]).sum(),'better of',values[:,1].size,
              'mean change by label',np.round((values[:,1]-values[:,0]).mean(0),5),flush=True)

if __name__=='__main__':
    run()
