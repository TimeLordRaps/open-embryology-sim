import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "capacity.html").resolve().as_uri())
    page.click('a[href="surge.html"]')
    page.wait_for_url("**/surge.html",wait_until="load")
    page.locator("#output .cards").wait_for()
    initial=page.locator(".cards strong").all_text_contents()
    assert initial==["26","74","0","23"],(initial,errors)
    page.click("#pairedRun")
    assert page.locator("#pairedDelays tbody tr").count()==2
    hours=list(map(int,page.locator("#pairedDelays tbody tr").first.locator("td").all_text_contents()))
    assert hours[0]==74 and hours[1]==sum(hours[2:]) and hours[2]>0
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    order=page.locator("#pairedOrder tbody tr")
    assert order.first.locator("td").all_inner_texts()[:2]==["771","82"]
    assert order.last.locator("td").all_inner_texts()==["82","0","0"]
    assert order.first.locator("summary").inner_text()=="13"
    order.first.locator("summary").click()
    assert "Requests 55, 57, 58" in order.first.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as compared:
        page.click("#save")
    pair=json.loads(compared.value.path().read_text())["comparison"]
    changed=[r["request"] for r in pair["lateHours"]["current"] if r["queue"]!=r["referralFirst"]["queue"]]
    assert changed==[55,57,58,61,63,64,67,69,70,76,82,88,94]
    assert pair["delayReplay"] is None and pair["routeImpact"] is None
    page.select_option("#origin","Rotate sites")
    page.select_option("#pairedStarts","1")
    page.fill("#pairedDelay","6")
    page.click("#pairedRun")
    assert "changed 63 completion times" in page.inner_text("#delayReplay")
    assert page.locator("#delayReplay tbody td").all_text_contents()==[
        "77","977","22","3136","3228","79","1242","28","3136","3514",
        "69","990","23","3136","3185","72","936","22","3105","3120",
        "68","952","22","3136","3145"]
    guarded=page.locator("#guardedImpact tbody tr")
    assert guarded.last.locator("td").all_inner_texts()==["226","214","1"]
    guarded.last.locator("summary").click()
    assert "78" in guarded.last.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    sites=page.locator("#routeImpact tbody tr")
    assert sites.count()==3
    assert sites.first.locator("td").all_inner_texts()==["34","0","205","189","6","0"]
    assert sites.last.locator("td").all_inner_texts()==["33","0","226","183","2","5"]
    sites.last.locator("summary").first.click()
    assert "Request 48 · route changed" in sites.last.inner_text()
    assert "Request 72 · same route" in sites.last.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as replayed:
        page.click("#save")
    record=json.loads(replayed.value.path().read_text())
    assert record["comparison"]["delay"]==6
    assert page.evaluate("r=>JSON.stringify(pairedSurge(r.input,s=>r.catalog[s],null,1,6))===JSON.stringify(r.comparison)",record)
    page.fill("#pairedDelay","")
    assert not page.inner_text("#pairedResult")
    page.click("#pairedRun")
    assert "delay limits" in page.inner_text("#pairedResult")
    page.click("#large")
    assert "936" in page.inner_text("#floor") and "468 hours" in page.inner_text("#floor")
    assert page.locator(".cards strong").all_text_contents()==["16","984","0","469"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#example")
    assert "matches" in page.inner_text("#comparisonNote")
    assert "Newly late · 1" in page.inner_text("#crossings")
    page.check("#protect")
    assert "Newly late · 0" in page.inner_text("#crossings")
    assert "better objective" in page.inner_text("#comparisonNote")
    assert page.locator(".cards strong").all_text_contents()[1]=="2"
    assert page.locator("#methods tr").last.locator("td").all_text_contents()[1:4]==["3","19","74"]
    page.click("#wave")
    page.fill("#count","")
    assert page.is_disabled("#save") and not page.locator("#methods").count()
    page.fill("#count","12")
    page.fill("#budget","0")
    assert "12 unassigned" in page.inner_text("#excluded")
    assert page.locator("#originAccess tbody td").all_text_contents()==["12","0 (0.0%)","0 (0.0%)","0","12"]
    page.select_option("#origin","Rotate sites")
    page.fill("#budget","23")
    assert "8 unassigned" in page.inner_text("#excluded")
    assert page.locator("#originAccess tbody tr").count()==3
    assert "100.0 percentage points" in page.inner_text("#originAccess")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#pairedOutage","Harbor")
    page.click("#pairedRun")
    assert all(x=="0" for x in page.locator("#pairedDelays tbody td").all_text_contents())
    assert "4 of 12 requests changed outcome" in page.inner_text("#pairedResult")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#save")
    data=json.loads(download.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(surgePlan(r.input,s=>r.catalog[s]))===JSON.stringify(r.out)",data)
    assert [c["caseNumber"] for c in data["out"]["selected"]["encounters"]]==[1,4,7,10]
    assert page.evaluate("r=>JSON.stringify(surgeAccessByOrigin(r.input,r.out))===JSON.stringify(r.byOrigin)",data)
    assert [(r['total'],r['onTime'],r['late'],r['unassigned']) for r in data['byOrigin']]==[(4,4,0,0),(4,0,0,4),(4,0,0,4)]
    assert page.evaluate("r=>JSON.stringify(pairedSurge(r.input,s=>r.catalog[s],r.comparison.outage,2))===JSON.stringify(r.comparison)",data)
    page.select_option("#pairedStarts","1")
    assert not page.inner_text("#pairedResult")
    with page.expect_download() as cleared:
        page.click("#save")
    assert "comparison" not in json.loads(cleared.value.path().read_text())
    assert not errors,errors
    print("Surge presets, limits, exact comparison, mobile width, partial assignment and replay passed")
    browser.close()

