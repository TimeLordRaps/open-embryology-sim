"""Compare computed values with published velocity centiles at integer midpoints."""
import json
import subprocess
from pathlib import Path
from urllib.request import urlopen
from bs4 import BeautifulSoup
from statistics import NormalDist

source = "https://pmc.ncbi.nlm.nih.gov/articles/PMC7858163/"
with urlopen(source,timeout=15) as response:
    article=BeautifulSoup(response.read(),"html.parser")
print(article.title.get_text(strip=True))
print(article.select_one('meta[name="citation_author"]')["content"])
total_failures=0
for number,name,precision in [(1,"Head Circumference",2),(5,"Abdominal Circumference",1),(4,"Femur Length",1)]:
    script = 'console.log(JSON.stringify(Array.from({length:23},(_,i)=>require("./velocity.js").velocityAt('+json.dumps(name)+',16+i))))'
    results=json.loads(subprocess.check_output(["node","-e",script],cwd=Path(__file__).parent.parent))
    table=article.select_one(f"#tbl{number} table")
    rows=table.select("tr")[2:]
    errors=[]
    for week,row in enumerate(rows,16):
        cells=row.get_text(" ",strip=True).replace("−","-").split()
        if int(cells[0])!=week or len(cells)!=8:
            raise ValueError(cells)
        mean,sd=results[week-16]
        for column,q in [(3,0.1),(4,0.5),(5,0.9)]:
            value=NormalDist(mean,sd).inv_cdf(q)
            errors.append(abs(value-float(cells[column])))
    failures=sum(e>0.5*10**(-precision) for e in errors)
    print(name,len(errors),"outside rounding",failures,"maximum difference",max(errors))
    total_failures+=failures
    if len(errors)!=69:
        raise ValueError("Source or discrepancy pattern changed")
if total_failures:
    raise SystemExit(f"FAIL: {total_failures} values outside rounding tolerance")
print("All values within rounding tolerance")


