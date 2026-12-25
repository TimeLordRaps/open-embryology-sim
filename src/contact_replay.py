"""Build a local replay catalogue from the five-second audit without atlas geometry."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_tail import ROOT,load,json,sha256
audit=json.loads((ROOT/'five_second_audit.json').read_text())
for f,digest in audit['files'].items():
    if sha256(resolve(f).read_bytes()).hexdigest()!=digest:raise ValueError(f)
catalog={**load('src/guided_catalog.js')['catalog'],**load('src/guided_middle.js')['catalog']}
rows=[]
for item in audit['rows']:
    case=item['specimen']
    digest,=[k for k,g in catalog.items() if g['specimen']==case]
    if case=='CS18-6524':
        file='envelope_large_five.json'
        scan=json.loads((ROOT/file).read_text())['scan']
    else:
        file,=[f for f in audit['files'] if f.startswith('five_second_exports/'+case) and json.loads((ROOT/f).read_text())['selected']==item['source']]
        scan=json.loads((ROOT/file).read_text())
    assert scan['params']==dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=5)
    assert item['faces']==scan['faces'] and item['outside']==sum(len(c['outside']) for c in scan['cases'].values())
    for k,c in scan['cases'].items():
        assert not c['ambiguous'] and all(v['high']<scan['bounds'][k]['low'] or v['low']>scan['bounds'][k]['high'] for v in c['outside'])
    rows.append(dict(specimen=case,digest=digest,file=file,checksum=audit['files'][file],**scan))
rows.sort(key=lambda r:r['specimen'])
text='const contactReplay='+json.dumps(rows,separators=(',',':'))+';\n'
target=ROOT/'src/contact_replay.js'
if target.exists():
    if target.read_text()!=text:raise ValueError('Replay changed')
else:
    with target.open('x',newline='\n') as f:f.write(text)
print(len(rows),'interfaces',sum(len(c['outside']) for r in rows for c in r['cases'].values()),'flags')
