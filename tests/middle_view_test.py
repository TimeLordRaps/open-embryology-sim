import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes, check_pin, pin  # values not redistributed: data/derived/ (build_local_data.py)
import math, re
# Results computed from the stage 18 atlas files are not written here (licence not cleared): exact ones
# are compared with SHA-256 pins (check_pin), the face-connected regions of label 45 are read from
# data/derived/mesentery_components.js (src/mesentery_components.py), and the rest is computed from
# built data.
REGIONS=derived_json('mesentery_components.js')['CS18-6524']
def pinned_in(found,digest,what):
    """AssertionError unless one of the values found has this SHA-256 pin."""
    found=list(found)
    assert any(pin(x)==digest for x in found),(what,found)
import os
from atlas_6524 import read
from atlas_boundary import ROOT, load, json, np
from playwright.sync_api import sync_playwright
from hashlib import sha256
import tempfile
import amira_header
catalog=load('guided_middle.js')
digest,g=next(iter(catalog['catalog'].items()))
assert catalog['input']==sha256(derived_bytes('section_bias.js')).hexdigest()
from atlas_spacing import scenarios
published=load('atlas_convention.js')['cases']['CS18-6524']
raw=read('am')
pitches=scenarios(raw,g['dims'],'CS18-6524')
assert sha256(raw).hexdigest()==digest
print(len(raw),flush=True)
from middle_faces import counts as face_counts
from atlas_6524 import Image,ImageSequence,io
paired=read('tif')
with Image.open(io.BytesIO(paired)) as image:
    faces=face_counts(np.asarray(page) for page in ImageSequence.Iterator(image))
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=390,height=850))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/anatomy.html').as_uri())
    p.click('#reconstruct')
    p.click('#middleStudy summary')
    def send(data):
        p.set_input_files('#middleFile',dict(name='stage.am',mimeType='application/octet-stream',buffer=data))
    send(raw)
    p.wait_for_function("()=>/Matched|Unavailable/.test(document.getElementById('middleStatus').textContent)",timeout=90000)
    print(p.inner_text('#middleStatus'),errors,flush=True)
    assert p.is_visible('#middleReady')
    from scipy.sparse import coo_matrix,diags
    from scipy.sparse.linalg import expm_multiply
    assert not p.is_checked('#middlePool')
    p.click('#middleExchange summary')
    pinned_in(map(int,re.findall(r'(\d+) compartments',p.inner_text('#middleTransfer'))),'a2730bca63eff58682d6bfca28d39fa7862c99e0340413cba489ce86d989a4d1','compartments')
    for selected in (45,74,84):
        p.select_option('#middleLabel',str(selected))
        with p.expect_download() as ev:p.click('#middleSave')
        trace=json.loads(ev.value.path().read_text())['tracer']
        assert not trace['pooled']
        graph=trace['edges']
        available=[i for i,e in enumerate(graph) if selected in (trace['labels'][e['i']],trace['labels'][e['j']])]
        available.sort(key=lambda i:-sum(graph[i]['faces']))
        menu=p.locator('#middleInterface')
        assert menu.is_disabled()==(not available)
        if available:
            assert menu.locator('option').evaluate_all('els=>els.map(e=>Number(e.value))')==available
            assert int(menu.input_value())==available[0]
        if selected==45:
            # Independently read both centres of every exported contact.
            from collections import defaultdict
            probes=defaultdict(list)
            w,h,d=g['dims']
            for i,e in enumerate(graph):
                for side,offset in enumerate([0,[1,w,w*h][e['axis']]]):
                    z0,r=divmod(e['position']-offset,w*h)
                    y0,x0=divmod(r,w)
                    probes[z0].append((i,side,x0,y0))
            sampled=np.zeros((len(graph),2),int)
            with Image.open(io.BytesIO(paired)) as image:
                for plane in sorted(probes):
                    image.seek(plane)
                    for i,side,x0,y0 in probes[plane]:
                        sampled[i,side]=image.getpixel((x0,y0))
            for e,pair in zip(graph,sampled,strict=True):
                assert sorted(pair)==sorted([trace['labels'][e['i']],trace['labels'][e['j']]])
            print('Checked contact pairs',len(graph),flush=True)

        local=trace['local']
        if selected==84:
            assert local['status']=='NO_CANDIDATE_CONTACT'
            assert not p.locator('#middleTransfer canvas').count()
        else:
            assert local['status']=='SYNTHETIC',local['status']
            crop=local['crop']
            x,y,z=crop['origin']
            assert crop['shape']==[7,7,7]
            with Image.open(io.BytesIO(paired)) as image:
                stack=[]
                for k in range(z,z+7):
                    image.seek(k)
                    stack.append(np.array(image.crop((x,y,x+7,y+7))))
            vox=np.stack(stack).ravel()
            vox[~np.isin(vox,trace['labels'])]=0
            assert vox.tolist()==crop['values']
            pairs=[]
            for axis,stride in enumerate([1,7,49]):
                for i in np.flatnonzero(vox):
                    if i//stride%7 and vox[i-stride]:
                        pairs.append((i,i-stride,axis))
            for key,pitch in pitches.items():
                u,v,k=map(np.array,zip(*pairs))
                adj=coo_matrix((1/np.array(pitch)[k],(u,v)),shape=(343,343)).tocsr()
                adj=adj+adj.T
                op=adj-diags(np.asarray(adj.sum(axis=0)).ravel())
                exact=expm_multiply(5*op,(vox==selected).astype(float))
                entry=local['cases'][key]
                actual=np.array([0 if n is None else n for n in entry['field']])
                error=max(abs(actual-exact))
                print('local',selected,key,entry['maximumDifference'],error,entry['refinement'],flush=True)
                assert error<1e-5 and max(map(abs,entry['relativeResiduals']))<1e-10
                assert entry['maximumDifference']>0
            adaptive=local['adaptive']
            assert adaptive['target']==0.001
            for key,run in adaptive['cases'].items():
                history=run['history']
                assert all(r['maxWidth']>0.001 for r in history[:-1])
                assert [r['shape'][0] for r in history]==[7,11,15,19][:len(history)]
                assert all(r['tail']<=1e-12 for r in history)
                assert (run['status']=='WITHIN_TARGET')==(history[-1]['maxWidth']<=0.001)
                for a,b in zip(history,history[1:]):
                    for u,v in zip(a['intervals'],b['intervals']):
                        assert u['low']<=v['low']+2e-12 and v['high']<=u['high']+2e-12
                print('adaptive',selected,key,[r['maxWidth'] for r in history],flush=True)
            assert 'Separate adaptive calculation' in p.inner_text('#middleTransfer')
            windows=local['windows']
            outer=windows['outer']
            big=outer['crop']
            assert big['shape']==[11]*3 and big['centre']==crop['centre']
            X,Y,Z=big['origin']
            with Image.open(io.BytesIO(paired)) as image:
                stack=[]
                for plane in range(Z,Z+11):
                    image.seek(plane)
                    stack.append(np.array(image.crop((X,Y,X+11,Y+11))))
            data=np.stack(stack)
            data[~np.isin(data,trace['labels'])]=0
            assert data.ravel().tolist()==big['values']
            mapping=np.arange(data.size).reshape(data.shape)[z-Z:z-Z+7,y-Y:y-Y+7,x-X:x-X+7].ravel()
            assert mapping.tolist()==windows['indices']
            xyz=np.array(crop['centre'])-crop['origin']
            first=xyz@[1,7,49]
            sites=[first,first-[1,7,49][crop['axis']]]
            for key,pitch in pitches.items():
                grid=np.arange(data.size).reshape(data.shape)
                adj=coo_matrix((data.size,data.size)).tocsr()
                for axis,spacing in enumerate(pitch[::-1]):
                    left,right=np.moveaxis(grid,axis,0)[:-1],np.moveaxis(grid,axis,0)[1:]
                    keep=(data.ravel()[left]>0)&(data.ravel()[right]>0)
                    adj+=coo_matrix((np.full(keep.sum(),1/spacing),(left[keep],right[keep])),shape=adj.shape)
                adj=adj+adj.T
                exact=expm_multiply(5*(adj-diags(np.asarray(adj.sum(axis=0)).ravel())),(data.ravel()==selected).astype(float))
                for r in adaptive['cases'][key]['history']:
                    if r['shape'][0]<=11:
                        for interval,value in zip(r['intervals'],exact[mapping[sites]]):
                            assert interval['low']<=value<=interval['high']
                actual=np.array([v or 0 for v in outer['cases'][key]['field']])
                assert max(abs(actual-exact))<1e-5
                delta=abs(actual[mapping]-np.array([v or 0 for v in local['cases'][key]['field']]))
                comparison=windows['cases'][key]
                assert comparison['maximum']==max(delta) and comparison['contactMaximum']==max(delta[sites])
                print('window',selected,key,comparison,flush=True)
            p.click('#middleTransfer button')
            assert 'Peak change at the two contacting cells' in p.inner_text('#middleTransfer')
            assert p.locator('#middleTransfer canvas').is_visible()
            p.locator('#middleTransfer select').select_option('table')
            p.locator('#middleTransfer input').fill('0')
            assert f'Depth index {z} ' in p.inner_text('#middleTransfer')

        labels=np.array(trace['labels'])
        counts=np.array(trace['counts'])
        check_pin([len(labels),len(trace['edges'])],'a0dc4594f1054dab053eb992e35efd3e6f85b3cc88eb691e3428ea927d6fe4ce','compartments and edges')
        assert sum(labels==45)==REGIONS['components'] and max(counts[labels==45])==REGIONS['largest']
        ids=np.unique(labels)
        for i in ids:
            name=g['entries'][str(i)]['name']
            assert counts[labels==i].sum()==published[name]['code']
        aggregate=np.zeros_like(faces)
        for e in trace['edges']:
            i,j=labels[e['i']],labels[e['j']]
            assert i!=j
            aggregate[:,i,j]+=e['faces']
            aggregate[:,j,i]+=e['faces']
        np.testing.assert_array_equal(aggregate[:,ids][:,:,ids],faces[:,ids][:,:,ids])
        for key,pitch in pitches.items():
            record=trace['cases'][key]
            assert record['trial']['refinement']=='WITHIN_TOLERANCE'
            nodes=record['trial']['fine']['nodes']
            assert len({tuple(n['seedXYZ']) for n in nodes})==len(labels)
            u,v,weights=zip(*[(e['i'],e['j'],np.dot(e['faces'],1/np.array(pitch))) for e in trace['edges']])
            adj=coo_matrix((weights,(u,v)),shape=(len(labels),)*2).tocsr()
            adj=adj+adj.T
            operator=(adj-diags(np.asarray(adj.sum(axis=0)).ravel()))@diags(1/counts)
            start=counts*(labels==selected)
            exact=expm_multiply(operator*5,start/start.sum())
            actual=np.array([n['remaining'] for n in nodes])/record['trial']['fine']['initial']
            assert min(actual)>=0 and abs(actual.sum()-1)<1e-12
            np.testing.assert_allclose(actual,exact,atol=1e-7,rtol=0)
            assert abs(record['fractionOutside']-exact[labels!=selected].sum())<1e-7
            print('Separated',selected,key,record['fractionOutside'],max(abs(actual-exact)),flush=True)
    p.select_option('#middleLabel','74')
    options=menu.locator('option').evaluate_all('els=>els.map(e=>Number(e.value))')
    assert len(options)>1
    face=p.locator('#middleFace')
    total=sum(graph[options[0]]['faces'])
    assert int(face.get_attribute('max'))==total and total>2
    print('Selectable faces',sum(sum(e['faces']) for e in graph),'largest for 74',total,flush=True)
    addresses=set()
    for ordinal in (1,total//2,total):
        face.fill(str(ordinal))
        assert f'Face {ordinal} of {total}' in p.inner_text('#middleFaceReadout')
        with p.expect_download() as ev:p.click('#middleSave')
        trial=json.loads(ev.value.path().read_text())['tracer']['local']
        assert trial['status']=='SYNTHETIC' and 'cases' in trial['adaptive']
        c=trial['crop']
        assert c['contact']['edgeIndex']==options[0] and c['contact']['face']==ordinal
        assert c['contact']==trial['windows']['outer']['crop']['contact']
        x0,y0,z0=c['centre']
        assert c['contact']['position']==x0+w*(y0+h*z0)
        addresses.add((x0,y0,z0,c['axis']))
        with Image.open(io.BytesIO(paired)) as image:
            pair=[]
            for sign in (0,1):
                point=c['centre'].copy()
                point[c['axis']]-=sign
                image.seek(point[2])
                pair.append(image.getpixel(tuple(point[:2])))
        assert sorted(pair)==c['pair']
        assert [i['label'] for i in trial['adaptive']['cases']['table']['history'][-1]['intervals']]==pair
    assert len(addresses)==3
    panel=json.loads((ROOT/'src/middle_exception_panel.json').read_text())
    assert panel['index']==options[0] and panel['selected']==74
    check_pin(len(panel['exceptions']),'e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683','exceptions')
    exact=p.locator('#middleFaceNumber')
    for bad in ('0',str(total+1),'1.5',''):
        exact.fill(bad)
        exact.blur()
        assert exact.input_value()==face.input_value()==str(total)
    for row in panel['exceptions']:
        exact.fill(str(row['face']))
        exact.blur()
        assert face.input_value()==str(row['face'])
        with p.expect_download() as ev:p.click('#middleSave')
        replay=json.loads(ev.value.path().read_text())['tracer']['local']
        crop=replay['crop']
        assert crop['contact']['face']==row['face']
        assert crop['centre']==row['centre'] and crop['axis']==row['axis']
        for key,expected in row['cases'].items():
            intervals=replay['adaptive']['cases'][key]['history'][-1]['intervals']
            v=next(i for i in intervals if i['label']!=74)
            assert v['low']==expected['low'] and v['high']==expected['high']<panel['bounds'][key]['low']
    print('Replayed six exploratory exceptions',flush=True)
    p.click('#middleSurvey')
    samples=p.locator('#middleSurveyResult button')
    samples.first.wait_for(timeout=60000)
    assert 18<samples.count()<=128
    samples.nth(2).click()
    with p.expect_download() as ev:p.click('#middleSave')
    compared=json.loads(ev.value.path().read_text())['tracer']
    survey=compared['survey']
    assert survey['totalFaces']==total and len(set(s['face'] for s in survey['sites']))==samples.count()
    assert compared['local']['crop']['contact']['face']==survey['sites'][2]['face']
    assert compared['local']['adaptive']==survey['runs'][2]
    for key,r in survey['ranges'].items():
        intervals=[next(v for v in run['cases'][key]['history'][-1]['intervals'] if v['label']!=74) for run in survey['runs']]
        assert r['low']==max(0,max(v['low'] for v in intervals)-min(v['high'] for v in intervals))
        assert r['high']==max(a['high']-b['low'] for a in intervals for b in intervals if a is not b)
    from middle_face_audit import PROGRAM
    from scipy.spatial import cKDTree
    import subprocess
    # Recreate the address stream separately from browser sampling.
    dump=subprocess.check_output(['node','-e',PROGRAM,json.dumps(g)],input=raw,cwd=ROOT)
    header,_,buffer=dump.partition(b'\n')
    offset=sum(sum(e['faces']) for e in json.loads(header)['edges'][:options[0]])
    packed=np.frombuffer(buffer,dtype='=f8',count=total,offset=offset*8).astype(np.int64)
    normal=packed%3
    points=np.array(np.unravel_index(packed//3,(d,h,w))[::-1]).T.astype(float)
    points[np.arange(total),normal]-=.5
    sites=np.array([s['midpoint'] for s in survey['sites']])
    np.testing.assert_array_equal(sites,points[[s['face']-1 for s in survey['sites']]])
    for key,steps in survey['coverage'].items():
        pitch=np.array(pitches[key])
        weights=np.prod(pitch)/pitch[normal]
        assert [t['samples'] for t in steps]==sorted({n for n in [3,9,18,36,72,len(sites)] if n<=len(sites)})
        for t in steps:
            n=t['samples']
            nearest=cKDTree(sites[:n]*pitch).query(points*pitch)[0]
            np.testing.assert_allclose(t['coverRadiusMicrometres'],nearest.max(),rtol=1e-12)
            np.testing.assert_allclose(t['totalSquareMicrometres'],weights.sum(),rtol=1e-12)
            np.testing.assert_allclose(t['areaFractionWithin250'],weights[nearest<=250].sum()/weights.sum(),rtol=1e-12)
            assert t['uncoveredFaces']==int((nearest>250).sum())
            if n==len(sites): print('Coverage',key,n,t['areaFractionWithin250'],t['coverRadiusMicrometres'],t['spread'],flush=True)
        assert steps[-1]['spread']==survey['ranges'][key]
    assert p.locator('#middleSurveyResult details').count()==3
    covered=all(t[-1]['uncoveredFaces']==0 for t in survey['coverage'].values())
    assert survey['stop']==('GEOMETRIC_TARGET_MET' if covered else 'SAMPLE_LIMIT')
    assert covered or len(sites)==survey['budget']
    print('Survey',survey['stop'],len(sites),flush=True)
    from scipy.stats import hypergeom
    held=survey['holdout']
    assert held['population']==total-len(sites)
    n=held['plan']['samples']
    assert len(set(held['faces']))==len(held['tests'])==n
    check_pin(n,'76ebdb6d45c61ca12e622118cc90939ade672adf7890aa2b246405d4884dd75a','holdout samples')
    assert set(held['faces']).isdisjoint(s['face'] for s in survey['sites'])
    assert min(held['faces'])>=1 and max(held['faces'])<=total
    definite,possible=set(),set()
    for key in pitches:
        def receiver(run):
            return next(t for t in run['cases'][key]['history'][-1]['intervals'] if t['label']!=74)
        envelope=list(map(receiver,survey['runs']))
        low=min(r['low'] for r in envelope)
        high=max(r['high'] for r in envelope)
        assert (low,high)==(held['cases'][key]['low'],held['cases'][key]['high'])
        for ordinal,run in zip(held['faces'],held['tests'],strict=True):
            r=receiver(run)
            if r['low']>high or r['high']<low:definite.add(ordinal)
            if r['low']<low or r['high']>high:possible.add(ordinal)
    assert definite==set(held['definite']) and possible==set(held['possible'])
    N,upper=held['population'],held['upper']
    assert hypergeom.cdf(len(possible),N,upper,n)>=.05
    assert upper==N or hypergeom.cdf(len(possible),N,upper+1,n)<.05
    cutoff=N//100+1
    assert hypergeom.pmf(0,N,cutoff,n)<.05<=hypergeom.pmf(0,N,cutoff,n-1)
    assert held['targetStatus']==('WITHIN_TARGET' if upper<cutoff else 'NOT_ESTABLISHED')
    assert '1% exception target' in p.inner_text('#middleSurveyResult [data-check=holdout]')
    print('Holdout',N,len(definite),len(possible),upper,upper/N,flush=True)
    assert '95%' in p.inner_text('#middleSurveyResult [data-check=holdout]')
    face.fill(str(held['faces'][0]))
    with p.expect_download() as ev:p.click('#middleSave')
    checked=json.loads(ev.value.path().read_text())['tracer']
    assert checked['local']['adaptive']==held['tests'][0]
    assert checked['survey']['holdout']==held

    p.click('#middleTail')
    links=p.locator('#middleTailResult button')
    links.first.wait_for(timeout=60000)
    check_pin(links.count(),'c2356069e9d1e79ca924378153cfbbfb4d4416b1f99d41a2940bfdb66c5319db','targeted results')
    listed=[int(m) for text in links.all_text_contents() for m in re.findall(r'Face (\d+) ',text)]
    pinned_in(listed,'f3bfbd037d3783a6a4810f30e412564209e226f189095367069896da716bc203','targeted face')
    target=next(f for f in listed if pin(f)=='f3bfbd037d3783a6a4810f30e412564209e226f189095367069896da716bc203')
    links.filter(has_text=f'Face {target} ').click()
    with p.expect_download() as ev:p.click('#middleSave')
    searched=json.loads(ev.value.path().read_text())['tracer']
    assert searched['survey']==survey and searched['local']['crop']['contact']['face']==target
    ref=json.loads((ROOT/'src/middle_tail.json').read_text())
    live=searched['targeted']
    assert live['screened']==ref['screened'] and live['bounds']==ref['bounds']
    assert sorted(live['sites'],key=lambda r:r['face'])==sorted(ref['exceptions']+ref['remaining'],key=lambda r:r['face'])
    print('Targeted replay and unchanged random survey passed',flush=True)
    last=options[-1]
    menu.select_option(str(last))
    assert face.input_value()=='1' and face.is_disabled()
    p.check('#middlePool')
    assert int(menu.input_value())==last
    with p.expect_download() as ev:p.click('#middleSave')
    alternate=json.loads(ev.value.path().read_text())['tracer']
    assert 'targeted' not in alternate and links.count()==0 and p.is_disabled('#middleTail')
    assert alternate['pooled'] and 'survey' not in alternate and samples.count()==0
    p.click('#middleSurvey')
    samples.first.wait_for()
    assert samples.count()==1
    assert "All faces sampled" in p.inner_text("#middleSurveyResult")
    assert '0.000000 to 0.000000' in p.inner_text('#middleSurveyResult')
    picked=alternate['local']
    assert picked['status']=='SYNTHETIC' and 'cases' in picked['adaptive']
    e=graph[last]
    for c in (picked['crop'],picked['windows']['outer']['crop']):
        assert c['contact']['edgeIndex']==last and c['contact']['normalFaces']==e['faces']
        assert c['contact']['components']==[e['i']+1,e['j']+1]
        assert c['centre']==[e['position']%w,e['position']//w%h,e['position']//(w*h)]
    print('Alternate interface',last,e['faces'],picked['crop']['pair'],flush=True)

    p.click('#middleExchange summary')
    for code,item in g['entries'].items():
        p.select_option('#middleLabel',code)
        for mode,phase,follow in [('aligned',500,'none'),('spread',999,'always'),('aligned',0,'miss')]:
            p.select_option('#middleMode',mode)
            p.select_option('#middleFollow',follow)
            p.locator('#middlePhase').fill(str(phase))
            with p.expect_download() as ev:p.click('#middleSave')
            plan=json.loads(ev.value.path().read_text())
            assert plan['input']==digest and plan['label']==int(code) and plan['mode']==mode
            assert plan['phaseThousandths']==phase and plan['follow']==follow
            scale=plan['scale']
            assert scale['calibration']==scale['alignment']=='UNKNOWN'
            listed=derived_json('table_s1.js')['CS18-6524']['sections']  # Table S1, built locally
            planes=amira_header.lattice(raw)[2]  # stage 18 plane count, from the file's own header
            assert (scale['publishedSections'],scale['gridPlanes'])==(listed,planes)
            display=p.inner_text('#middleReadout')
            assert f'{listed} sections versus {planes}' in display
            from scipy.linalg import expm
            trace=plan['tracer']
            ids=trace['labels']
            assert sorted(ids)==sorted(map(int,g['entries']))
            sizes=np.array([published[g['entries'][str(i)]['name']]['code'] for i in ids])
            assert trace['counts']==sizes.tolist()
            for key,pitch in pitches.items():
                area=np.tensordot(np.prod(pitch)/np.array(pitch),faces[:,ids][:,:,ids],axes=1)
                volume=sizes*np.prod(pitch)
                matrix=(area-np.diag(area.sum(axis=0)))/volume[None,:]
                exact=expm(matrix*5)[:,ids.index(int(code))]
                record=trace['cases'][key]
                trial=record['trial']
                assert trial['refinement']=='WITHIN_TOLERANCE'
                fine=trial['fine']
                fractions=np.array([n['remaining'] for n in fine['nodes']])/fine['initial']
                assert np.all(fractions>=0) and abs(fractions.sum()-1)<1e-12
                np.testing.assert_allclose(fractions,exact,atol=1e-7,rtol=0)
                assert abs(record['fractionOutside']-(1-exact[ids.index(int(code))]))<1e-7
                if code=='45' and mode=='spread':
                    print('Tracer',key,record['fractionOutside'],max(abs(fractions-exact)),flush=True)
            contact=plan['boundary']['contactArea']
            expected=faces[:,int(code)]
            ids=np.flatnonzero(expected.sum(axis=0))
            assert contact['faces']=={str(i):expected[:,i].tolist() for i in ids}
            assert contact['calibration']=='UNKNOWN'
            assert len(ids)==p.locator('#middleContacts [data-neighbour]').count()
            for key,pitch in pitches.items():
                areas=(np.prod(pitch)/np.array(pitch))@expected/1e6
                case=contact['cases'][key]
                np.testing.assert_allclose(case['totalSquareMillimetres'],areas.sum(),rtol=1e-12)
                np.testing.assert_allclose([case['byLabelSquareMillimetres'][str(i)] for i in ids],areas[ids],rtol=1e-12)
                if code=='45' and mode=='spread':
                    print(key,expected.sum(axis=1),areas.sum(),areas.argmax(),areas.max(),flush=True)
            distance=plan['boundary']['distance']
            assert distance['calibration']=='UNKNOWN' and distance['cutoffsMicrometres']==[9,10,11]
            for key,pitch in pitches.items():
                scenario=distance['cases'][key]
                counts=scenario['exposedGridCells']
                assert 0<=counts[0]<=counts[1]<=counts[2]<=plan['total']
                assert counts[0]==plan['boundary']['cumulativeLayers']['inPlane'][1]
                assert counts[1]==counts[2 if key=='table' else 0]
                assert ' / '.join(f'{n:,}' for n in counts) in display
                np.testing.assert_allclose(scenario['retainedCubicMillimetres'],
                    (plan['total']-np.array(counts))*np.prod(pitch)*1e-9,rtol=1e-12)
                if code=='45':
                    check_pin(counts,{True: 'a07b10ab97eb0857920e3ae2ae4b6a54e2a11f75a16294d0cec83a16f6ff8e97', False: '512d7740f8c6d3081e27b0cbe088970409c8f82b3bc64c7e11c1aa159b0adc7b'}[key=='table'],'exposed cells')
            ref=published[item['name']]
            comp=plan['comparison']
            assert comp['status']=='CONDITIONAL' and comp['cell']==ref['cell'] and ref['cell'] in display
            assert comp['identity']==comp['independentCalibration']=='UNKNOWN'
            assert comp['publishedCubicMillimetres']==ref['volume']/1e9
            assert ('connectivity' in comp)==(code=='45')
            if code=='45':
                from atlas_6524 import PINS
                layer=plan['boundary']
                check_pin([layer['exposed'],layer['multiple']],'65bbe1bcf9a9c84a93c1a837c41e6f538eda3d641f6aab6bd2aeeebcc8211a8a','exposed and multiple')
                check_pin(layer['interfaces'],'214678705025c354323b696f93eff344323b0ab0933211331d3034c67e40d014','interfaces')
                residual=round(layer['signedResidualGridCells'])
                check_pin(residual,'5a9218c4fc4ce13e2b2ae49183a3987d94eac88469f8465ab6704a388ce107cf','signed residual')
                assert f'{residual:,}' in display
                check_pin(layer['cumulativeLayers'],'58359253d77754b6e772cfecd091d0118a67af784e679871db45bb85be489f3d','cumulative layers')
                for key,counts in layer['cumulativeLayers'].items():
                    np.testing.assert_allclose(layer['signedResidualByLayer'][key],
                        plan['total']-np.array(counts)-comp['connectivity']['impliedGridCells'],atol=1e-8)
                described=re.findall(r'(?<![0-9,])[0-9,]+ (?:above|below)',display)
                for digest in ['efb2ff34a41299fe5893ac23f4198e0b848e05304c821ce964316e2e06f820e1', 'ad0ce632b16cdacd2b20a463c7074e8f01fad0081578c77c968fbce3f116dd1c', '84ea2b1a57156733c27328b50a5407cf39a0f17facf30c31cc1c7701b772cd1c']:
                    pinned_in(described,digest,'two-layer residual')
                check=comp['connectivity']
                assert check['imageSHA256']==PINS['tif']
                assert check['largest']+check['outsideLargest']==plan['total']
                assert check['largest']==REGIONS['largest'] and check['components']==REGIONS['components']
                assert check['outsideLargest']==ref['code']-REGIONS['largest']
                peer=np.median([v['volume']/v['code'] for v in published.values() if v!=ref])
                assert check['remainingExcessGridCells']==REGIONS['largest']-ref['volume']/peer
                # Math.round, as the page rounds
                excess=math.floor(REGIONS['largest']-ref['volume']/peer+0.5)
                assert f'{excess:,}' in display and f"{ref['code']-REGIONS['largest']:,}" in display
            else:
                assert 'Disconnected regions' not in display
            np.testing.assert_allclose(comp['samplingDifferencePercent'],100*(plan['estimate']/plan['total']-1),atol=1e-10)
            for key,pitch in pitches.items():
                c=scale['cases'][key]
                np.testing.assert_allclose(c['pitchMicrometres'],pitch,rtol=1e-12)
                difference=100*(ref['code']*np.prod(pitch)-ref['volume'])/ref['volume']
                np.testing.assert_allclose(c['fullDifferencePercent'],difference,atol=1e-10)
                assert f'{difference:.3f}%' in display
                expected=np.array([plan['total'],plan['estimate']])*np.prod(pitch)*1e-9
                np.testing.assert_allclose([c['fullCubicMillimetres'],c['estimatedCubicMillimetres']],expected,rtol=1e-12)
            opts=p.locator('#middleStackJump option').all_text_contents()[1:]
            assert {int(o.split()[1]):int(o.split()[3]) for o in opts}==dict(zip(plan['indices'],plan['counts']))
            assert plan['estimate']==np.dot(plan['weights'],plan['counts'])
            p.select_option('#middleStackJump',str(plan['indices'][-1]))
            assert p.input_value('#middleStackJump')==str(plan['indices'][-1])
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.click('#middleExchange summary')
    p.select_option('#middleLabel','45')
    for speed,seconds in [(0,5),(1,0),(1,5),(2,5)]:
        p.locator('#middleSpeed').fill(str(speed))
        p.locator('#middleSeconds').fill(str(seconds))
        with p.expect_download() as ev:p.click('#middleSave')
        tracer=json.loads(ev.value.path().read_text())['tracer']
        assert tracer['params']['speed']==speed and tracer['params']['seconds']==seconds
        f=tracer['cases']['table']['fractionOutside']
        assert (f==0)==(speed*seconds==0)
        assert f'{100*f:.5f}%' in p.inner_text('#middleTransfer')
        if speed==1 and seconds==5: baseline=f
        if speed==2: assert f>baseline
    p.locator('#middleReadout').screenshot(path=tempfile.gettempdir()+'/mid-readout.png')
    p.evaluate('name=>atlasConvention.cases["CS18-6524"][name].code++',g['entries']['45']['name'])
    p.locator('#middlePhase').fill('100')
    assert 'Published comparison UNKNOWN' in p.inner_text('#middleReadout')
    with p.expect_download() as ev:p.click('#middleSave')
    invalid=json.loads(ev.value.path().read_text())
    assert invalid['comparison']['status']=='UNKNOWN' and 'cell' not in invalid['comparison']
    assert all('fullDifferencePercent' not in c for c in invalid['scale']['cases'].values())
    p.click('#middleClear')
    assert face.is_disabled() and not p.inner_text('#middleFaceReadout')
    assert menu.locator('option').count()==0
    assert p.locator('#middleContacts').count()==0
    assert p.is_hidden('#middleReady') and not p.locator('#middleLabel option').count()
    send(raw[:-1]+b'x')
    p.locator('#middleStatus').filter(has_text='Unavailable').wait_for()
    assert p.is_hidden('#middleReady') and not errors,errors
    browser.close()
print('PASS guided middle browser')
