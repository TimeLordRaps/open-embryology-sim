"""Test exact name matches outside the original panel, without palette screening."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_convention import ROOT,BOOK,ARCHIVE,load,fetch,read,volume_sheet,counts,json,sha256,math,subprocess
from collections import defaultdict,Counter
import re

def normalize(s):
    return ' '.join(s.replace('_',' ').casefold().split())

def column(n):
    return (column((n-1)//26) if n>26 else '')+chr(65+(n-1)%26)

def materials(raw):
    header=raw[:262144].split(b'# Data section follows')[0].decode('latin1')
    block=header.split('    Materials {\n')[1].split('\n    }')[0]
    entries=re.findall(r'^        ([^{}\n]+) \{\n([^{}]*)\}',block,re.M)
    if len(entries)!=block.count('{'):raise ValueError('incomplete material table')
    rows=[]
    for i,(name,body) in enumerate(entries):
        ids=re.findall(r'^ +Id (\d+),?$',body,re.M)
        rows.append((normalize(name),i,int(ids[0]) if len(ids)==1 else None))
    return rows

def match(headers,entries,original):
    byname=defaultdict(list)
    ids=Counter(d for _,_,d in entries)
    for name,i,d in entries:
        if i:byname[name].append((i,d))
    frequencies=Counter(headers.values())
    for j,name in headers.items():
        if j in original:yield j,'original',None
        elif frequencies[name]!=1 or len(byname[name])>1:yield j,'ambiguous name',None
        elif not byname[name]:yield j,'no exact name',None
        else:
            i,d=byname[name][0]
            if d is None or not 0<d<256 or ids[d]!=1:yield j,'ambiguous identifier',None
            else:yield j,'matched',(i,d)

def crosscheck(case,am,total):
    js="""const a=require('fs').readFileSync(0),count=new Array(256).fill(0);
    function add(v){for(let i=0;i<v.length;i++)count[v[i]]++}
    if(process.argv[1]==='CS18-6524')require('./slice_decode').stage18(a,add);
    else add(require('./amira_volume').decodeAmira(a).values);
    console.log(JSON.stringify(count))"""
    actual=json.loads(subprocess.check_output(['node','-e',js,case],input=am,cwd=ROOT/'src'))
    if actual!=total.tolist():raise ValueError('grid count disagreement')

def evaluate(sheet,case,entries,total,prior):
    stage,number=case[2:].split('-')
    i,=[n for n in range(sheet.nrows) if sheet.row_values(n)[:2]==[int(stage),int(number)]]
    headers={column(j+1):normalize(s) for j,s in enumerate(sheet.row_values(1)) if j>=3 and s.strip()}
    original={re.sub('[0-9]','',v['cell']) for v in prior.values()}
    if len(original)!=10 or not original<=headers.keys():raise ValueError('panel drift')
    cells={}
    for col,status,indices in match(headers,entries,original):
        item=cells[col+str(i+1)]=dict(status=status)
        if indices is None:continue
        pos,declared=indices
        j=0
        for letter in col:j=26*j+ord(letter)-64
        volume=sheet.cell_value(i,j-1)
        if not isinstance(volume,float) or not math.isfinite(volume) or volume<=0:
            item.update(status='volume unavailable')
            continue
        item.update(name=headers[col],position=pos,identifier=declared,code=int(total[pos]),declared=int(total[declared]),volume=volume)
        item['status']='eligible' if item['code'] and item['declared'] else 'empty grid label'
    return cells

if __name__=='__main__':
    sheet=volume_sheet()
    prior=load('atlas_convention.js')['cases']
    identity=load('atlas_identity.js')
    cases={}
    for case in prior:
        get=read if case.endswith('6524') else lambda ext:fetch(case,ext)
        am=get('am')
        tif=get('tif')
        if any(sha256(raw).hexdigest()!=identity[case][ext] for raw,ext in [(am,'am'),(tif,'tif')]):raise ValueError('source drift')
        entries=materials(am)
        total=counts(tif)
        crosscheck(case,am,total)
        rows=cases[case]=evaluate(sheet,case,entries,total,prior[case])
        print(case,Counter(r['status'] for r in rows.values()),[v.get('name') for v in rows.values() if v['status']=='eligible'],flush=True)
        del am,tif
    out=dict(workbook=BOOK,archive=ARCHIVE,prior=sha256(derived_bytes('atlas_convention.js')).hexdigest(),cases=cases)
    (ROOT/'src/atlas_extension.js').write_text('const atlasExtension='+json.dumps(out,separators=(',',':'))+';\n')
