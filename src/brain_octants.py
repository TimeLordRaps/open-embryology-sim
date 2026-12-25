"""Partition observed boundary errors by position relative to forecast tissue centre."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from brain_band import root,template,script,boundary,cKDTree,np,json,subprocess
from scipy.ndimage import center_of_mass

def split(grid,code,observed,expected):
    centre=center_of_mass(grid==code if code else grid!=0)
    # Arrays use z,y,x. The least significant bit is x.
    groups=(observed>=centre)@np.array([4,2,1])
    distances=cKDTree(boundary(grid,code)).query(observed)[0]
    bins=np.rint(distances**2).astype(int)
    if np.bincount(bins).tolist()!=expected:
        raise ValueError('Global histogram mismatch')
    return [np.bincount(bins[groups==i]).tolist() for i in range(8)]

def build():
    if not __debug__:
        raise RuntimeError('Template checks require assertions')
    baseline=derived_json('brain_band_data.js')
    maps={w:template(w) for w in range(26,39)}
    records={}
    for h in (1,2,4):
        records[h]={}
        for w in range(26,39-h):
            raw=subprocess.check_output(['node','-e',script,str(w),str(h)],input=maps[w].tobytes(),cwd=root)
            grids=np.frombuffer(raw,np.uint8,offset=8).reshape(2,*maps[w].shape)
            report={}
            for c in (0,1,2,3,5,6,7,8,9):
                points=boundary(maps[w+h],c)
                hist=baseline['records'][str(h)][str(w)][str(c)]
                report[c]=[split(grid,c,points,ref) for grid,ref in zip(grids,hist)]
            records[h][w]=report
            print(h,w,flush=True)
    return dict(records=records,pins=baseline['pins'],companions=baseline['companions'])

if __name__=='__main__':
    (root/'src/brain_octants_data.js').write_text('const octantBands='+json.dumps(build(),separators=(',',':'))+';\n',encoding='utf8')
