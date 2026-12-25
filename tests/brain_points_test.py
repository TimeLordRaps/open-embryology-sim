"""Check continuous point transfer against independent interpolation and image moments."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from scipy.ndimage import center_of_mass
import numpy as np
from playwright.sync_api import sync_playwright
from brain_overlap import ROOT, COMPANION, image
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built

require_panel("brain_atlas.js","Fetal brain atlas panel")  # before the downloads: the panel stays off without its CHN files

codes=[*range(1,83),86,87]
points={}
for week,digest in COMPANION.items():
    labels=np.asarray(image(week,"all",digest).dataobj)
    points[week]=np.array(center_of_mass(labels>0,labels,codes))

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((ROOT/"pages/serial_growth.html").as_uri())
    def load(week):
        page.select_option("#atlasAge",str(week))
        assert page.locator("#centreRows tr").count()==0
        page.click("#atlasLoad")
        page.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
        pin=page.evaluate("w=>brainCentres[w].pin",week)
        atlas=image(week,"tissue",pin)
        return np.asarray(atlas.dataobj)>0,atlas.affine
    def edges(mask,k):
        counts=mask.sum(axis=tuple(i for i in range(3) if i!=k))
        return np.r_[0,(.99*counts/counts.sum()+.01/len(counts)).cumsum()]
    held=30
    a,affine=load(held)
    results=[]
    for week in (34,38,30,38,34,30):
        page.click("#holdAtlas")
        b,grid=load(week)
        np.testing.assert_allclose(affine,grid,atol=1e-5)
        mapped=[]
        for k,n in enumerate(a.shape):
            axis=np.arange(n+1)-.5
            q=np.interp(points[held][:,k],axis,edges(a,k))
            mapped.append(np.interp(q,edges(b,k),axis))
        def distances(p):
            return np.linalg.norm((p-points[week])@grid[:3,:3].T,axis=1)
        before,after=distances(points[held]),distances(np.array(mapped).T)
        moved=np.array(mapped).T
        residual=points[week]-moved
        pairwise=np.linalg.norm((moved[:,None]-moved[None,:])@grid[:3,:3].T,axis=2)
        trials=[]
        blocks=points[held]>=(np.array(a.shape)-1)/2
        same_block=(blocks[:,None,:]==blocks[None,:,:]).all(axis=2)
        for radius,exclude in [(0,False),(10,False),(10,True)]:
            weights=np.exp(-pairwise**2/288)
            np.fill_diagonal(weights,0)
            weights[pairwise<radius]=0
            if exclude: weights[same_block]=0
            offsets=(weights@residual)/(1+weights.sum(axis=1,keepdims=True))
            norm=np.linalg.norm(offsets@grid[:3,:3].T,axis=1,keepdims=True)
            trials.append(distances(moved+offsets/np.maximum(1,norm/3)))
        results.extend(zip(before,after,*trials))
        print(held,week,page.inner_text("#centreSummary"))
        rows=page.locator("#centreRows tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>Number(c.textContent)))")
        assert len(rows)==84 and set(row[0] for row in rows)==set(codes)
        for code,x,y,local,buffered,blocked,z in rows:
            i=codes.index(code)
            assert abs(x-before[i])<=.00501 and abs(y-after[i])<=.00501
            np.testing.assert_allclose([local,buffered,blocked],np.array(trials)[:,i],atol=.00501)
            assert z==int(points[week][i,2]+.5)
        assert rows[0][0]==codes[np.argmax(after)]
        assert f"{sum(after>before)} farther" in page.inner_text("#centreSummary")
        page.locator("#compareBrain details:has(#centreRows)").evaluate("el=>el.open=true")
        for key,trial in zip(["local","buffered","blocked"],trials):
            page.select_option("#centreFilter",key)
            visible=page.locator("#centreRows tr:visible").evaluate_all("rs=>rs.map(r=>Number(r.cells[0].textContent))")
            assert set(visible)==set(np.array(codes)[trial>after])
        page.select_option("#centreFilter","all")
        page.locator("#centreRows button").first.click()
        assert int(page.input_value("#atlasPlane"))==rows[0][-1]
        held,a=week,b
    page.click("#releaseAtlas")
    assert not page.inner_text("#centreSummary") and not errors,errors
    browser.close()
    x,y,local,buffered,blocked=np.array(results).T
    for trial in (local,buffered,blocked):print("mean, worse than warp, worse than original, worst",trial.mean(),sum(trial>y),sum(trial>x),trial.max())
    print(len(x),x.mean(),y.mean(),sum(y>x))

