import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from dataclasses import replace
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright
from kidney_branch import load,replay,predict,render,summary,transition

from kidney_regions import render as render_regions
groups,parts=load()
assert Path("src/kidney_regions.js").read_text()==render_regions(groups)
assert groups[21].lobe_rows[3]==(5,3,7)
assert groups[22].lobe_rows[3:]==((5,3,8),(5,3,7),(6,4,8))
split=transition(groups,parts)
rows=replay(groups)
assert Path("src/kidney_data.js").read_text()==render(rows,split)
assert split["means"]==[4.86,11.05] and split["expanded"]==4
# Synthetic controls with the exact published sample moments.
samples=[m+np.tile([-1.,1.],n//2)*s*np.sqrt((n-1)/n) for n,m,s in parts]
combined=np.concatenate(samples)
within=sum(np.sum((a-a.mean())**2) for a in samples)
np.testing.assert_allclose(split["betweenShare"],1-within/np.sum((combined-combined.mean())**2))
with np.testing.assert_raises(ValueError):transition(groups,parts[::-1])
with np.testing.assert_raises(ValueError):transition(groups,[parts[0],(4,15.,1.22)])
assert [r.branch_tips for r in groups.values()]==[1,1.8,2,3.2,8.1,19.8,42.4,74.1,124.5,210.6]
for row in rows:
    k=row["stage"]
    changed={j:replace(r,percent=80,branch_tips=999) if j>=k else r for j,r in groups.items()}
    assert replay(changed)[k-18]["forecasts"]==row["forecasts"]
    y=np.array([groups[j].percent for j in range(15,k)])
    for i,x in enumerate((np.arange(14,k),np.log([groups[j].branch_tips for j in range(14,k)])),1):
        z=np.polyval(np.polyfit(x[:-1],np.log(y/(100-y)),1),x[-1])
        np.testing.assert_allclose(row["forecasts"][i],100/(1+np.exp(-z)),atol=1e-12,rtol=0)
with np.testing.assert_raises(ValueError):predict(groups,23)
with np.testing.assert_raises(ValueError):predict({k:replace(groups[k],branch_tips=1) for k in range(14,18)},18)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda err:errors.append(str(err)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    p.click('a[href="kidney.html"]')
    p.wait_for_selector("#bars strong")
    for row in rows:
        p.select_option("#stage",str(row["stage"]))
        assert p.inner_text("#actual")==""
        k=row["stage"]
        assert row["observedTips"]==groups[k].branch_tips
        for field,j in (("priorDepth",k-1),("observedDepth",k)):
            assert row[field]==[groups[j].mean_depth,groups[j].max_depth]
        assert f"maximum {int(row['priorDepth'][1]+.5)}." in p.inner_text("#depthStats")
        assert p.inner_text("#treeReadout").startswith(f"Stage {k-1} · {row['tips']} mean tips · {int(row['tips']+.5)} drawn")

        assert p.locator("#bars strong").all_text_contents()==[f"{v:.2f}%" for v in row["forecasts"]]
        assert p.is_hidden("#forkPanel")
        assert p.is_hidden("#transition")
        p.click("#reveal")
        assert p.is_visible("#transition")== (row["stage"]==23)
        assert p.inner_text("#treeReadout").startswith(f"Stage {k} · {row['observedTips']} mean tips · {int(row['observedTips']+.5)} drawn")
        assert p.inner_text("#actual strong")==f'{row["observed"]:.2f}%'
        assert f"maximum {int(row['observedDepth'][1]+.5)}." in p.inner_text("#depthStats")
        assert row["observedRegion"]==groups[k].regional
        assert row["priorRegion"]==groups[k-1].regional
    canvas=p.locator("#treeView")
    def pixels():
        return canvas.evaluate("c=>c.toDataURL()")
    before=pixels()
    forecast=p.inner_text("#bars")
    canvas.press("ArrowRight")
    assert pixels()!=before
    canvas.press("Home")
    assert pixels()==before
    box=canvas.bounding_box()
    p.mouse.move(box["x"]+100,box["y"]+100)
    p.mouse.down()
    p.mouse.move(box["x"]+150,box["y"]+120)
    p.mouse.up()
    assert pixels()!=before
    p.click("#homeView")
    assert pixels()==before
    assert "mean depth 8.70 · maximum 11." in p.inner_text("#depthStats")
    p.click("#layout")
    assert pixels()!=before and "fitted layout B" in p.inner_text("#treeReadout")
    p.uncheck("#fitDepth")
    assert "maximum 13." in p.inner_text("#depthStats")
    assert pixels()!=before and "211 drawn · uneven" in p.inner_text("#treeReadout")
    assert p.inner_text("#bars")==forecast
    p.click("#layout")
    assert "maximum 8." in p.inner_text("#depthStats")
    p.check("#fitDepth")
    assert pixels()==before
    from itertools import product
    p.locator("#transition details summary").first.click()
    original=p.inner_text("#scores")
    for n in range(11):
        p.locator("#mix").fill(str(n))
        expected=np.mean([11.05]*n+[4.86]*(10-n))
        assert f"{expected:.3f}%" in p.inner_text("#mixResult")
        assert p.locator("#organs .expanded").count()==n
        possible={tuple(assignment.count(i) for i in range(3))
                  for assignment in product(range(3),repeat=5) if sum(assignment)==n}
        actual=[tuple(map(int,r.locator("td").all_text_contents())) for r in p.locator("#pairRows tr").all()]
        assert sorted(actual)==sorted(possible)
        if n==4:assert "2 to 4 of 5" in p.inner_text("#pairBounds")
        assert p.inner_text("#scores")==original
    p.click("#resetMix")
    assert p.input_value("#mix")=="4" and "7.336%" in p.inner_text("#mixResult")
    assert "73.4%" in p.inner_text("#decomposition")
    p.select_option("#stage","22")
    assert p.is_hidden("#transition")
    p.select_option("#stage","23")
    assert p.is_hidden("#transition")
    p.click("#reveal")
    p.locator("#regionPanel summary").click()
    assert "Model gap 4 generations. Published gap 1.5" in p.inner_text("#regionResult")
    unchanged=p.inner_text("#scores")
    p.locator('#treeView[data-polar="0,3"]').wait_for(timeout=3000)
    original_tree=pixels()
    p.check("#regionalFit")
    assert "64 / 1 / 21 / 125" in p.inner_text("#fitReport")
    prior_depth=p.inner_text("#depthStats")
    prior_pixels=pixels()
    p.check("#balanceFit")
    assert "75 / 30 / 30 / 76" in p.inner_text("#fitReport")
    assert "46 tips" in p.inner_text("#fitReport")
    assert p.inner_text("#depthStats")==prior_depth and pixels()!=prior_pixels
    assert p.inner_text("#scores")==unchanged
    assert "Model gap 1.5 generations" in p.inner_text("#regionResult")
    assert pixels()!=original_tree
    p.click("#layout")
    assert "Model gap 1.5 generations" in p.inner_text("#regionResult")
    p.click("#layout")
    p.uncheck("#fitDepth")
    assert p.is_disabled("#regionalFit") and not p.is_checked("#regionalFit")
    assert p.is_disabled("#balanceFit") and not p.is_checked("#balanceFit")
    p.check("#fitDepth")
    assert pixels()==original_tree and p.inner_text("#scores")==unchanged
    base=pixels()
    for i in range(6):
        p.select_option("#polarPair",str(i))
        assert p.inner_text("#bars")==forecast
        if i==3:
            assert "Model gap -4 generations" in p.inner_text("#regionResult")
            assert pixels()!=base
    p.select_option("#stage","18")
    assert p.is_disabled("#regionalFit")
    assert p.is_hidden("#regionPanel") and p.locator("#regionResult").text_content()==""
    p.click("#reveal")
    assert p.input_value("#polarPair")=="0"
    assert "Published gap 2" in p.inner_text("#regionResult")
    p.check("#regionalFit")
    assert "Polar median 3.5 (target 4)" in p.inner_text("#fitReport")
    p.uncheck("#regionalFit")
    p.select_option("#stage","23")
    p.click("#reveal")
    for width in [375,1200]:
        p.set_viewport_size(dict(width=width,height=800))
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        for flag in (False,True):
            p.locator("#last").set_checked(flag)
            assert p.locator("#scores strong").all_text_contents()==[f"{v:.3f}" for v in summary(rows if flag else rows[:-1])]
    p.locator("#forkPanel summary").click()
    assert "0 removed" in p.inner_text("#forkSummary")
    p.check("#regionalFit")
    p.check("#balanceFit")
    assert "14 removed and 100 added" in p.inner_text("#forkSummary")
    assert "125 tips" in p.inner_text("#forkState")
    graph=p.locator("#forkView")
    start=graph.evaluate("c=>c.toDataURL()")
    p.locator("#forkStep").fill("14")
    assert "111 tips" in p.inner_text("#forkState")
    p.locator("#forkStep").fill("114")
    assert "211 tips" in p.inner_text("#forkState")
    assert graph.evaluate("c=>c.toDataURL()")!=start
    p.check("#forkOrder")
    assert "15 removed and 101 added" in p.inner_text("#forkSummary")
    assert p.input_value("#forkStep")=="0"
    p.check("#jointFit")
    assert "0 removed and 86 added" in p.inner_text("#forkSummary")
    p.uncheck("#jointFit")
    assert "15 removed and 101 added" in p.inner_text("#forkSummary")
    p.check("#jointFit")
    p.select_option("#stage","21")
    assert p.is_disabled("#jointFit") and not p.is_checked("#jointFit")
    assert p.is_hidden("#forkPanel") and p.text_content("#forkSummary")==""
    p.select_option("#stage","22")
    assert p.is_hidden("#flexiblePanel")
    p.click("#reveal")
    for control in ("fitDepth","regionalFit","balanceFit","jointFit","forkOrder","flexibleFit"):
        p.check("#"+control)
    assert "9 removed and 60 added" in p.inner_text("#forkSummary")
    assert "balanced gap 36 tips" in p.inner_text("#fitReport")
    assert "Largest minus smallest: 42 tips" in p.inner_text("#fitReport")
    assert "upper 5 (3–7), lower 6 (4–8)" in p.text_content("#lobeComparison")
    for value in ("5.5","6","6.5","7"):

        p.select_option("#sweep",value)
        expected="9 removed and 60 added" if value=="5.5" else "0 removed and 51 added"
        assert expected in p.inner_text("#forkSummary")
        assert "Interpolar · model median by tip "+value+"," in p.text_content("#lobeComparison")
        assert "Hypothetical stage 22" in p.inner_text("#fitReport")
    p.uncheck("#flexibleFit")
    assert p.is_hidden("#sweepPanel") and p.input_value("#sweep")=="5"
    assert "12 removed and 63 added" in p.inner_text("#forkSummary")
    p.check("#flexibleFit")
    p.select_option("#stage","21")
    assert p.is_hidden("#flexiblePanel") and not p.is_checked("#flexibleFit")
    assert p.is_hidden("#cohortPanel")
    p.click("#reveal")
    original=p.inner_text("#scores")
    for mode,center in [("pooled","6.493"),("kidneys","6.359")]:
        p.select_option("#cohortMode",mode)
        assert center in p.inner_text("#cohortReport")
        import json,statistics
        data=json.loads(Path("src/kidney_cohort.js").read_text().split("=",1)[1].strip()[:-1])
        groups_tips=[sum(t,[]) for t in data[mode]["trees"]]
        flat=sum(groups_tips,[])
        pooled=statistics.mean(flat)
        between=sum(len(g)*(statistics.mean(g)-pooled)**2 for g in groups_tips)
        percent=100*between/(statistics.variance(flat)*(len(flat)-1))
        assert f"{pooled:.3f} generations" in p.inner_text("#tipStats")
        assert f"{statistics.stdev(flat):.3f} generations" in p.inner_text("#tipStats")
        assert f"{percent:.1f}% between" in p.inner_text("#tipShares")
        assert abs(p.locator("#tipWithin").evaluate("e=>parseFloat(e.style.width)")-(100-percent))<.001
        assert p.is_hidden("#forkPanel")
        images=set()
        for i in range(10):
            p.select_option("#cohortMember",str(i))
            assert f"synthetic kidney {i+1} ·" in p.inner_text("#treeReadout")
            images.add(p.locator("#treeView").evaluate("c=>c.toDataURL()"))
        assert len(images)==10
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.select_option("#cohortMode","ternary")
    assert p.is_hidden("#boundPanel") and p.is_visible("#ternaryNote")
    assert "1.156 generations" in p.inner_text("#tipStats")
    forks=0
    for i in range(10):
        p.select_option("#cohortMember",str(i))
        n=int(p.inner_text("#treeReadout").split()[-1])
        forks+=n
        amber=p.locator("#treeView").evaluate("""c=>{
          const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          return a.some((v,i)=>i%4===0&&v===255&&a[i+1]===199&&a[i+2]===131);
        }""")
        assert amber==(n>0)
    assert forks==13
    for policy,added,depth in [("least",137,"6.534"),("most",154,"6.557")]:
        p.select_option("#resolveFork",policy)
        assert f"{added} of 741" in p.inner_text("#cohortReport")
        assert depth in p.inner_text("#tipStats")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        for i in range(10):
            p.select_option("#cohortMember",str(i))
            n=int(p.inner_text("#treeReadout").split()[-1])
            pink=p.locator("#treeView").evaluate("""c=>{
              const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
              return a.some((v,i)=>i%4===0&&v===255&&a[i+1]===121&&a[i+2]===188);
            }""")
            assert pink==(n>0)
    p.select_option("#resolveFork","")
    assert "1.156 generations" in p.inner_text("#tipStats")
    p.select_option("#resolveFork","least")
    p.select_option("#cohortMode","kidneys")
    assert p.is_hidden("#ternaryNote") and p.input_value("#resolveFork")==""
    from kidney_certificate import F,ceiling_squared
    from math import isqrt
    p.locator("#boundPanel summary").click()
    from kidney_tip_bound import pooled_bound
    for unit in ("kidney","tip"):
        p.select_option("#boundUnit",unit)
        for d in (9,10):
            p.select_option("#boundDivisor",str(d))
            for m in range(635,676):
                p.locator("#boundMean").fill(str(m))
                variance=ceiling_squared(F(m,100),d) if unit=="kidney" else pooled_bound(F(m,100),d==9)
                units=isqrt(int(variance*1000000))
                units+=units**2<variance*1000000
                message=p.inner_text("#boundResult")
                assert f"at most {units/1000:.3f} generations" in message
                assert ("Below 1.15" in message)==(variance<F("1.15")**2)
    p.click("#boundReset")
    assert "at most 0.784 generations" in p.inner_text("#boundResult")
    assert original==p.inner_text("#scores")
    p.select_option("#cohortMode","")
    assert p.is_visible("#forkPanel")
    p.select_option("#cohortMode","pooled")
    p.select_option("#stage","22")
    assert p.is_hidden("#cohortPanel") and p.input_value("#cohortMode")==""
    assert not errors,errors
    browser.close()
print("PASS frozen export, independent fits, future isolation, browser controls and widths")
