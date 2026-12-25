"""Compare the display raster for the Amira input with independent image-stack sections."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_boundary import CASE, ROOT, fetch, np, Image, ImageSequence, io, subprocess, json
from hashlib import sha256

script="""
const a=require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0));
const {planeMask}=require('./src/plane_stack');
const {sectionPlan,labelProfiles}=require('./src/local_sampling');
const results=[];
for(const label of [59,70,84]){
 const profiles=labelProfiles(a.values,a.dims,label);
 for(let axis=0;axis<3;axis++){
   const p=profiles[axis],start=p.indexOf(Math.max(...p));
   const plan=sectionPlan(p,4,start);
   for(const i of plan.indices){
     const m=planeMask(a.values,a.dims,label,axis,i);
     results.push([label,axis,i,m.cells,require('crypto').createHash('sha256').update(m.pixels).digest('hex')]);
   }
 }
}
console.log(JSON.stringify(results));
"""
rows=json.loads(subprocess.check_output(['node','-e',script],input=fetch(CASE,'am'),cwd=ROOT))
with Image.open(io.BytesIO(fetch(CASE,'tif'))) as im:
    grid=np.stack([np.array(page) for page in ImageSequence.Iterator(im)])
assert len(rows)==36 and any(r[3]==0 for r in rows)
for label,axis,i,count,digest in rows:
    plane=np.take(grid,i,axis=2-axis)
    y,x=np.nonzero(plane==label)
    assert count==len(y)
    h,w=plane.shape
    mask=np.zeros((min(h,384),min(w,384)),dtype=np.uint8)
    mask[y*mask.shape[0]//h,x*mask.shape[1]//w]=1
    assert sha256(mask.tobytes()).hexdigest()==digest
print('PASS 36 cross-format mask and cell comparisons, including',sum(r[3]==0 for r in rows),'empty planes')
