"""Compare selected Amira sections to independently decoded atlas image planes."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
import io,json,re,sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageSequence
from playwright.sync_api import sync_playwright
from atlas_stream import fetch,PAIRS

case='CS23-9226' if '--late' in sys.argv else 'CS13-836'
from local_data import derived_json
# Label codes of the two materials checked (identifiers). The calculated section depth is Table S1 of
# the de Bakker thesis (no licence stated): read from data/derived/table_s1.js, built locally.
codes=[69,70] if case=='CS23-9226' else [9,10]
depth=derived_json('table_s1.js')[case]['depth']
raw=fetch(case,'am')
with Image.open(io.BytesIO(fetch(case,'tif'))) as im:
    labels=np.stack([np.array(page) for page in ImageSequence.Iterator(im)])
with sync_playwright() as d:
    b=d.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport={'width':390,'height':850})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(Path('pages/anatomy.html').resolve().as_uri())
    p.click('#reconstruct')
    p.set_input_files('#file',dict(name='labels.am',mimeType='application/octet-stream',buffer=raw))
    p.locator('#viewer').wait_for(state='visible',timeout=90000)
    def record():
        with p.expect_download() as event:
            p.click('#receipt')
        report=json.loads(event.value.path().read_text())
        assert report['inputSHA256']==PAIRS[case][0]
        return report['measurement']
    bounds=np.fromstring(re.search(rb'BoundingBox ([^,]+),',raw)[1].decode(),sep=' ').reshape(3,2)
    span=bounds[:,1]-bounds[:,0]
    dims=np.array(labels.shape[::-1])
    centres=span/(dims-1)
    pitches={'centres':centres,'edges':span/dims,'publishedDepth':np.r_[centres[:2],depth]}
    for code in codes:
        p.select_option('#label',str(code))
        mask=labels==code
        assert mask.any()
        for btn in p.locator('#sections button').all():
            btn.click()
        m=record()
        assert m['label']==code and m['voxels']==mask.sum()
        for a,row in enumerate(m['cursorSections']):
            profile=np.moveaxis(mask,2-a,0).reshape(mask.shape[2-a],-1).sum(1)
            print(code,a,row['index'],profile.argmax(),row['cells'],profile.max(),flush=True)
            assert row['index']==row['firstLargestIndex']==profile.argmax()
            assert row['cells']==profile.max()
            assert row['throughInclusive']==profile[:row['index']+1].sum()
            assert row['squareMicrometres'] is None and row['throughCubicMicrometres'] is None
            panel=p.locator('[data-section-axis='+row['axis']+']').locator('..').locator('details')
            if not panel.evaluate('el=>el.open'):
                panel.locator('summary').click()
            scenarios=row['scaleScenarios']
            assert scenarios['calibration']=='UNKNOWN' and scenarios['specimen']==int(case.split('-')[1])
            for mode,pitch in pitches.items():
                expected=[profile[row['index']]*np.delete(pitch,a).prod()]
                expected.append(profile[:row['index']+1].sum()*pitch.prod())
                entry=scenarios['cases'][mode]
                np.testing.assert_allclose([entry['squareMicrometres'],entry['throughCubicMicrometres']],expected,rtol=1e-12)
                displayed=panel.locator('[data-mode='+mode+'] td').all_text_contents()
                np.testing.assert_allclose([float(x.replace(',','')) for x in displayed],expected,rtol=5e-6)
            assert 'UNKNOWN' in p.inner_text('[data-section-axis='+row['axis']+']')
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print(case, 'depth volume sensitivity percent',100*(depth/centres[2]-1),flush=True)
    # Hypothetical unequal spacing tests unit conversion only.
    p.click('#surface summary')
    for field,value in zip(p.locator('#surface input[type=number]').all(),['2','3','5'],strict=True):
        field.fill(value)
    p.fill('#surface input[type=text]','synthetic spacing test')
    for slider in p.locator('#sections input').all():
        slider.press('ArrowRight')
    measured=record()
    assert measured['calibration']=='USER_SUPPLIED_UNVERIFIED'
    for a,row in enumerate(measured['cursorSections']):
        profile=np.moveaxis(mask,2-a,0).reshape(mask.shape[2-a],-1).sum(1)
        i=int(profile.argmax())+1
        assert row['scaleScenarios']['calibration']=='UNKNOWN'
        assert row['index']==i
        assert row['squareMicrometres']==profile[i]*[15,10,6][a]
        assert row['throughCubicMicrometres']==profile[:i+1].sum()*30
    for mode in pitches:
        p.click('#atlasScale [data-use='+mode+']')
        active=record()
        assert active['calibration']=='HYPOTHETICAL_FILE_UNITS'
        physical=dims*pitches[mode]
        canvases=p.locator('#sections canvas').all()
        for canvas,(a,baxis) in zip(canvases,[(0,1),(0,2),(1,2)],strict=True):
            box=canvas.bounding_box()
            np.testing.assert_allclose(box['width']/box['height'],physical[a]/physical[baxis],rtol=.001)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        for row,manual in zip(active['cursorSections'],measured['cursorSections'],strict=True):
            assert row['scaleScenarios']==manual['scaleScenarios']
            scenario=row['scaleScenarios']['cases'][mode]
            for key in ['squareMicrometres','throughCubicMicrometres']:
                np.testing.assert_allclose(row[key],scenario[key],rtol=1e-12)
    p.click('#atlasScale [data-clear-scale]')
    assert record()['cursorSections']==measured['cursorSections']
    p.fill('#surface input[type=text]','')
    assert all(r['squareMicrometres'] is None for r in record()['cursorSections'])
    p.check('#assembly')
    p.check('#linkDepth')
    zslider=p.locator('#sections input').first
    canvas=p.locator('#surface canvas')
    def verify_cut(index,unit=None):
        m=record()
        cut=m['assembly']
        assert cut['linkedDepth'] and cut['depthSlices']==index+1
        assert int(zslider.input_value())==index and int(p.input_value('#depthLimit'))==index+1
        expected=int(mask[:index+1].sum())
        assert cut['retained']['lastDepthIndex']==index
        assert cut['retained']['selectedCells']==m['cursorSections'][2]['throughInclusive']==expected
        if unit is None:
            assert cut['retained']['cubicMicrometres'] is None
        else:
            np.testing.assert_allclose(cut['retained']['cubicMicrometres'],unit*expected,rtol=1e-12)
        return canvas.evaluate('c=>c.toDataURL()')
    peak=int(mask.sum(axis=(1,2)).argmax())
    zslider.fill('0')
    first=verify_cut(0)
    p.locator('#depthLimit').fill(str(peak+1))
    middle=verify_cut(peak)
    zslider.press('End')
    last=verify_cut(len(mask)-1)
    assert len({first,middle,last})==3
    p.click('#atlasScale [data-use=publishedDepth]')
    p.locator('#depthLimit').fill(str(peak+1))
    verify_cut(peak,pitches['publishedDepth'].prod())
    for axis in [0,1,2]:
        p.select_option('#cutAxis',str(axis))
        slider=p.locator('#sections input').nth(2-axis)
        assert int(p.input_value('#depthLimit'))==int(slider.input_value())+1
        assert int(p.get_attribute('#depthLimit','max'))==dims[axis]
        slices=np.moveaxis(mask,2-axis,0)
        top=int(np.argmax(slices.sum(axis=(1,2))))
        for index in (0,top,len(slices)-1):
            if index==top:
                p.locator('#depthLimit').fill(str(index+1))
            else:
                slider.fill(str(index))
            assert int(slider.input_value())==index
            m=record()
            view=m['assembly']
            assert view['cutAxis']=='XYZ'[axis] and view['cutSlices']==index+1
            assert view['linkedCut'] and view['linkedDepth']==(axis==2)
            expected=int(slices[:index+1].sum())
            assert m['cursorSections'][axis]['throughInclusive']==view['retained']['selectedCells']==expected
            np.testing.assert_allclose(view['retained']['cubicMicrometres'],expected*pitches['publishedDepth'].prod(),rtol=1e-12)
        slider.fill(str(top))
    p.uncheck('#linkDepth')
    for axis in [0,1,2]:
        p.select_option('#cutAxis',str(axis))
        assert int(p.input_value('#depthLimit'))==int(p.locator('#sections input').nth(2-axis).input_value())+1
    zslider.press('Home')
    unlinked=record()
    assert not unlinked['assembly']['linkedDepth']
    assert unlinked['assembly']['depthSlices']==peak+1 and unlinked['cursorSections'][2]['index']==0
    p.uncheck('#assembly')
    assert record()['assembly'] is None and p.is_hidden('#cutInspector')
    assert not errors,errors
    b.close()
print('PASS two atlas labels across three axes')
