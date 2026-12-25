"""Audit temporal selection, pooled radii and selected raw boundary distances."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
from brain_band import script,template,root,json,subprocess,np
from scipy.ndimage import distance_transform_edt
from brain_band import histogram,boundary

# A second, distant cube leaves every observed surface matched.
actual=np.zeros((12,12,12),dtype=np.uint8)
actual[1:4,1:4,1:4]=1
extra=actual.copy()
extra[7:10,7:10,7:10]=1
a,b=boundary(actual,1),boundary(extra,1)
assert histogram(a,b)==[26]
back=histogram(b,a)
assert back[0]==26 and sum(back)==52 and sum(back[1:48])==0


def edge(x):
    padded=np.pad(x,1)
    inside=x.copy()
    for k in range(3):
        for d in [-1,1]:
            inside &= np.roll(padded,d,axis=k)[1:-1,1:-1,1:-1]
    return x & ~inside

data=derived_json('brain_band_data.js')
js=r"""
const fs=require('fs'),vm=require('vm');
for(const f of ['brain_band_data','brain_band'])vm.runInThisContext((Object.hasOwn(require('./src/derived_registry'),f+'.js')?require('./src/derived').derivedSource(f+'.js'):fs.readFileSync('src/'+f+'.js','utf8')));
const assert=require("node:assert/strict");
const result=[];
assert.equal(boundaryCheck(i=>i===26?[1]:null,27,1),null);
assert.equal(boundaryCheck(i=>i===26?[1]:[-1,2],27,1),null);
assert.deepEqual(boundaryCheck(i=>i===26?[9,1]:[1,1],27,1),
 {squared:0,windows:1,total:10,hits:1,samples:2});
for(const key of ["records","reverse"])for(const h of [1,2,4])for(let w=26;w+h<=38;w++)for(const c of [0,1,2,3,5,6,7,8,9])for(const m of [0,1]){
 const band=boundaryRadius(i=>{
   if(i+h>w)throw Error('future access');
   return tissueBands[key][h][i][c][m];
 },w,h);
 const check=boundaryCheck(i=>tissueBands[key][h][i][c][m],w,h);
 result.push([key,h,w,c,m,band,check]);
}
console.log(JSON.stringify(result));
"""
reports=json.loads(subprocess.check_output(['node','-e',js],cwd=root))
summary={}
for direction,h,w,c,m,band,check in reports:
    def hist(i):
        return np.array(data[direction][str(h)][str(i)][str(c)][m])
    earlier=[hist(i) for i in range(26,w-h+1)]
    if not earlier:
        assert band is None and check is None
        continue
    total=sum(x.sum() for x in earlier)
    cumulative=np.sum([np.pad(x,(0,max(map(len,earlier))-len(x))) for x in earlier],axis=0).cumsum()
    j=np.searchsorted(cumulative,(9*total+9)//10)
    assert band==dict(total=total,windows=len(earlier),squared=j)
    hits=hist(w)[:j+1].sum()
    assert check==dict(**band,hits=hits,samples=hist(w).sum())
    if c:
        summary.setdefault((direction,h,m),[]).append(hits/hist(w).sum())
for key,v in summary.items():
    print(key,len(v),np.mean(v),np.min(v),sum(x<.9 for x in v))
for w,h,c in [(30,4,6),(29,2,0),(35,1,2)]:
    raw=subprocess.check_output(['node','-e',script,str(w),str(h)],cwd=root,input=template(w).tobytes())
    truth=template(w+h)
    observed=edge(truth==c if c else truth>0)
    for m,x in enumerate(np.frombuffer(raw,np.uint8,offset=8).reshape(2,*truth.shape)):
        forecast=edge(x==c if c else x>0)
        for direction,a,b in [('records',observed,forecast),('reverse',forecast,observed)]:
            d=distance_transform_edt(~b)[a]
            np.testing.assert_array_equal(np.bincount(np.rint(d*d).astype(int)),hist(w))
print("PASS",len(reports),"radius checks and twelve full distance histograms")

for m in [0,1]:
    f,r=[np.concatenate([summary[key,h,m] for h in [1,2,4]]) for key in ["records","reverse"]]
    print("Model",m,"forward at least 90%, reverse below",np.sum((f>=.9)&(r<.9)),"of",len(f))
    print("Reverse at least 90%, forward below",np.sum((r>=.9)&(f<.9)))
