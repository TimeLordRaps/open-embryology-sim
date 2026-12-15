"""Read official tables and compare the local numerical extract. Never overwrite it."""
from pathlib import Path
import hashlib
import json
import sys
from urllib.request import urlopen
import fitz

target = Path(__file__).with_name("reference_data.js")
tables = {}
for code, title in [("hc","Head Circumference"),("ac","Abdominal Circumference"),("fl","Femur Length")]:
    url = f"https://intergrowth21.com/sites/default/files/2023-01/grow_fetal-ct_{code}_table.pdf"
    with urlopen(url, timeout=20) as response:
        data = response.read()
    with fitz.open(stream=data, filetype="pdf") as document:
        text = document[0].get_text()
        words = document[0].get_text("words")
    lines = text.split()
    if lines[:7] != "3rd 5th 10th 50th 90th 95th 97th".split() or title+"\n(mm)" not in text or "(exact weeks)" not in text:
        raise ValueError("Unexpected source schema")
    rows = []
    for i in range(27):
        pos = 7 + 8*i
        week = int(lines[pos])
        values = list(map(float,lines[pos+1:pos+8]))
        if week != i+14 or len(values)!=7 or not all(0 < a < b for a,b in zip(values, values[1:])):
            raise ValueError((week,values))
        # Check against visual row and column positions independently of text order.
        anchors = [y for x,y,_,_,s,*_ in words if x < 115 and s == str(week)]
        if len(anchors) != 1:
            raise ValueError("Ambiguous week")
        for heading, expected in zip(["10th","50th","90th"], values[2:5]):
            center, = [(x+right)/2 for x,_,right,_,s,*_ in words if s == heading]
            cells = [s for x,y,right,_,s,*_ in words
                     if abs(y-anchors[0]) < 3 and abs((x+right)/2-center) < 12]
            if len(cells)!=1 or float(cells[0])!=expected:
                raise ValueError((title, week, heading, cells, expected))
        rows.append([week,*values[2:5]])
    tables[title] = dict(source=url,sha256=hashlib.sha256(data).hexdigest(),rows=rows)
    print(title,rows[0],rows[6],rows[-1])
content = "const growthReference = "+json.dumps(tables,indent=1)+";\n"
if "--initialize" in sys.argv:
    with target.open("x",encoding="utf8") as f:
        f.write(content)
if target.read_text(encoding="utf8") != content:
    raise ValueError("Reference bytes or extraction changed. Inspect before updating.")
print("Matched three source digests and 243 published values.")

