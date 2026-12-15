"""Exercise the local report in Edge without importing any atlas geometry."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from stage_shares import compare,Path,json,sys
from playwright.sync_api import sync_playwright
import numpy as np

from scipy.special import expit,logit

def verify_forecasts(rows,k,result,minimum=1,method="linear",h=1):
    assert result['method']==method
    groups={stage:[fields[k][1] for s,_,_,fields in rows if s==stage and fields[k][0]=='matched']
            for stage in range(7,24)}
    remaining=list(result['tests'])
    decisions=[]
    previous=[]
    errors=[]
    losses=[]
    widths=[]
    hits=0
    for stage in range(9+h,24):
        if not all(len(groups[s])>=minimum for s in range(stage-h-2,stage+1)):
            errors.clear()
            previous.clear()
            continue
        test=remaining.pop(0)
        values=np.array(groups[stage])
        assert test['stage']==stage and test['n']==len(values)
        means=[np.mean(groups[s]) for s in range(stage-h-2,stage-h+1)]
        intercept,slope=np.linalg.lstsq(np.column_stack((np.ones(3),[-3,-2,-1])),means,rcond=None)[0]
        intercept+=slope*(h-1)
        available=max(0,len(previous)-h+1)
        boundary=any(x in (0,1) for x in means)
        logistic=means[-1] if boundary else expit(np.polyval(np.polyfit([-3,-2,-1],logit(means),1),h-1))
        options=['baseline','limited','linear','logistic']
        predictions=np.clip([means[-1],means[-1]+h*np.median([0,*np.diff(means)]),intercept,logistic],0,1)
        selected=method
        if method=='adaptive':
            selected='baseline'
            if available>=3:
                total=np.sum(previous[:available],axis=0)
                selected=options[np.flatnonzero(total<=total.min()+1e-12)[0]]
        assert test['prior']==available and test['selected']==selected
        assert test['fallback']==(selected=='logistic' and boundary)
        forecast=predictions[[0,options.index(selected)]]
        step=max(abs(np.diff(means)))
        assert abs(test['maxStep']-step)<1e-13
        assert test['flagged']==bool(abs(forecast[1]-forecast[0])>h*step+1e-12)
        previous.append(np.average(abs(values[:,None]-predictions),axis=0))
        loss=np.mean(abs(values[:,None]-forecast),axis=0)
        if available>=3:decisions.append(loss)
        losses.append(loss)
        np.testing.assert_allclose([test['baseline'],test['trend'],test['baselineError'],test['trendError']],
                                   np.r_[forecast,loss],rtol=0,atol=1e-13)
        if available>=4:
            bounds=np.clip(forecast[1]+np.array([-1,1])*max(errors[:available]),0,1)
            np.testing.assert_allclose(test['interval'],bounds,rtol=0,atol=1e-13)
            hit=bool(values.min()>=bounds[0] and values.max()<=bounds[1])
            assert test['covered']==hit
            hits+=hit
            widths.append(bounds[1]-bounds[0])
        else:
            assert test['interval'] is None and test['covered'] is None
        errors.append(max(abs(values-forecast[1])))
    assert not remaining and result['measured']==len(widths) and result['covered']==hits
    comparison=result['comparison']
    assert comparison['count']==len(decisions)
    if decisions:
        np.testing.assert_allclose([comparison['baseline'],comparison['trend']],np.mean(decisions,axis=0),rtol=0,atol=1e-13)
    else:
        assert comparison['trend'] is None and comparison['baseline'] is None
    if not widths:
        assert result['width'] is None
    if not losses:
        assert result['baseline'] is None and result['trend'] is None
        return
    np.testing.assert_allclose([result['baseline'],result['trend'],result['width'] or 0],
                               [*np.mean(losses,axis=0),np.mean(widths) if widths else 0],rtol=0,atol=1e-13)
    if h==3:print(k,len(losses),sum(t['n'] for t in result['tests']),result['baseline'],result['trend'],hits,len(widths))
assert compare('',5,'#N/A',True)==['missing',None]
assert compare(0,5,0,True)==['matched',0]
assert compare('',5,42,True)==['invalid',None]
assert compare(1,5,.3,True)==['conflict',None]
assert compare(1,5,.2,False)==['unpaired',None]
path=Path(sys.argv[1]).resolve()
data=json.loads(path.read_bytes())
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport=dict(width=375,height=850))
    decisions=[]
    previous=[]
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / 'pages' / 'stage_view.html').resolve().as_uri())
    page.click('a[href="stage_shares.html"]')
    page.wait_for_load_state('load')
    page.wait_for_function("()=>typeof document.querySelector('#source').onchange==='function'")
    page.set_input_files('#source',str(path))
    page.wait_for_selector('main')
    assert page.locator('#chart .row').count()==17
    assert page.locator('.mark').count()==3
    page.click('#external summary')
    for paired in (False,True):
        page.set_checked('#paired',paired)
        for method in ('linear','limited','logistic','adaptive'):
            page.select_option('#model',method)
            for stage,reference in [(14,.028),(22,.057),(23,77.40/1458.40)]:
                item=page.locator(f'[data-endpoint="{stage}"]')
                assert item.is_visible()
                if paired and stage!=22:
                    assert item.get_attribute('data-gap') is None and 'Unavailable' in item.inner_text()
                    continue
                means=[np.mean([fields[2][1] for s,_,_,fields in data['rows']
                                if s==i and fields[2][0]=='matched']) for i in range(stage-3,stage)]
                predictions=dict(linear=np.polyval(np.polyfit([-3,-2,-1],means,1),0),
                                 limited=means[-1]+np.median([0,*np.diff(means)]),
                                 logistic=expit(np.polyval(np.polyfit([-3,-2,-1],logit(means),1),0)),
                                 adaptive=means[-1])
                assert abs(float(item.get_attribute('data-gap'))-(predictions[method]-reference))<1e-13
                assert ('ratio of means' in item.inner_text())==(stage==23)
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.uncheck('#paired')
    page.select_option('#model','linear')
    page.click('#audit summary')
    for k in range(10):
        page.select_option('#tissue',index=k)
        assert page.is_visible('#external')==(k==2)
        assert page.locator('[data-endpoint]').count()==(3 if k==2 else 0)
        result=page.evaluate("k=>stageForecast(report.rows,k)",k)
        verify_forecasts(data['rows'],k,result)
        assert page.locator('#folds p').count()==len(result['tests'])
        assert f"{100*result['trend']:.4f}" in page.inner_text('#score')
        assert f"{result['covered']} of {result['measured']}" in page.inner_text('#ranges')
        cells=page.locator('[data-state]').evaluate_all('items=>items.map(e=>[e.dataset.state,e.querySelector("small").textContent,e.querySelector("b").textContent,!!e.querySelector("i")])')
        assert len(cells)==34
        for row,cell in zip(data['rows'],cells):
            state,value=row[3][k]
            assert cell[:2]==[state,f'{row[1]} / day {row[2]}']
            assert cell[3]==(value is not None)
            if value is None:assert cell[2]==state
            else:assert abs(float(cell[2].strip('%'))-100*value)<.000501
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.check('#paired')
    for k in range(10):
        page.select_option('#tissue',index=k)
        result=page.evaluate("k=>stageForecast(report.rows,k,true)",k)
        verify_forecasts(data['rows'],k,result,2)
        assert page.locator('#folds p').count()==len(result['tests'])
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    for paired in [True,False]:
        page.set_checked('#paired',paired)
        for method in ['limited','logistic','adaptive']:
            page.select_option('#model',method)
            for k in range(10):
                page.select_option('#tissue',index=k)
                result=page.evaluate('([k,p,m])=>stageForecast(report.rows,k,p,m)',[k,paired,method])
                verify_forecasts(data['rows'],k,result,1+paired,method)
                assert page.locator('#folds p').count()==len(result['tests'])
                assert f"{100*result['trend']:.4f}" in page.inner_text('#score')
                assert page.is_visible('#selection')==(method=='adaptive')
                assert page.locator('#folds p').evaluate_all('items=>items.map(x=>x.dataset.selected)')==[t['selected'] for t in result['tests']]
                if result['measured']:
                    assert f"{result['covered']} of {result['measured']}" in page.inner_text('#ranges')
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#horizonAudit summary')
    for paired in [True,False]:
        page.set_checked('#paired',paired)
        for method in ['linear','limited','logistic','adaptive']:
            page.select_option('#model',method)
            for k in range(10):
                page.select_option('#tissue',index=k)
                full,common=page.evaluate('''([k,p,m])=>[
                    [1,2,3].map(h=>stageForecast(report.rows,k,p,m,null,h)),
                    matchedHorizons(report.rows,k,p,m)]''',[k,paired,method])
                targets=[t['stage'] for t in full[2]['tests']]
                assert page.locator('[data-horizon]').count()==(3 if targets else 0)
                for h,(run,subset) in enumerate(zip(full,common),1):
                    verify_forecasts(data['rows'],k,run,1+paired,method,h)
                    expected=[t for t in run['tests'] if t['stage'] in targets]
                    assert subset['tests']==expected
                    if not expected:
                        assert subset['trend'] is None
                        continue
                    text=page.locator(f'[data-horizon="{h}"]').inner_text()
                    for field in ['trend','baseline']:
                        score=np.mean([t[field+'Error'] for t in expected])
                        assert abs(subset[field]-score)<1e-13 and f'{100*score:.4f}' in text
                    flags=np.array([t['flagged'] for t in expected])
                    difference=np.array([t['trendError']-t['baselineError'] for t in expected])
                    audit=subset['audit']
                    assert audit['warnings']==flags.sum()
                    assert audit['worse']==sum(difference[flags]>1e-12)
                    assert audit['better']==sum(difference[flags]<-1e-12)
                    assert audit['missed']==sum(difference[~flags]>1e-12)
                    fallback=np.mean([t['baselineError'] if t['flagged'] else t['trendError'] for t in expected])
                    assert abs(audit['fallbackError']-fallback)<1e-13 and f'{100*fallback:.4f}' in text
                    assert page.locator(f'[data-warning^="{h}-"]').count()==flags.sum()
                    if not paired and k==2 and h==3 and method=='logistic':
                        item=page.locator('[data-warning="3-16"]')
                        item.locator('..').locator('summary').click()
                        assert '89.1946%' in item.inner_text() and '84.2311' in item.inner_text()
                    eligible=[t for t in expected if t['interval']]
                    assert subset['measured']==len(eligible)
                    assert subset['covered']==sum(t['covered'] for t in eligible)
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.uncheck('#paired')
    page.set_viewport_size(dict(width=1120,height=840))
    page.select_option('#tissue',index=2)
    assert '8.016%' in page.inner_text('#chart')
    raw=bytearray(path.read_bytes())
    raw[20]^=1
    page.set_input_files('#source',dict(name='bad.json',mimeType='application/json',buffer=bytes(raw)))
    page.locator('#status').filter(has_text='Unrecognized').wait_for()
    assert page.is_hidden('main') and not page.locator('[data-state]').count()
    page.set_input_files('#source',str(path))
    page.wait_for_selector('main')
    assert page.input_value('#model')=='linear'
    page.click('#release')
    assert page.is_hidden('main') and not page.locator('[data-state]').count() and not errors,errors
    assert not page.locator('[data-warning]').count()
    assert not page.locator('[data-endpoint]').count()
    assert not page.locator('#folds p').count() and not page.text_content('#score')
    browser.close()
print('PASS 340 observations, mobile layout, altered report rejection and release')
