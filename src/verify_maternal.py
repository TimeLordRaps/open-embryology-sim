"""Compare the offline maternal reference with the published table, independently of the chart."""
import json
import subprocess
from pathlib import Path
from urllib.request import urlopen
from bs4 import BeautifulSoup

local=json.loads(subprocess.check_output(["node","-e","console.log(JSON.stringify(require('./maternal')))"],cwd=Path(__file__).parent.parent))
url="https://pmc.ncbi.nlm.nih.gov/articles/PMC7788439/#tbl0003"
if local["maternalSource"]!=url:
    raise ValueError("Source mismatch")
with urlopen(url,timeout=15) as response:
    section=BeautifulSoup(response.read(),"html.parser").select_one("#tbl0003")
if "maternal haemoglobin (in g/L)" not in section.get_text(" ",strip=True):
    raise ValueError("Unexpected measurement or unit")
headings=["".join(c.stripped_strings).replace(" ","") for c in section.select("thead th")]
columns=[headings.index(str(q)+"thcentile") for q in (10,50,90)]
for week,row,reference in zip(range(14,41),section.select("tbody tr"),local["maternalReference"],strict=True):
    cells=[" ".join(c.get_text(" ",strip=True).split()) for c in row.select("th,td")]
    if cells[0]!=f"{week} weeks + 0 days" or reference!=[int(cells[i]) for i in columns]:
        raise ValueError((week,cells,reference))
print("81 maternal hemoglobin reference values matched Table 3, exact weeks 14–40, grams per litre")
