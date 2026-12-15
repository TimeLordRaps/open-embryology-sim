import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.fill("#position","1")
    page.fill("#opening","0")
    page.fill("#elapsed","20")
    blood=page.locator("#individualBloodResult")
    assert "Reporting" in blood.inner_text() and "Unknown" in blood.inner_text()
    page.fill("#elapsed","21")
    assert "118 grams per litre" in blood.inner_text()
    assert page.locator("#diagnosticRows tr").count()==3
    page.click("#scanDelays summary")
    page.fill("#reportDelay","0")
    assert all(sum(map(int,r.locator("td").all_text_contents()[1:]))==1 for r in page.locator("#diagnosticRows tr").all())
    page.fill("#reportDelay","24")
    scan=page.inner_text("#projectionResult")
    page.fill("#capHarbor","0")
    assert "No pack" in blood.inner_text() and "118" not in blood.inner_text()
    assert scan==page.inner_text("#projectionResult")
    assert "No release" in page.inner_text("#diagnosticTiming")
    assert page.locator("#diagnosticRows tr").last.locator("td").nth(1).inner_text()=="0"
    page.fill("#capHarbor","-1")
    assert page.is_disabled("#saveProjection") and "Check pack" in blood.inner_text()
    page.fill("#capHarbor","1000")
    page.fill("#roadHarbor","1")
    assert "hour 22" in blood.inner_text() and "Unknown" in blood.inner_text()
    page.click("#compareOpening")
    assert page.locator("#placementRows tr").count()==3
    page.fill("#opening","1")
    assert page.locator("#placementRows tr").count()==0
    page.click("#compareOpening")
    page.locator("#sharedDepotHours").press("Home")
    assert page.inner_text("#sharedDepotValue")=="0"
    page.locator("#sharedDepotHours").press("End")
    assert page.inner_text("#sharedDepotValue")=="168"
    page.check("#routeCancelHarbor")
    assert page.is_disabled("#routeHoursHarbor")
    page.locator("#routeHoursRidge").press("ArrowRight")
    page.locator("#backupCapacity").press("Home")
    assert "sent 0" in page.inner_text("#backupReport")
    page.locator("#backupCapacity").press("ArrowRight")
    page.locator("#backupWait").press("Home")
    page.locator("#backupSlack").press("End")
    page.click("#backupWindow summary")
    assert page.locator("#backupWindow tbody tr").count()==25
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    backup=record["placement"]["backup"]
    assert backup["capacity"]==1 and backup["wait"]==0
    window=backup["uncertainty"]
    protection=window["preservation"]
    assert f'current transport {protection["sameGap"]} versus {window["worstGap"]} unrestricted' in page.inner_text("#backupPreserve")
    assert protection["minimum"]["extra"]==0
    selected=next(r for r in window["encounters"] if r["caseNumber"]==record["replay"]["choice"]["number"])
    assert f'Encounter {selected["caseNumber"]} · both reports on time in {selected["nominal"]} → {selected["fixed"]} of {window["scenariosPerEncounter"]}' in page.inner_text("#backupImpact")
    for r,row in zip(window["encounters"],page.locator("#backupCases tr").all(),strict=True):
        assert row.locator("td").all_text_contents()==[str(r[k]) for k in ("caseNumber","nominal","fixed","change")]
    for r,row in zip(backup["rows"],page.locator("#backupRows tr").all(),strict=True):
        assert row.locator("td").all_text_contents()==[r["label"],str(r["before"]),str(r["after"]),", ".join(map(str,r["restored"])) or "None",str(r["filledGain"]),str(r["extraGain"])]
    assert record["placement"]["tested"]==10
    independent=record["placement"]["routeStudy"]
    assert independent["routes"]=={"Harbor":None,"Ridge":1,"Valley":0}
    for p,row in zip([p for t in independent["rows"] for p in t["results"]],page.locator("#routeStudyRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        assert list(map(int,cells[2:5]))==[p["both"],len(p["timely"]),sum(s["unfilled"] for s in p["bySite"])]
    delay=record["placement"]["depotDelay"]
    assert delay["hours"]==168
    for p,row in zip([p for t in delay["rows"] for p in t["results"]],page.locator("#sharedDepotRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        assert cells[2:5]==[str(p["firstHour"] or "-"),str(p["both"]),str(len(p["timely"]))]
        assert cells[5:]==[", ".join(map(str,p[k])) or "None" for k in ("lost","displaced")]
    stress=record["placement"]["stress"]
    for site,n in stress["delayProtected"]["opening"].items():
        assert f"{site} {n}" in page.inner_text("#delayPlacement")
    for t in stress["rows"]:
        assert t["results"][4]["key"]=="delayProtected"
        assert not t["results"][4]["displacementWindows"]
    for p,row in zip([p for t in stress["rows"] for p in t["results"]],page.locator("#openingStressRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        assert list(map(int,cells[2:5]))==[p["both"],len(p["timely"]),p["unfilled"]]
        assert cells[7]==(", ".join(f"{s['site']} {s['extraFilled']} / {s['extraTotal']}" for s in p["bySite"] if s["extraTotal"]) or "-")
        assert cells[5]==(", ".join(map(str,p["lost"])) or "None")
    for key,row in zip(["current","best","protectedPlan"],page.locator("#placementRows tr").all(),strict=True):
        p=record["placement"][key]
        assert list(map(int,row.locator("td").all_text_contents()[1:]))==list(p["opening"].values())+[p[k] for k in ("both","gained","lost","bloodLost")]
    for g,row in zip(record["networkTiming"]["origins"],page.locator("#networkTimingRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        assert cells[:6]==[str(g[k]) for k in ("origin","encounters","unassigned","referred","noPack","planned")]
        assert int(cells[-1])==g["lost"]
    for key,row in zip(["current","planned","constrained"],page.locator("#diagnosticRows tr").all(),strict=True):
        assert list(map(int,row.locator("td").all_text_contents()[1:]))==list(record["readiness"][key].values())
    assert page.evaluate("""r=>{
      const out=surgePlan(r.input,access);
      const replay=surgeProjection(r.input,out,r.replay.choice);
      const packs=supplyReplay(out.selected,r.input.lanes,r.settings);
      const placement=compareOpeningStock(r.input,out,r.settings,r.delays.maxHours);
      const {extra,burstHour}=r.placement.stress;
      placement.stress=stressOpeningStock(r.input,out,r.settings,placement,extra,burstHour);
      placement.depotDelay=sharedDepotDelay(placement.stress,168);
      placement.routeStudy=independentDepotRoutes(placement.stress,r.placement.routeStudy.routes);
      placement.backup=backupDispatch(r.input,out,r.settings,placement,1,0,24);
      return JSON.stringify(placement)===JSON.stringify(r.placement)&&JSON.stringify(networkReadiness(r.input,out,packs,r.delays.maxHours))===JSON.stringify(r.networkTiming)&&JSON.stringify(diagnosticReadiness(replay,r.blood,r.input.cases[replay.choice.number-1].deadline,r.delays.maxHours))===JSON.stringify(r.readiness)&&JSON.stringify(individualBlood(replay,packs))===JSON.stringify(r.blood);
    }""",record)
    page.click("#tryAllocation")
    assert "118 grams per litre" in blood.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill("#budget","0")
    assert blood.inner_text()=="Unassigned"
    assert page.locator("#networkTimingRows tr").count()>0
    for row in page.locator("#networkTimingRows tr").all():
        cells=row.locator("td").all_text_contents()
        assert cells[1]==cells[2] and cells[6]=="-"
    assert not errors,errors
    browser.close()
    print("Road closure, late shipment, allocation, mobile layout and exported replay passed")
