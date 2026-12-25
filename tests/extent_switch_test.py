"""Exercise all shared tissue charts through real atlas file selection."""
import os
from concurrent.futures import ThreadPoolExecutor
from math import dist, isfinite, isclose
import json
import subprocess
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
from local_extent_test import reference
from sequence_frame_reference_test import EXTRACT
from playwright.sync_api import sync_playwright
from sequence_frame_reference_test import ROOT, PINS, primary, additional


def fetch(case):
    for attempt in range(3):
        try:
            return (primary if case in PINS else additional)(case, 'am')
        except ValueError as error:
            if str(error) != 'truncated atlas' or attempt == 2:
                raise


def ranking(full, local, count, local_count):
    def winners(values):
        error = values[2][0]
        return ['tie' if abs(error-other)<=1e-10 else 'linear' if error<other else 'nearest'
                for other in values[3:]]
    early, late = [' \u2192 '.join(pair) for pair in zip(winners(full), winners(local))]
    comparison = early if early == late else f'Earlier ties: {early}. Later ties: {late}'
    return (f'Lower relative error using all loaded stages ({count} landmarks) \u2192 '
            f'three adjacent stages ({local_count} landmarks). {comparison}. '
            'The chart uses the first set. Differences within 0.0000000001 count as ties.')


def check(page):
    # The six-stage grid catalogue loads from data/derived/; without it the panel stays off.
    require_panel("specimen3512.js","Six-stage grid catalogue")
    grids = page.evaluate('[...intermediateGrids,...sequenceGrids].sort((a,b)=>a.case.localeCompare(b.case))')
    shared = set.intersection(*(set(g['names'].values()) for g in grids))
    assert len(shared) == 11 and len(grids) == 6
    page.click('#s15 > summary')
    models=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for grid, raw in zip(grids, pool.map(fetch, [g['case'] for g in grids])):
            models.append(json.loads(subprocess.check_output(
                ['node','-e',EXTRACT,json.dumps(grid,separators=(',',':'))],cwd=ROOT,input=raw)))
            page.set_input_files('#s15File', dict(name='stage.am', mimeType='application/octet-stream', buffer=raw))
            page.wait_for_function("s=>document.querySelector('#s15Status').textContent.startsWith('Stage '+s)",
                                   arg=grid['case'][2:4], timeout=180000)
            print('Loaded', grid['case'], flush=True)
    page.click('#s15ForecastPanel > summary')
    assert page.is_visible('#s15ForecastRows')
    history={}
    from math import ceil
    for j in range(2,6):
        a,b,target=models[j-2:j+1]
        sa,sb,st=[int(m['case'][2:4]) for m in (a,b,target)]
        candidates=set(a['labels']) & set(b['labels'])
        earlier=history.get(st-sb,[])
        current=[]
        scored_ranges=[]
        factors=[sorted(col)[ceil(.9*len(col))-1] for col in zip(*earlier)] if len(earlier)>=10 else []
        scored=wins=0
        from statistics import median,mean
        from math import log
        errors_by_name={}
        ratios={}
        for name in sorted(candidates):
            page.select_option('#s15Tissue',name)
            row=page.locator('#s15ForecastRows tr').nth(j-2).locator('td').all_inner_texts()
            assert row[:2]==[target['case'],a['case']+' / '+b['case']]
            def size(m):
                return sum(x*x for x in m['labels'][name]['extent'])**0.5
            last=size(b)
            trend=last*(last/size(a))**((st-sb)/(sb-sa))
            ratios[name]=trend/last
            factor=(last/size(a))**(1/(sb-sa))
            damped=last
            for _ in range(st-sb):
                factor=factor**0.5
                damped*=factor
            expected=[trend,last,damped]
            bands=page.locator('#s15ForecastBands tr').nth(j-2).locator('td').all_inner_texts()
            assert bands[:2]==[target['case'],f'{len(earlier)} / { {16:0,17:1,18:2,23:0}[st]}']
            if not factors:
                assert bands[2:]==['Insufficient history']*3
            else:
                for value,factor,text in zip(expected,factors,bands[2:],strict=True):
                    limits,multiplier,_=text.split(' | ')
                    observed_values=[*map(float,limits.split(' to ')),float(multiplier.split()[1])]
                    assert all(isclose(x,y,rel_tol=5.01e-6) for x,y in zip(observed_values,[value/factor,value*factor,factor],strict=True))
            if name in target['labels']:
                actual=size(target)
                scored_ranges.append((name,actual,expected.copy()))
                current.append([max(actual,x)/min(actual,x) for x in expected])
                expected.extend([actual,abs(actual-trend),abs(actual-last),abs(actual-damped)])
                errors_by_name[name]=expected[-3:]
                scored+=1
                wins+=expected[-1]<min(expected[-3:-1])
                assert len(row)==9
            else:
                assert len(row)==6 and 'Unscored' in row[-1]
            assert all(isclose(float(x),y,rel_tol=5.01e-6,abs_tol=1e-9) for x,y in zip(row[2:],expected)),(name,row,expected)
        audit=page.locator('#s15ForecastAudit tr').nth(j-2).locator('td').all_inner_texts()
        assert audit[:3]==[target['case'],str(st-sb),f'{scored} / {len(ratios)} / {len(candidates)}']
        expected_stats=[fn(col) for col in zip(*errors_by_name.values()) for fn in (mean,median)]
        assert all(isclose(float(x),y,rel_tol=5.01e-6) for x,y in zip(audit[3:9],expected_stats,strict=True))
        peak=max(ratios,key=lambda n:abs(log(ratios[n])))
        worst=max(errors_by_name,key=lambda n:errors_by_name[n][0])
        for text,n,v in [(audit[9],peak,ratios[peak]),(audit[10],worst,errors_by_name[worst][0])]:
            assert text.startswith(n.replace('_',' ')+' ') and isclose(float(text.split()[-1]),v,rel_tol=5.01e-6)
        diagnostic=page.locator('#s15ForecastDiagnostics tr').filter(has_text=target['case'])
        if not factors:
            assert diagnostic.locator('td').all_inner_texts()==[target['case'],'Insufficient history']
        if factors:
            hits=[sum(x<=factor for x in col) for factor,col in zip(factors,zip(*current))]
            assert [v.split(' | ')[-1] for v in bands[2:]]==[f'{n}/{scored}' for n in hits]
            assert diagnostic.count()==3
            for k,method in enumerate(['Trend','Last','Damped']):
                fields=diagnostic.nth(k).locator('td').all_inner_texts()
                assert fields[:3]==[target['case'],method,f'{hits[k]}/{scored}']
                widths=[]
                outside=[]
                for name,actual,preds in scored_ranges:
                    lo,hi=preds[k]/factors[k],preds[k]*factors[k]
                    widths.append(hi-lo)
                    if actual<lo or actual>hi:
                        outside.append(name.replace('_',' ')+(' (below)' if actual<lo else ' (above)'))
                assert isclose(float(fields[3]),median(widths),rel_tol=5.01e-6)
                assert isclose(float(fields[4]),mean(widths),rel_tol=5.01e-6)
                assert fields[5]==(', '.join(outside) or 'None')
                print('Range check',fields,flush=True)
        history[st-sb]=earlier+current
        print('Forecast',audit,'damped best',wins,flush=True)
    page.click('#s15ForecastPanel > summary')
    reason = page.locator('#s15ExtentReason')
    page.select_option('#s15Stage', grids[0]['case'])
    page.select_option('#s15Code', next(k for k,v in grids[0]['names'].items() if v=='Liver'))
    assert 'endpoint' in reason.inner_text()
    page.select_option('#s15Stage', grids[1]['case'])
    assert 'Enable alignment' in reason.inner_text()
    page.select_option('#s15Code','47')
    assert 'no assigned tissue' in reason.inner_text()
    page.select_option('#s15Code','0')
    assert 'Select a named tissue' in reason.inner_text()
    page.check('#s15Align')
    chart = page.locator('#s15ExtentChart')
    from collections import Counter
    causes=Counter()
    benchmarks=Counter()
    for i, grid in enumerate(grids[1:-1], 1):
        page.select_option('#s15Stage', grid['case'])
        codes = {name: code for code, name in grid['names'].items()}
        seen = set()
        verdicts = []
        window=grids[i-1:i+2]
        eligible=set.intersection(*(set(g['names'].values()) for g in window))
        assert len(eligible)==[17,25,28,35][i-1]
        for name in sorted(eligible):
            page.select_option('#s15Code', codes[name])
            assert reason.is_hidden() and not reason.text_content()
            assert chart.is_visible(), (grid['case'], name)
            assert chart.locator('strong').first.inner_text() == name.replace('_', ' ')+' | Principal spreads'
            caption = chart.inner_text()
            assert ('Three-stage comparison only' in caption)==(name not in shared)
            assert chart.locator('.extentScaleComparison').count()==int(name in shared)
            triplet=models[i-1:i+2]
            absolute=reference(triplet,name,None)
            local=reference(triplet,name,eligible-{name})
            series=page.locator('#s15ExtentRows tr').nth(i-1)
            assert series.locator('th').text_content()==grid['case']
            assert page.locator('#s15ExtentTitle').text_content().startswith(name.replace('_',' ')+' ')
            numbers=series.locator('td').all_text_contents()
            assert len(numbers)==5
            nearest=sum(local[3:])/2
            endpoints=[]
            for model in (triplet[0],triplet[-1]):
                labels=model['labels']
                points=[labels[k]['centre'] for k in eligible-{name}]
                center=[sum(axis)/len(points) for axis in zip(*points)]
                radius=(sum(dist(point,center)**2 for point in points)/len(points))**0.5
                endpoints.append([x/radius for x in labels[name]['extent']])
            midpoint=dist(local[0],[(x+y)/2 for x,y in zip(*endpoints)])
            tied=i in (2,3)
            text=series.locator('.extentBenchmark').text_content()
            parts=text.split(' \u00b7 ')
            assert parts[0]==('Equally near stages' if tied else 'One nearest stage')
            for part,expected_value in zip(parts[1:],(nearest,midpoint),strict=True):
                assert isclose(float(part.split()[-1]),expected_value,rel_tol=5.01e-5)
            linear=local[2][0]
            if tied:
                assert abs(linear-midpoint)<1e-10 and linear<=nearest+1e-10
            for method,value in [('nearest',nearest),('midpoint',midpoint)]:
                outcome='equal' if abs(linear-value)<=1e-10 else 'linear' if linear<value else 'baseline'
                benchmarks[(i,method,outcome)]+=1
            gains=[]
            for omit in [None,*sorted(eligible-{name})]:
                trial=reference(triplet,name,eligible-{name,omit})
                gains.extend(other-trial[2][0] for other in trial[3:])
            outcomes=[int(g>1e-10)-int(g< -1e-10) for g in gains]
            pairs=list(zip(outcomes[::2],outcomes[1::2]))
            tie=any(a!=b for a,b in pairs)
            changed=[k.replace('_',' ') for k,pair in zip(sorted(eligible-{name}),pairs[1:]) if pair!=pairs[0]]
            cause={(False,False):'Unchanged',(True,False):'Stage tie choice only',
                   (False,True):'Landmark omission only',(True,True):'Both factors'}[tie,bool(changed)]
            assert series.locator('.extentSensitivity').text_content()==cause
            expected_note='Rank changes when omitting '+', '.join(changed) if changed else 'No single omission changes the ranking at a fixed tie choice.'
            assert series.locator('.extentInfluence').text_content()==expected_note
            lower,upper=min(gains),max(gains)
            verdict="Linear" if lower>1e-10 else "Nearest" if upper< -1e-10 else "No consistent winner"
            assert numbers[3]==verdict,(name,numbers[3],verdict)
            displayed=series.locator('.extentRange').text_content().split(', ')[1].split(' to ')
            assert len(displayed)==2 and all(isclose(float(x),y,rel_tol=5.01e-5,abs_tol=1e-13)
                                              for x,y in zip(displayed,(lower,upper)))
            if name not in shared:
                verdicts.append(verdict)
                if verdict=='No consistent winner':
                    causes[cause]+=1
            assert all(isclose(float(x),y,rel_tol=5.01e-5) for x,y in zip(numbers[:3],local[2]))
            sources=' / '.join(g['case'] for g in window)
            assert series.locator('p').text_content()==sources+' \u00b7 '+', '.join(k.replace('_',' ') for k in sorted(eligible-{name}))
            relative=local
            if name in shared:
                relative=reference(triplet,name,shared-{name})
                expected=ranking(relative,local,len(shared)-1,len(eligible)-1)
                rendered=chart.locator('.extentScaleComparison').inner_text()
                assert rendered==expected,(grid['case'],name,rendered,expected)
            assert [g['case'] for g in grids if g['case'] in caption] == [g['case'] for g in grids[i-1:i+2]]
            values = tuple(map(float, chart.locator('span:last-child').all_text_contents()))
            assert len(values) == 12 and all(isfinite(x) and x > 0 for x in values)
            expected_values=[x for ref in (absolute,relative) for pair in zip(*ref[:2]) for x in pair]
            assert all(isclose(x,y,rel_tol=5.01e-5) for x,y in zip(values,expected_values)),(name,values,expected_values)
            assert values not in seen
            seen.add(values)
            bars = chart.evaluate("e=>Array.from(e.querySelectorAll('span + div > div'),x=>parseFloat(x.style.width))")
            assert len(bars) == 12
            info = page.inner_text('#s15Info')
            for start, marker, tolerance in [(0,'occupied cells), linear ',0.0051),(6,'Relative extent errors ',0.000051)]:
                six = values[start:start+6]
                error = float(info.split(marker)[1].split(',')[0].split(' ')[0])
                assert abs(dist(six[::2],six[1::2])-error) < tolerance+0.0002*max(six)
                assert all(abs(w-100*x/max(six))<0.011 for w,x in zip(bars[start:start+6],six))
        missing = sorted(set(codes)-eligible)[0]
        page.select_option('#s15Code', codes[missing])
        assert chart.is_hidden() and not chart.text_content()
        assert 'No unique label' in page.locator('#s15ExtentRows tr').nth(i-1).text_content()
        assert reason.is_visible() and missing.replace('_',' ') in reason.inner_text()
        for g in grids:
            assert (g['case'] in reason.inner_text()) == (g in window and missing not in g['names'].values())
        page.select_option('#s15Code', codes['Liver'])
        assert chart.is_visible() and 'Liver' in chart.inner_text()
        print(grid['case'], 'additional labels', {v:verdicts.count(v) for v in sorted(set(verdicts))}, flush=True)
        print(grid['case'], len(seen), 'charts, unavailable', missing, 'and recovery passed', flush=True)
    print('Benchmarks',sorted(benchmarks.items()))
    print('Additional inconsistent rows',dict(causes))
    page.click('#s15Clear')
    assert not reason.text_content()
    assert page.locator('#s15ExtentRows details').count()==0
    assert chart.is_hidden() and not chart.text_content()


if __name__ == '__main__':
    with sync_playwright() as driver:
        browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto((ROOT/'pages/stage_view.html').as_uri())
        check(page)
        assert not errors, errors
        browser.close()
        print('105 chart switches and release passed')
