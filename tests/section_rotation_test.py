import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import numpy as np
import json,sys
root=Path(__file__).parent.parent.resolve()
def load(name):
    return json.loads(resolve(name).read_text().split('=',1)[1].strip()[:-1])
grids={**load('src/section_errors.js'),'CS18-6524':load('src/section_middle.js')}
assert list(grids)==['CS13-836','CS23-9226','CS18-6524']
scores=np.array([[g['labels'][name]['budget'] for name in sorted(g['labels'])] for g in grids.values()])[...,0]
scores=scores.transpose(0,1,3,2).reshape(3,60,3)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={'width':375,'height':850})
    page.goto((root/'pages/section_view.html').as_uri()+'#rotation')
    table=page.locator('#foldRows')
    print(table.inner_text())
    if len(sys.argv)>1:table.screenshot(path=sys.argv[1])
    for width in [320,375,1024]:
        page.set_viewport_size(dict(width=width,height=850))
        assert table.evaluate('el=>el.getBoundingClientRect().right<=innerWidth')
    for i,case in enumerate(grids):
        train=np.delete(scores,i,0)
        fixed=train.sum((0,1)).argmin()
        picks=np.column_stack([train.max(0).argmin(1),train.mean(0).argmin(1),np.tile([fixed,0,1,2],(60,1))])
        actual=np.take_along_axis(scores[i],picks,axis=1)
        check=page.evaluate("""i=>{
            const g=structuredClone({...sectionErrors,'CS18-6524':sectionMiddle});
            const before=compareSections(g)[i];
            const test=Object.values(g)[i];
            for(const l of Object.values(test.labels))for(const a of l.budget)for(const b of a)b[0]=42;
            const after=compareSections(g)[i];
            test.budgets[0]++;
            try{compareSections(g);return null}catch{return [before,after]}
        }""",i)
        before,after=check
        assert before['id']==case and before['picks']==after['picks']==picks.tolist()
        np.testing.assert_allclose(after['results'],42)
        np.testing.assert_allclose(before['results'],np.stack([actual.mean(0),actual.max(0)],axis=1))
        for k,mean in enumerate(actual.mean(0)):
            assert table.locator('tbody tr').nth(k).locator('td').nth(i+1).inner_text().startswith(f'{mean:.2f}%')
            j=int(actual[:,k].argmax())
            name=sorted(grids[case]['labels'])[j//6].replace('_',' ')
            budget=grids[case]['budgets'][j%6]
            table.locator('tbody tr').nth(k).locator('button').nth(i).click()
            message=page.inner_text('#foldPeak')
            assert f"{name} at {budget} planes along {'XYZ'[picks[j,k]]}." in message
            if k==0:print(message)
    page.evaluate('sectionMiddle.budgets.pop();showComparison()')
    assert 'unavailable' in table.inner_text()
    browser.close()
print('PASS independent scores, choices, mutation checks and layout')
