import os
import json,subprocess
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

root=Path(__file__).parent.parent
parameters={"Head circumference":(1.54,.008,.17),"Abdominal circumference":(1.56,.006,.29),
 "Femur length":(1.45,.0065,.24),"Biparietal diameter":(1.32,.0155,.16),"Occipitofrontal diameter":(1.58,.0075,.29)}
# The chart is computed from the INTERGROWTH-21st equations (no Oxford table is bundled).
charts=json.loads(subprocess.check_output(["node","-e","console.log(JSON.stringify(require('./src/serial_growth_chart').serialChart))"],cwd=root))
assert {c["source"] for c in charts.values()}=={"https://doi.org/10.1016/S0140-6736(14)61490-2"}
assert "University of Oxford" not in (root/"pages/serial_growth.html").read_text(encoding="utf8")
answers=json.loads(subprocess.check_output(["node","-e", """
const {serialGrowth,serialPaths,serialParameters}=require('./src/serial_growth');
const assert=require('node:assert/strict'),out={};
for(const name of Object.keys(serialParameters)){
 const obs=[18,23,28].map((week,i)=>({week,score:[-.8,.2,.6][i]}));
 for(const invalid of [[28],[32,30],[32,32],[41],[35.2]])assert.throws(()=>serialGrowth(name,obs,invalid));
 out[name]=obs.map((_,i)=>{
   const m=serialGrowth(name,obs.slice(i),[30,32,34,36,38,40]);
   const paths=serialPaths(m,207,32);
   assert.deepEqual(paths,serialPaths(m,207,32));
   return {...m,paths};
 });
}
console.log(JSON.stringify(out));
"""],cwd=root))
assert set(answers)==set(parameters)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((root/"pages/pregnancy.html").as_uri())
    p.get_by_text("Serial growth laboratory").click()
    p.wait_for_selector("#paths line",state="attached")
    initial=p.locator("#paths").inner_html()
    p.select_option("#scope","all")
    assert p.locator("#rows tr").last.inner_text().endswith("-1.65 to 2.59")
    assert p.locator("#paths").inner_html()!=initial
    p.select_option("#scope","each")
    assert p.locator("#paths").inner_html()==initial
    for name,(a,b,v) in parameters.items():
        p.select_option("#metric",name)
        for i,start in enumerate([18,23,28]):
            p.select_option("#earliest",str(start))
            w=np.array([18,23,28,30,32,34,36,38,40][i:])
            n=3-i
            R=(np.exp(-b*abs(w[:,None]-w)**a)+np.eye(len(w))*v)/(1+v)
            weights=np.linalg.solve(R[:n,:n],R[:n,n:]).T
            mean=weights@np.array([-.8,.2,.6][i:])
            cov=R[n:,n:]-weights@R[:n,n:]
            m=answers[name][i]
            L=np.array(m["factor"])
            np.testing.assert_allclose(mean,m["means"],atol=1e-13,rtol=0)
            np.testing.assert_allclose(cov,L@L.T,atol=1e-13,rtol=0)
            table=p.locator("#rows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            assert len(table)==6
            for j,row in enumerate(table):
                assert row==[str(w[n+j]),f"{mean[j]:.3f}",f"{cov[j,j]**.5:.3f}",f"{mean[j]-1.96*cov[j,j]**.5:.2f} to {mean[j]+1.96*cov[j,j]**.5:.2f}"]
            assert p.locator("circle").count()==n and p.locator("polyline").count()==33
            if name=="Head circumference":print(start,table[-1])
            p.select_option("#scale","size")
            assert p.is_visible("#physical") and p.get_attribute("#chartSource","href")==charts[name]["source"]
            sizes=p.locator("#sizes tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
            assert len(sizes)==6
            for j,row in enumerate(sizes):
                week=row[0]
                assert int(week)==w[n+j]
                for sign,printed in zip([0,-1,1],row[1:],strict=True):
                    score=mean[j]+sign*1.96*np.sqrt(cov[j,j])
                    if abs(score)>3:
                        assert printed=="UNKNOWN"
                    else:
                        value=np.interp(score,np.arange(-3,4),charts[name]["rows"][week])
                        assert abs(float(printed)-value)<.05000001
            missing=sum(abs(v)>3 for path in m["paths"] for v in path)
            assert f"· {missing} of 192" in p.inner_text("#coverage")
            if name=="Head circumference" and i==0:print("Chart week 40",sizes[-1])
            p.select_option("#scale","score")
            assert p.is_hidden("#physical")
    assert p.evaluate("""()=>Object.values(serialChart).every(chart=>Object.entries(chart.rows).every(
        ([week,row])=>row.every((v,j)=>Math.abs(chartSize(chart,+week,j-3)-v)<1e-12)))""")
    assert p.evaluate("""()=>{const c=Object.values(serialChart)[0];return [-3.001,3.001,Infinity,NaN].every(
        v=>chartSize(c,40,v)===null)&&chartSize(c,39,0)===null&&chartSize({rows:{40:[1,2,3,4,5,6,5]}},40,0)===null}""")
    assert p.is_disabled("#week18")
    before=p.locator("#paths").inner_html()
    p.eval_on_selector("#week18","e=>{e.value=2;e.oninput()}")
    assert before==p.locator("#paths").inner_html()
    p.click("#repeat")
    assert before!=p.locator("#paths").inner_html()
    assert table==p.locator("#rows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
    p.select_option("#scale","size")
    p.select_option("#earliest","18")
    p.fill("#week18","-2")
    p.fill("#week23","2")
    p.fill("#week28","2")
    assert "UNKNOWN" in p.inner_text("#sizes")
    assert "NaN" not in p.locator("#paths").inner_html()
    print(p.inner_text("#coverage"))
    for width in [320,390,1100]:
        p.set_viewport_size({"width":width,"height":900})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    browser.close()
print("PASS 315 knots, 270 chart outputs, 15 conditional mean and covariance comparisons, 90 displayed rows, excluded visits, chronology, replay and widths")
