"""Ishiyama et al. 2018. Collecting-system volumes and branch generations."""
from dataclasses import dataclass
import hashlib
import math
import re
from statistics import mean
from urllib.request import build_opener
from xml.etree import ElementTree
from atlas_stream import NoRedirect

URL="https://pmc-oa-opendata.s3.amazonaws.com/PMC6128595.1/PMC6128595.1.xml"
PIN="03791e0c5bac56c7823091a4dd7779087be50f1c48152e7b2ded1855b08f724f"

@dataclass(frozen=True)
class Stage:
    embryos:int
    organs:int
    percent:float
    spread:float
    branch_tips:float|None=None
    mean_depth:float|None=None
    max_depth:float|None=None
    regional:tuple[float,float]|None=None

    lobe_rows:tuple|None=None
    branching_spreads:tuple|None=None

def parse(raw):
    if hashlib.sha256(raw).hexdigest()!=PIN:
        raise ValueError("Article bytes changed")
    root=ElementTree.fromstring(raw)
    text=" ".join(root.find("body").itertext())
    counts={int(k):int(n) for k,n in re.findall(r"CS(1[4-9]|2[0-3]), n = (\d+)",text)}
    if sum(counts.values())!=50 or set(counts)!=set(range(14,24)):
        raise ValueError("Unresolved embryo counts")
    def table(i):
        node=root.find(f".//table-wrap[@id='pone.0203623.t00{i}']")
        return [["".join(c.itertext()) for c in r] for r in node.findall(".//tbody/tr")]
    headers=root.findall(".//table-wrap[@id='pone.0203623.t001']//thead/tr")
    if tuple("".join(c.itertext()) for c in (headers[0][5],headers[1][9],headers[2][16]))!=("UCS end-branching","Total amount","mean"):
        raise ValueError("Unexpected branch column")
    if ["".join(headers[1][i].itertext()) for i in (7,8)]!=["Average generation","Maximum generation"]:
        raise ValueError("Unexpected generation columns")
    regional=table(3)
    if [row[0] for row in regional]!=["Polar lobes","Upper polar","Lower polar",
                                       "Interpolar lobes","Upper interpolar","Lower interpolar"]:
        raise ValueError("Unexpected regional table")
    stages=root.findall(".//table-wrap[@id='pone.0203623.t003']//thead/tr")[0]
    if [int("".join(c.itertext())) for c in list(stages)[1:7]]!=list(range(18,24)):
        raise ValueError("Unexpected regional stages")
    def observations(k):
        col=1+2*(k-18)
        result=[]
        for row in regional:
            center=float(row[col])
            match=re.fullmatch(r"\((\d+)–(\d+)\)",row[col+1])
            if not match:
                raise ValueError("Unexpected regional range")
            low,high=map(int,match.groups())
            if not low<=center<=high:
                raise ValueError("Median outside range")
            result.append((center,low,high))
        return tuple(result)
    groups={}
    for row in table(1):
        k,n=map(int,row[:2])
        if n!=counts[k]*2 or k in groups:
            raise ValueError("Unexpected observation counts")
        groups[k]=Stage(counts[k],n,float(row[10]),float(row[11]),float(row[16]),float(row[12]),float(row[14]),
                        tuple(float(regional[j][1+2*(k-18)]) for j in (0,3)) if k>=18 else None,
                        observations(k) if k>=18 else None,tuple(float(row[i]) for i in (17,13,15)))
    if groups.keys()!=counts.keys():
        raise ValueError("Missing stage")
    rows=table(2)
    if not rows[6][0].startswith("Ratio of the UCS"):
        raise ValueError("Unexpected subgroup measure")
    parts=[(int(rows[0][i]),*map(float,rows[6][i].split("±"))) for i in (1,2)]
    return groups,parts

def load():
    with build_opener(NoRedirect()).open(URL,timeout=30) as response:
        if response.status!=200:
            raise ValueError("Incomplete response")
        return parse(response.read(116569))

def pooled(parts):
    count=sum(n for n,m,s in parts)
    center=sum(n*m for n,m,s in parts)/count
    variance=sum((n-1)*s*s+n*(m-center)**2 for n,m,s in parts)/(count-1)
    return count,center,math.sqrt(variance)

def predict(history,target):
    if sorted(history)!=list(range(14,target)) or target<16:
        raise ValueError("Expected contiguous earlier stages only")
    x=sorted(history)
    y=[history[k].percent for k in x]
    if not all(0<v<100 for v in y):
        raise ValueError("Log odds require interior proportions")
    logits=[math.log(v/(100-v)) for v in y]
    center=mean(x)
    slope=sum((k-center)*v for k,v in zip(x,logits))/sum((k-center)**2 for k in x)
    z=mean(logits)+slope*(target-center)
    return y[-1],100/(1+math.exp(-z))

def replay(groups):
    for k in range(16,24):
        predictions=predict({j:groups[j] for j in range(14,k)},k)
        row=groups[k]
        # Mean squared deviation from a constant using published sample spread.
        yield k,predictions,tuple((row.percent-p)**2+(row.organs-1)/row.organs*row.spread**2
                                  for p in predictions)

if __name__=="__main__":
    groups,parts=load()
    print("Stage 23 pooled observations, percent and sample spread",pooled(parts))
    rows=list(replay(groups))
    for k,p,e in rows:
        print(k,groups[k],p)
    print("Equal-stage root mean square errors in percentage points, persistence then log odds trend",
          [math.sqrt(mean(e[i] for k,p,e in rows)) for i in (0,1)])
