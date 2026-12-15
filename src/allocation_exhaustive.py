"""Compare retained outcomes to all disjoint sets of exported individual moves."""
def verify(o):
    fields=("audit","rollingAudit","rollingStressAudit")
    def bounds(c):
        return tuple(c[k]["maximum"] for k in fields)
    def actors(c):
        t=c["transfer"]
        return {t["from"],t["to"]}
    count=0
    unique={}
    def visit(start,group,used):
        nonlocal count
        if len(group)>1:
            count+=1
            owners={i:c for c in group for i in actors(c)}
            signature=tuple(sorted((c["transfer"]["from"],c["transfer"]["to"]) for c in group))
            if signature not in unique:
                shares=[]
                for outcome in o["outcomes"]:
                    key=outcome["queueKey"]
                    original=o["alternateQueues"][key] if o["queues"][key]["balance"] else o["queues"][key]
                    for i,row in enumerate(original["cases"]):
                        if i in owners:
                            row=owners[i]["queues"][key]["cases"][i]
                        n=sum(t["gestationalRelease"]<row[k+1][0]["gestation"] for k,v in enumerate(row[:-1]) for t in v)
                        shares.append(n/(3*(len(row)-1)))
                unique[signature]=sorted(shares)
            limits=tuple(map(max,zip(*(bounds(c) for c in group))))
            assert any(all(a<=b for a,b in zip(bounds(c),limits)) and c["shares"]>=unique[signature]
                       for c in o["combinations"]), (signature,limits)
        for i in range(start,len(o["transfers"])):
            edge=o["transfers"][i]
            if not actors(edge)&used:
                visit(i+1,group+[edge],used|actors(edge))
    visit(0,[],set())
    assert count>=o["matchingsEvaluated"]>0
    print("Exhaustive coverage",count,"groups",len(unique),"directed case sets")
