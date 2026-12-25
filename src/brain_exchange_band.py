"""Rebuild directional and ventricular exchange errors against later atlas maps."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from brain_exchange_test import script
from brain_band import root,json,template,manifest,np,subprocess,boundary,histogram

def build():
    if not __debug__:
        raise RuntimeError("Template checks require assertions")
    extra=derived_json('brain_centres.js')
    maps={w:template(w) for w in range(26,39)}
    records,reverse={},{}
    for h in (1,2,4):
        records[h],reverse[h]={},{}
        for w in range(26,39-h):
            raw=subprocess.check_output(['node','-e',script,str(w),str(h)],input=maps[w].tobytes(),cwd=root)
            _,axis,exchange=np.frombuffer(raw,np.uint8,offset=48).reshape(3,*maps[w].shape)
            records[h][w],reverse[h][w]={},{}
            for c in (0,1,2,3,5,6,7,8,9):
                observed=boundary(maps[w+h],c)
                surfaces=[boundary(grid,c) for grid in (axis,exchange)]
                records[h][w][c]=[histogram(observed,x) for x in surfaces]
                reverse[h][w][c]=[histogram(x,observed) for x in surfaces]
            print(h,w,flush=True)
    return dict(models=['axis','exchange'],records=records,reverse=reverse,
        pins=[manifest[str(w)]['pin'] for w in range(23,39)],
        companions=[extra.get(str(w),manifest[str(w)])['companion'] for w in range(23,38)])

if __name__=='__main__':
    (root/'src/brain_exchange_data.js').write_text('const exchangeBands='+json.dumps(build(),separators=(',',':'))+';\n',encoding='utf8')
