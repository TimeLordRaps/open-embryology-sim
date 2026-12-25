"""Test a hypothesized display convention separately from full-precision verification."""
from decimal import Decimal, ROUND_HALF_UP
from math import log
from pathlib import Path
import json
import subprocess
from urllib.request import urlopen
from bs4 import BeautifulSoup

# Candidate normal multipliers for percentiles 3, 5, 10, 50, 90, 95 and 97.
multipliers = [-1.88, -1.645, -1.28, 0, 1.28, 1.645, 1.88]

def displayed(value, digits):
    intermediate = Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return intermediate.quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)

def rates(number, name):
    if number in (2,3):
        # Independent test metrics from table 6, excluded from the simulation.
        for week in range(16,39):
            t = week/10
            if number == 2:  # Biparietal diameter
                yield 2.263092+.6066072*t*t-.5224027*t*t*log(t), .3886744+.0022155*week
            else:  # Occipitofrontal diameter
                yield 4.308462+.2489315*t*t-.3629665*t*t*log(t), -.1167106+.0273527*week
    else:
        script = 'console.log(JSON.stringify(Array.from({length:23},(_,i)=>require("./velocity.js").velocityAt('+json.dumps(name)+',16+i))))'
        yield from json.loads(subprocess.check_output(["node","-e",script],cwd=Path(__file__).parent.parent))

with urlopen("https://pmc.ncbi.nlm.nih.gov/articles/PMC7858163/",timeout=15) as response:
    article = BeautifulSoup(response.read(),"html.parser")
failures = []
for number,name in [(1,"Head Circumference"),(5,"Abdominal Circumference"),(4,"Femur Length"),
                    (2,"Biparietal Diameter"),(3,"Occipitofrontal Diameter")]:
    table = article.select_one(f"#tbl{number} table")
    if table.get_text(" ",strip=True).split()[4:11] != "C3 C5 C10 C50 C90 C95 C97".split():
        raise ValueError("Unexpected columns")
    matches = 0
    rows = table.select("tr")[2:]
    for week,row,(mean,spread) in zip(range(16,39),rows,rates(number,name),strict=True):
        cells = row.get_text(" ",strip=True).replace("−","-").split()
        if int(cells[0]) != week:
            raise ValueError(cells)
        for multiplier,cell in zip(multipliers,cells[1:],strict=True):
            result = displayed(mean+multiplier*spread,2 if number==1 else 1)
            if result != Decimal(cell):
                failures.append((name,week,multiplier,str(result),cell))
            else:
                matches += 1
    print(name,matches,"of 161")
if failures:
    raise SystemExit(f"Mismatch count {len(failures)}, examples {failures[:3]}")
