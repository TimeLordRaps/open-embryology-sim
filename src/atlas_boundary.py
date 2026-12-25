"""Retrospective boundary capacity in the pinned 9226 grid, in grid cells."""
from atlas_extension import ROOT,BOOK,volume_sheet,fetch,materials,sha256,load,json,subprocess
from atlas_stream import PAIRS
from PIL import Image,ImageSequence
from scipy import ndimage as ndi
import numpy as np,io
import amira_header

CASE='CS23-9226'
GROUPS={'Y36':{'Y36':59,'X36':58},'AY36':{'AY36':84,'AW36':61,'AZ36':62}}
NAMES={58:'respiratory tree',59:'lung mesenchyme',84:'cushion tissue',61:'myocardium',62:'heart lumen',70:'stomach'}

def measure(grid,k,partners,limit=12):
    original=grid==k
    labels,n=ndi.label(original)
    sizes=np.bincount(labels.ravel())[1:]
    boundary=any(np.take(original,[0,-1],axis=i).any() for i in range(3))
    if not n or boundary:raise ValueError('empty or clipped')
    inside=outside=original
    adjacent=np.isin(grid,partners)
    can_grow=can_shrink=original
    rows=[]
    for j in range(limit+1):
        rows.append([int(m.sum()) for m in (inside,outside,can_shrink,can_grow)])
        if j==limit:break
        inside=ndi.binary_erosion(inside)
        outside=ndi.binary_dilation(outside)
        can_grow=ndi.binary_dilation(can_grow)&(original|adjacent)
        can_shrink=can_shrink&~ndi.binary_dilation(adjacent|(original&~can_shrink))
    return dict(layers=rows,components=int(n),largest=int(sizes.max()))

def main():
    sheet=volume_sheet()
    am=fetch(CASE,'am')
    entries=materials(am)
    for k,name in NAMES.items():
        if entries[k][0]!=name:raise ValueError('material drift')
    tif=fetch(CASE,'tif')
    with Image.open(io.BytesIO(tif)) as im:
        grid=np.stack([np.array(page) for page in ImageSequence.Iterator(im)])
    if grid.shape!=amira_header.lattice(am)[::-1]:raise ValueError('dimensions')  # image stack against the label header
    counts=np.bincount(grid.ravel(),minlength=256)
    volumes={cell:sheet.cell_value(35,index) for cell,index in
      [('Q36',16),('X36',23),('Y36',24),('AV36',47),('AW36',48),('AY36',50),('AZ36',51)]}
    if sheet.row_values(35)[:2]!=[23,9226] or sum(volumes[k] for k in GROUPS['AY36'])!=volumes['AV36']:raise ValueError('workbook drift')
    out={}
    regions=ndi.find_objects(grid)
    for cell,group in GROUPS.items():
        k=group[cell]
        crop=tuple(slice(max(0,s.start-13),s.stop+13) for s in regions[k-1])
        record=measure(grid[crop],k,[v for v in group.values() if v!=k])
        record['parts']={c:dict(position=v,count=int(counts[v]),volume=volumes[c]) for c,v in group.items()}
        out[cell]=record
        print(cell,record,flush=True)
    script="""const {decodeAmira}=require('./amira_volume'),{auditLabelShape}=require('./palette_evidence');
    const a=decodeAmira(require('fs').readFileSync(0)), make=label=>({label,status:'CONDITIONAL',value:1,voxels:a.values.reduce((n,x)=>n+(x===label),0)});
    console.log(JSON.stringify([59,84].map(k=>auditLabelShape(a.values,a.dims,make(k),make(70)))))"""
    check=json.loads(subprocess.check_output(['node','-e',script],input=am,cwd=ROOT/'src'))
    for r,c in zip(out.values(),check,strict=True):
        if [r['components'],r['largest'],*r['layers'][1][:2]]!=[c['components'],c['largest'][0]['cells'],c['eroded'],c['dilated']]:
            raise ValueError('independent shape disagreement')
    ref=dict(count=int(counts[70]),volume=volumes['Q36'])
    data=dict(workbook=BOOK,am=PAIRS[CASE][0],tif=PAIRS[CASE][1],reference=ref,groups=out)
    (ROOT/'src/atlas_boundary.js').write_text('const atlasBoundary='+json.dumps(data,separators=(',',':'))+';\n')

if __name__=='__main__':main()
