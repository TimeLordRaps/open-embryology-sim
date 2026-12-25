import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # derived files: data/derived/ (build_local_data.py), digest-checked
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, math, os
root=Path(__file__).resolve().parent.parent
grids=sorted([g for name in ('sequence_grids.js','intermediate_grids.js') for g in json.loads(resolve('src/'+name).read_text(encoding='utf8').split('=',1)[1].strip().rstrip(';'))],key=lambda g:g['case'])
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport=dict(width=1160,height=900))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((root/'pages/stage_view.html').as_uri())
    p.click('#s15 > summary')
    assert not errors,errors
    p.evaluate("""()=>{
      const models=new Map([15,16,17].map((s,i)=>{
        const id="CS"+s+"-demo";
        const labels={Liver:{extent:[6+i*i,4,2]},a:{centre:[2,0,0]},b:{centre:[-2,0,0]},
          c:{centre:[0,2,0]},d:{centre:[0,-2,0]}};
        return [id,{case:id,labels}];
      }));
      const frame={keys:["a","b","c","d"],transforms:new Map()};
      const check=mode=>sequenceCentreCheck(models,frame,"CS16-demo","Liver",mode);
      const panel=document.querySelector("#s15ExtentChart");
      document.querySelector("#s15View").hidden=false;
      drawExtentChart(panel,models,"CS16-demo","Liver",check(true),check("relative"));
    }""")
    chart=p.locator('#s15ExtentChart')
    assert chart.is_visible()
    assert all(f'CS{i}-demo' in chart.inner_text() for i in (15,16,17))
    assert [float(x) for x in chart.locator('span:last-child').all_text_contents()]==[7,8,4,4,2,2,3.5,4,2,2,1,1]
    assert chart.evaluate("e=>Array.from(e.querySelectorAll('span + div > div'),x=>parseFloat(x.style.width))")==[87.5,100,50,50,25,25]*2
    for width in (375,1160):
        p.set_viewport_size(dict(width=width,height=900))
        assert chart.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    chart.evaluate("e=>drawExtentChart(e)")
    assert chart.is_hidden() and not chart.text_content()
    p.locator('#s15View').evaluate("e=>e.hidden=true")
    reasons=p.evaluate("""()=>{
      const g=[...intermediateGrids,...sequenceGrids].sort((a,b)=>a.case.localeCompare(b.case));
      const m=new Map();
      const add=i=>m.set(g[i].case,{case:g[i].case,labels:{Liver:{}}});
      const why=()=>extentReason(g,m,g[4].case,1,"Liver",true,"Invalid frame");
      add(4);
      const first=why();
      add(3);add(5);
      const second=why();
      add(2);
      return [first,second,why()];
    }""")
    assert all(case in reasons[0] for case in ['CS17-6521','CS23-9226','CS16-6517'])
    assert reasons[1].startswith('Load CS16-6517 for')
    assert reasons[2]=='Alignment unavailable. Invalid frame'
    if os.getenv('SERIES_PREVIEW'):
        p.locator('#s15SeriesPanel').screenshot(path=os.environ['SERIES_PREVIEW'])
    names=set(n for g in grids for n in g['names'].values())
    assert p.locator('#s15Tissue option').count()==len(names)
    assert p.locator('#s15AcrossRows tr').count()==11
    ranges=p.evaluate("""()=>{
      const diagnostics=document.createElement("tbody");
      const body=document.createElement('tbody'),bands=document.createElement('tbody');
      const grids=[13,15,16,17,18,23].map(s=>({case:"CS"+s+"-test",
        names:Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,"t"+i])),counts:Array(11).fill(1)}));
      const models=new Map(grids.map((g,i)=>[g.case,{case:g.case,labels:Object.fromEntries(
        Object.values(g.names).map((n,k)=>[n,{extent:Array(3).fill(i===2?k+1:1)}]))}]));
      const run=()=>{
        renderSpreadAudit(body,grids,models,bands,"t0",diagnostics);
        return Array.from(bands.rows,r=>Array.from(r.cells,c=>c.textContent));
      };
      const first=run();
      models.get(grids[3].case).labels.t0.extent=[999,999,999];
      models.delete(grids[4].case);
      const changed=run();
      const info=Array.from(diagnostics.rows,r=>Array.from(r.cells,c=>c.textContent));
      delete models.get(grids[2].case).labels.t9;
      return [first,changed,run(),info,diagnostics.textContent];
    }""")
    initial,changed,short,info,reset=ranges
    assert info[2][1:3]==['Last','8/10'] and info[2][-1]=='t0 (above), t9 (below)'
    assert info[-2][-1]=='No scored tissues' and info[-1][-1]=='Missing earlier specimens'
    assert '(above)' not in reset and '(below)' not in reset
    assert initial[0][2:]==initial[3][2:]==['Insufficient history']*3
    assert initial[1][1]=='10 / 1' and short[1][1]=='9 / 1'
    assert short[1][2:]==['Insufficient history']*3
    for before,after in zip(initial[1][2:],changed[1][2:]):
        assert 'factor 9.00000' in before and before.rsplit('|',1)[0]==after.rsplit('|',1)[0]
        assert before!=after
    assert all(v.endswith('Unscored') for v in changed[2][2:])
    forecasts=p.evaluate("""()=>{
      const body=document.createElement('tbody');
      const rows=[13,15,16].map(s=>({specimen:"CS"+s+"-test",id:1}));
      const model=(x,i)=>({case:rows[i].specimen,labels:{Liver:{extent:[x,x,x]}}});
      const models=new Map([[rows[0].specimen,model(1,0)],[rows[1].specimen,model(4,1)]]);
      const run=()=>{
        renderSpreadForecast(body,rows,models,"Liver");
        return Array.from(body.rows[0].cells,c=>c.textContent);
      };
      const grids=rows.map(r=>({case:r.specimen,names:{1:"Liver"},counts:[0,1]}));
      renderSpreadAudit(body,grids,models);
      const unscored=Array.from(body.rows[0].cells,c=>c.textContent);
      if(unscored[2]!=="0 / 1 / 1"||unscored[3]!=="Unknown"||unscored[10]!=="Unknown"||
         !unscored[9].endsWith("2.00000"))throw Error("Missing target changed forecast summary");
      const result=[run()];
      for(const x of [8,400]){
        models.set(rows[2].specimen,model(x,2));
        result.push(run());
      }
      rows[2].id=null;
      result.push(run());
      models.delete(rows[1].specimen);
      result.push(run());
      return result;
    }""")
    assert all(row[2:5]==forecasts[0][2:5] for row in forecasts[:4])
    assert 'Unscored' in forecasts[0][-1] and 'Unscored' in forecasts[3][-1]
    assert float(forecasts[1][6])<1e-10 and float(forecasts[2][6])>600
    assert forecasts[4][-1]=='Load both earlier specimens' 
    p.click('#s15ExtentSeries > summary')
    assert p.is_visible('#s15ExtentRows')
    assert '0 of 4' in p.inner_text('#s15ExtentTitle')
    for i,row in enumerate(p.locator('#s15ExtentRows tr').all()):
        assert row.locator('td').inner_text()=='Load '+', '.join(g['case'] for g in grids[i:i+3])
    p.click('#s15ExtentSeries > summary')
    stages=[int(g['case'][2:4]) for g in grids]
    profiles=p.evaluate("""()=>Array.from(document.querySelector('#s15Tissue').options,o=>{
      const a=stageShareProfile(tissueSeries([...sequenceGrids,...intermediateGrids].sort((a,b)=>a.case.localeCompare(b.case)),o.value));
      return [o.value,a.checks,Array.from({length:103},(_,j)=>a.at((129+j)/10))];
    })""")
    count=0
    benchmark=[]
    sizes={}
    for name,checks,samples in profiles:
        shares=[]
        for grid in grids:
            ids=[int(k) for k,v in grid['names'].items() if v==name and int(k)>0 and grid['counts'][int(k)]]
            shares.append(grid['counts'][ids[0]]/sum(grid['counts'][1:]) if len(ids)==1 else None)
        eligible=[i for i in range(1,5) if None not in shares[i-1:i+2]]
        assert [c['stage'] for c in checks]==[stages[i] for i in eligible]
        if eligible:
            sizes[name]=sum(shares[i] for i in eligible)/len(eligible)
        for c,i in zip(checks,eligible):
            weight=(stages[i+1]-stages[i])/(stages[i+1]-stages[i-1])
            estimate=shares[i-1]*weight+shares[i+1]*(1-weight)
            assert abs(c['error']-abs(estimate-shares[i]))<1e-14
            deviations=[abs(estimate-shares[i])]
            for key,sign in [('earlier',1),('later',-1)]:
                nearest=min((i-1,i+1),key=lambda j:(abs(stages[i]-stages[j]),sign*stages[j]))
                assert c[key+'Stage']==stages[nearest]
                deviations.append(abs(shares[nearest]-shares[i]))
                assert abs(c[key+'Error']-deviations[-1])<1e-14
            benchmark.append((name,stages[i],deviations))
            count+=1
        for j,result in enumerate(samples):
            t=(129+j)/10
            if t in stages:
                expected=shares[stages.index(t)]
            else:
                expected=None
                for i,(left,right) in enumerate(zip(stages,stages[1:])):
                    if left<t<right and None not in shares[i:i+2]:
                        expected=((right-t)*shares[i]+(t-left)*shares[i+1])/(right-left)
            if expected is None:
                assert result is None
            else:
                assert result['kind']==('Reconstructed' if t in stages else 'Interpolated')
                assert abs(result['share']-expected)<1e-14
    print('Profile checks',len(profiles)*103,count)
    p.select_option('#s15Tissue','Liver')
    assert p.locator('#s15Profile circle').count()==6
    p.click('#s15Bench > summary')
    groups=[[r for r in benchmark if r[0]=='Liver'],benchmark]+[[r for r in benchmark if r[1]==s] for s in stages[1:-1]]
    removed=sorted(sizes,key=sizes.get,reverse=True)[:5]
    groups.append([r for r in benchmark if r[0] not in removed])
    wins=[sum(sum(d[k] for n,_,d in benchmark if n==name)>sum(d[0] for n,_,d in benchmark if n==name)
              for name in sizes) for k in (1,2)]
    note=p.inner_text('#s15Influence')
    print("Influence",note)
    assert "The ranking reverses." in note and len(groups[-1])==85
    assert f"{wins[0]} of {len(sizes)} labels with earlier ties and {wins[1]} with later ties" in note
    assert ", ".join(n.replace("_"," ") for n in removed) in note
    assert len(benchmark)==105
    for i,group in enumerate(groups):
        cells=p.locator('#s15BenchRows tr').nth(i).locator('td').all_inner_texts()
        expected=[100*sum(col)/len(group) for col in zip(*(r[2] for r in group))]
        assert int(cells[0])==len(group)
        for actual,want in zip(cells[1:],expected,strict=True):
            assert math.isclose(float(actual),want,rel_tol=5.1e-5)
        print("Benchmark",i,len(group),expected)
    assert p.inner_text('#s15BenchNote').startswith(str(len(groups[3])+len(groups[4]))+' of 105')
    p.select_option('#s15Tissue',next(n for n,c,s in profiles if not c))
    assert p.locator('#s15BenchRows tr').first.locator('td').all_inner_texts()==['0']+['Unknown']*3
    p.select_option('#s15Tissue','Liver')
    p.fill('#s15Position','14')
    assert 'Interpolated' in p.inner_text('#s15Estimate')
    print(p.inner_text('#s15Check'),p.inner_text('#s15Estimate'))
    p.fill('#s15Position','16')
    assert 'Reconstructed' in p.inner_text('#s15Estimate')
    p.select_option('#s15Tissue',next(n for n,c,s in profiles if s[31] is None))
    assert 'Unknown' in p.inner_text('#s15Estimate')
    p.select_option('#s15Tissue','Liver')
    p.click('#s15Pool > summary')
    p.click('#s15Transport > summary')
    p.click('#s15RunPoolMatrix')
    common=sorted(name for name in names if all(sum(1 for k,v in g['names'].items() if v==name and int(k)>0 and g['counts'][int(k)]>0)==1 for g in grids))
    assert p.locator('#s15PoolMatrixRows tr td:first-child').all_inner_texts()==[name.replace('_',' ') for name in common]
    assert p.inner_text('#s15PoolMatrixRows').count('Load specimen')==len(common)*len(grids)
    assert not p.locator('#s15PoolMatrixRows button').count()
    assert p.locator('#s15PoolMatrixHead th').all_inner_texts()[1:]==[g['case'][2:4] for g in grids]
    p.click('#s15RunTransport')
    assert p.locator('#s15TransportRows tr').count()==6
    assert p.inner_text('#s15TransportRows').count('Load specimen')==6
    for invalid in ['', '-1','101']:
        p.fill('#s15PoolSpeed',invalid)
        p.click('#s15RunPoolMatrix')
        assert 'between 0 and 100' in p.inner_text('#s15PoolMatrixStatus')
        assert not p.locator('#s15PoolMatrixRows tr').count()
        p.click('#s15RunTransport')
        assert not p.locator('#s15TransportRows tr').count()
        assert 'between 0 and 100' in p.inner_text('#s15TransportStatus')
    p.fill('#s15PoolSpeed','0.1')
    partial=next(n for n in sorted(names) if any(n not in g['names'].values() for g in grids))
    p.select_option('#s15Tissue',partial)
    p.click('#s15RunTransport')
    for grid,row in zip(grids,p.locator('#s15TransportRows tr').all_inner_texts(),strict=True):
        matches=[k for k,v in grid['names'].items() if v==partial and grid['counts'][int(k)]]
        assert ('Load specimen' if len(matches)==1 else 'Unknown') in row
    p.select_option('#s15Tissue','Liver')
    assert not p.locator('#s15TransportRows tr').count()
    p.click('#s15Transport > summary')
    for control in ['Ratio','Duration','SupplyRatio']:
        for bad in ['','-1','101']:
            p.fill('#s15'+control,bad)
            assert not p.locator('#s15PoolRows tr').count()
        p.fill('#s15'+control,'0')
    assert p.locator('#s15PoolRows tr').first.locator('td').last.inner_text()=='100.000%'
    p.fill('#s15Ratio','2')
    p.fill('#s15Duration','1')
    matched=missing=0
    for name in sorted(names):
        p.select_option('#s15Tissue',name)
        rows=p.locator('#s15Series tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
        assert len(rows)==6
        if name=='Liver':print(rows)
        pool=p.locator('#s15PoolRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
        assert len(pool)==6
        if name=='Liver':print('Pool',pool)
        for g,r,balance in zip(grids,rows,pool):
            assert balance[0]==g['case'][2:4]
            ids=[int(k) for k,v in g['names'].items() if v==name and g['counts'][int(k)]]
            assert r[1]==g['case'].split('-')[1]
            if len(ids)!=1:
                assert 'unknown' in r[2]
                assert balance[1].startswith('Unknown')
                missing+=1
                continue
            matched+=1
            n=g['counts'][ids[0]]
            assert int(r[2])==ids[0] and int(r[3].replace(',',''))==n
            rest=sum(g['counts'][1:])-n
            rate=(2*n+rest)/(n+rest)
            left=math.exp(-rate)
            expected=[rate,200*n*(1-left)/(2*n+rest),100*rest*(1-left)/(2*n+rest),0,100*left,100*left]
            assert len(balance)==7
            for actual,want in zip(balance[1:],expected):
                assert math.isclose(float(actual.rstrip('%')),want,rel_tol=5.1e-6)
            box=g['box']
            volume=n*math.prod(box[i+1]-box[i] for i in (0,2,4))/math.prod(d-1 for d in g['dims'])
            assert math.isclose(float(r[4]),volume,rel_tol=5.1e-6)
            assert math.isclose(float(r[5].strip().rstrip('%')),100*n/(math.prod(g['dims'])-g['counts'][0]),rel_tol=5.1e-5)
    p.select_option('#s15Tissue','Liver')
    p.fill('#s15SupplyRatio','3')
    p.fill('#s15Duration','2')
    pool=p.locator('#s15PoolRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert len(pool)==6
    for g,row in zip(grids,pool):
        share=sum(g['counts'][int(k)] for k,v in g['names'].items() if v=='Liver')/sum(g['counts'][1:])
        # Explicit midpoint integration of amount and cumulative fluxes.
        left,selected,other,supplied=1,0,0,0
        dt=2/20000
        for _ in range(20000):
            mid=left+dt/2*(3*(1-left)-(1+share)*left)
            a,bg,c=2*share*mid*dt,(1-share)*mid*dt,3*(1-mid)*dt
            selected+=a
            other+=bg
            supplied+=c
            left+=c-a-bg
        expected=[1+share,100*selected,100*other,100*supplied,100*math.exp(-2*(1+share)),100*left]
        assert len(row)==7
        for actual,want in zip(row[1:],expected):
            assert math.isclose(float(actual.rstrip('%')),want,rel_tol=5.1e-6),(row,want)
    print('Replenished liver',pool)
    assert p.locator('#s15Reserve').count()==p.locator('#s15PoolReserve').count()==1
    tracer=p.input_value('#s15Reserve')
    p.check('#s15Finite')
    for bad in ['', '-1','101']:
        p.fill('#s15PoolReserve',bad)
        assert not p.locator('#s15PoolRows tr').count()
    p.fill('#s15PoolReserve','1.35')
    finite=p.locator('#s15PoolRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert len(finite)==6
    assert {r[-1]=='Not reached' for r in finite}=={True,False}
    print('Finite supply',finite)
    for g,row in zip(grids,finite):
        share=sum(g['counts'][int(k)] for k,v in g['names'].items() if v=='Liver')/sum(g['counts'][1:])
        left,selected,other,stock=1,0,0,1.35
        empty=None
        for i in range(20000):
            mid=left+dt/2*((3*(1-left) if stock else 0)-(1+share)*left)
            a,bg,c=2*share*mid*dt,(1-share)*mid*dt,min(stock,3*(1-mid)*dt)
            selected+=a
            other+=bg
            stock-=c
            left+=c-a-bg
            if stock==0 and empty is None:
                empty=(i+1)*dt
        assert len(row)==9
        if empty is None:
            assert row[-1]=='Not reached'
        else:
            assert abs(float(row[-1])-empty)<dt+5e-6
        expected=[1+share,100*selected,100*other,100*(1.35-stock),100*math.exp(-2*(1+share)),100*left,100*stock]
        for actual,want in zip(row[1:-1],expected):
            assert math.isclose(float(actual.rstrip('%')),want,rel_tol=5.1e-6,abs_tol=2e-6),(row,want)
    assert p.input_value('#s15Reserve')==tracer
    p.uncheck('#s15Finite')
    assert p.is_disabled('#s15PoolReserve')
    assert pool==p.locator('#s15PoolRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert not errors,errors
    print(len(names),matched,missing)
    b.close()
