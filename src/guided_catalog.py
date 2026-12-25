"""Export four-region sampling boundaries only for locally decodable atlas volumes."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from section_bias import ROOT, load, profiles, anchors, centre, mappings, partitions, evaluate, json, sha256

def main(middle=False):
    grids={**load('src/section_errors.js'),'CS18-6524':load('src/section_middle.js')}
    prior=load('src/section_bias.js')
    data={k:profiles(k,g) for k,g in grids.items()}
    catalog={}
    for key in (('CS18-6524',) if middle else ('CS13-836','CS23-9226')):
        g=grids[key]
        source=g['sources']['am'] if middle else g['source']
        if prior['sources'][key]!=source:raise ValueError('source mismatch')
        train=[d for k,d in data.items() if k!=key]
        entries={}
        for name,axes in data[key].items():
            record=prior['scores'][key][name]
            axis=record['axis']
            marks={k:centre(data[key][k]) for k in anchors(data[key],name)}
            params=mappings(train,marks,name,axis)
            p=axes[axis]
            cuts=partitions(params,len(p),0)
            if [evaluate(p,c) for c in cuts]!=record['runs']['0']:
                raise ValueError('score drift')
            code=g['labels'][name]['code']
            if code in entries:raise ValueError('ambiguous code')
            entries[code]=dict(name=name,axis=axis,landmarks=len(marks),cuts=[c.tolist() for c in cuts])
        catalog[source]=dict(specimen=key,dims=g['dims'],entries=entries)
    out=dict(input=sha256(derived_bytes('section_bias.js')).hexdigest(),catalog=catalog)
    file,symbol=('src/guided_middle.js','guidedMiddle') if middle else ('src/guided_catalog.js','guidedCatalog')
    (ROOT/file).write_text('const '+symbol+'='+json.dumps(out,separators=(',',':'))+';\n')

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--middle',action='store_true')
    main(parser.parse_args().middle)
