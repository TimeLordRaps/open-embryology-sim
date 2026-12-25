"""Count one classification per face per spacing. Bind each export and solver receipt."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from pathlib import Path
from hashlib import sha256
import json
ROOT=Path(__file__).resolve().parent.parent
files={}
def load(name):
    raw=(ROOT/name).read_bytes()
    files[name]=sha256(raw).hexdigest()
    data=json.loads(raw)
    for f,expected in data.get('files',{}).items():
        if sha256(resolve(f).read_bytes()).hexdigest()!=expected:raise ValueError('Source drift: '+f)
    return data

def summarize(scan,expected):
    if scan['params']!=dict(a=1,b=0,ka=0,kb=0,speed=1,seconds=5):
        raise ValueError('Incorrect experiment')
    if set(scan['cases'])!={'centres','edges','table'} or scan['faces']!=expected:
        raise ValueError('Incomplete grid')
    checked=outside=0
    for c in scan['cases'].values():
        if any(type(n)!=int or n<0 for n in c['counts']) or sum(c['counts'])!=expected:
            raise ValueError('Invalid stopping counts')
        faces=[r['face'] for r in c['outside']]
        if c['ambiguous'] or len(set(faces))!=len(faces) or any(f<1 or f>expected for f in faces):
            raise ValueError('Unresolved or invalid addresses')
        checked+=sum(c['counts'])
        outside+=len(faces)
    return dict(source=scan['selected'],faces=expected,classifications=checked,outside=outside,inside=checked-outside)

def main():
    meta=load('atlas_tail.json')['cases']
    small=load('envelope_836_five.json')
    prior=load('envelope_scan.json')
    big=load('envelope_large_five.json')['scan']
    reference=load('large_reference.json')['checks']
    rows=[]
    for specimen in ('CS13-836','CS23-9226'):
        for j,row in enumerate(meta[specimen]['rows']):
            scan=load(f'five_second_exports/{specimen}_{j}.json')
            assert all(scan[k]==row[k] for k in ('edgeIndex','selected','pitches','params'))
            if specimen=='CS13-836':
                assert scan==small['scans'][j]
                for k,c in scan['cases'].items():
                    ref,=[r for r in small['checks'] if r['source']==row['selected'] and r['spacing']==k]
                    assert ref['faces']==row['total'] and ref['referenceOutside']==len(c['outside'])
            else:
                for k,c in scan['cases'].items():
                    ref=prior['reports'][j]['cases'][k]
                    assert ref['referenceMisses']==0 and ref['counts']==c['counts']
                    assert [v['face'] for v in ref['outside']]==[v['face'] for v in c['outside']]
            rows.append(dict(specimen=specimen,**summarize(scan,row['total'])))
    for k,c in big['cases'].items():
        r=reference[k]
        assert r['outside']==len(c['outside']) and r['inside']+r['outside']==big['faces']
    # Envelope face count of specimen 6524 recorded in the replay catalogue (data/derived/, not redistributed).
    faces,=[r['faces'] for r in derived_json('contact_replay.js') if r['specimen']=='CS18-6524']
    rows.append(dict(specimen='CS18-6524',**summarize(big,faces)))
    totals={k:sum(r[k] for r in rows) for k in ['faces','classifications','outside','inside']}
    print(totals)
    files['src/five_second_audit.py']=sha256(Path(__file__).read_bytes()).hexdigest()
    text=json.dumps(dict(files=files,rows=rows,totals=totals),sort_keys=True,indent=1)+'\n'
    path=ROOT/'five_second_audit.json'
    if path.exists():
        if path.read_text()!=text:raise ValueError('Audit changed')
    else:
        with path.open('x',newline='\n') as f:f.write(text)
if __name__=='__main__':main()
