"""Group ventricular boundary distances by nearest predicted lateral landmark."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from brain_band import root,template,script,boundary,cKDTree,np,json,subprocess

forecast=script+"""
const pair=forecastCentres(i=>{
 if(i>w)throw Error("Future landmark");
 return (brainCentres[i]??brainWeeks[i]).centres;
},w,h).filter(r=>r.code===49||r.code===50);
process.stdout.write(JSON.stringify(["pooled","capped"].map(key=>pair.map(r=>r[key]))));
"""

def build():
    if not __debug__:
        raise RuntimeError('Template checks require assertions')
    baseline=derived_json('brain_band_data.js')
    maps={w:template(w) for w in range(26,39)}
    records={}
    for h in (1,2,4):
        records[h]={}
        for w in range(26,39-h):
            raw=subprocess.check_output(['node','-e',forecast,str(w),str(h)],input=maps[w].tobytes(),cwd=root)
            end=8+2*maps[w].size
            grids=np.frombuffer(raw[8:end],np.uint8).reshape(2,*maps[w].shape)
            observed=boundary(maps[w+h],5)
            records[h][w]=[]
            for model,(grid,pair) in enumerate(zip(grids,json.loads(raw[end:]),strict=True)):
                assert pair[0][0]<67<pair[1][0]
                distances=[np.sum((observed[:,::-1]-p)**2,axis=1) for p in pair]
                right=distances[1]<distances[0]
                bins=np.rint(cKDTree(boundary(grid,5)).query(observed)[0]**2).astype(int)
                assert np.bincount(bins).tolist()==baseline['records'][str(h)][str(w)]['5'][model]
                parts=[np.bincount(bins[mask]).tolist() for mask in (~right,right)]
                records[h][w].append(dict(pair=pair,parts=parts))
            print(h,w,flush=True)
    return dict(records=records,pins=baseline['pins'],companions=baseline['companions'])

if __name__=='__main__':
    (root/'src/brain_bilateral_data.js').write_text('const bilateralBands='+json.dumps(build(),separators=(',',':'),allow_nan=False)+';\n',encoding='utf8')
