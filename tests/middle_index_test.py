"""Compare indexed masks and all profile bins with streamed image pages."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_6524 import read,Image,ImageSequence,io,np,hashlib
from atlas_boundary import ROOT,load,json,subprocess
g=next(iter(load('guided_middle.js')['catalog'].values()))
js="""
const {indexSections,indexedMask,middlePayload}=require('./src/middle_index');
const {slices}=require('./src/slice_decode');
const {guidedSections}=require('./src/guided_sampling');
const {dims,entries}=JSON.parse(process.argv[1]);
const {result}=indexSections(middlePayload(require('fs').readFileSync(0)),dims,entries,slices);
const out={};
for(const [id,r] of Object.entries(result)){
 const peak=r.profile.indexOf(Math.max(...r.profile));
 const planes=new Set([peak,...guidedSections(r.profile,entries[id],"aligned",500,"always").indices]);
 const masks={};
 for(const i of planes){
   const m=indexedMask(r,dims,r.axis,i);
   masks[i]=require('crypto').createHash('sha256').update(m.pixels).digest('hex');
 }
 out[id]=[Array.from(r.profile),masks];
}
console.log(JSON.stringify(out));"""
actual=json.loads(subprocess.check_output(['node','-e',js,json.dumps(g)],input=read('am'),cwd=ROOT))
print('Indexed',flush=True)
dims=g['dims']
profiles={int(k):np.zeros(len(v[0]),np.int64) for k,v in actual.items()}
masks={(int(k),int(i)):np.zeros((384,384),np.uint8) for k,v in actual.items() for i in v[1]}
with Image.open(io.BytesIO(read('tif'))) as source:
    for z,page in enumerate(ImageSequence.Iterator(source)):
        grid=np.asarray(page)
        for code,profile in profiles.items():
            a=g['entries'][str(code)]['axis']
            if a==2:
                profile[z]=(grid==code).sum()
                if (code,z) in masks:
                    y,x=np.nonzero(grid==code)
                    masks[code,z][y*384//dims[1],x*384//dims[0]]=1
            else:
                profile+=(grid==code).sum(axis=a)
                indices=np.array(list(map(int,actual[str(code)][1])))
                rows=(grid.T if a==0 else grid)[indices]
                for i,line in zip(indices,rows):
                    masks[code,i][z*384//dims[2],np.flatnonzero(line==code)*384//dims[1-a]]=1
assert z+1==dims[2]
for code,profile in profiles.items():
    np.testing.assert_array_equal(profile,actual[str(code)][0])
for (code,i),mask in masks.items():
    assert hashlib.sha256(mask.tobytes()).hexdigest()==actual[str(code)][1][str(i)],(code,i)
print('PASS',len(masks),'masks',sum(bool(m.any()) for m in masks.values()),'nonempty',sum(map(len,profiles.values())),'profile bins')
