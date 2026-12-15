"""Verify locally transcribed source values against the structured article."""
import json
from pathlib import Path
from urllib.request import urlopen
from xml.etree import ElementTree
from hashlib import sha256

source="https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10353956/fullTextXML"
root=ElementTree.fromstring(urlopen(source,timeout=60).read())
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
comparison=Path(__file__).with_name("gestation_flow_comparison.js").read_bytes()
external=json.loads(comparison.decode().partition("=")[2].strip().removesuffix(";"))
table=root.find(".//table-wrap[@id='Tab4']")
headers=["".join(cell.itertext()) for cell in table.findall(".//thead//th")]
assert len(headers)==4 and all(name in header for name,header in zip(["Gestational age","Japan","Italy","Norway"],headers))
def values(cell):
    return list(map(float,re.findall(r"[0-9]+(?:[.][0-9]+)?","".join(cell.itertext()))))
rows=table.findall(".//tbody/tr")
assert len(external)==len(rows)==4
for row,local in zip(rows,external):
    week,japan,italy,norway=map(values,row.findall("td"))
    assert [*week,*italy,*norway]==local
    original=tables[1][int(week[0])-19]
    assert japan==[original[3],original[2],original[4]]
print("PASS Tables 2, 3 and 4",sha256(raw).hexdigest(),sha256(comparison).hexdigest())
