"""Verify locally transcribed source values against the structured article."""
import json
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen
from xml.etree import ElementTree
from hashlib import sha256

source="https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10353956/fullTextXML"

def article(url,pause=30):
    """The article XML; one more try after a pause when the server answers with a 5xx error
    (Europe PMC answered HTTP 500 once; whether that was transient is UNKNOWN)."""
    try:
        with urlopen(url,timeout=60) as response:return response.read()
    except HTTPError as error:
        if error.code<500:raise
        print(f"HTTP {error.code} from the article host; trying once more in {pause} s",flush=True)
    time.sleep(pause)
    with urlopen(url,timeout=60) as response:return response.read()

root=ElementTree.fromstring(article(source))
assert "10.1007/s10396-023-01315-w" in [n.text for n in root.findall(".//article-id")]
print([n.text for n in root.findall(".//article-id")])
raw=Path(__file__).with_name("gestation_flow_data.js").read_bytes()
data=raw.decode("utf8")
tables=json.loads(data.partition("=")[2].strip().removesuffix(";"))
for number,local in enumerate(tables,2):
    table=root.find(f".//table-wrap[@id='Tab{number}']")
    header=[n.text for n in table.findall(".//thead//th")]
    assert header==["Weeks","Percentile","5%","10%","50%","90%","95%"]
    rows=[[float("".join(cell.itertext())) for cell in row.findall("td")] for row in table.findall(".//tbody/tr")]
    assert len(rows)==16 and rows==local,(number,rows)
    assert [row[0] for row in rows]==list(range(19,35))
    print("Unordered percentile rows",[r for r in rows if r[1:]!=sorted(r[1:])])
assert len(tables)==2
import re
import sys
from local_data import DERIVED, LocalDataMissing, derived_bytes, derived_registry
table=root.find(".//table-wrap[@id='Tab4']")
headers=["".join(cell.itertext()) for cell in table.findall(".//thead//th")]
assert len(headers)==4 and all(name in header for name,header in zip(["Gestational age","Japan","Italy","Norway"],headers))
def values(cell):
    return list(map(float,re.findall(r"[0-9]+(?:[.][0-9]+)?","".join(cell.itertext()))))
rows=table.findall(".//tbody/tr")
# Table 4's Italy and Norway columns are quoted from two other studies (Bellotti et al.; Acharya et
# al.) whose reuse terms are unknown, so this repository does not redistribute them. --write builds
# data/derived/gestation_flow_comparison.js on this computer from the article (Ozawa et al. 2023 is
# CC BY 4.0); the result must equal the pin in src/derived_registry.js.
def number(v):
    return int(v) if float(v).is_integer() else v
built=[]
for row in rows:
    week,japan,italy,norway=map(values,row.findall("td"))
    original=tables[1][int(week[0])-19]
    assert japan==[original[3],original[2],original[4]]
    built.append([number(v) for v in [*week,*italy,*norway]])
assert len(built)==4
text=("const flowComparisonData="+json.dumps(built,separators=(",",":"))+";\n").encode("utf8")
name="gestation_flow_comparison.js"
if sys.argv[1:]==["--write"]:
    if sha256(text).hexdigest()!=derived_registry()[name]["sha256"]:
        raise SystemExit(f"STOP {name}: the values read from the article differ from the pinned copy")
    DERIVED.mkdir(parents=True,exist_ok=True)
    (DERIVED/name).write_bytes(text)
    print("wrote data/derived/"+name)
try:
    comparison=derived_bytes(name)
except LocalDataMissing:
    comparison=None
    print("Table 4 comparison values not built here (python -B src/gestation_flow_source.py --write)")
if comparison is not None:
    assert comparison==text,"data/derived/"+name+" differs from the article"
print("PASS Tables 2, 3 and 4",sha256(raw).hexdigest(),sha256(text).hexdigest())
