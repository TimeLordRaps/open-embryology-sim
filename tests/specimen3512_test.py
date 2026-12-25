import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from _derived_panel import require, require_panel  # the data/derived/ files a panel needs: SKIP when not built
# The panel stays off without its data/derived/ files, and the calibration notes are checked against
# table_s1.js (sequence_scale_test.ROWS): check them before the six atlas downloads.
require_panel('specimen3512.js','Six-stage grid catalogue')
require(['table_s1.js'])
from atlas_3512 import ROOT
from sequence_grids import read as original
from playwright.sync_api import sync_playwright
import os,math
from stage_inputs import read as pinned
from concurrent.futures import ThreadPoolExecutor
def load_verified(case):
    read=pinned if case[:4] in ['CS15','CS16','CS17'] else original
    for attempt in range(3):
        try:
            return read(case,'am')
        except ValueError as error:
            if str(error)!='truncated atlas' or attempt==2:
                raise
            print('Retrying truncated input',case,flush=True)
with ThreadPoolExecutor(max_workers=3) as pool:
    raw,s16,s17,s13,s18,s23=pool.map(load_verified,['CS15-3512','CS16-6517','CS17-6521','CS13-836','CS18-6524','CS23-9226'])
print('Pinned file loaded',flush=True)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=1150,height=1050))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/stage_view.html').as_uri())
    if os.getenv("UPTAKE_STUDY"):
        p.evaluate("""()=>{
          const build=pieceModelGraph;
          pieceModelGraph=(...args)=>window.studyGraph=build(...args);
        }""")
    p.click('#s15 > summary')
    def load(data):
        p.set_input_files('#s15File',dict(name='stage.am',mimeType='application/octet-stream',buffer=data))
    load(raw)
    p.wait_for_function("()=>!document.querySelector('#s15View').hidden||document.querySelector('#s15Status').textContent.includes('Unavailable')",timeout=180000)
    print(p.inner_text('#s15Status'),errors,flush=True)
    assert p.is_visible('#s15View')
    assert p.locator('#s15Code option').count()==65
    assert 'Unassigned' in p.locator('#s15Code option[value="47"]').inner_text()
    if os.getenv('S15_PREVIEW'):p.locator('#s15').screenshot(path=os.environ['S15_PREVIEW'])
    for code,count in [(11,'25,170,867'),(45,'18,325,562'),(40,'72,920,635'),(63,'81,203,148')]:
        p.select_option('#s15Code',str(code))
        assert count in p.inner_text('#s15Info')
    original=p.eval_on_selector('#s15Canvas','c=>c.toDataURL()')
    p.locator('#s15Angle').press('ArrowRight')
    assert original!=p.eval_on_selector('#s15Canvas','c=>c.toDataURL()')
    p.locator('#s15Plane').press('Home')
    assert 'through 0' in p.inner_text('#s15Info')
    p.select_option('#s15Code','11')
    for stage,source,code,count in [('16',s16,'3','7,465,409'),('17',s17,'14','17,217,176')]:
        load(source)
        p.wait_for_function("s=>document.querySelector('#s15Status').textContent.startsWith('Stage '+s)",arg=stage,timeout=180000)
        assert p.input_value('#s15Code')==code and count in p.inner_text('#s15Info')
    p.check('#s15Align')
    for case in ['CS15-3512','CS17-6521']:
        p.select_option('#s15Stage',case)
        print(case,p.inner_text('#s15Info'),flush=True)
        assert 'withheld centre gap' in p.inner_text('#s15Info')
        assert 'header units when omitting ' in p.inner_text('#s15Info')
    p.select_option('#s15Code','0')
    if os.getenv('S15_PREVIEW'):p.locator('#s15').screenshot(path=os.environ['S15_PREVIEW']+'.17.png')
    p.select_option('#s15Stage','CS15-3512')
    p.select_option('#s15Code','47')
    p.select_option('#s15Stage','CS16-6517')
    assert p.input_value('#s15Code')=='0' and 'No matching' in p.inner_text('#s15Status')
    for stage,source in [('13',s13),('18',s18),('23',s23)]:
        load(source)
        p.wait_for_function("s=>document.querySelector('#s15Status').textContent.startsWith('Stage '+s)",arg=stage,timeout=180000)
    assert p.locator('#s15Timeline button:enabled').count()==6
    p.select_option('#s15Tissue','Liver')
    p.click('#s15Pool > summary')
    p.click('#s15Transport > summary')
    p.click('#s15RunPoolMatrix')
    p.wait_for_function("()=>document.querySelector('#s15PoolMatrixStatus').textContent.startsWith('66 of 66 checked')",timeout=300000)
    matrix=p.locator('#s15PoolMatrixRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    print('Transport matrix',matrix,flush=True)
    assert len(matrix)==11
    for i,values in enumerate(matrix):
        assert len(values)==7
        for j,cell in enumerate(values[1:]):
            value=float(cell.rstrip('%'))/100
            assert math.exp(-2)-1e-7<=value<=math.exp(-1)+1e-7
            button=p.locator('#s15PoolMatrixRows tr').nth(i).locator('button').nth(j)
            button.click()
            stage=['13','15','16','17','18','23'][j]
            assert p.inner_text('#s15LocalTitle')=='Stage '+stage+' · '+values[0]+' · closed pool'
            assert 'pieces shown' in p.inner_text('#s15LocalCoverage')
    p.check('#s15JointPool')
    assert not p.locator('#s15PoolMatrixRows tr').count()
    for name,rate in [('Liver',2),('Neural tube',0.5),('Stomach',0)]:
        p.locator('#s15JointRates label').filter(has_text=name).locator('input').fill(str(rate))
    p.click('#s15RunPoolMatrix')
    p.wait_for_function("()=>document.querySelector('#s15PoolMatrixStatus').textContent.startsWith('66 of 66 checked')",timeout=180000)
    joint=p.locator('#s15PoolMatrixRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.innerText))')
    print('Joint matrix',joint,flush=True)
    assert len(joint)==13
    for j in range(1,7):
        total=sum(float(r[j].rstrip('%')) for r in joint[-2:])
        for row in joint[:-2]:
            concentration,use=row[j].split('Use ')
            assert 0<float(concentration.strip().rstrip('%'))<=100
            amount=float(use.rstrip('%'))
            assert amount>=0
            if row[0]=='Stomach':assert amount==0
            total+=amount
        assert abs(total-100)<.0001,total
    p.locator('#s15PoolMatrixRows button').first.click()
    assert 'joint closed pool' in p.inner_text('#s15LocalTitle')
    assert p.is_visible('#s15JointClock')
    def check_joint_time(percent):
        p.locator('#s15JointPosition').fill(str(percent))
        p.wait_for_function('''t=>{
            const parts=document.querySelector('#s15JointReading').textContent.split(' ');
            return parts[0]==='Time' && parts[1]!=='' && Number(parts[1])===t;
        }''',arg=percent/100,timeout=180000)
        text=p.inner_text('#s15JointReading')
        fields=text.split(' · ')
        assert len(fields)==5,text
        values=[]
        for field,label in zip(fields[2:],['concentration','cumulative tissue use','whole pool remaining']):
            assert field.startswith(label+' ') and field.endswith('%'),text
            value=float(field[len(label)+1:-1])
            assert 0<=value<=100,text
            values.append(value)
        return values
    endpoint=check_joint_time(100)
    assert check_joint_time(0)==[100,0,100]
    midpoint=check_joint_time(50)
    assert 0<=midpoint[1]<=endpoint[1] and endpoint[2]<=midpoint[2]<=100
    assert p.locator('#s15JointLabel option').count()==11
    first_id=p.locator('#s15JointLabel').input_value()
    neural_id=p.locator('#s15JointLabel option').evaluate_all(
        'os=>os.filter(o=>o.textContent==="Neural tube").map(o=>o.value)')[0]
    p.select_option('#s15JointLabel',neural_id)
    assert 'Neural tube' in p.inner_text('#s15LocalTitle')
    neural_mid=check_joint_time(50)
    neural_end=check_joint_time(100)
    neural_cell=next(row[1] for row in joint if row[0]=='Neural tube')
    assert neural_end==[float(x.strip().rstrip('%')) for x in
        (neural_cell.split('Use ')[0],neural_cell.split('Use ')[1],joint[-1][1])],neural_end
    assert 0<=neural_mid[1]<=neural_end[1] and neural_end[2]<=neural_mid[2]<=100
    p.select_option('#s15JointLabel',first_id)
    assert 'Allantois' in p.inner_text('#s15LocalTitle')
    assert check_joint_time(50)==midpoint
    assert p.locator('#s15JointStage option').count()==6
    stage16=p.locator('#s15JointStage option').evaluate_all(
        'os=>os.filter(o=>o.textContent==="Stage 16").map(o=>o.value)')[0]
    p.select_option('#s15JointStage',stage16)
    stage16_end=check_joint_time(100)
    assert p.inner_text('#s15LocalTitle').startswith('Stage 16 · Allantois · joint closed pool')
    allantois16=next(row[3] for row in joint if row[0]=='Allantois')
    assert stage16_end==[float(x.strip().rstrip('%')) for x in
        (allantois16.split('Use ')[0],allantois16.split('Use ')[1],joint[-1][3])],stage16_end
    stage16_mid=check_joint_time(50)
    assert 0<=stage16_mid[1]<=stage16_end[1] and stage16_end[2]<=stage16_mid[2]<=100
    stage13=p.locator('#s15JointStage option').evaluate_all(
        'os=>os.filter(o=>o.textContent==="Stage 13").map(o=>o.value)')[0]
    p.select_option('#s15JointStage',stage13)
    assert check_joint_time(50)==midpoint
    assert p.inner_text('#s15LocalTitle').startswith('Stage 13 · Allantois · joint closed pool')
    p.click('#s15JointSeries')
    p.wait_for_function("()=>document.querySelectorAll('#s15JointSeriesRows tr').length===5&&document.querySelector('#s15JointSeriesRows tr:last-child td:nth-child(2)').textContent!=='Unknown'",timeout=300000)
    series=p.locator('#s15JointSeriesRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert [float(row[0]) for row in series]==[0,0.25,0.5,0.75,1],series
    values=[[float(c.rstrip('%')) for c in row[1:]] for row in series]
    assert values[0]==[100,0,100],values[0]
    assert values[-1]==endpoint,values[-1]
    assert values[2]==midpoint,values[2]
    assert all(values[i][0]>=values[i+1][0] for i in range(4))
    assert all(values[i][1]<=values[i+1][1] for i in range(4))
    assert all(values[i][2]>=values[i+1][2] for i in range(4))
    p.select_option('#s15JointStage',stage16)
    p.wait_for_function("()=>document.querySelector('#s15JointSeriesRows tr:last-child td:nth-child(2)').textContent.startsWith('37.97505')",timeout=300000)
    series16=p.locator('#s15JointSeriesRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert [float(c.rstrip('%')) for c in series16[-1][1:]]==stage16_end,series16[-1]
    assert [float(c.rstrip('%')) for c in series16[2][1:]]==stage16_mid,series16[2]
    def joint_cell(table,name,j):
        cell=next(row[j] for row in table if row[0]==name)
        concentration,use=cell.split('Use ')
        assert table[-1][0]=='Whole pool · remaining'
        return [float(x.strip().rstrip('%')) for x in (concentration,use,table[-1][j])]

    midpoints={}
    rows=p.locator('#s15PoolMatrixRows tr')
    for name in ('Liver','Neural tube','Stomach'):
        i=next(i for i,row in enumerate(joint) if row[0]==name)
        for j,stage in enumerate(('13','15','16','17','18','23'),1):
            rows.nth(i).locator('button').nth(j-1).click()
            assert p.inner_text('#s15LocalTitle')==f'Stage {stage} · {name} · joint closed pool'
            end=joint_cell(joint,name,j)
            assert check_joint_time(100)==end,(name,stage,end)
            midpoints[name,j]=check_joint_time(50)
            if name=='Stomach':
                assert midpoints[name,j][1]==0
            assert check_joint_time(100)==end
    assert rows.evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.innerText))')==joint
    p.fill('#s15Duration','0.5')
    assert p.is_hidden('#s15JointClock') and not rows.count()
    p.click('#s15RunPoolMatrix')
    p.wait_for_function("()=>document.querySelector('#s15PoolMatrixStatus').textContent.startsWith('66 of 66 checked')",timeout=180000)
    half_matrix=rows.evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.innerText))')
    for (name,j),observed in midpoints.items():
        expected=joint_cell(half_matrix,name,j)
        assert observed==expected,(name,j,observed,expected)
    print('18 joint slider midpoints matched fresh half-duration matrix')
    p.fill('#s15Duration','1')
    p.click('#s15RunPoolMatrix')
    p.wait_for_function("()=>document.querySelector('#s15PoolMatrixStatus').textContent.startsWith('66 of 66 checked')",timeout=180000)
    rows.first.locator('button').first.click()
    assert p.is_visible('#s15JointClock')
    p.locator('#s15JointRates input').first.fill('3')
    assert p.is_hidden('#s15JointClock') and p.is_hidden('#s15LocalPanel')
    p.locator('#s15JointRates input').first.fill('-1')
    assert p.is_hidden('#s15LocalPanel')
    p.click('#s15RunPoolMatrix')
    assert 'between 0 and 100' in p.inner_text('#s15PoolMatrixStatus')
    p.uncheck('#s15JointPool')
    p.fill('#s15PoolSpeed','0')
    assert not p.locator('#s15PoolMatrixRows tr').count() and p.is_hidden('#s15LocalPanel')
    if os.getenv('ONLY_POOL_MATRIX'):
        assert not errors,errors
        browser.close()
        print('Matrix checks passed')
        raise SystemExit(0)
    for speed in [0,.1]:
        p.fill('#s15PoolSpeed',str(speed))
        assert not p.locator('#s15TransportRows tr').count()
        p.click('#s15RunTransport')
        result=p.locator('#s15TransportRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
        print('Mixing',speed,result,flush=True)
        assert len(result)==6
        for row in result:
            mixed,left,used,other,concentration=[float(x.rstrip('%'))/100 for x in row[1:]]
            assert abs(left+used+other-1)<2e-7 and left>=mixed-1e-7
            if speed==0:assert abs(concentration-math.exp(-2))<1e-7
            else:assert concentration>math.exp(-2)
        p.click('#s15RunPieces')
        p.wait_for_function("()=>document.querySelector('#s15PieceStatus').textContent.includes('specimens checked')",timeout=240000)
        pieces=p.locator('#s15PieceRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
        print('Pieces',speed,pieces,flush=True)
        assert len(pieces)==6
        for merged,split in zip(result,pieces):
            assert len(split)==7 and split[0]==merged[0] and int(split[1])>=1
            if float(split[-1])>1e-4:
                assert int(split[-2])==16384 and split[2:5]==['Unresolved']*3
            elif speed>0:
                assert 0<float(split[4].rstrip('%'))<100
                assert abs(float(split[2].rstrip('%'))-float(merged[1].rstrip('%')))<2
            elif speed==0:
                for a,b in zip(split[2:5],[merged[2],merged[3],merged[5]]):
                    assert abs(float(a.rstrip('%'))-float(b.rstrip('%')))<1e-5
        buttons=p.locator('#s15PieceRows button')
        assert buttons.count()==6
        for button in buttons.all():
            button.click()
            coverage=p.inner_text('#s15LocalCoverage')
            print('Local map',speed,button.inner_text(),coverage,flush=True)
            assert 'pieces shown' in coverage and not coverage.startswith('0 of')
            shown,total=map(int,coverage.split(' pieces shown')[0].split(' of '))
            final_steps=int(coverage.split('Final resolution · ')[1].split()[0])
            first_steps=int(coverage.split('stable aggregate (')[1].split()[0])
            assert first_steps<=final_steps and (shown==total or final_steps==16384)
            if speed==0:assert first_steps==final_steps==128 and shown==total
            assert p.inner_text('#s15LocalTitle').startswith('Stage '+button.inner_text())
            def pixels():
                return p.eval_on_selector('#s15LocalCanvas','c=>c.toDataURL()')
            original_map=pixels()
            p.locator('#s15LocalAngle').press('Home')
            assert original_map!=pixels()
            p.locator('#s15LocalAngle').evaluate("e=>{e.value=0;e.dispatchEvent(new Event('input'))}")
            assert original_map==pixels()
        p.select_option('#s15PieceSolver','sparse')
        assert p.is_hidden('#s15LocalPanel') and not p.locator('#s15PieceRows tr').count()
        p.click('#s15RunPieces')
        p.wait_for_function("()=>document.querySelector('#s15PieceStatus').textContent.includes('specimens checked')",timeout=240000)
        sparse=p.locator('#s15PieceRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
        print('Sparse',speed,sparse,flush=True)
        assert len(sparse)==6
        for old,new,button in zip(pieces,sparse,p.locator('#s15PieceRows button').all(),strict=True):
            assert old[:2]==new[:2] and len(new)==7
            assert float(new[-1])<=1e-4
            for x,y in zip(old[2:5],new[2:5]):
                assert abs(float(x.rstrip('%'))-float(y.rstrip('%')))<.0002
            button.click()
            message=p.inner_text('#s15LocalCoverage')
            print('Sparse map',new[0],message,flush=True)
            assert message.startswith(new[1]+' of '+new[1]+' pieces shown')
            assert 'Simultaneous exchange' in message
        p.select_option('#s15PieceSolver','split')
        p.fill('#s15PoolSpeed','0.3')
        assert p.is_hidden('#s15LocalPanel')
    p.click('#s15Pool > summary')
    if os.getenv('ONLY_POOL_GRAPH'):
        assert not errors,errors
        browser.close()
        print('Transport checks passed')
        raise SystemExit(0)
    p.click('#s15Across > summary')
    p.click('#s15RunAcross')
    p.wait_for_function("()=>document.querySelector('#s15AcrossStatus').textContent.startsWith('55 of 55 checked')",timeout=180000)
    matrix=p.locator('#s15AcrossRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    print('Tissue matrix',matrix,flush=True)
    assert len(matrix)==11 and all(len(row)==6 and all(math.isfinite(float(v)) and float(v)>0 for v in row[1:]) for row in matrix)
    for j,row in enumerate(matrix):
        k=j%5
        p.locator('#s15AcrossRows tr').nth(j).locator('button').nth(k).click()
        assert p.inner_text('#s15PairTitle').startswith(row[0]+' · ')
        metric=float(p.inner_text('#s15SurfaceMetrics').split(' · ')[1].split()[0])
        assert math.isclose(metric,float(row[k+1]),rel_tol=.0006)
        assert p.is_visible('#s15SurfacePair')
    p.click('#s15Across > summary')
    p.select_option('#s15Tissue','Liver')
    assert p.locator('#s15Series button').count()==6
    assert p.locator('#s15MatchRows tr').count()==5
    print('Liver matches',p.inner_text('#s15MatchRows'),flush=True)
    def pair_pixels():
        return p.eval_on_selector('#s15PairCanvas','c=>c.toDataURL()')
    for i in range(5):
        p.locator('#s15MatchRows button').nth(i).click()
        assert p.is_visible('#s15SurfacePair')
        gap=p.locator('#s15MatchRows tr').nth(i).locator('td').nth(1).inner_text()
        assert p.inner_text('#s15PairTitle').endswith(gap)
        before=pair_pixels()
        metric=p.inner_text('#s15SurfaceMetrics')
        assert p.is_hidden('#s15FitDetails') and not p.inner_text('#s15FitReport')
        p.click('#s15FitCheck')
        p.wait_for_function("()=>/Largest|unknown/.test(document.querySelector('#s15FitReport').textContent)",timeout=180000)
        print('Alignment sensitivity',i,p.inner_text('#s15FitReport'),flush=True)
        fits=p.locator('#s15FitRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
        assert len(fits)==int(p.inner_text('#s15PairTitle').split(' · ')[1].split()[0])
        assert len({r[0] for r in fits})==len(fits) and pair_pixels()==before
        base=float(metric.split(' · ')[1].split()[0])
        for name,mean,delta in fits:
            assert name!='Liver' and math.isclose(float(mean)-float(delta),base,rel_tol=.0006)
        assert abs(float(fits[0][2]))==max(abs(float(row[2])) for row in fits)
        if os.getenv('ONLY_SURFACE_FIT'):
            continue
        assert p.is_hidden('#s15FaceMode')
        p.check('#s15SurfaceHeat')
        sampled=pair_pixels()
        limit=p.inner_text('#s15SurfaceLimit')
        p.uncheck('#s15SurfaceHeat')
        p.click('#s15FaceSearch',timeout=5000)
        p.wait_for_function("()=>/Full grid face mean|unavailable/.test(document.querySelector('#s15FaceResult').textContent)",timeout=900000)
        assert 'Full grid face mean' in p.inner_text('#s15FaceResult')
        print('Full boundary',i,p.inner_text('#s15FaceResult'),flush=True)
        measures=p.eval_on_selector('#s15FaceResult','e=>JSON.parse(e.dataset.measures)')
        print('All centres',i,measures,flush=True)
        assert all(x>12000 for x in measures['counts'])
        assert all(math.isfinite(measures[k]) and measures[k]>0 for k in ('equal','area','mean','sampleArea'))
        corrected=pair_pixels()
        assert p.is_checked('#s15SurfaceHeat') and corrected!=sampled
        assert 'all grid faces' in p.inner_text('#s15HeatSource')
        p.select_option('#s15FaceMap','samples')
        assert pair_pixels()==sampled and 'sampled centre' in p.inner_text('#s15HeatSource')
        p.select_option('#s15FaceMap','faces')
        assert pair_pixels()==corrected and p.inner_text('#s15SurfaceLimit')==limit
        if i==2 and os.getenv('FACE_PREVIEW'):
            p.locator('#s15SurfacePair').screenshot(path=os.environ['FACE_PREVIEW'])

        print('Distance study',i,metric,flush=True)
        audit=p.locator('#s15SamplingRows tr').evaluate_all('rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent).slice(1).map(Number))')
        assert len(audit)==2
        for full,queries,both,change,search in audit:
            assert search>=0 and math.isclose(queries-full,change,abs_tol=2e-7)
            assert math.isclose(both-queries,search,abs_tol=2e-7)
        print("Sampling audit",i,audit,flush=True)
        if i==2 and os.getenv('SAMPLING_PREVIEW'):
            p.click('#s15SamplingAudit > summary')
            p.locator('#s15SamplingAudit').screenshot(path=os.environ['SAMPLING_PREVIEW'])
            p.click('#s15SamplingAudit > summary')

        assert '95th percentiles' in metric and 'NaN' not in metric
        p.check('#s15SurfaceHeat')
        heat=pair_pixels()
        assert heat!=before and p.is_visible('#s15SurfaceLegend')
        p.locator('#s15PairAngle').press('ArrowRight')
        assert pair_pixels()!=heat and p.inner_text('#s15SurfaceMetrics')==metric
        p.locator('#s15PairAngle').press('ArrowLeft')
        assert pair_pixels()==heat
        if i==2 and os.getenv('DISTANCE_PREVIEW'):
            p.locator('#s15SurfacePair').screenshot(path=os.environ['DISTANCE_PREVIEW'])
        p.uncheck('#s15SurfaceHeat')
        assert pair_pixels()==before and p.is_hidden('#s15SurfaceLegend')

        p.locator('#s15PairAngle').press('ArrowRight')
        assert pair_pixels()!=before
        p.locator('#s15PairAngle').press('ArrowLeft')
        assert pair_pixels()==before
        if i==2 and os.getenv('SURFACE_PAIR_PREVIEW'):
            p.locator('#s15SurfacePair').screenshot(path=os.environ['SURFACE_PAIR_PREVIEW'])
    p.select_option('#s15Tissue','Liver')
    assert p.is_hidden('#s15SurfacePair')
    if os.getenv('ONLY_SURFACE_FIT'):
        assert not errors,errors
        browser.close()
        print('Alignment checks passed')
        raise SystemExit(0)
    print('Surface comparisons passed',flush=True)

    if os.getenv('MATCH_PREVIEW'):
        p.locator('#s15MatchPanel').screenshot(path=os.environ['MATCH_PREVIEW'])
    p.click('#s15Variants > summary')
    if os.getenv('VARIANT_PREVIEW'):
        p.locator('#s15Variants').screenshot(path=os.environ['VARIANT_PREVIEW'])
    summary,variants=p.evaluate('''()=>{
      const select=document.querySelector('#s15Tissue'), counts={}, variants=[];
      for(const option of select.options){
        select.value=option.value;select.dispatchEvent(new Event('change'));
        for(const row of document.querySelector('#s15VariantRows').rows){
          if(row.cells.length===8)variants.push([option.value,...Array.from(row.cells,c=>c.textContent)]);
        }
        for(const row of document.querySelector('#s15MatchRows').rows){
          const key=row.cells.length===8?row.cells[4].textContent+' to '+row.cells[7].textContent:row.cells[1].textContent;
          counts[key]=(counts[key]||0)+1;
        }
      }
      return [counts,variants];
    }''')
    print('Match totals',summary,flush=True)
    from collections import Counter
    assert len(variants)==155
    print('Variants',[dict(Counter(row[i] for row in variants)) for i in range(2,9)],flush=True)
    losses=[r for r in variants if r[2]=='Consistent' and r[5]!='Consistent']
    assert len(losses)==12
    assert all(r[7]!='Unknown' and r[8]!='Unknown' for r in variants)
    print('Axis changes',Counter((r[5],r[8]) for r in variants),flush=True)
    print('Axis recoveries',Counter(r[8] for r in losses),flush=True)
    print('Losses',Counter((r[3]=='Consistent',r[4]=='Consistent',r[6]=='Consistent') for r in losses),flush=True)
    print('Contact exclusion',Counter((r[5],r[6]) for r in variants if r[5]!=r[6]),flush=True)
    p.locator('#s15Variants > summary').click()
    assert sum(summary.values())==400 and sum(v for k,v in summary.items() if k.startswith('Consistent to '))==33
    p.select_option('#s15Tissue','Liver')

    p.locator('#s15Series button',has_text='Stage 15').click()
    assert p.input_value('#s15Code')=='11' and p.input_value('#s15Stage')=='CS15-3512'

    p.select_option('#s15Stage','CS15-3512')
    p.select_option('#s15Code','11')
    p.check("#s15Surface")
    p.check("#s15Mesh")
    widths=set()
    chart=p.locator('#s15ExtentChart')
    atlas_cases=['CS13-836','CS15-3512','CS16-6517','CS17-6521','CS18-6524','CS23-9226']
    for stage in [13,15,16,17,18,23]:
        p.locator('#s15Timeline button',has_text=str(stage)).click()
        from sequence_scale_test import ROWS
        _,sections,_,planes=ROWS[p.input_value('#s15Stage')]
        note=p.inner_text('#s15Calibration')
        assert 'Physical scale unknown' in note and 'Distances use header units' in note
        assert f'{planes} reconstructed planes and {sections} published sections.' in note
        assert ('Counts match.' if sections==planes else f'Counts differ by {abs(planes-sections)}.') in note
        info=p.inner_text('#s15Info')
        print(stage,info,flush=True)
        assert '10 common centres' in info and 'shared width' in info
        pos=atlas_cases.index(p.input_value('#s15Stage'))
        if stage in (13,23):
            assert chart.is_hidden() and not chart.text_content()
        else:
            assert chart.is_visible()
            caption=chart.inner_text()
            assert 'Liver' in caption and 'Physical scale unknown' in caption
            assert [case for case in atlas_cases if case in caption]==atlas_cases[pos-1:pos+2]
            values=list(map(float,chart.locator('span:last-child').all_text_contents()))
            assert len(values)==12 and all(math.isfinite(v) and v>0 for v in values)
            widths_pct=chart.evaluate("e=>Array.from(e.querySelectorAll('span + div > div'),x=>parseFloat(x.style.width))")
            assert len(widths_pct)==12
            for offset,marker,rounding in [(0,'occupied cells), linear ',0.0051),(6,'Relative extent errors ',0.000051)]:
                six=values[offset:offset+6]
                for value,width in zip(six,widths_pct[offset:offset+6]):
                    assert abs(width-100*value/max(six))<0.011
                displayed=float(info.split(marker)[1].split(',')[0].split(' ')[0])
                assert abs(math.dist(six[::2],six[1::2])-displayed)<rounding+0.0002*max(six)
            print('Extent chart passed',stage,values,flush=True)
            if stage==18:
                p.uncheck('#s15Align')
                assert chart.is_hidden() and not chart.text_content()
                p.check('#s15Align')
                assert chart.is_visible() and chart.inner_text()==caption
        assert stage==16 or 'withheld centre gap' in info
        assert 'Liver' in p.locator('#s15Code option:checked').inner_text()
        assert p.input_value('#s15Tissue')=='Liver'
        active=p.locator('#s15Series tr.activeStage')
        assert active.locator('button').inner_text()==f'Stage {stage}'
        assert active.locator('td').nth(2).inner_text()==p.input_value('#s15Code')

        mesh=p.inner_text('#s15MeshInfo')
        print(stage,mesh,flush=True)
        assert 'all original grid faces' in mesh
        if 'streamed' in mesh:
            original_image=p.eval_on_selector('#s15Canvas','c=>c.toDataURL()')
            p.locator('#s15Plane').press('Home')
            assert p.eval_on_selector('#s15Canvas','c=>c.toDataURL()')!=original_image
            p.locator('#s15Plane').press('End')
            assert p.eval_on_selector('#s15Canvas','c=>c.toDataURL()')==original_image
            assert 'membership confirmed for 1600 samples' in mesh and 'cut: 0.00%' in mesh.replace('-0.00%', '0.00%')
        else:
            assert '0.00 / 0.00 / 0.00' in mesh and 'cut: 0.00%' in mesh.replace('-0.00%', '0.00%')
            assert '1600 samples' in mesh and 'nearest triangle' in mesh and 'NaN' not in mesh
        assert 'full label grid before cut:' in mesh and '%.' in mesh and 'UNKNOWN' not in mesh
        assert 'triangles before cut' in mesh and 'No visible' not in mesh
        measure=p.inner_text('#s15Measure')
        print(stage,measure,flush=True)
        assert "exposed grid faces" in measure
        assert stage==16 or ("nearest sample gap" in measure and "800 points" in measure)
        if stage==13:p.click('#s15Pair > summary')
        assert p.input_value('#s15Receiver')==''
        p.select_option('#s15Receiver',index=1)
        transfer=p.inner_text('#s15Transfer')
        print(stage,transfer,flush=True)
        assert 'shared faces' in transfer and 'relative balance error' in transfer
        p.locator('#s15Time').press('Home')
        assert '· 0.0000% of initial' in p.inner_text('#s15Transfer')
        p.locator('#s15Time').press('End')
        assert '· 0.0000% of initial' not in p.inner_text('#s15Transfer')
        if stage==13:p.click('#s15Regions > summary')
        p.locator('#s15RegionStatus').filter(has_text='connected regions').wait_for()
        regional=p.locator('#s15RegionRows tr').evaluate_all('rows=>rows.map(r=>[+r.dataset.code,+r.cells[1].textContent,...r.cells[2].textContent.split(" / ").map(Number),parseFloat(r.cells[3].textContent)])')
        assert abs(sum(row[4] for row in regional)-100)<0.001
        assert all(0<=r<=n and (r>0 or percent==0) for _,_,r,n,percent in regional)
        if stage in (13,18,23):
            assert next(row[1] for row in regional if row[0]==1)=={13:10331,18:35595,23:7879}[stage]
        p.click('#s15Flow')
        status=p.inner_text('#s15FlowStatus')
        print('Piece flow',stage,status,flush=True)
        assert '128 steps' in status and 'NaN' not in status
        def flow_image():
            return p.eval_on_selector('#s15Projection','c=>c.toDataURL()')
        assert p.is_visible('#s15Map')
        final_frame=flow_image()
        print('Map',stage,p.inner_text('#s15MapInfo'),flush=True)
        p.locator('#s15Moment').press('Home')
        assert flow_image()!=final_frame and 'concentration 1.0000' in p.inner_text('#s15MapInfo')
        p.select_option('#s15Field','difference')
        assert 'difference 0.0000' in p.inner_text('#s15MapInfo')
        p.locator('#s15Moment').press('End')
        p.select_option('#s15Field','amount')
        assert flow_image()==final_frame
        p.locator('#s15Turn').press('Home')
        assert flow_image()!=final_frame
        p.eval_on_selector('#s15Turn',"e=>{e.value=32;e.dispatchEvent(new Event('input'))}")
        assert flow_image()==final_frame
        p.check('#s15Slice')
        assert flow_image()!=final_frame and 'section 50%' in p.inner_text('#s15MapInfo')
        centre_frame=flow_image()
        p.locator('#s15Depth').press('Home')
        assert flow_image()!=centre_frame
        p.eval_on_selector('#s15Depth',"e=>{e.value=50;e.dispatchEvent(new Event('input'))}")
        p.select_option('#s15Field','difference')
        assert 0<float(p.inner_text('#s15High'))<=1
        if stage==23 and os.getenv('FLOW_PREVIEW'):
            p.locator('#s15Map').screenshot(path=os.environ['FLOW_PREVIEW']+'.section.png')
        p.uncheck('#s15Slice')
        p.select_option('#s15Field','amount')
        assert flow_image()==final_frame
        if stage==23 and os.getenv('FLOW_PREVIEW'):
            p.locator('#s15Map').screenshot(path=os.environ['FLOW_PREVIEW'])
        p.select_option('#s15Style','solid')
        solid=flow_image()
        print('Shaded',stage,p.inner_text('#s15MapInfo'),flush=True)
        assert solid!=final_frame and 'occupied pixels' in p.inner_text('#s15MapInfo')
        p.select_option('#s15Style','volume')
        assert flow_image()!=solid
        p.locator('#s15Moment').press('Home')
        assert 'concentration 1.0000' in p.inner_text('#s15MapInfo')
        if stage==23 and os.getenv('FLOW_PREVIEW'):
            p.locator('#s15Map').screenshot(path=os.environ['FLOW_PREVIEW']+'.volume.png')
        p.check('#s15Slice')
        p.select_option('#s15Style','solid')
        assert 'section 50%' in p.inner_text('#s15MapInfo')
        if stage==23 and os.getenv('FLOW_PREVIEW'):
            p.locator('#s15Map').screenshot(path=os.environ['FLOW_PREVIEW']+'.cut.png')
        p.uncheck('#s15Slice')
        p.locator('#s15Moment').press('End')
        assert flow_image()==solid
        p.select_option('#s15Style','peak')
        assert flow_image()==final_frame
        shares=p.locator('#s15RegionRows tr').evaluate_all('rows=>rows.map(r=>parseFloat(r.cells[4].textContent))')
        assert abs(sum(shares)-100)<0.001 and all(m==0 for m,row in zip(shares,regional) if row[2]==0)
        import math
        p.fill('#s15SourceLoss','0.5')
        p.fill('#s15OtherLoss','0.5')
        assert p.is_hidden('#s15Map') and not p.inner_text('#s15Budget')
        p.click('#s15Flow')
        budget=p.inner_text('#s15Budget')
        print('Uptake',stage,budget,flush=True)
        assert '39.3469% consumed' in budget
        parts=p.locator('#s15RegionRows tr').evaluate_all('rows=>rows.map(r=>[parseFloat(r.cells[4].textContent),parseFloat(r.cells[5].textContent)])')
        assert abs(sum(m for m,u in parts)-100*math.exp(-.5))<.001
        assert abs(sum(u for m,u in parts)-100*(1-math.exp(-.5)))<.001
        assert all(m==u==0 for (m,u),row in zip(parts,regional) if row[2]==0)
        p.fill('#s15Refill','1')
        p.fill('#s15Reserve','0.01')
        assert not p.inner_text('#s15Budget') and p.is_hidden('#s15Map')
        p.click('#s15Flow')
        supplied=p.inner_text('#s15Budget')
        print('Reserve',stage,supplied,flush=True)
        assert '1.00000% supplied' in supplied
        total=p.locator('#s15RegionRows tr').evaluate_all('rows=>rows.reduce((sum,r)=>sum+parseFloat(r.cells[4].textContent)+parseFloat(r.cells[5].textContent),0)')
        assert abs(total-101)<.001
        p.click('#s15RunScenarios')
        p.locator('#s15ScenarioStatus').filter(has_text='Weighted mean').wait_for(timeout=120000)
        print('Ensemble',stage,p.inner_text('#s15ScenarioStatus'),flush=True)
        cases=p.locator('#s15ScenarioRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>parseFloat(c.textContent)))')
        assert len(cases)==9 and sum(r[2] for r in cases)==100
        assert all(abs(r[3]+100-r[4]-r[5])<.001 for r in cases)
        assert p.input_value('#s15Field')=='spread' and 'standard deviation' in p.inner_text('#s15MapInfo')
        assert float(p.inner_text('#s15High'))>0
        p.locator('#s15Moment').press('Home')
        assert 'standard deviation 0.0000' in p.inner_text('#s15MapInfo')
        p.select_option('#s15Field','mean')
        assert 'scenario mean 1.0000' in p.inner_text('#s15MapInfo')
        p.locator('#s15Moment').press('End')
        before_update=flow_image()
        p.click('#s15Observations > summary') if stage==13 else None
        assert p.locator('#s15Budget').count()==p.locator('#s15PlanBudget').count()==1
        def plan():
            return p.inner_text('#s15Plan')
        original=plan()
        print('Planning',stage,original.replace('\n',' | '),flush=True)
        assert original.startswith('Largest affordable reduction · Quarter-time + Half-time')
        balance=p.inner_text('#s15Budget')
        forecast=p.inner_text('#s15Forecast')
        p.fill('#s15PlanBudget','0')
        assert plan().startswith('No affordable gain.')
        p.fill('#s15PlanBudget','1')
        assert plan().splitlines()[0].endswith('· Quarter-time')
        p.fill('#s15AccessQ','0')
        assert plan().startswith('No affordable gain.')
        p.fill('#s15AccessQ','80')
        p.fill('#s15PlanBudget','3')
        assert plan()==original and balance==p.inner_text('#s15Budget')
        area='#s15SensorArea'
        label=p.locator('#s15RegionRows tr').first.get_attribute('data-code')
        p.select_option('#s15Early','1')
        p.select_option(area,label)
        assert p.input_value('#s15Early')=='' and p.inner_text('#s15Forecast')==forecast
        regional_plan=plan()
        if os.getenv("UPTAKE_STUDY"):
            study=p.evaluate("""label=>{
              const g=window.studyGraph;
              const gain=rows=>tracerPlan(rows,[null,null],0,[1,2],[.8,.9],3).plans[2].reduction;
              return [[.5,.5],[.9,.1],[.1,.9]].map(rates=>{
                const runs=[64,128,256].map(n=>{
                  const ensemble=pieceEnsemble(g,1,1,rates,[1,.01],n);
                  const local=labelReadings(ensemble.rows,g,+label);
                  const control=shareControl(ensemble.rows,local);
                  return [gain(local)-gain(control.rows),ensemble.residual];
                });
                return [rates,...runs];
              });
            }""",label)
            for rates,*runs in study:
                assert all(math.isfinite(d) and residual<1e-9 for d,residual in runs)
                print("Study",stage,label,rates,*("%.8g"%d for d,_ in runs),flush=True)

        control=p.locator('#s15Control')
        print('Contrast',stage,control.inner_text(),flush=True)
        assert 'fixed share' in control.inner_text()
        p.fill('#s15PlanBudget','1')
        assert 'Quarter-time.' in control.inner_text()
        p.fill('#s15PlanBudget','0')
        assert not control.inner_text()
        p.fill('#s15PlanBudget','3')
        assert plan()==regional_plan
        print('Area',stage,label,regional_plan.replace('\n',' | '),flush=True)
        assert regional_plan.splitlines()[1]==original.splitlines()[1]
        p.select_option('#s15Later','1')
        assert plan().startswith('No future readings remain.')
        assert not control.inner_text()
        p.select_option(area,'')
        assert not control.inner_text()
        assert plan()==original and p.input_value('#s15Later')==''

        assert forecast==p.inner_text('#s15Forecast') and flow_image()==before_update
        p.select_option('#s15Early','1')
        assert 'Quarter-time' not in plan() and 'Half-time' in plan()
        p.select_option('#s15Later','1')
        print('Forecast',stage,p.inner_text('#s15Forecast'),p.inner_text('#s15Score'),flush=True)
        assert 'Updated scenario weights' in p.inner_text('#s15MapInfo')
        weights=p.locator('#s15ScenarioRows tr').evaluate_all('rs=>rs.map(r=>parseFloat(r.cells[2].textContent))')
        assert abs(sum(weights)-100)<.001 and weights[0]>cases[0][2]
        assert flow_image()!=before_update
        standard=flow_image()
        # Different concentrations may round to the same 8-bit colour.
        def peak_value():
            return float(p.inner_text('#s15MapInfo').split('scenario mean ')[1])
        standard_peak=peak_value()
        assert p.inner_text('#s15Decision').startswith('HIGH')
        p.select_option('#s15Noise','0.5')
        print('Mixed',stage,p.inner_text('#s15Score'),p.inner_text('#s15Coverage'),flush=True)
        mixed_peak=peak_value()
        print('Map check',stage,standard_peak,mixed_peak,flow_image()!=standard,p.inner_text('#s15Decision'),flush=True)
        assert mixed_peak!=standard_peak and p.inner_text('#s15Decision').startswith('HIGH')
        p.select_option('#s15Noise','1')
        noisy_peak=peak_value()
        assert standard_peak>mixed_peak>noisy_peak,(standard_peak,mixed_peak,noisy_peak)
        p.select_option('#s15Noise','0')
        assert peak_value()==standard_peak
        assert flow_image()==standard
        p.select_option('#s15Early','')
        assert plan().startswith('No future readings remain.')
        p.select_option('#s15Later','')
        assert flow_image()==before_update
        assert p.inner_text('#s15Decision').startswith('ABSTAIN')
        assert p.locator('#s15ScenarioRows tr').evaluate_all('rs=>rs.map(r=>parseFloat(r.cells[2].textContent))')==[r[2] for r in cases]
        p.click('#s15Rates > summary')
        receiver=p.input_value('#s15Receiver')
        override=p.locator(f'#s15RateFields input[data-code="{receiver}"]')
        assert override.input_value()==''
        override.fill('1.01')
        assert p.is_hidden('#s15Map') and p.is_hidden('#s15Observations')
        p.click('#s15Flow')
        assert 'Invalid rate for label' in p.inner_text('#s15FlowStatus')
        override.fill('0')
        p.click('#s15Flow')
        consumed=p.locator(f'#s15RegionRows tr[data-code="{receiver}"] td').nth(5)
        assert float(consumed.inner_text().rstrip('%'))==0
        p.click('#s15RunScenarios')
        p.locator('#s15ScenarioStatus').filter(has_text='Weighted mean').wait_for(timeout=120000)
        assert p.locator('#s15ScenarioRows tr').count()==9
        print('Override',stage,receiver,p.inner_text('#s15Forecast'),flush=True)
        if stage==13 and os.getenv('LABEL_RATE_PREVIEW'):
            p.locator('#s15Rates').screenshot(path=os.environ['LABEL_RATE_PREVIEW'])
        override.fill('')
        p.click('#s15Rates > summary')
        p.select_option('#s15Independent',receiver)
        p.click('#s15Flow')
        p.click('#s15RunScenarios')
        p.locator('#s15ScenarioStatus').filter(has_text='Weighted mean').wait_for(timeout=180000)
        def separate_rows():
            return p.locator('#s15ScenarioRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>parseFloat(c.textContent)))')
        prior_rows=separate_rows()
        assert len(prior_rows)==27 and sum(r[2] for r in prior_rows)==100
        assert [r[6] for r in prior_rows[:3]]==[75,100,125]
        assert all(abs(r[3]+100-r[4]-r[5])<.001 for r in prior_rows)
        print('Independent',stage,receiver,p.inner_text('#s15Forecast'),flush=True)
        if stage==13 and os.getenv('INDEPENDENT_PREVIEW'):
            p.locator('#s15Independent').locator('..').screenshot(path=os.environ['INDEPENDENT_PREVIEW'])
        p.select_option('#s15Early','1')
        updated=separate_rows()
        assert updated!=prior_rows and abs(sum(r[2] for r in updated)-100)<.001
        assert 'Updated scenario weights' in p.inner_text('#s15MapInfo')
        p.select_option('#s15Independent','all')
        p.click('#s15Flow')
        p.click('#s15RunScenarios')
        p.locator('#s15ScenarioStatus').filter(has_text='32 balanced samples').wait_for(timeout=180000)
        assert len(separate_rows())==32 and sum(r[2] for r in separate_rows())==100
        assert p.locator('#s15ScenarioRows details').count()==32
        print('Sampled',stage,p.inner_text('#s15Forecast'),flush=True)
        if stage==13 and os.getenv('SAMPLE_PREVIEW'):
            p.locator('#s15SeedField').screenshot(path=os.environ['SAMPLE_PREVIEW'])
        p.select_option('#s15Later','1')
        assert abs(sum(r[2] for r in separate_rows())-100)<.001
        assert 'Updated scenario weights' in p.inner_text('#s15MapInfo')
        p.select_option('#s15Seed','42')
        assert p.is_hidden('#s15Map') and not separate_rows()
        p.select_option('#s15Seed','17')
        if stage==13:
            p.select_option('#s15Independent','paired')
            p.click('#s15Flow')
            p.click('#s15RunScenarios')
            p.locator('#s15ScenarioStatus').filter(has_text='Exact pair frequencies').wait_for(timeout=180000)
            assert len(separate_rows())==32
            print('Pair frequencies',p.inner_text('#s15ScenarioStatus'),flush=True)
            if os.getenv('PAIR_PREVIEW'):
                p.locator('#s15ScenarioStatus').screenshot(path=os.environ['PAIR_PREVIEW'])
            p.select_option('#s15Early','1')
            assert abs(sum(r[2] for r in separate_rows())-100)<.001
            assert 'Updated scenario weights' in p.inner_text('#s15MapInfo')
            p.select_option('#s15Independent','adaptive')
            p.click('#s15Flow')
            p.click('#s15RunScenarios')
            p.locator('#s15ScenarioStatus').filter(has_text='forecast gap').wait_for(timeout=240000)
            print('Adaptive',p.inner_text('#s15ScenarioStatus'),flush=True)
            import re
            text=p.inner_text('#s15ScenarioStatus')
            assert 'Largest local mean gaps' in text
            p.click('#s15WorstGap')
            assert p.input_value('#s15Field')=='pool'
            assert p.input_value('#s15Moment')==re.search(r'frame (\d+) of 16',text)[1]
            expected=float(text.split('Largest local mean gaps · ')[1].split(' in relative')[0].split(' → ')[-1])
            measured=float(p.inner_text('#s15MapInfo').split('maximum ')[1].split()[0])
            assert math.isclose(measured,expected,rel_tol=.001)
            assert p.is_checked('#s15Locate')
            print('Locator',p.inner_text('#s15Location'),flush=True)
            assert 'Ring marks' in p.inner_text('#s15Location')
            marked=flow_image()
            def size_rows():
                return p.locator('#s15SizeRows tr').evaluate_all('rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))')
            original_sizes=size_rows()
            assert len(original_sizes)==2 and 'Skin' in original_sizes[0][-1]
            assert math.isclose(float(original_sizes[0][5]),measured,rel_tol=.001)
            for minimum in ['2','10','100','1000','10000']:
                p.select_option('#s15SizeMinimum',minimum)
                sizes=size_rows()
                print('Piece size',minimum,sizes,flush=True)
                assert sum(int(r[1]) for r in sizes)==sum(int(r[1]) for r in original_sizes)
                for column in [2,3]:
                    assert abs(sum(float(r[column].rstrip('%')) for r in sizes)-100)<.002
                assert flow_image()==marked
            p.select_option('#s15SizeMinimum','2')
            assert size_rows()==original_sizes
            if os.getenv('SIZE_PREVIEW'):
                p.locator('#s15SizeAudit').screenshot(path=os.environ['SIZE_PREVIEW'])

            if os.getenv('LOCATOR_PREVIEW'):
                p.locator('#s15Map').screenshot(path=os.environ['LOCATOR_PREVIEW'])
            p.uncheck('#s15Locate')
            assert flow_image()!=marked
            p.check('#s15Locate')
            assert flow_image()==marked
            p.select_option('#s15Style','volume')
            assert 'Switch to peak' in p.inner_text('#s15Location')
            p.select_option('#s15Style','peak')
            p.uncheck('#s15Locate')
            assert abs(sum(r[2] for r in separate_rows())-100)<.001
            p.select_option('#s15Early','')
            p.select_option('#s15Later','')
            if os.getenv('WORST_PREVIEW'):
                p.locator('#s15ScenarioStatus').screenshot(path=os.environ['WORST_PREVIEW'])
            p.select_option('#s15Noise','0')
            p.locator('#s15Moment').press('End')

            assert len(separate_rows()) in (64,128)
            assert sum(r[2] for r in separate_rows())==100
            p.select_option('#s15SensorArea',receiver)
            p.select_option('#s15Later','1')
            assert 'Current forecast gap' in p.inner_text('#s15Forecast')
            assert abs(sum(r[2] for r in separate_rows())-100)<.001
            p.select_option('#s15Field','pool')
            p.locator('#s15Moment').press('End')
            assert 'Largest contribution' in p.inner_text('#s15MapInfo')
            print('Pool map',p.inner_text('#s15MapInfo'),flush=True)
            final_pool=flow_image()
            if os.getenv('POOL_PREVIEW'):
                p.locator('#s15Map').screenshot(path=os.environ['POOL_PREVIEW'])
            p.locator('#s15Moment').press('Home')
            assert 'No gap above' in p.inner_text('#s15MapInfo')
            assert all(row[3]=='—' for row in size_rows())
            p.locator('#s15Moment').press('End')
            assert flow_image()==final_pool
            p.select_option('#s15Later','')
            assert flow_image()!=final_pool
            p.select_option('#s15Later','1')
            assert flow_image()==final_pool
            if os.getenv('ADAPTIVE_PREVIEW'):
                p.locator('#s15ScenarioStatus').screenshot(path=os.environ['ADAPTIVE_PREVIEW'])

        p.select_option('#s15Independent','')
        assert p.is_hidden('#s15Map') and not separate_rows()
        p.fill('#s15Reserve','1.01')
        assert not p.locator('#s15ScenarioRows tr').count() and p.is_hidden('#s15Scenarios')
        p.click('#s15Flow')
        assert 'Enter refill rate' in p.inner_text('#s15FlowStatus') and not p.inner_text('#s15Budget')
        p.fill('#s15Refill','0')
        p.fill('#s15Reserve','0')
        p.fill('#s15OtherLoss','')
        p.click('#s15Flow')
        assert 'Enter both rates' in p.inner_text('#s15FlowStatus') and p.is_hidden('#s15Map')
        p.fill('#s15SourceLoss','0')
        p.fill('#s15OtherLoss','0')
        p.locator('#s15Time').press('Home')
        assert not p.inner_text('#s15FlowStatus') and p.is_hidden('#s15Map')
        p.click('#s15Flow')
        assert float(p.locator('#s15RegionRows tr').filter(has_text='Liver').first.locator('td').nth(4).inner_text().rstrip('%'))==100
        p.locator('#s15Time').press('End')
        print('Regions',stage,p.inner_text('#s15RegionStatus'),sum(row[1] for row in regional),flush=True)
        p.check('#s15Network')
        assert p.is_disabled('#s15Receiver')
        import json,numpy as np
        from scipy.linalg import expm
        audit=json.loads(p.get_attribute('#s15Transfer','data-network'))
        graph=audit['graph']
        volumes=np.array(graph['volumes'])
        assert len(volumes)==p.locator('#s15Rows tr').count()==int(p.inner_text('#s15Status').split(' occupied')[0].split()[-1])
        operator=np.zeros((len(volumes),len(volumes)))
        for i,j,area in graph['edges']:
            assert i<j and operator[i,j]==0
            operator[i,j]=operator[j,i]=area
        operator-=np.diag(operator.sum(1))
        source=graph['source']
        expected=expm(operator/volumes[:,None]*audit['time']*audit['coupling'])[:,source]
        np.testing.assert_allclose(audit['state']['concentration'],expected,rtol=0,atol=1e-10)
        np.testing.assert_allclose(audit['state']['mass'],expected*volumes/volumes[source],rtol=0,atol=1e-10)
        print('Network verified',stage,p.inner_text('#s15Transfer'),flush=True)
        p.locator('#s15Coupling').press('Home')
        zero=json.loads(p.get_attribute('#s15Transfer','data-network'))
        assert zero['state']['mass'][source]==1 and sum(zero['state']['mass'])==1
        p.locator('#s15Coupling').press('End')
        p.uncheck('#s15Network')
        assert not p.locator('#s15Rows tr').count() and not p.get_attribute('#s15Transfer','data-network')
        widths.add(info.split('shared width ')[1])
    assert len(widths)==1
    p.click('#s15Pair > summary')
    if os.getenv('S15_PREVIEW'):p.locator('#s15').screenshot(path=os.environ['S15_PREVIEW']+'.six.png')
    def picture():
        return p.eval_on_selector('#s15Canvas','c=>c.toDataURL()')
    full=picture()
    p.locator('#s15Opacity').press('Home')
    assert picture()!=full
    p.locator('#s15Opacity').press('End')
    assert picture()==full
    p.locator('#s15Plane').press('Home')
    assert picture()!=full
    p.locator('#s15Plane').press('End')
    assert picture()==full
    p.uncheck('#s15Mesh')
    assert picture()!=full
    p.uncheck('#s15Align')
    p.select_option('#s15Code','4')
    p.check('#s15Mesh')
    iris=p.inner_text('#s15MeshInfo')
    print('Stage 23 iris',iris,flush=True)
    assert 'all original grid faces' in iris and 'No visible' not in iris
    assert '0.00 / 0.00 / 0.00' in iris and 'cut: 0.00%' in iris.replace('-0.00%', '0.00%')
    p.click('#s15Clear')
    assert not p.text_content('#s15Counts')
    assert not p.is_visible('#s15View')
    load(raw[:-1]+b'X')
    p.wait_for_function("()=>document.querySelector('#s15Status').textContent.includes('Unavailable')")
    assert not errors and not p.is_visible('#s15View')
    browser.close()
    print('Rotation, cut, candidate counts, release and damaged file rejection passed')
