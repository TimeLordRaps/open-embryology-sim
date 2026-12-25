"""Cross-check published Kyoto specimen references without exporting identifiers."""
from kidney_reference import URL,PIN,NoRedirect,build_opener,hashlib,ElementTree,re
SECOND="https://pmc-oa-opendata.s3.amazonaws.com/PMC11006188.1/PMC11006188.1.xml"
SECOND_PIN="d69d1f5f346adcb6c36023860fab64126502e3caeb9175d701004ef28406d1a9"

def source(url,pin):
    with build_opener(NoRedirect()).open(url,timeout=30) as response:
        raw=response.read(150001)
        if response.status!=200 or hashlib.sha256(raw).hexdigest()!=pin:
            raise ValueError("Unexpected article")
    root=ElementTree.fromstring(raw)
    if "Kyoto Collection" not in " ".join(root.find("body").itertext()):
        raise ValueError("Unknown collection")
    return root

def audit():
    first=source(URL,PIN)
    second=source(SECOND,SECOND_PIN)
    examples=set()
    for caption in first.iter("supplementary-material"):
        match=re.search(r"CS(\d+).*?ID_(\d+)", " ".join(caption.itertext()))
        if match:
            examples.add(tuple(map(int,match.groups())))
    rows=second.find(".//table-wrap").findall(".//tbody/tr")
    records=set()
    remaining=0
    for row in rows:
        if remaining==0:
            stage=int("".join(row[0].itertext()))
            remaining=int(row[0].attrib["rowspan"])
            index=1
        else:
            index=0
        if len(row)!=8+index:
            raise ValueError("Unexpected table layout")
        records.add((stage,int("".join(row[index].itertext()))))
        remaining-=1
    if remaining or len(records)!=len(rows) or len(rows)!=30:
        raise ValueError("Incomplete roster")
    return {k:(sum(s==k for s,i in examples),sum(s==k for s,i in records),
               sum(s==k for s,i in examples&records)) for k in range(18,24)}

if __name__=="__main__":
    print("Stage, distinct caption examples, second roster, matched stage and identifier")
    for k,counts in audit().items():
        print(k,*counts)
