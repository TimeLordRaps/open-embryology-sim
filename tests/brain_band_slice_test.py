import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
"""Compare rendered sections with independent three-dimensional Euclidean distances."""
import os
from brain_scale_test import script,template,root,np,subprocess
from scipy.ndimage import binary_erosion,distance_transform_edt
from playwright.sync_api import sync_playwright
import json,base64

bands=derived_json('brain_band_data.js')
source=template(30)
history=subprocess.check_output(['node','-e',script,'26','4'],input=template(26).tobytes(),cwd=root)
previous=np.frombuffer(history,np.uint8,offset=8).reshape(2,*source.shape)
raw=subprocess.check_output(['node','-e',script,'30','4'],input=source.tobytes(),cwd=root)
grids=np.frombuffer(raw[8:],dtype=np.uint8).reshape(2,*source.shape)
colors=np.array([[0,0,0,0],[114,181,204,255],[255,176,67,255],[255,255,255,255]],np.uint8)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((root/'pages/serial_growth.html').as_uri())
    p.select_option('#atlasAge','30')
    p.click('#atlasLoad')
    p.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
    p.click('#scalePanel summary')
    p.select_option('#scaleHorizon','4')
    def pixels():
        data=p.locator('#bandSlice').evaluate("""c=>{
          const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let s='';for(const x of a)s+=String.fromCharCode(x);
          return btoa(s);
        }""")
        return np.frombuffer(base64.b64decode(data),np.uint8).reshape(*source.shape[1:],4)  # grid from the file header
    for local,code in [(0,0),(1,5),(1,6)]:
        p.set_checked('#scaleLocal',bool(local))
        p.select_option('#atlasCode',str(code))
        assert p.is_visible('#bandSlice'),p.inner_text('#bandCaption')
        hist=bands['records']['4']['26'][str(code)][local]
        limit=np.searchsorted(np.cumsum(hist),np.ceil(.9*sum(hist)))
        mask=grids[local]==code if code else grids[local]>0
        boundary=mask & ~binary_erosion(mask)
        distances=distance_transform_edt(~boundary)
        near=distances<=np.sqrt(limit)
        old=previous[local]==code if code else previous[local]>0
        observed=source==code if code else source>0
        edge=observed & ~binary_erosion(observed)
        historical=distance_transform_edt(~(old & ~binary_erosion(old)))[edge]
        group=(np.argwhere(edge)>=np.argwhere(old).mean(0))@np.array([4,2,1])
        radii=[np.sort(historical[group==i])[int(np.ceil(.9*(group==i).sum()))-1] for i in range(8)]
        np.testing.assert_allclose(p.evaluate("([c,m])=>octantRadii(30,4,c,m,brainWeeks[30].step)",[code,local]),np.square(radii))
        centre=np.argwhere(mask).mean(0)
        peak=int(np.argmax(mask.sum(axis=(1,2))))
        for z in (0,peak,peak+1,source.shape[0]-1):
            p.locator('#atlasPlane').fill(str(z))
            assert f'Section {z} ·' in p.inner_text('#bandCaption')
            expected=np.where(boundary[z],3,np.where(near[z],2,mask[z].astype(int)))
            np.testing.assert_array_equal(pixels(),colors[expected[::-1,::-1]])
        p.check('#regionalBand')
        for z in (peak,peak+1):
            p.locator('#atlasPlane').fill(str(z))
            yy,xx=np.indices(mask.shape[1:])
            where=(xx>=centre[2]).astype(int)+2*(yy>=centre[1])+4*(z>=centre[0])
            close=distances[z]<=np.array(radii)[where]
            expected=np.where(boundary[z],3,np.where(close,2,mask[z].astype(int)))
            np.testing.assert_array_equal(pixels(),colors[expected[::-1,::-1]])
        p.uncheck('#regionalBand')
        if code==5:
            assert p.is_visible('#sideControls')
            p.locator('#atlasPlane').fill(str(peak))
            pair=p.evaluate("forecastCentres(i=>(brainCentres[i]??brainWeeks[i]).centres,30,4).filter(r=>[49,50].includes(r.code)).map(r=>r.capped)")
            d=[(xx-x)**2+(yy-y)**2+(peak-z)**2 for x,y,z in pair]
            right=d[1]<d[0]
            assert np.any(boundary[peak]&right) and np.any(boundary[peak]&~right)
            for mode,leftLimit in [('separate',9),('shared',8)]:
                p.select_option('#sideBand',mode)
                close=distances[peak]<=np.sqrt(np.where(right,5,leftLimit))
                expected=np.where(boundary[peak],3,np.where(close,2,mask[peak].astype(int)))
                np.testing.assert_array_equal(pixels(),colors[expected[::-1,::-1]])
            saved=pixels()
            p.evaluate("delete bilateralBands.records[4][30][1]")
            p.select_option('#sideBand','separate')
            p.select_option('#sideBand','shared')
            np.testing.assert_array_equal(saved,pixels())
            p.evaluate("bilateralBands.records[4][26][1].parts[0][0]++")
            p.select_option('#sideBand','separate')
            assert p.is_hidden('#bandSlice') and not pixels().any() and p.is_visible('#scaleViews')
            p.select_option('#sideBand','off')
        else:
            assert p.is_hidden('#sideControls')
    p.locator('#atlasPlane').fill(str(peak))
    p.check('#regionalBand')
    old_pixels=pixels()
    p.evaluate("delete octantBands.records[4][30][6][1]")
    p.uncheck('#regionalBand')
    p.check('#regionalBand')
    np.testing.assert_array_equal(old_pixels,pixels())
    p.evaluate("octantBands.records[4][26][6][1][0][0]++")
    p.uncheck('#regionalBand')
    p.check('#regionalBand')
    assert p.is_hidden('#bandSlice') and not pixels().any()
    p.uncheck('#regionalBand')
    before=pixels()
    assert before.any()
    p.evaluate("delete tissueBands.records[4][30][6][1]")
    p.select_option('#atlasCode','5')
    p.select_option('#atlasCode','6')
    np.testing.assert_array_equal(before,pixels())
    assert 'Later to forecast · UNKNOWN' in p.inner_text('#scaleBand')
    p.evaluate("delete tissueBands.records[4][26][6][1]")
    p.select_option('#atlasCode','5')
    p.select_option('#atlasCode','6')
    assert p.is_hidden('#bandSlice') and not pixels().any() and p.is_visible('#scaleViews')
    assert 'UNKNOWN' in p.inner_text('#bandCaption')
    browser.close()
print('PASS 12 uniform, 6 regional and 2 bilateral axial sections, target isolation and historical evidence failure')
