"""Recheck Table S1 in the exact University of Amsterdam chapter, without storing the chapter."""
from pathlib import Path
import hashlib
import re
import sys
import fitz
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/"src"))
from uva_chapter import identify

url = "https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf"
if sys.argv[1:] == ["--fetch"]:
    import requests
    response = requests.get(url, timeout=60)
    response.raise_for_status()
    raw = response.content
elif len(sys.argv)==2:
    raw=Path(sys.argv[1]).read_bytes()
else:
    raise SystemExit("Supply a local chapter path or --fetch")
# The repository stamps each download with its date, so a copy downloaded on
# another day is recognised by its pages after the cover (src/uva_chapter.py).
known=("b018547ed4155cb95fb48b19eafba57cd3297022df4e8ef6765b767650d37568",
       "ed3ac3a378014cd2a13d5ff8cb1b2506b19ce04258320c837d9f374e31719d2d")
digest=identify(raw,known)
js=Path("src/label_stack.js").read_text(encoding="utf8")
assert all(d in js for d in known) and url+"#page=41" in js
with fitz.open(stream=raw,filetype="pdf") as doc:
    page=doc[40]
    assert "Table S1" in page.get_text()
    words=page.get_text("words")
    for specimen in ("836","6524","9226"):
        anchor,=[w for w in words if w[4]==specimen]
        # Table rotated relative to the page. Read each specimen across its own row.
        row=[w[4] for w in sorted(words,key=lambda w:w[1])
             if abs(w[0]+w[2]-anchor[0]-anchor[2])<8]
        assert row[1:3]==["CC",specimen] and row[-4]=="t",row
        values=[float(n) if "." in n else int(n) for n in [specimen,row[0],row[4],*row[-3:]]]
        if specimen=="6524":
            assert values==[6524,18,11.6,10,957,10],values
        else:
            assert str(values).replace(" ","") in js,values
        # The guided viewer uses section count and depth from each row.
        # Thickness and calculated spacing differ for specimen 9226.
        viewer=Path("src/middle_view.js").read_text(encoding="utf8")
        number,stage,_,_,sections,depth=values
        entry=f'"CS{stage}-{number}":{{number:{number},sections:{sections},depth:{depth}}}'
        assert entry in viewer,entry
        print("specimen, stage, size in millimetres, thickness in micrometres, sections, calculated spacing in micrometres",values)
    assert re.search("shrinkage between embryos",doc[19].get_text())
print("PASS",digest)
