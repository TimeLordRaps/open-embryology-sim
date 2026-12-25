"""Exercise file identity, actual plane indices, weights, cursor and receipt."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from atlas_boundary import ROOT, load, fetch, json, np
from playwright.sync_api import sync_playwright
from hashlib import sha256
catalog=load('guided_catalog.js')
assert catalog['input']==sha256(derived_bytes('section_bias.js')).hexdigest()
grids=load('section_errors.js')
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport=dict(width=390,height=840))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((ROOT/'pages/anatomy.html').as_uri())
    page.click('#reconstruct')
    for digest,g in catalog['catalog'].items():
        raw=fetch(g['specimen'],'am')
        assert sha256(raw).hexdigest()==digest
        print(g['specimen'],len(raw),flush=True)
        page.set_input_files('#file',dict(name='atlas.am',mimeType='application/octet-stream',buffer=raw))
        name='Stomach'
        code=str(grids[g['specimen']]['labels'][name]['code'])
        page.select_option('#label',code,timeout=30000)
        page.click('#sectionTrial summary')
        rec=g['entries'][code]
        for mode,cuts,phase in zip(('aligned','spread'),rec['cuts'],(500,999)):
            page.select_option('#guideMode',mode,timeout=5000)
            page.locator('#guidePhase').fill(str(phase))
            widths=np.diff(cuts)
            indices=np.array(cuts[:-1])+widths*phase//1000
            assert page.is_visible('#stackPanel') and page.is_hidden('#cyclicExperiments')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            opts=page.locator('#stackJump option').all_text_contents()[1:]
            assert [int(s.split()[1]) for s in opts]==indices.tolist()
            counts=[int(s.split()[3]) for s in opts]
            page.click('#sampleNext')
            assert int(page.input_value('#stackJump')) in indices
            with page.expect_download() as event:page.click('#receipt')
            plan=json.loads(event.value.path().read_text())['sectionTrial']
            assert plan['method']=='atlas-guided-v1' and plan['input']==digest and plan['mode']==mode
            assert plan['missedAll']==(not any(counts))
            assert ('All four planes missed' in page.inner_text('#sampleStats'))==plan['missedAll']
            assert plan['counts']==counts and plan['estimate']==int(widths@counts)
            assert plan['indices']==indices.tolist() and plan['widths']==widths.tolist()
            assert not set(plan).intersection({'oxygen','contact','path'})
            print(mode,indices,counts,plan['estimate'],flush=True)
            for policy in ('miss','always'):
                page.select_option('#guideFollow',policy)
                extra=policy=='always' or not any(counts)
                expected=indices.tolist()
                if extra:expected.extend((np.array(cuts[:-1])+widths*((phase+500)%1000)//1000).tolist())
                assert len(set(expected))==len(expected)
                assert page.locator('#stackJump option').count()==len(expected)+1
                with page.expect_download() as event:page.click('#receipt')
                follow=json.loads(event.value.path().read_text())['sectionTrial']
                assert follow['method']=='atlas-guided-v2' and follow['indices']==expected
                assert follow['budget']==len(expected) and follow['follow']==policy
                assert follow['counts'][:4]==counts
                assert follow['estimate']==np.dot(follow['counts'],follow['weights'])
                if policy=='miss':assert follow['estimate']==plan['estimate']
                else:assert follow['weights']==(widths/2).tolist()*2
                assert not set(follow).intersection({'oxygen','contact','path'})
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.select_option('#guideFollow','none')
        page.select_option('#guideMode','cyclic')
        assert page.is_visible('#cyclicExperiments') and page.is_visible('#sampleBudget')
        assert not errors,errors
    browser.close()
print('PASS two pinned volumes')

