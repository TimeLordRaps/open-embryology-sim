"""Santos et al., eLife 88584, supplementary file 2, version 1. In-memory only."""
from hashlib import sha256
from io import BytesIO
from statistics import mean,stdev
from urllib.request import build_opener
from docx import Document
from atlas_stream import NoRedirect

URL="https://cdn.elifesciences.org/articles/88584/elife-88584-supp2-v1.docx"
PIN="30b541cb84229761c156f8e31096ae239549ccd7512b804d48c0a6e098bc7bf8"
COUNTS={13:7,14:5,15:7,16:8,17:4,18:6}
METRICS=("crown-rump","total tail")

def parse(raw):
    if sha256(raw).hexdigest()!=PIN:
        raise ValueError("Supplement fingerprint mismatch")
    doc=Document(BytesIO(raw))
    rows=list(doc.tables[0].rows)
    if [c.text for c in rows[0].cells][3:5]!=["Crown-rump length (mm) **","Tail length (mm) **"]:
        raise ValueError("Measurement header changed")
    groups={k:[] for k in COUNTS}
    stage=None
    for row in rows[1:]:
        cells=[c.text.strip() for c in row.cells]
        if cells[0]:
            stage=int(cells[0])
        if stage not in groups:
            raise ValueError("Unassigned stage")
        groups[stage].append(tuple(float(x) if x else None for x in cells[3:5]))
    if {k:len(v) for k,v in groups.items()}!=COUNTS:
        raise ValueError("Stage count mismatch")
    return groups

def load():
    with build_opener(NoRedirect()).open(URL,timeout=30) as response:
        if response.status!=200:
            raise ValueError("Incomplete supplement")
        return parse(response.read(20673))

def series(groups,index):
    return {k:[r[index] for r in rows if r[index] is not None] for k,rows in groups.items()}

def forecast(history,target):
    if sorted(history)!=list(range(13,target)) or target<15:
        raise ValueError("Need contiguous earlier stages only")
    x=sorted(history)
    y=[mean(history[k]) for k in x]
    center=mean(x)
    slope=sum((k-center)*v for k,v in zip(x,y))/sum((k-center)**2 for k in x)
    return y[-1],mean(y)+slope*(target-center)

def replay(values):
    for k in range(15,19):
        predictions=forecast({s:values[s] for s in range(13,k)},k)
        errors=tuple(mean(abs(v-p) for v in values[k]) for p in predictions)
        yield k,predictions,errors

def deletion_gaps(groups,index):
    """Trend minus persistence, recomputing later fits after each single deletion."""
    for stage,rows in groups.items():
        for j in range(len(rows)):
            subset={**groups,stage:rows[:j]+rows[j+1:]}
            yield mean(e[1]-e[0] for _,_,e in replay(series(subset,index)))

if __name__=="__main__":
    groups=load()
    for index,label in enumerate(METRICS):
        values=series(groups,index)
        print(label,"millimetres, stage, measured, mean, sample standard deviation")
        for k,v in values.items():
            print(k,len(v),round(mean(v),4),round(stdev(v),4))
        rows=list(replay(values))
        for k,p,e in rows:
            print(k,"last and trend predictions",p,"mean absolute errors",e)
        print("Equal-stage mean absolute errors",*[mean(e[i] for k,p,e in rows) for i in (0,1)])
        gaps=list(deletion_gaps(groups,index))
        print("Single-deletion gap range",min(gaps),max(gaps),"trend wins",sum(g<0 for g in gaps))
