"""Rebuild directional boundary error histograms from pinned weekly maps."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import json,subprocess
import numpy as np
from scipy.ndimage import binary_erosion
from scipy.spatial import cKDTree
from brain_scale_test import script
from brain_time_test import template,root,manifest

def boundary(grid,code):
    mask=grid==code if code else grid!=0
    return np.argwhere(mask & ~binary_erosion(mask))

def histogram(points,reference):
    if not len(points) or not len(reference):
        raise ValueError("Missing boundary")
    d=cKDTree(reference).query(points)[0]
    return np.bincount(np.rint(d*d).astype(int)).tolist()

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    maps={w:template(w) for w in range(26,39)}
    extra=derived_json('brain_centres.js')
    records,reverse={},{}
    for h in (1,2,4):
        records[h],reverse[h]={},{}
        for w in range(26,39-h):
            raw=subprocess.check_output(['node','-e',script,str(w),str(h)],input=maps[w].tobytes(),cwd=root)
            grids=np.frombuffer(raw,np.uint8,offset=8).reshape(2,*maps[w].shape)
            report,back={},{}
            for code in range(10):
                if code==4:
                    continue
                observed=boundary(maps[w+h],code)
                forecasts=[boundary(grid,code) for grid in grids]
                report[code]=[histogram(observed,f) for f in forecasts]
                back[code]=[histogram(f,observed) for f in forecasts]
            reverse[h][w]=back
            records[h][w]=report
            print(h,w,flush=True)
    return dict(records=records,reverse=reverse,pins=[manifest[str(w)]['pin'] for w in range(23,39)],
                companions=[extra.get(str(w),manifest[str(w)])['companion'] for w in range(23,38)])

if __name__=='__main__':
    data=build()
    (root/'src/brain_band_data.js').write_text('const tissueBands='+json.dumps(data,separators=(',',':'))+';\n',encoding='utf8')
