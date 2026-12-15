import os
from pathlib import Path
import json, math, sys, itertools
disrupted='--disrupted' in sys.argv
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "allocation.html").resolve().as_uri())
    params=dict(credits=16,extra=17,duration=2,scanLag=2,labLag=4) if disrupted else dict(credits=16,extra=0,duration=0,scanLag=0,labLag=1)
    for k,v in params.items():
        page.fill("#"+k,str(v))
    page.select_option("#priority","longitudinal")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    assert page.is_visible("#matched"),(errors,page.inner_text("#progress"))
    page.click("#rankTitle")
    assert page.is_visible("#staffingNote")
    with page.expect_download() as dl:
        page.click("#save")
    result=json.loads(dl.value.path().read_text())
    search=result["budgetSearch"]
    rows=search["ranking"]
    assert len(rows)==35 and search["priority"]=="longitudinal"
    def key(r):
        x=r["longitudinal"]
        return (-r["both"],-len(r["always"]),x["maximum"],x["average"],r["plan"]["total"],-r["totalAccess"])
    assert rows==sorted(rows,key=key)
    comparison=search["orderComparison"]
    assert comparison["considered"]==len(rows)*66
    assert comparison["evaluated"]==sum(r["orderSearch"]["evaluated"] for r in rows)
    assert f'{comparison["score"]["maximum"]:.4f}' in page.inner_text("#staffingNote")
    assert rows[0]["longitudinal"]["maximum"]<=comparison["score"]["maximum"]
    for i,r in enumerate(rows):
        x=r["longitudinal"]
        cells=page.locator("#rankBody tr").nth(i).locator("td").all_text_contents()
        assert cells[-2:]==[f'{x["maximum"]:.4f}',f'{x["average"]:.4f}']
        assert x["comparisons"]==16896
        eligible=[s for s in r["scores"] if (s["both"],s["always"])==(r["both"],len(r["always"]))]
        assert max((s["both"],s["always"]) for s in r["scores"])==(r["both"],len(r["always"]))
        assert len(eligible)==r["orderSearch"]["evaluated"]
        assert cells[-3]==f"{len(eligible)}/66"
        assert all(("longitudinal" in s)==(s in eligible) for s in r["scores"])
        winner=min(eligible,key=lambda s:(s["longitudinal"]["maximum"],s["longitudinal"]["average"],-s["totalAccess"]))
        assert winner["longitudinal"]==x and winner["order"]==r["order"]
        assert x["maximum"]<=r["orderSearch"]["initialScore"]["maximum"]
    o=search["observed"]
    scores=[]
    for outcome in o["outcomes"]:
        q=o["queues"][outcome["queueKey"]]
        for person,id in enumerate(outcome["latePaths"]):
            run=o["latePaths"][id]["rolling"]
            assert run["follow"]==[[t["gestationalRelease"] for t in v] for v in q["cases"][person]]
            for visits in run["scenarios"].values():
                values=[m["both"] for v in visits for m in v["metrics"]]
                scores.append(sum(values)/len(values))
    score=rows[0]["longitudinal"]
    assert len(scores)==score["comparisons"]
    assert max(scores)==score["maximum"]
    assert math.isclose(math.fsum(scores)/len(scores),score["average"],abs_tol=1e-10)
    cheapest=next(x for x in search["alternatives"] if x["priority"]=="cost")
    other=next(r for r in rows if r["plan"]==cheapest["plan"])
    assert key(other)[:2]==key(rows[0])[:2]
    assert rows[0]["plan"]==result["plan"]
    assert score["witness"]["name"] in page.inner_text("#staffingNote")
    print("winner",result["plan"],score,"cheapest",other["plan"],other["longitudinal"])
    if disrupted:
        assert comparison["evaluated"]<comparison["considered"]
        assert score["maximum"]<comparison["score"]["maximum"]
        assert rows[0]["order"]!=comparison["order"]
    validation=comparison["validation"]
    batches=validation["batches"]
    assert [b["batch"] for b in batches]==[2,3,4,5]
    assert page.is_visible("#validationPanel")
    assert page.locator("#validationRows tr").count()==5
    for i in range(8):
        for k in ["initialSeed","initialNoiseSeed","checkSeed","noiseSeed"]:
            assert len({b["records"][i][k] for b in batches})==4
        assert len({str(b["records"][i]["readings"]) for b in batches})==4
    for idx,b in enumerate(batches,1):
        cells=page.locator("#validationRows tr").nth(idx).locator("td").all_text_contents()
        before,after=b["before"],b["after"]
        assert before["comparisons"]==after["comparisons"]==16896
        assert b["maximumChange"]==after["maximum"]-before["maximum"]
        assert b["averageChange"]==after["average"]-before["average"]
        assert all(abs(float(x)-y)<0.000051 for x,y in zip(cells[1:],[before["maximum"],after["maximum"],b["maximumChange"],b["averageChange"]]))
        if not disrupted:
            assert before==after
    groups=validation["groups"]
    assert [g["group"] for g in groups]==["original","sizes","earlier","later"]
    assert page.locator("#profileRows tr").count()==4
    for j,g in enumerate(groups):
        page.select_option("#profileGroup",g["group"])
        rows_ui=page.locator("#profileCases tr")
        assert rows_ui.count()==len(g["profiles"])==8
        total=sum(p["visits"] for p in g["profiles"])
        assert total==[24,24,26,18][j]
        summary=page.locator("#profileRows tr").nth(j).locator("td").all_text_contents()
        expected=[total,g["before"]["maximum"],g["after"]["maximum"],g["averageChange"]]
        assert len(summary)==5 and all(abs(float(x)-y)<0.000051 for x,y in zip(summary[1:],expected))
        for side in ("before","after"):
            data=g[side]
            assert data["comparisons"]==16896
            assert max(c["maximum"] for c in data["cases"])==data["maximum"]
            assert math.isclose(sum(c["average"] for c in data["cases"])/8,data["average"],abs_tol=1e-10)
        for i,p in enumerate(g["profiles"]):
            for field in ("initialSeed","initialNoiseSeed","checkSeed","noiseSeed"):
                assert g["records"][i][field]==batches[0]["records"][i][field]
            if j==1:
                assert p["anchor"]["sizes"]!=groups[0]["profiles"][i]["anchor"]["sizes"]
                assert g["records"][i]["readings"]!=batches[0]["records"][i]["readings"]
            cells=rows_ui.nth(i).locator("td").all_text_contents()
            assert cells[:4]==list(map(str,[p["name"],p["anchor"]["week"],p["percentile"],p["visits"]]))
            for k,side in enumerate(("before","after"),4):
                case=g[side]["cases"][i]
                assert case["name"]==p["name"]
                assert abs(float(cells[k])-case["average"])<0.000051
        if not disrupted:
            assert g["before"]==g["after"]
        print(g["group"],total,g["maximumChange"],g["averageChange"])
    probe=validation["sensitivity"]
    assert len(probe["cases"])==8 and probe["count"]==1024
    for i,c in enumerate(probe["cases"]):
        page.select_option("#probeCase",str(i))
        assert len(c["visits"])==groups[0]["profiles"][i]["visits"]
        for visit in c["visits"]:
            for j,m in enumerate(visit["metrics"]):
                delta=groups[1]["profiles"][i]["anchor"]["sizes"][j]-groups[0]["profiles"][i]["anchor"]["sizes"][j]
                assert abs(m["rotatedForecast"]-m["forecast"]-delta)<1e-9
                assert abs(m["rotatedOutcome"]-m["outcome"]-delta)<1e-9
                assert abs(m["rotatedError"]-m["error"])<1e-9
                lo,hi=m["variants"][2*j:2*j+2]
                assert lo["forecast"]<m["forecast"]<hi["forecast"]
                assert lo["error"]+hi["error"]>=2*m["error"]-1e-9
        for index in range(-1,6):
            page.select_option("#probeChange",str(index))
            records=page.locator("#probeRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
            assert len(records)==3*len(c["visits"])
            for n,row in enumerate(records):
                visit=c["visits"][n//3]
                m=visit["metrics"][n%3]
                assert row[:2]==[str(visit["week"]),m["measurement"]]
                v=m["variants"][index] if index>=0 else dict(forecast=m["rotatedForecast"],error=m["rotatedError"])
                expected=[m["forecast"],v["forecast"],0 if index>=0 else m["rotatedOutcome"]-m["outcome"],v["error"]-m["error"]]
                assert len(row)==6 and all(abs(float(x)-y)<0.000051 for x,y in zip(row[2:],expected))
        for profile,model in enumerate(c["sizeModels"]):
            page.select_option("#sizeProfile",index=profile)
            assert model["gains"]==[0,.5,1]
            for world in range(3):
                page.select_option("#sizeWorld",index=world)
                shown=page.locator("#sizeRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
                assert len(shown)==3*len(c["visits"])
                for n,row in enumerate(shown):
                    k,j=divmod(n,3)
                    v=model["visits"][k]
                    m=v["metrics"][j]
                    base=c["visits"][k]["metrics"][j]
                    assert m["forecasts"][0]==base["rotatedForecast" if profile else "forecast"]
                    assert m["errors"][0][0]==base["rotatedError" if profile else "error"]
                    assert row[:2]==[str(v["week"]),m["measurement"]] and len(row)==5
                    for f,cell in enumerate(row[2:]):
                        prediction,error=map(float,cell.split(" / "))
                        assert abs(prediction-m["forecasts"][f])<.000501
                        assert abs(error-m["errors"][world][f])<.000501
                risk=probe["robustness"][profile]
                table=page.locator("#robustRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
                assert [r[0] for r in table]==[c["name"],"Shared","Mixed"]
                for row,scores in zip(table,[risk["individual"][i],risk["shared"],risk["mixed"]]):
                    assert len(row)==4
                    for cell,score in zip(row[1:],scores):
                        worst,gap=map(float,cell.split(" / "))
                        assert abs(worst-score["worst"]["value"])<.000501
                        assert abs(gap-score["regret"]["value"])<.000501
    for profile,risk in enumerate(probe["robustness"]):
        tables=[]
        for c in probe["cases"]:
            rows=[m["errors"] for v in c["sizeModels"][profile]["visits"] for m in v["metrics"]]
            tables.append([[math.fsum(r[w][f] for r in rows)/len(rows) for f in range(3)] for w in range(3)])
        def verify_scores(ts,scores,choices):
            def losses(ws):
                assert len(ws)==len(ts)
                return [math.fsum(t[w][f] for t,w in zip(ts,ws))/len(ts) for f in range(3)]
            values=[losses(ws) for ws in choices]
            for f,score in enumerate(scores):
                for key in ("worst","regret"):
                    witness=score[key]
                    exact=max(v[f]-(min(v) if key=="regret" else 0) for v in values)
                    assert abs(exact-witness["value"])<1e-10
                    v=losses(witness["worlds"])
                    assert abs(exact-v[f]+(v[witness["against"]] if key=="regret" else 0))<1e-10
        for t,scores in zip(tables,risk["individual"]):
            verify_scores([t],scores,[(w,) for w in range(3)])
        verify_scores(tables,risk["shared"],[[w]*8 for w in range(3)])
        verify_scores(tables,risk["mixed"],itertools.product(range(3),repeat=8))
        for scope in ("shared","mixed"):
            print("Risk",profile,scope,[(round(s["worst"]["value"],4),round(s["regret"]["value"],4)) for s in risk[scope]])
    hold=probe["holdout"]
    assert (hold["block"],hold["fixedWeight"],hold["count"])==(73,.5,1024)
    assert [t["batch"] for t in hold["trials"]]==list(range(1,6))
    for i in range(8):
        assert len({t["records"][i]["checkSeed"] for t in hold["trials"]}|{batches[0]["records"][i]["checkSeed"]})==6
    for k,offset in enumerate([0,-3,3]):
        page.select_option("#holdShift",index=k)
        displayed=page.locator("#holdRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
        assert len(displayed)==5
        wins=gaps=cases=0
        for t,row in zip(hold["trials"],displayed):
            s=t["scores"][k]
            assert s["offset"]==offset and row[:2]==[str(t["batch"]),t["profile"]]
            ts=[]
            for r in t["records"]:
                matrices=[m["errors"] for v in r["models"][k]["visits"] for m in v["metrics"]]
                ts.append([[math.fsum(m[w][f] for m in matrices)/len(matrices) for f in range(3)] for w in range(3)])
            verify_scores(ts,s["mixed"],itertools.product(range(3),repeat=8))
            for table,individual in zip(ts,s["individual"]):
                verify_scores([table],individual,[(w,) for w in range(3)])
            for cell,score in zip(row[2:5],s["mixed"]):
                worst,gap=map(float,cell.split(" / "))
                assert abs(worst-score["worst"]["value"])<.000501 and abs(gap-score["regret"]["value"])<.000501
            n=sum(all(x["worst"]["value"]>=r[1]["worst"]["value"] for x in r) for r in s["individual"])
            assert row[5]==f"{n} / 8"
            cases+=n
            wins+=all(x["worst"]["value"]>=s["mixed"][1]["worst"]["value"] for x in s["mixed"])
            gaps+=all(x["regret"]["value"]>=s["mixed"][1]["regret"]["value"] for x in s["mixed"])
        print("Holdout",offset,wins,gaps,cases)
    counts=dict(stable=0,shift=0,split=0,tie=0,split_only=0)
    for t in hold["trials"]:
        page.select_option("#stabilityBatch",str(t["batch"]))
        rows=page.locator("#stabilityRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
        assert len(rows)==8
        unknown=0
        for i,(r,row) in enumerate(zip(t["records"],rows)):
            s=r["stability"]
            assert row[0]==r["name"]
            winners=[]
            margins=[]
            for j,group in enumerate(s["checks"]):
                assert group[0]["values"]==[x["worst"]["value"] for x in t["scores"][j]["individual"][i]]
                leaders=[]
                for check in group:
                    vals=check["values"]
                    lead=vals.index(min(vals)) if vals.count(min(vals))==1 else None
                    assert lead==check["winner"]
                    leaders.append(lead)
                    margins.append(sorted(vals)[1]-min(vals))
                assert row[j+1]==" / ".join(["Zero","Half","Full"][x] if x is not None else "Tie" for x in leaders)
                winners.append(leaders)
            tie=any(None in w for w in winners)
            shift=len({w[0] for w in winners if w[0]!=None})>1
            split=any(len(set(w)-{None})>1 for w in winners)
            counts["tie"]+=tie
            counts["shift"]+=shift
            counts["split"]+=split
            counts["split_only"]+=split and not shift and not tie
            stable=not (tie or shift or split)
            counts["stable"]+=stable
            unknown+=not stable
            assert s["winner"]==(winners[0][0] if stable else None)
            assert s["margin"]==min(margins) and math.isclose(float(row[4]),min(margins),rel_tol=.00051)
            assert s["status"]==("STABLE" if stable else "UNKNOWN") and row[5].startswith(s["status"])
        assert page.inner_text("#stabilitySummary")==f"{unknown} of 8 rankings are UNKNOWN."
    print("Stability",counts)
    study=hold["offsetStudy"]
    records=[r for t in study["trials"] for r in t["records"]]
    assert study["block"]==74 and len(records)==study["total"]==40
    assert not {r["checkSeed"] for r in records}.intersection(r["checkSeed"] for t in hold["trials"] for r in t["records"])
    for method in ("original","candidate"):
        stable=0
        for r in records:
            ranks=[]
            for scan in r["scans"]:
                expected=sum(x-y for x,y in zip(scan["observed"],r["predicted"]))/6
                assert math.isclose(scan["correction"],expected,abs_tol=1e-10)
                assert all(abs(x-y-expected)<1e-10 for x,y in zip(scan["observed"],scan["adjusted"]))
                for scores in scan[method]:
                    ranks.append(scores.index(min(scores)) if scores.count(min(scores))==1 else None)
            stable+=len(set(ranks))==1 and ranks[0] is not None
        assert stable==study[method]
    table=page.locator("#offsetRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    assert len(table)==3
    for k,shift in enumerate([0,-3,3]):
        row=table[k]
        assert int(row[0])==shift
        pairs=[(r["scans"][k]["original"][0][1],r["scans"][k]["candidate"][0][1]) for r in records]
        for j in [0,1]:
            assert abs(float(row[j+1])-math.fsum(p[j] for p in pairs)/40)<.000051
        assert row[3]==f"{sum(b<a for a,b in pairs)} / 40"
    print("Offset comparison",study["original"],study["candidate"],table)
    adaptive=hold["adaptiveStudy"]
    fresh=[r for t in adaptive["trials"] for r in t["records"]]
    assert adaptive["block"]==75 and len(fresh)==40
    assert not {r["checkSeed"] for r in fresh}.intersection(r["checkSeed"] for r in records)
    rows=page.locator("#adaptiveRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    assert len(rows)==3
    for k,row in enumerate(rows):
        scans=[r["scans"][k] for r in fresh]
        for r,scan in zip(fresh,scans):
            delta=[x-y for x,y in zip(scan["observed"],r["predicted"])]
            correction=min(delta,key=abs)/2 if all(d>0 for d in delta) or all(d<0 for d in delta) else 0
            assert scan["rule"]["correction"]==correction
            if not correction:
                assert scan["adaptive"]==scan["original"]
        assert int(row[0])==[0,-3,3][k]
        for j,key in enumerate(["original","candidate","adaptive"],1):
            assert abs(float(row[j])-math.fsum(s[key][0][1] for s in scans)/40)<.000051
        diffs=[s["adaptive"][0][1]-s["original"][0][1] for s in scans]
        assert list(map(int,row[4:]))==[sum(s["rule"]["correction"]!=0 for s in scans),sum(d<0 for d in diffs),sum(d>0 for d in diffs)]
    for key in ("original","candidate","adaptive"):
        assert adaptive[key]==sum(r[key]["status"]=="STABLE" for r in fresh)
    print("Adaptive",page.inner_text("#adaptiveSummary"),rows)
    ranges=hold["rangeStudy"]
    panel=page.locator("#rangeRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    people=[r for t in ranges["trials"] for r in t["records"]]
    assert len(panel)==6 and len(people)==40 and ranges["block"]==76
    assert not {r["checkSeed"] for r in people}.intersection(r["checkSeed"] for r in fresh+records)
    for k,shift in enumerate([0,-3,3]):
        for j,method in enumerate(["original","combined"]):
            cells=panel[2*k+j]
            assert cells[:2]==[str(shift),method.title()]
            means=[]
            for person in people:
                scan=person["scans"][k]
                assert scan["offset"]==shift
                rows=scan["rows"]
                for row in rows:
                    bounds=row["bounds"] if j else row["bounds"][:1]
                    score=row[method]
                    assert score["low"]==min(b["low"] for b in bounds)
                    assert score["high"]==max(b["high"] for b in bounds)
                    assert score["width"]==score["high"]-score["low"]
                    assert score["coverage"]==score["hits"]/1024
                    assert row["combined"]["hits"]>=row["original"]["hits"]
                means.append([math.fsum(r[method][f] for r in rows)/len(rows) for f in ["coverage","width","score"]])
            avg=[math.fsum(col)/40 for col in zip(*means)]
            expected=[100*avg[0],100*min(m[0] for m in means),*avg[1:]]
            for n,x in enumerate(cells[2:]):
                assert abs(float(x.rstrip("%"))-expected[n])<(.00501 if n<2 else .000501)
    assert page.locator("#pathRows").count()==page.locator("#trajectoryRows").count()==1
    assert page.locator("#pathRows tr").count()==3
    initial=page.locator("#pathRows").text_content()
    for k in range(3):
        page.select_option("#pathShift",index=k)
        assert page.locator("#pathRows").text_content()==initial
        table=page.locator("#trajectoryRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
        assert len(table)==40
        widths=[]
        for i,(person,row) in enumerate(zip(people,table)):
            scan=person["scans"][k]
            path=scan["trajectory"]
            assert path["status"]=="EVALUATED" and path["rank"]==820 and path["m"]==path["n"]==1024
            assert row[:3]==[str(i//8+1),person["name"],str(len(scan["rows"])//3)]
            assert 0<=path["original"]<=path["combined"]<=path["expanded"]<=1024
            for j,label in enumerate(["original","combined","expanded"]):
                assert abs(float(row[j+3][:-1])-100*path[label]/1024)<.00501
            width=math.fsum(r["combined"]["width"] for r in scan["rows"])/len(scan["rows"])*path["multiplier"]
            assert abs(float(row[6])-path["multiplier"])<.000501 and abs(float(row[7])-width)<.000501
            widths.append(width)
        print("Trajectory",k,page.inner_text("#pathSummary"),sum(widths)/40)
    shift=hold["shiftStudy"]
    cohort=[r for t in shift["trials"] for r in t["records"]]
    assert len(cohort)==40 and shift["block"]==77
    assert not {r["checkSeed"] for r in cohort}.intersection(r["checkSeed"] for r in people)
    panel2=page.locator("#shiftRangeRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    assert len(panel2)==5
    for k,row in enumerate(panel2):
        assert float(row[0])==[-3,-1.5,0,1.5,3][k]
        paths=[r["scans"][k]["trajectory"] for r in cohort]
        for x in paths:
            robust=x["robust"]
            assert robust["multiplier"]==max(robust["scales"]) and robust["scales"][0]==x["multiplier"]
            assert 1024>=robust["hits"]>=x["expanded"]
            assert math.isclose(robust["width"],x["width"]*robust["multiplier"]/x["multiplier"])
        expected=[sum(x["expanded"] for x in paths)*100/40960,sum(x["robust"]["hits"] for x in paths)*100/40960,
                  sum(x["width"] for x in paths)/40,sum(x["robust"]["width"] for x in paths)/40]
        assert all(abs(float(row[j+1].rstrip("%"))-v)<(.00501 if j<2 else .000501) for j,v in enumerate(expected))
        assert row[5]==str(sum(x["robust"]["hits"]>=820 for x in paths))+" / 40"
    for index,series in enumerate([hold["asymmetricStudy"],shift]):
        page.select_option("#tailSeries",index=index)
        cases=[r for t in series["trials"] for r in t["records"]]
        assert len(cases)==40 and series["block"]==78-index
        if index==0:
            assert not {r["checkSeed"] for r in cases}.intersection(r["checkSeed"] for r in cohort)
        table=page.locator("#tailRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
        assert len(table)==5
        for k,row in enumerate(table):
            paths=[r["scans"][k]["trajectory"] for r in cases]
            assert float(row[0])==[-3,-1.5,0,1.5,3][k]
            for pth in paths:
                a,b=pth["asymmetric"],pth["robust"]
                assert min(a["lower"],a["upper"])>=1 and a["width"]<=b["width"]+1e-10
                assert math.isclose(a["width"],b["width"]*(a["lower"]+a["upper"])/(2*b["multiplier"]))
            for j,key in enumerate(["robust","asymmetric"]):
                assert abs(float(row[1+j][:-1])-sum(x[key]["hits"] for x in paths)*100/40960)<.00501
                assert abs(float(row[3+j])-sum(x[key]["width"] for x in paths)/40)<.000501
            before={i for i,x in enumerate(paths) if x["robust"]["hits"]>=820}
            after={i for i,x in enumerate(paths) if x["asymmetric"]["hits"]>=820}
            assert row[5:]==[str(len(after-before)),str(len(before-after)),str(len(after))+" / 40"]
        print("Tail series",index,table)
    buffered=hold["bufferStudy"]
    fresh_cases=[r for t in buffered["trials"] for r in t["records"]]
    assert len(fresh_cases)==40 and buffered["block"]==79
    assert not {r["checkSeed"] for r in fresh_cases}.intersection(r["checkSeed"] for group in [shift,hold["asymmetricStudy"]] for t in group["trials"] for r in t["records"])
    for key in ("robust","asymmetric"):
        page.select_option("#bufferMethod",value=key)
        table=page.locator("#bufferRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
        assert len(table)==5
        for k,row in enumerate(table):
            paths=[r["scans"][k]["trajectory"] for r in fresh_cases]
            assert float(row[0])==[-3,-1.5,0,1.5,3][k]
            for path in paths:
                b=path["buffered"]
                assert b["required"]==872 and len(b["calibration"])==3 and min(b["calibration"])>=872
                assert math.isclose(b["width"],path["width"]*(b["lower"]+b["upper"])/(2*path["multiplier"]))
            for j,method in enumerate([key,"buffered"]):
                assert abs(float(row[1+j][:-1])-sum(x[method]["hits"] for x in paths)*100/40960)<.00501
                assert abs(float(row[3+j])-sum(x[method]["width"] for x in paths)/40)<.000501
            before={i for i,x in enumerate(paths) if x[key]["hits"]>=820}
            after={i for i,x in enumerate(paths) if x["buffered"]["hits"]>=820}
            assert row[5:8]==[str(len(after-before)),str(len(before-after)),str(len(after))+" / 40"]
            assert abs(float(row[8][:-1])-min(x["buffered"]["hits"] for x in paths)*100/1024)<.00501
        print("Buffer",key,table)
    print("Shift-aware",panel2)
    print("Ranges",panel)
    metrics=[m for c in probe["cases"] for v in c["sizeModels"][0]["visits"] for m in v["metrics"]]
    print("Mean errors by outcome and forecast weight",[[sum(m["errors"][w][f] for m in metrics)/len(metrics) for f in range(3)] for w in range(3)])
    print("Sensitivity",probe["cases"][0]["visits"][0]["metrics"][0])
    print("Additional batch changes",[(b["maximumChange"],b["averageChange"]) for b in batches])
    assert not errors,errors
    browser.close()
