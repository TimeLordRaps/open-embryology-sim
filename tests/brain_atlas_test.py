"""Live public atlas regression. No downloaded files are persisted."""
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import os
import base64
import gzip
from pathlib import Path
from urllib.request import urlopen

import nibabel as nib
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(Path("pages/serial_growth.html").resolve().as_uri())
    require_panel("brain_atlas.js","Fetal brain atlas panel")  # the panel stays off without its CHN files
    def mask(name):
        encoded=page.evaluate("""id=>{
          const c=document.getElementById(id);
          const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          return btoa(String.fromCharCode(...rgba.filter((_,i)=>i%4===3)));
        }""",name)
        return np.frombuffer(base64.b64decode(encoded),dtype=np.uint8)>0
    def local(raw):
        page.set_input_files("#atlasFile",{"name":"atlas.nii.gz","mimeType":"application/gzip","buffer":raw})
    assert page.locator("#weeklyBars button").count()==16
    for week in range(23,39):
        page.select_option("#atlasAge",str(week))
        assert not mask("atlasSurface").any()
        raw=urlopen(page.locator("#atlasSource").get_attribute("href"),timeout=20).read()
        image=nib.as_closest_canonical(nib.Nifti1Image.from_bytes(gzip.decompress(raw)))
        voxels=np.asarray(image.dataobj)
        W,H,D=voxels.shape  # the template grid, from the downloaded file's own header
        assert page.evaluate("()=>typeof brainGridKnown==='function'&&(!brainGridKnown()||brainGrid().dims.join())")in(False,f"{W},{H},{D}")
        volume=abs(np.linalg.det(image.affine[:3,:3]))
        area=np.linalg.norm(np.cross(image.affine[:3,0],image.affine[:3,1]))
        if week==23:
            page.locator("#weeklyBars button").first.click()
        else:
            local(previous)
            page.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('mismatch')")
            assert not mask("atlasSlice").any()
            local(raw)
        previous=raw
        page.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
        assert page.evaluate("brainGrid().dims")==[W,H,D]  # the page read the same grid from the header
        page.locator("#atlasYaw").fill("0")
        for code in range(10):
            page.select_option("#atlasCode",str(code))
            included=voxels==code if code else voxels!=0
            z=int(np.argmax(included.sum(axis=(0,1))))
            page.click("#atlasLargest")
            assert page.input_value("#atlasPlane")==str(z)
            expected=included[:,:,z].T[::-1,::-1]
            np.testing.assert_array_equal(mask("atlasSlice").reshape(H,W),expected)
            projected=mask("atlasSurface").reshape(190,240)
            # The grid is centred in the 240 x 190 surface view (src/brain_atlas.js, paintVolume).
            bottom,cx=(190-D)//2+D-1,(W-1)//2
            np.testing.assert_array_equal(projected[bottom-D+1:bottom+1,120+cx-W+1:120+cx+1],included.any(axis=1).T[::-1,::-1])
            evidence=page.inner_text("#atlasEvidence")
            if code:
                assert f"of {included.sum()} in tissue code {code}" in evidence
            if code==4:
                assert "CONFLICT" in evidence and "Shared cells 0 of" in evidence
            if code==8:
                assert ("Exact mask agreement" in evidence)==(week!=25) and "brainstem" in evidence
            if code==6 and week in (30,34,38):
                assert ("Partial mask agreement" in evidence)==(week==34)
            value=f"{included.sum()*volume/1000:.3f} cubic"
            assert value in page.inner_text("#weeklyReadout")
            assert value in page.locator('#weeklyBars [aria-pressed="true"]').get_attribute("title")
            text=page.inner_text("#atlasMeasure")
            assert text.startswith(str(included.sum())+" ")
            assert f"{included.sum()*volume/1000:.3f} cubic" in text
            assert f"{expected.sum()*area:.2f} square" in text
        page.check("#atlasClip")
        page.locator("#atlasPlane").fill("0")
        assert not mask("atlasSurface").any()
        page.uncheck("#atlasClip")
        local(raw[:-1]+bytes([raw[-1]^1]))
        page.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('mismatch')")
        assert not mask("atlasSurface").any() and not page.inner_text("#atlasMeasure")
        assert not page.inner_text("#atlasEvidence")
        print("Checked",week,flush=True)
    for week in (23,37):
        page.locator("#weeklyBars button").nth(week-23).click()
        page.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
        if week==23:page.click("#holdAtlas")
    assert "84 of 84" in page.inner_text("#centreSummary")
    assert page.is_visible("#compareBrain")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    browser.close()
print("PASS 16 atlas weeks, 160 masks, projections, volumes and section areas, clipping, wrong week and tamper rejection")
