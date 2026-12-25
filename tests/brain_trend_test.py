import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
"""Check every displayed forecast against independent least-squares calculations."""
import os
from brain_time_test import root, manifest
from playwright.sync_api import sync_playwright
import json,numpy as np

extra=derived_json('brain_centres.js')
codes=[*range(1,83),86,87]
def points(w):
    r=extra.get(str(w),manifest[str(w)])
    return np.array([r['centres'][str(c)] for c in codes])

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={'width':390,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((root/'pages/serial_growth.html').as_uri())
    page.locator('details:has(#trendRows) summary').click()
    assert page.input_value("#trendModel")=="pooled"
    assert page.evaluate("""()=>{
        const flat=Object.fromEntries(Array.from({length:87},(_,i)=>[i+1,[67,i,50]]));
        const rows=forecastCentres(()=>flat,26,1);
        return scoreCentres(rows,flat,1).every(r=>r.directional===null&&r.pooled===0&&r.regional===0&&r.capped===0&&r.weight===0);
    }""")
    assert page.evaluate("""()=>{
        // Opposite, constant shifts cancel the shared scale. A third region reverses.
        const series=w=>Object.fromEntries(Array.from({length:87},(_,i)=>[i+1,
            [67+(i===0?w-26:i===1?26-w:i===2?[0,1,-1,0][w-23]:0),90,80]]));
        const rows=forecastCentres(series,26,1);
        return rows[0].weight===1&&rows[0].regional[0]===68&&rows[0].cap===0&&rows[0].capped[0]===67&&rows[2].weight===0;
    }""")
    for h in [1,2,4]:
        page.select_option('#trendAhead',str(h))
        results=[]
        coverage=[[],[],[],[]]
        widths=[[],[],[],[]]
        for w in range(26,39-h):
            page.select_option('#trendStart',str(w))
            assert page.evaluate("""([w,h])=>{
                const calls=[];
                forecastCentres(i=>{
                    if(i>w)throw Error("future access");
                    calls.push(i);
                    return (brainCentres[i]??brainWeeks[i]).centres;
                },w,h);
                return calls;
            }""",[w,h])==list(range(w-3,w+1))
            x=np.stack([points(i) for i in range(w-3,w+1)])
            slope=np.polyfit(np.arange(4),x.reshape(4,-1),1)[0].reshape(84,3)
            radius=x[-1]-(np.array(page.evaluate("brainGrid().dims"))-1)/2  # grid centre (data/derived/chn_grid.js)
            scale=np.linalg.lstsq(radius.reshape(-1,1),h*slope.ravel(),rcond=None)[0][0]
            scales=np.array([np.linalg.lstsq(radius[:,k,None],h*slope[:,k],rcond=None)[0][0] for k in range(3)])
            residual=np.diff(x,axis=0)-scale*radius/h
            energy=np.mean(np.linalg.norm(residual,axis=2)**2,axis=0)
            weight=np.divide(np.linalg.norm(residual.mean(axis=0),axis=1)**2,energy,
                             out=np.zeros_like(energy),where=energy>0)
            blended=x[-1]+(1-weight[:,None])*scale*radius+weight[:,None]*h*slope
            shared=x[-1]+scale*radius
            lengths=np.linalg.norm(blended-shared,axis=1)
            cap=np.median(lengths)
            factor=np.divide(np.minimum(cap,lengths),lengths,out=np.ones_like(lengths),where=lengths>0)
            capped=shared+(blended-shared)*factor[:,None]
            actual=page.evaluate("""([w,h])=>forecastCentres(i=>{
                if(i>w)throw Error("future correction access");
                return (brainCentres[i]??brainWeeks[i]).centres;
            },w,h).map(r=>r.capped)""",[w,h])
            np.testing.assert_allclose(actual,capped,rtol=0,atol=1e-10)
            assert np.all(np.linalg.norm(actual-shared,axis=1)<=cap+1e-10)
            target=points(w+h)
            err=np.linalg.norm(np.stack([x[-1],x[-1]+h*slope,x[-1]+scale*radius,x[-1]+scales*radius,blended,capped])-target,axis=2)*manifest[str(w)].get('step')
            previous=results[:max(0,w-h-25)]
            for index,model in enumerate(["pooled","directional","regional","capped"],2):
                page.select_option("#trendModel",model)
                bands=page.evaluate("""([w,h,model])=>historicalRadii(i=>{
                    if(i>w)throw Error("future calibration access");
                    return (brainCentres[i]??brainWeeks[i]).centres;
                },w,h,brainWeeks[w].step,model)""",[w,h,model])
                assert bands['windows']==len(previous)
                display=page.locator('#trendBands tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
                if previous:
                    radii=np.quantile(np.array(previous)[:,index,:],[.5,.8,.9,.95],method="inverted_cdf")
                    np.testing.assert_allclose([r["radius"] for r in bands["bands"]],radii,atol=1e-10,rtol=0)
                    hits=(err[index]<=radii[:,None]).sum(axis=1)
                    coverage[index-2].append(hits)
                    widths[index-2].append(radii[2])
                    assert display==[[f"{k}%",f"{r:.2f}",f"{n} / 84",f" {100*n/84:.1f}%"]
                                     for k,r,n in zip([50,80,90,95],radii,hits)]
                else:
                    assert not display and "UNKNOWN" in page.inner_text("#trendHistory")
                    assert all(r["radius"] is None for r in bands["bands"])
            results.append(err)
            rows=page.locator('#trendRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>parseFloat(c.textContent)))')
            assert sorted(row[0] for row in rows)==codes
            for c,t,p,v,b,limited,z,u,d in rows:
                baseline,trend,pooled,directional,regional,bounded=err[:,codes.index(c)]
                np.testing.assert_allclose([t,p,v,b,limited,u,d],[trend,pooled,directional,regional,bounded,baseline,trend-baseline],atol=.005001)
                assert abs(z-100*weight[codes.index(c)])<=.05001
            summary=page.inner_text("#trendSummary")
            assert f"Adjustment limit {cap*manifest[str(w)]['step']:.2f}" in summary
            assert f"Capped blend {err[5].max():.2f}." in summary
            tails=np.quantile(err[[2,4]],.9,axis=1,method="inverted_cdf")
            assert f"Shared scale {tails[0]:.2f} · Regional blend {tails[1]:.2f}." in page.inner_text('#trendSummary')
            assert f"Regional blend worse than shared scale in {sum(err[4]>err[2])} of 84" in page.inner_text('#trendSummary')
            assert f"Separate axes worse than shared scale in {sum(err[3]>err[2])} of 84" in page.inner_text('#trendSummary')
            assert f"Trend worse in {sum(err[1]>err[0])} of 84" in page.inner_text('#trendSummary')
        a=np.array(results)
        print(h,"mean errors",a.mean(axis=(0,2)),"worse than pooled",np.sum(a[:,5]>a[:,2]),
              "better windows",sum(a[:,5].mean(axis=1)<a[:,2].mean(axis=1)))
        print("mean historical 90 percent radii",np.mean(widths,axis=1))
        print("median, 90th, max pooled, regional, capped",np.quantile(a[:,[2,4,5],:],[.5,.9,1],axis=(0,2)))
        print("coverage pooled, directional, regional, capped",np.sum(coverage,axis=1),"of",84*len(coverage[0]))
    page.select_option('#trendStart','34')
    page.evaluate("delete brainWeeks[23].centres[1]")
    page.select_option('#trendStart','33')
    assert 'UNKNOWN' in page.inner_text('#trendHistory') and not page.locator('#trendBands tr').count()
    assert page.locator('#trendRows tr').count()==84
    page.evaluate("delete brainCentres[38].centres[1]")
    page.select_option('#trendStart','34')
    assert 'UNKNOWN' in page.inner_text('#trendSummary') and not page.locator('#trendRows tr').count()
    assert not errors,errors
    browser.close()
