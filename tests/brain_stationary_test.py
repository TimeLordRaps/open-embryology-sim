import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
"""Cross-check unchanged-map geometry with independent grid distance transforms."""
import json
import numpy as np
from scipy.ndimage import distance_transform_edt
from brain_time_test import root,template,manifest

def outline(grid,c):
    mask=np.pad(grid==c,1)
    inner=mask.copy()
    for axis in range(3):
        for delta in [-1,1]:
            inner &= np.roll(mask,delta,axis)
    return (mask & ~inner)[1:-1,1:-1,1:-1]

if __name__=="__main__":
    ref=derived_json('brain_stationary.js')
    assert ref["pins"]==[manifest[str(w)]["pin"] for w in range(26,39)]
    grids={w:template(w) for w in [28,32,33,34,35,36,38]}
    for w,h,c in [(34,1,6),(34,2,8),(34,4,6),(33,2,8),(28,4,2)]:
        a,b=[outline(grids[i],c) for i in (w,w+h)]
        for index,(source,target) in enumerate([(b,a),(a,b)]):
            distances=distance_transform_edt(~target)[source]
            counts=np.bincount(np.rint(distances**2).astype(int))
            np.testing.assert_array_equal(counts,ref["records"][str(h)][str(w)][str(c)][index])
    print("PASS ten unchanged-map histograms")
