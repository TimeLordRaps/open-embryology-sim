"""Compare the serial laboratory's chart with the INTERGROWTH-21st z-score PDFs.

src/serial_growth_chart.js computes millimetre equivalents of scores -3 to +3 at
the nine weeks the serial laboratory uses from the published equations
(Papageorghiou et al., Lancet 2014, Table 2). Up to 0.2.1 it held 315 values
copied from the University of Oxford z-score PDFs, whose reuse terms are UNKNOWN
(docs/grounding_sources.md section 2). This optional, network-only check
downloads those PDFs, reads the same cells by column position, and reports the
largest difference from the equations. It prints; it writes nothing, and no PDF
value is stored in the repository. Needs PyMuPDF (fitz) and internet access.
"""
from pathlib import Path
import hashlib,sys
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

sys.path.insert(0,str(Path(__file__).parent))
import intergrowth_prior as ip
TOLERANCE=0.1  # the PDFs print one decimal; the paper rounds coefficients
worst=0.0
for code,title,equation in [
 ("hc","Head Circumference","Head Circumference"),
 ("ac","Abdominal Circumference","Abdominal Circumference"),
 ("fl","Femur Length","Femur Length"),
 ("bpd","Bi-Parietal Diameter","Biparietal Diameter"),
 ("ofd","Occipito-Frontal Diameter","Occipitofrontal Diameter")]:
    table=chart(code,title)
    for week,values in table["rows"].items():
        mean,sd=ip.size_moments(equation,float(week))
        for score,value in zip(range(-3,4),values):
            worst=max(worst,abs(mean+score*sd-value))
if worst>=TOLERANCE:
    raise ValueError(f"PDF differs from the equations by {worst:.4f} mm")
print(f"PASS 315 z-score PDF values within {worst:.4f} mm of the equations (nothing written)")
