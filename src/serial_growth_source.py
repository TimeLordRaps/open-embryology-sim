"""Verify Oxford chart values at the nine weeks used by the serial laboratory."""
from pathlib import Path
import hashlib,json,sys
from urllib.request import urlopen
import fitz

def chart(code,title):
    url=f"https://intergrowth21.com/sites/default/files/2023-01/grow_fetal-zs_{code}_table.pdf"
    with urlopen(url,timeout=30) as response:
        data=response.read()
    with fitz.open(stream=data,filetype="pdf") as doc:
        words=doc[0].get_text("words")
        tokens=doc[0].get_text().split()
    if tokens[:7]!=list(map(str,range(-3,4))) or title+" (mm)" not in " ".join(tokens):
        raise ValueError((code,tokens[-24:]))
    centers=[(word[0]+word[2])/2 for word in words[:7]]
    rows={}
    for week in (18,23,28,30,32,34,36,38,40):
        start=7+8*(week-14)
        values=list(map(float,tokens[start+1:start+8]))
        if int(tokens[start])!=week or len(values)!=7 or not all(0<a<b for a,b in zip(values,values[1:])):
            raise ValueError(week)
        y,=[w[1] for w in words if w[0]<115 and w[4]==str(week)]
        for center,value in zip(centers,values):
            cell,=[w[4] for w in words if abs(w[1]-y)<3 and abs((w[0]+w[2])/2-center)<12]
            if float(cell)!=value:
                raise ValueError((week,center,value))
        rows[str(week)]=values
    return dict(source=url,digest=hashlib.sha256(data).hexdigest(),rows=rows)

charts={}
for metric,code,title in [
 ("Head circumference","hc","Head Circumference"),
 ("Abdominal circumference","ac","Abdominal Circumference"),
 ("Femur length","fl","Femur Length"),
 ("Biparietal diameter","bpd","Bi-Parietal Diameter"),
 ("Occipitofrontal diameter","ofd","Occipito-Frontal Diameter")]:
    charts[metric]=chart(code,title)
target=Path(__file__).with_name("serial_growth_chart.js")
content="const serialChart="+json.dumps(charts,separators=(",",":"))+";\n"
if "--initialize" in sys.argv:
    with target.open("x",encoding="utf8") as out:
        out.write(content)
if target.read_text(encoding="utf8")!=content:
    raise ValueError("Source or chart changed")
print("PASS five source digests and 315 chart values checked against column positions")
