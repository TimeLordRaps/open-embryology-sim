"""Verify the ten paired measurements, without extracting the archive to disk."""
from _derived_panel import require  # data/derived/ files: SKIP when not built
# The node checks below read the workbook cells kept in data/derived/thesis_volumes.js (src/palette_evidence.js,
# src/stage_scale.js); without it they raise LocalDataMissing. Check it before downloading the archive.
require(['thesis_volumes.js'])
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import zipfile
import xlrd

url="https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip"
if sys.argv[1:]==["--fetch"]:
    import requests
    buffer=io.BytesIO()
    with requests.get(url,stream=True,timeout=60) as response:
        response.raise_for_status()
        for chunk in response.iter_content(131072):
            buffer.write(chunk)
            if buffer.tell()>90459243:
                raise ValueError("Unexpected archive size")
    raw=buffer.getvalue()
elif len(sys.argv)==2:
    raw=Path(sys.argv[1]).read_bytes()
else:
    raise SystemExit("Supply a local supplementary archive or --fetch")
if hashlib.sha256(raw).hexdigest()!="b0962744df1326eae9782a10c77996f8073a59619ce6152708ce0d7d937251bc":
    raise ValueError("Unknown supplementary archive")
with zipfile.ZipFile(io.BytesIO(raw)) as archive:
    data=archive.read("Supplementary excel files/Supplementary Excel 1.xls")
script="""
const {atlasVolumeRows,atlasVolumeComparison}=require('./src/palette_evidence');
const scale={specimen:836,centres:[1,1,1],edges:[1,1,1],publishedDepth:[1,1,1]};
const missing=atlasVolumeComparison(scale,new Map([[1,'Stomach'],[2,'Stomach']]),[0,1,2]);
if(missing.rows.some(row=>row.status!=='UNKNOWN'))throw Error("Ambiguous or missing candidates");
const groups=[836,9226].map(specimen=>{
 const names=new Map([...atlasVolumeRows.map(r=>r[1]),"Cardiac_jelly","Cushion_tissue","Mesonephric_duct"].map((n,i)=>[i+1,n]));
 return atlasVolumeComparison({...scale,specimen},names,new Array(20).fill(1)).compartments;
});
const {stage23Reference,liverProportion}=require('./src/stage_scale');
const comparison=liverProportion({specimen:'CS23-9226',entries:{55:{name:'Liver'}}},'Liver',atlasVolumeRows);
console.log(JSON.stringify([atlasVolumeRows,missing,groups,stage23Reference,comparison]));
"""
rows,meta,groups,reference,comparison=json.loads(subprocess.check_output(["node","-e",script]))
assert meta["archive"]==url and hashlib.sha256(data).hexdigest()==meta["workbookSHA256"]
sheet=xlrd.open_workbook(file_contents=data).sheet_by_name(meta["sheet"])
assert sheet.cell_value(1,3)=='Total intra-embryonic volume'
assert sheet.cell_value(1,19)=='Hepatic diverticulum / liver'
assert sheet.row_values(35)[:2]==[23,9226]
assert reference['intra']==sheet.cell_value(35,3)
assert comparison['atlas']==sheet.cell_value(35,19)/sheet.cell_value(35,3)
assert comparison['kyoto']==77.40/1458.40
assert comparison['relative']==comparison['atlas']/comparison['kyoto']
print('Stage 23 volume pairs',[(sheet.cell_value(i,1),sheet.cell_value(i,3),sheet.cell_value(i,19))
      for i in range(sheet.nrows) if sheet.cell_value(i,0)==23])
relative=sheet.book.sheet_by_name('Relative volumes')
assert relative.cell_value(2,18)==sheet.cell_value(1,19)
assert relative.cell_value(2,3)==sheet.cell_value(1,3)
assert [i for i in range(sheet.nrows) if sheet.cell_value(i,0)==23]==[34,35]
assert [i for i in range(relative.nrows) if relative.cell_value(i,0)==23]==[33,34]
for i,specimen,days in [(34,950,57),(35,9226,60)]:
    assert sheet.row_values(i)[:3]==relative.row_values(i-1)[:3]==[23,specimen,days]
    ratio=sheet.cell_value(i,19)/sheet.cell_value(i,3)
    assert ratio==relative.cell_value(i-1,18)
    print('Stage 23',specimen,days,ratio,ratio/comparison['kyoto'])
assert len(rows)==len({r[0] for r in rows})==10
for column,name,*numbers in rows:
    col=0
    for c in column:
        col=col*26+ord(c)-64
    header=sheet.cell_value(1,col-1).lower()
    assert name.lower().replace("_"," ") in header,(name,header)
    for i,stage,specimen,number in [(15,13,836,numbers[0]),(35,23,9226,numbers[1])]:
        assert sheet.row_values(i)[:2]==[stage,specimen]
        assert sheet.cell_value(i,col-1)==number,(column,i+1)
for i,group in zip([15,35],groups,strict=True):
    heart=group["heart"]
    assert heart["total"]==sheet.cell_value(i,47)==heart["sum"]
    assert sheet.cell_type(i,50 if i==15 else 49)==xlrd.XL_CELL_EMPTY
    extra=heart["parts"][2]
    assert extra["value"]==sheet.cell_value(i,49 if i==15 else 50)
    assert extra["cell"]==("AX16" if i==15 else "AY36")
    duct=group["renal"]["parts"][1]
    assert duct["value"]==sheet.cell_value(i,28)
    assert duct["cell"]=="AC"+str(i+1)
    assert "duct" in sheet.cell_value(1,28).lower()
print("PASS stage 23 fractions and volume checks, two blank heart components, ambiguous and missing candidates rejected")
