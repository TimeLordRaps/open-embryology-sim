"""Generate local atlas observations from the pinned supplementary workbook."""
from atlas_convention import volume_sheet,BOOK
from collections import Counter
from pathlib import Path
import hashlib,json,math,sys

HEADINGS=['Oesophagus incl lumen','Stomach incl lumen','Hepatic diverticulum / liver',
          'Mesonephros','Surrounding mesenchyme and mesentery','Thyroid gland',
          'Myocardium','Heart lumen','Neural tube excl lumen','Neural canal']

def index(sheet,header):
    import xlrd
    labels=sheet.row_values(header)
    fields=['Total intra-embryonic volume',*HEADINGS]
    if any(labels.count(key)!=1 for key in fields):
        raise ValueError('Ambiguous heading')
    columns=[labels.index(key) for key in fields]
    rows={}
    for i in range(header+1,sheet.nrows):
        stage,specimen,day=sheet.row_values(i)[:3]
        key=(int(stage),str(int(specimen)) if isinstance(specimen,float) else specimen)
        if key in rows or stage!=key[0] or not key[1] or day!=int(day):
            raise ValueError('Invalid observation identity')
        def value(k):
            cell=sheet.cell(i,k)
            if cell.ctype==xlrd.XL_CELL_ERROR:
                return xlrd.error_text_from_code[cell.value]
            if cell.ctype in (xlrd.XL_CELL_EMPTY,xlrd.XL_CELL_BLANK):return ''
            if cell.ctype!=xlrd.XL_CELL_NUMBER:raise ValueError('Unexpected cell type')
            return cell.value
        rows[key]=(int(day),[value(k) for k in columns])
    return rows

def number(x):
    return type(x) in (float,int) and math.isfinite(x)

def compare(value,denominator,reported,paired):
    if not paired:return ['unpaired',None]
    if value=='' and reported in ('','#N/A'):return ['missing',None]
    if not number(value) or not number(denominator) or not 0<=value<=denominator or denominator<=0:
        return ['invalid',None]

    if not number(reported) or not math.isclose(value/denominator,reported,rel_tol=1e-12,abs_tol=0):
        return ['conflict',None]
    return ['matched',value/denominator]

def extract(sheet):
    absolute=index(sheet,1)
    relative=index(sheet.book.sheet_by_name('Relative volumes'),2)
    if set(relative)-set(absolute) or Counter(s for s,_ in absolute)!={s:2 for s in range(7,24)}:
        raise ValueError('Unexpected coverage')
    observations=[]
    for key,(day,values) in absolute.items():
        other,ratios=relative.get(key,(day,['']*len(values)))
        if other!=day or (key in relative and ratios[0]!=1):raise ValueError('Unmatched metadata')
        results=[compare(v,values[0],r,key in relative) for v,r in zip(values[1:],ratios[1:])]
        observations.append([*key,day,results])
    return dict(workbook=BOOK,headings=HEADINGS,rows=observations)

if __name__=='__main__':
    data=extract(volume_sheet())
    raw=json.dumps(data,sort_keys=True,separators=(',',':'),allow_nan=False).encode()
    print(hashlib.sha256(raw).hexdigest())
    for j,name in enumerate(HEADINGS):
        print(name,dict(Counter(row[3][j][0] for row in data['rows'])))
    if len(sys.argv)==2:
        dest=Path(sys.argv[1]).resolve()
        if dest.is_relative_to(Path(__file__).resolve().parent.parent):raise ValueError('Keep output outside repository')
        with dest.open('xb') as f:f.write(raw)
