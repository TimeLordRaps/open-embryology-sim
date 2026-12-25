import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from pathlib import Path
import json,numpy as np
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
bands=derived_json('brain_band_data.js')
stationary=derived_json('brain_stationary.js')
manifest=derived_json('brain_weeks.js')
def origin_metrics(w,h,m,codes):
    def metrics(hist):
        a=np.array(hist)
        return a[:5].sum()/a.sum(),np.average(np.sqrt(np.arange(len(a))),weights=a)*manifest[str(w)]["step"]
    result=[]
    for c in codes:
        v=[metrics(bands[k][str(h)][str(w)][str(c)][m]) for k in ["records","reverse"]]
        base=[metrics(t) for t in stationary['records'][str(h)][str(w)][str(c)]]
        result.append([min(x[0] for x in v),np.mean([x[1] for x in v]),np.mean([x[1] for x in base])])
    return np.mean(result,axis=0)

def score(w,h,c,m,key):
    def hist(t):
        return np.array(bands[key][str(h)][str(t)][str(c)][m])
    older=[hist(i) for i in range(26,w-h+1)]
    cumulative=sum(np.pad(v,(0,max(map(len,older))-len(v))) for v in older).cumsum()
    j=np.searchsorted(cumulative,(9*cumulative[-1]+9)//10)
    return hist(w)[:j+1].sum()/hist(w).sum()

with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport={"width":1000,"height":900})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((root/"pages/serial_growth.html").as_uri())
    p.click("#rankPanel summary")
    p.click("details:has(> #distanceSummary) > summary")
    for m in [0,1]:
        p.select_option("#rankModel",str(m))
        for h in [1,2,4]:
            p.select_option("#rankGap",str(h))
            distances=p.locator("#distanceRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            assert len(distances)==13-h
            for w,row in enumerate(distances,26):
                ratio,dist,base=origin_metrics(w,h,m,[1,2,3,5,6,7,8,9])
                assert row==[f"{w} → {w+h}",f"{100*ratio:.1f}%",f"{dist:.3f}",f"{base:.3f}",f"{base-dist:.3f}"]
            print(m,h,p.inner_text("#distanceSummary"),distances[8],flush=True)
            cases=[]
            for w in range(26+h,39-h):
                for c in [1,2,3,5,6,7,8,9]:
                    values=[score(w,h,c,m,key) for key in ["records","reverse"]]
                    cases.append((min(values),w,c,values))
            cases.sort()
            rows=p.locator("#rankRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            assert len(rows)==len(cases)
            names=p.locator("#atlasCode option").all_text_contents()
            for row,(_,w,c,values) in zip(rows,cases):
                assert row[0]==f"{w} → {w+h}" and row[1] in names[c]
                for k,v in enumerate(values):
                    assert abs(float(row[k+2].split('%')[0])-100*v)<.051
            mean,origin=min((np.mean([v for v,t,_,_ in cases if t==w]),w) for w in range(26+h,39-h))
            assert f"Week {origin} ({mean*100:.1f}%)" in p.inner_text("#rankStatus")
            print(m,h,rows[0],p.inner_text("#rankStatus"),flush=True)
            p.locator("#rankRows button").first.click()
            p.wait_for_function("document.querySelector('#rankStatus').textContent.startsWith('Loaded')")
            _,w,c,_=cases[0]
            assert p.input_value("#atlasAge")==str(w+h) and p.input_value("#atlasCode")==str(c)
            assert p.is_checked("#missLocal")==bool(m)
            assert p.is_visible("#missViews"),p.inner_text("#missStatus")
    p.select_option('#rankCode','6')
    assert p.locator('#rankRows tr').count()==5
    assert p.locator("#distanceRows tr").count()==9
    p.evaluate("stationaryAtlas.pins[0]='wrong'")
    p.select_option("#rankCode","8")
    assert "UNKNOWN" in p.inner_text("#distanceSummary") and not p.locator("#distanceRows tr").count()
    held=p.inner_text('#holdNote')
    p.route('https://raw.githubusercontent.com/**',lambda route:route.fulfill(body='bad fingerprint'))
    p.locator('#rankRows button').first.click()
    p.wait_for_function("document.querySelector('#rankStatus').textContent.includes('UNKNOWN')")
    assert p.inner_text('#holdNote')==held and p.is_visible('#missViews')
    assert not errors,errors
    b.close()

