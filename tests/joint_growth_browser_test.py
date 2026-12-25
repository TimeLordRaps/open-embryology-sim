import os
from pathlib import Path
import json
from statistics import correlation
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    page.select_option("#person","1")
    page.select_option("#visit","0")
    assert page.is_disabled("#jointSave")
    page.select_option("#visit","1")
    page.select_option("#spacing","4")
    for knob,value in [("headAbdomen","0.8"),("headFemur","0.6"),("residual","0.5")]:
        page.fill("#"+knob,value)
    assert "0.72" in page.inner_text("#jointRelationship")
    assert page.locator("#jointTrace tbody tr").count()==5
    assert "32.0%" in page.inner_text("#jointResult")
    page.click("#jointStressRun")
    page.fill("#jointIndex","2000")
    with page.expect_download() as dl:
        page.click("#jointSave")
    report=json.loads(dl.value.path().read_text())
    assert report.pop("selectedPath")==2000
    band=report.pop("band")
    held=report.pop("holdout")
    assert report.pop("missingScan")["status"]=="UNKNOWN"
    assert "No earlier complete scan" in page.inner_text("#jointOmission")
    stress=report.pop("stress")
    assert stress["status"]=="SIMULATED"
    rows=stress["rows"]
    assert rows[0]["batches"][0]==held
    assert [r["persistence"] for r in rows]==list(dict.fromkeys([report["inputs"]["persistence"],-.5,0,.5,.9]))
    seeds=[b["seeds"] for b in rows[0]["batches"]]
    assert len(set(report["seeds"]+sum(seeds,[])))==15
    for i,row in enumerate(rows):
        assert [b["seeds"] for b in row["batches"]]==seeds
        counts=[]
        for batch in row["batches"]:
            args=dict(report["inputs"],seed=batch["seeds"][0],persistence=row["persistence"])
            samples=page.evaluate("args=>jointGrowth(args).paths",args)
            count=sum(all(lo<=p[j][m]<=hi for j,v in enumerate(band["visits"])
                          for m,(lo,hi) in enumerate(v["bounds"])) for p in samples)
            assert count==batch["wholePaths"]
            counts.append(count)
        displayed=page.locator("#jointStress tbody tr").nth(i).locator("td").all_text_contents()
        for text,expected in zip(displayed,[sum(counts)/80,min(counts)/20,max(counts)/20],strict=True):
            assert abs(float(text[:-1])-expected)<.00501
        print("Persistence",row["persistence"],counts)
    evaluation=stress["evaluation"]
    assert [r["persistence"] for r in evaluation]==[r["persistence"] for r in rows]
    fresh_seeds=[b["seeds"] for b in evaluation[0]["batches"]]
    assert len(set(report["seeds"]+sum(seeds+fresh_seeds,[])))==21
    fitted=[page.evaluate("args=>jointPathBand(jointGrowth(args)).visits",
                          dict(report["inputs"],persistence=r["persistence"])) for r in rows]
    envelope=stress["envelope"]
    assert len(envelope)==len(band["visits"])
    for j,v in enumerate(envelope):
        assert v["week"]==band["visits"][j]["week"]
        for m,(lo,hi) in enumerate(v["bounds"]):
            assert lo==min(f[j]["bounds"][m][0] for f in fitted)
            assert hi==max(f[j]["bounds"][m][1] for f in fitted)
    for m,width in enumerate(stress["widths"]):
        for key,visits in [("original",band["visits"]),("combined",envelope)]:
            expected=sum(v["bounds"][m][1]-v["bounds"][m][0] for v in visits)/len(visits)
            assert abs(width[key]-expected)<1e-10
        assert width["combined"]>=width["original"]
    print("Widths",stress["widths"])
    switches=stress["switches"]
    assert [(r["transition"]["after"],r["persistence"],r["transition"]["persistence"]) for r in switches]==[
        (week,a,b) for week in (26,30,34) for a,b in [(-.5,.9),(.9,-.5)]]
    assert [r["spread"] for r in stress["offsets"]]==[0,2,4]
    for i,row in enumerate(evaluation+switches+stress["offsets"]):
        assert [b["seeds"] for b in row["batches"]]==fresh_seeds
        totals=[0,0]
        for batch in row["batches"]:
            args=dict(report["inputs"],seed=batch["seeds"][0],persistence=row["persistence"])
            args["transition"]=row.get("transition")
            if "spread" in row:
                args["spread"]=row["spread"]
            samples=page.evaluate("args=>jointGrowth(args).paths",args)
            for k,(key,visits) in enumerate([("wholePaths",band["visits"]),("envelopePaths",envelope)]):
                n=sum(all(lo<=p[j][m]<=hi for j,v in enumerate(visits)
                          for m,(lo,hi) in enumerate(v["bounds"])) for p in samples)
                assert n==batch[key]
                totals[k]+=n
        if i<len(evaluation):
            displayed=page.locator("#jointValidation tbody tr").nth(i).locator("td").all_text_contents()
        elif "spread" in row:
            tr=page.locator("#jointOffsets tbody tr").nth(i-len(evaluation)-len(switches))
            assert tr.locator("th").inner_text()==str(row["spread"])
            displayed=tr.locator("td").all_text_contents()
            print("Offset",row["spread"],totals)
        else:
            tr=page.locator("#jointSwitches tbody tr").nth(i-len(evaluation))
            assert tr.locator("th").inner_text()==str(row["transition"]["after"])
            displayed=tr.locator("td").all_text_contents()[1:]
        assert all(abs(float(t[:-1])-n/40)<.00501 for t,n in zip(displayed,totals,strict=True))
        print("Validation",row["persistence"],row.get("transition"),totals)
    from statistics import pstdev
    assert len(stress["bias"])==len(stress["scaledBias"])==15
    unbiased=[page.evaluate("a=>jointGrowth(a).paths",dict(report["inputs"],spread=0,seed=s[0])) for s in fresh_seeds]
    for idx,row in enumerate(stress["bias"]+stress["scaledBias"]):
        i=idx%15
        m=i//5
        offset=i%5*2-4
        if idx>=15:
            scale=pstdev(p[0][m] for p in report["paths"])
            assert abs(scale-row["scaleMillimetres"])<1e-10 and row["referenceWeek"]==22
            assert row["multiple"]==i%5-2
            offset=row["multiple"]*row["scaleMillimetres"]
        assert (row["column"],row["metric"],row["offsetMillimetres"])==(m,report["metrics"][m],offset)
        assert [b["seeds"] for b in row["batches"]]==fresh_seeds
        anchor=report["inputs"]["anchor"]
        sizes=anchor["sizes"].copy()
        sizes[m]+=offset
        fit=page.evaluate("a=>jointPathBand(jointGrowth(a))",dict(report["inputs"],spread=0,anchor=dict(anchor,sizes=sizes)))
        for samples,batch in zip(unbiased,row["batches"],strict=True):
            counts=dict(inside=0,below=0,above=0,other=0)
            for path in samples:
                for j,v in enumerate(fit["visits"]):
                    missed=[k for k,(lo,hi) in enumerate(v["bounds"]) if not lo<=path[j][k]<=hi]
                    if missed:
                        key="other" if m not in missed else "below" if path[j][m]<v["bounds"][m][0] else "above"
                        counts[key]+=1
                        break
                else:
                    counts["inside"]+=1
            assert all(batch[k]==n for k,n in counts.items())
        cells=page.locator("#jointBias tbody tr").nth(i).locator("td").all_text_contents()
        totals=[sum(b[k] for b in row["batches"]) for k in counts]
        if idx>=15:
            cells=page.locator("#jointScaledBias tbody tr").nth(i).locator("td").all_text_contents()
            assert int(cells[0])==row["multiple"] and abs(float(cells[1])-offset)<.000501
            assert abs(float(cells[2][:-1])-totals[0]/40)<.00501
        else:
            assert cells[0]==str(offset) and abs(float(cells[1][:-1])-totals[0]/40)<.00501
            assert list(map(int,cells[2:]))==totals[1:]
        print("Bias",m,offset,totals)
    assert stress["zero"]==band and len(stress["isolated"])==6
    for i,row in enumerate(stress["isolated"]):
        m=i//2
        sd=[2,4][i%2]
        assert row["metric"]==report["metrics"][m]
        assert row["spread"]==[sd if k==m else 0 for k in range(3)]
        assert [b["seeds"] for b in row["batches"]]==fresh_seeds
        args=dict(report["inputs"],spread=row["spread"])
        assert page.evaluate("a=>jointPathBand(jointGrowth(a))",args)==row["refit"]
        totals=[0,0]
        widths=[]
        for k,(key,fit) in enumerate([("zero",band),("refit",row["refit"])]):
            for col,w in enumerate(row["widths"]):
                width=sum(v["bounds"][col][1]-v["bounds"][col][0] for v in fit["visits"])/len(fit["visits"])
                assert abs(width-w[key])<1e-10
                if col==m: widths.append(width)
        for batch in row["batches"]:
            samples=page.evaluate("a=>jointGrowth(a).paths",dict(args,seed=batch["seeds"][0]))
            for k,(key,fit) in enumerate([("zeroPaths",band),("refitPaths",row["refit"])]):
                n=sum(all(lo<=p[j][a]<=hi for j,v in enumerate(fit["visits"])
                          for a,(lo,hi) in enumerate(v["bounds"])) for p in samples)
                assert n==batch[key]
                totals[k]+=n
        cells=page.locator("#jointIsolated tbody tr").nth(i).locator("td").all_text_contents()
        assert cells[0]==str(sd)
        assert all(abs(float(t[:-1])-n/40)<.00501 for t,n in zip(cells[1:3],totals,strict=True))
        assert all(abs(float(t)-w)<.00501 for t,w in zip(cells[3:],widths,strict=True))
        print(row["metric"],sd,totals,widths)
    assert held["status"]=="SIMULATED" and held["total"]==2000
    assert len(set(held["seeds"]+report["seeds"]))==6
    fresh=page.evaluate("r=>jointGrowth(r).paths",dict(report["inputs"],seed=held["seeds"][0]))
    exits=[0]*len(band["visits"])
    pointwise=0
    for path in fresh:
        pointwise+=all(s["low"]<=path[j][m]<=s["high"] for j,w in enumerate(report["linked"])
                       for m,s in enumerate(w["stats"]))
        for j,v in enumerate(band["visits"]):
            if any(not lo<=path[j][m]<=hi for m,(lo,hi) in enumerate(v["bounds"])):
                exits[j]+=1
                break
    assert held["wholePaths"]==len(fresh)-sum(exits)
    assert held["pointwiseWholePaths"]==pointwise
    assert held["firstExit"]==[dict(week=v["week"],count=n) for v,n in zip(band["visits"],exits,strict=True)]
    assert page.locator("#jointHoldout b").inner_text()==f"{held['wholePaths']} of 2000"
    assert page.locator("#jointHoldout tbody td:last-child").all_text_contents()==list(map(str,exits))
    print("Fresh counts",pointwise,held["wholePaths"],exits)
    # Independent order statistic of each path's smallest inclusive tail depth.
    from bisect import bisect_left,bisect_right
    paths=report["paths"]
    stacks=[[sorted(p[j][m] for p in paths) for m in range(3)] for j in range(len(report["linked"]))]
    depths=[min(min(bisect_right(x,p[j][m])-1,len(x)-1-bisect_left(x,p[j][m]))
                for j,week in enumerate(stacks) for m,x in enumerate(week)) for p in paths]
    target=1600
    trim=sorted(depths)[-target]
    assert band["target"]==target and band["trimEachTail"]==trim
    assert band["wholePaths"]==sum(d>=trim for d in depths)>=target
    assert band["pointwiseWholePaths"]==sum(all(x[199]<=p[j][m]<=x[1799]
        for j,week in enumerate(stacks) for m,x in enumerate(week)) for p in paths)
    assert band["visits"]==[dict(week=w["week"],bounds=[[x[trim],x[-1-trim]] for x in stacks[j]])
                            for j,w in enumerate(report["linked"])]
    assert page.locator("#jointBand strong").all_text_contents()==[
        f"{band[k]} of 2000" for k in ("pointwiseWholePaths","wholePaths")]
    print("Full path counts",band["pointwiseWholePaths"],band["wholePaths"],"trim",trim)
    assert page.evaluate("r=>JSON.stringify(jointGrowth(r.inputs))===JSON.stringify(r)",report)
    columns=list(zip(*(p[0] for p in report["paths"])))
    pairs=[correlation(columns[a],columns[b]) for a,b in [(0,1),(0,2),(1,2)]]
    print("First projected week correlations",pairs)
    assert all(abs(x-y)<.05 for x,y in zip(pairs,[.8,.6,.72]))
    assert page.locator("#jointTrace tbody tr").first.locator("td").all_text_contents()==["22"]+[f"{v:.1f}" for v in report["paths"][-1][0]]
    assert page.locator("#jointGrowth").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#headAbdomen","1")
    assert not page.inner_text("#jointStress")
    assert "No residual freedom" in page.inner_text("#jointRelationship")
    page.select_option("#visit","2")
    assert "No matching future weeks" in page.inner_text("#jointOmission")
    page.select_option("#spacing","6")
    with page.expect_download() as second:
        page.click("#jointSave")
    replay=json.loads(second.value.path().read_text())
    missing=replay["missingScan"]
    assert missing["status"]=="SIMULATED" and missing["anchor"]["week"]==18 and missing["omittedWeek"]==24
    assert [v["week"] for v in missing["visits"]]==[30,36]
    assert page.locator("#jointOmission tbody tr").count()==6
    earlier=page.evaluate("args=>jointGrowth(args).linked",dict(replay["inputs"],anchor=missing["anchor"]))
    for j,v in enumerate(missing["visits"]):
        assert [m["omitted"] for m in v["metrics"]]==earlier[j]["stats"]
        assert [m["current"] for m in v["metrics"]]==replay["linked"][j]["stats"]
    page.select_option("#spacing","4")
    page.select_option("#person","0")
    page.select_option("#visit","2")
    assert page.locator("#jointTrace tbody tr").first.locator("td").first.inner_text()=="28"
    old=page.inner_text("#jointTrace")
    page.fill("#startSpread","4")
    assert old!=page.inner_text("#jointTrace")
    page.select_option("#visit","0")
    assert page.is_disabled("#jointSave") and not page.inner_text("#jointTrace")
    assert not page.inner_text("#jointBand")
    assert not errors,errors
    browser.close()
