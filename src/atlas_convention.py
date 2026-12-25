"""Compare label encodings against same-atlas organ volume ratios."""
from local_data import derived_json, derived_bytes, resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
from atlas_transport import ROOT,load,fetch,read,Image,io,json,np,sha256
from PIL import ImageSequence
import zipfile,subprocess,math

ARCHIVE='b0962744df1326eae9782a10c77996f8073a59619ce6152708ce0d7d937251bc'
BOOK='55f97def1f79d9923076260a183931be5a76d7597109cbb2fab7ba198cb73538'
URL='https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip'

def volume_sheet():
    import requests,xlrd
    buf=io.BytesIO()
    with requests.get(URL,stream=True,timeout=60) as response:
        response.raise_for_status()
        for chunk in response.iter_content(131072):
            buf.write(chunk)
            if buf.tell()>90459243:raise ValueError('archive size')
    if sha256(buf.getbuffer()).hexdigest()!=ARCHIVE:raise ValueError('archive fingerprint')
    with zipfile.ZipFile(buf) as archive:
        raw=archive.read('Supplementary excel files/Supplementary Excel 1.xls')
    if sha256(raw).hexdigest()!=BOOK:raise ValueError('workbook fingerprint')
    return xlrd.open_workbook(file_contents=raw).sheet_by_name('Absolute volumes')

def workbook():
    sheet=volume_sheet()
    columns=json.loads(subprocess.check_output(['node','-p','JSON.stringify(require("./palette_evidence").atlasVolumeColumns)'],cwd=ROOT/'src'))
    result={}
    for stage,specimen in [(13,836),(18,6524),(23,9226)]:
        matches=[i for i in range(sheet.nrows) if sheet.row_values(i)[:2]==[stage,specimen]]
        print(stage,specimen,matches,flush=True)
        if len(matches)!=1:raise ValueError('specimen row')
        i=matches[0]
        values={}
        for col,name,*_ in columns:
            j=0
            for letter in col:j=26*j+ord(letter)-64
            if name.lower().replace('_',' ') not in sheet.cell_value(1,j-1).lower():raise ValueError(name)
            v=sheet.cell_value(i,j-1)
            if not isinstance(v,float) or not math.isfinite(v) or v<=0:v=None
            values[name]=dict(cell=col+str(i+1),volume=v)
        result[f'CS{stage}-{specimen}']=values
    return result

def counts(raw):
    total=np.zeros(256,dtype=np.int64)
    with Image.open(io.BytesIO(raw)) as im:
        for page in ImageSequence.Iterator(im):
            total+=np.bincount(np.asarray(page).ravel(),minlength=256)
    return total

if __name__=='__main__':
    data=workbook()
    identity=load('atlas_identity.js')
    for case,rows in data.items():
        raw=read('tif') if case.endswith('6524') else fetch(case,'tif')
        if sha256(raw).hexdigest()!=identity[case]['tif']:raise ValueError('image fingerprint')
        total=counts(raw)
        del raw
        for name,row in rows.items():
            meta=identity[case]['rows'][name]
            for method in ['code','declared']:
                index=meta[method]
                row[method]=int(total[index]) if 0<index<len(total) else None
        print(case,[(k,r['code'],r['declared'],r['volume']) for k,r in rows.items()],flush=True)
    result=dict(archive=ARCHIVE,workbook=BOOK,identity=sha256(derived_bytes('atlas_identity.js')).hexdigest(),cases=data)
    (ROOT/'src/atlas_convention.js').write_text('const atlasConvention='+json.dumps(result,separators=(',',':'))+';\n')
