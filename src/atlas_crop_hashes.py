"""Bind the browser's local Amira crops to independently sampled image stacks."""
from atlas_transport import ROOT,load,extract,read,fetch,json,sha256
from atlas_stream import PAIRS
from atlas_6524 import PINS

if __name__=='__main__':
    pair=load('section_errors.js')
    pair['CS18-6524']=load('section_middle.js')
    base=load('atlas_paths.js')
    data={}
    for case,meta in pair.items():
        print(case,flush=True)
        am,tif=(PINS['am'],PINS['tif']) if case.endswith('6524') else PAIRS[case]
        raw=read('tif') if case.endswith('6524') else fetch(case,'tif')
        masks=extract(raw,meta,base[case])
        del raw
        crops={}
        for (g,name,kind),m in masks.items():
            crops.setdefault(g,{}).setdefault(name,{})[kind]=dict(
                origin=base[case][g][name]['examples'][kind]['origin'],
                code=meta['labels'][name]['code'],hash=sha256(m.astype('uint8').tobytes()).hexdigest())
        data[case]=dict(dims=meta['dims'],am=am,tif=tif,crops=crops)
    (ROOT/'src/atlas_crop_hashes.js').write_text('const atlasCropHashes='+json.dumps(data,separators=(',',':'))+';\n')
