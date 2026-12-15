"""Independent line fits and rendered volume comparisons."""
import os
from brain_time_test import root,manifest,np
from scipy.stats import theilslopes
from playwright.sync_api import sync_playwright

def volume(w,c):
    r=manifest[str(w)]
    return r['counts'][c]*(r['step']/10)**3

def forecast(w,h,c,omit=False):
    x=np.array([i for i in range(w-4,w+1) if not (omit and i==35)])
    y=np.array([volume(i,c) for i in x])
    slope,intercept,*_=theilslopes(y,x,method='joint')
    return np.array([y[-1],np.polyval(np.polyfit(x,y,1),w+h),intercept+slope*(w+h)])

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((root/'pages/serial_growth.html').as_uri())
    p.click('#volumeTrial summary')
    p.evaluate("""()=>{
      for(const h of [1,2,4])for(let w=27;w+h<=38;w++)for(const omit of [true,false]){
        const seen=[];
        const scaled=volumeEnsemble(i=>100*(i+Math.sin(i)),w,h);
        const base=volumeEnsemble(i=>i+Math.sin(i),w,h);
        if((w<30+h)!==(base.scaled===null))throw Error("availability");
        if(base.scaled&&base.scaled.some((v,j)=>Math.abs(100*v-scaled.scaled[j])>1e-7))throw Error("units");
        const trial=volumeEnsemble(i=>{
          if(i>w||i<23)throw Error("future read");
          return 12;
        },w,h);
        if(trial.estimate!==12||trial.weights.some(x=>x!==1/3))throw Error("zero loss");
        if(trial.choice&&trial.choice.method!=="range")throw Error("tie");
        const out=volumeHindcast(i=>{seen.push(i);return 2*i},w,h,omit);
        const expected=[w-4,w-3,w-2,w-1,w].filter(i=>!omit||i!==35);
        if(String(seen)!==String(expected)||out[1]!==2*(w+h)||out[2]!==2*(w+h))throw Error("history");
      }
      if(volumeHindcast(i=>i===31?NaN:i,32,1)!==null)throw Error("missing");
    }""")
    def table():
        return p.locator('#trialRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    def blends():
        return p.locator('#blendRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    def comparison():
        return p.locator('#rangeComparison tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    def decisions():
        return p.locator('#decisionRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    matched={h:[] for h in (1,2,4)}
    metrics={h:[] for h in [1,2,4]}
    tally={h:[] for h in (1,2,4)}
    count=0
    for c in [1,2,3,5,6,7,8,9]:
        p.select_option('#trialCode',str(c))
        for h in [1,2,4]:
            p.select_option('#trialGap',str(h))
            rows=table()
            assert len(rows)==12-h
            errors=[]
            blendRows=blends()
            assert len(blendRows)==len(rows)
            choices=decisions()
            assert len(choices)==9-2*h
            learned=[]
            weighted=[]
            equal=[]
            hits=[]
            fractions=[]
            scores=[[],[]]
            display=comparison()
            assert len(display)==8
            cells=display[[1,2,3,5,6,7,8,9].index(c)]
            for w,row in enumerate(rows,27):
                assert row[0]==f'{w} → {w+h}'
                y=volume(w+h,c)
                fit=forecast(w,h,c)
                np.testing.assert_allclose(np.array(row[1:5],float),[y,*fit],rtol=0,atol=.000501)
                n=max(0,w-h-26)
                past=np.array(errors[:n])
                weights=np.ones(3)/3
                if n and past.mean()>0:
                    adjusted=(past.sum(axis=0)+past.mean())/(n+1)
                    weights=1/adjusted
                    weights/=sum(weights)
                estimate=np.dot(weights,fit)
                detail=blendRows[w-27]
                assert detail[:2]==[row[0],str(n)]
                np.testing.assert_allclose(np.array(detail[2].split(' / '),float),100*weights,atol=.050001,rtol=0)
                np.testing.assert_allclose(np.array(detail[3:5],float),[fit.mean(),estimate],atol=.000501,rtol=0)
                if n<4:
                    assert detail[5:]==['UNKNOWN','UNKNOWN']
                else:
                    radius=sorted(weighted[:n])[n-(n+1)//5]
                    limits=[max(0,estimate-radius),estimate+radius]
                    np.testing.assert_allclose(np.array(detail[5].split(' – '),float),limits,atol=.000501,rtol=0)
                    hits.append(bool(limits[0]<=y<=limits[1]))
                    assert detail[6]==('Yes' if hits[-1] else 'No')
                    relative=np.partition(fractions[:n],int(np.ceil(.8*(n+1)))-1)[int(np.ceil(.8*(n+1)))-1]
                    choice=choices[w-30-h]
                    prior=max(0,w-30-2*h+1)
                    assert choice[:2]==[row[0],str(prior)]
                    method=0
                    if prior:
                        averages=np.mean(np.array(scores)[:,:prior,2],axis=1)
                        method=int(np.argmin(averages))
                        np.testing.assert_allclose(np.array(choice[2:4],float),averages,atol=.005001,rtol=0)
                        assert choice[4]==['Absolute','Proportional'][method]
                    else:
                        assert choice[2:5]==['—','—','Absolute (fallback)']
                    chosen=[radius,relative*estimate][method]
                    np.testing.assert_allclose(np.array(choice[5].split(' – '),float),[max(0,estimate-chosen),estimate+chosen],atol=.000501,rtol=0)
                    for entries,r in zip(scores,[radius,relative*estimate]):
                        lo,hi=max(0,estimate-r),estimate+r
                        outside=abs(y-np.clip(y,lo,hi))
                        scale=volume(w,c)/100
                        entries.append([float(lo<=y<=hi),(hi-lo)/scale,((hi-lo)+10*outside)/scale])
                    assert abs(float(choice[6])-scores[method][-1][2])<.005001
                    if prior:
                        learned.append([scores[j][-1] for j in [0,1,method]])
                        matched[h].append(learned[-1])
                fractions.append(abs(estimate-y)/estimate)
                equal.append(abs(fit.mean()-y))
                weighted.append(abs(estimate-y))
                errors.append(abs(fit-y))
                if w>=35:
                    np.testing.assert_allclose(np.array(row[5:],float),forecast(w,h,c,True)[1:],rtol=0,atol=.000501)
                else:
                    assert row[5:]==['—','—']
                count+=1
            for offset,samples in zip([1,4],scores):
                assert cells[offset]==f'{int(sum(v[0] for v in samples))} / {len(samples)}'
                np.testing.assert_allclose(np.array(cells[offset+1:offset+3],float),np.mean(samples,axis=0)[1:],atol=.005001,rtol=0)
            metrics[h].append(np.mean(scores,axis=1))
            if len(metrics[h])==8:
                pooled=p.locator('#rangeTotals td').all_text_contents()
                for offset,values in zip([1,4],np.mean(metrics[h],axis=0)):
                    size=8*len(hits)
                    assert pooled[offset]==f'{round(values[0]*size)} / {size}'
                    np.testing.assert_allclose(np.array(pooled[offset+1:offset+3],float),values[1:],atol=.005001,rtol=0)
            decisionSummary=p.inner_text('#decisionSummary')
            if learned:
                np.testing.assert_allclose([float(t.split()[-1]) for t in decisionSummary.split(' · ')[-3:]],np.mean(learned,axis=0)[:,2],atol=.005001,rtol=0)
            else:
                assert decisionSummary.startswith('UNKNOWN')
            summary=p.inner_text('#trialSummary')
            np.testing.assert_allclose([float(s.split()[-1]) for s in summary.split(' · ')[-3:]],np.mean(errors,axis=0),rtol=0,atol=.000501)
            totals=p.inner_text('#blendSummary')
            assert f'Equal {np.mean(equal):.3f} · Weighted {np.mean(weighted):.3f}' in totals
            assert totals.endswith(f'{sum(hits)} of {len(hits)}' if hits else 'UNKNOWN')
            tally[h].append((np.mean(weighted)<np.mean(equal),sum(hits),len(hits)))
            if c==5: print(h,totals)
    for h,values in tally.items():
        if matched[h]:
            print(h,len(matched[h]),"decisions. absolute, proportional, selected",np.mean(matched[h],axis=0).round(4))
        matrix=np.array(metrics[h])
        print(h,'absolute vs proportional: coverage width score',matrix.mean(axis=0).round(4),'better scores',sum(matrix[:,1,2]<matrix[:,0,2]))
        print(h,'tissues improved, inside, available',np.sum(values,axis=0))
    p.select_option('#trialCode','5')
    p.select_option('#trialGap','1')
    clean=decisions()
    original=blends()
    before=table()
    p.evaluate("brainWeeks[35].pin='bad'")
    p.select_option('#trialGap','2')
    p.select_option('#trialGap','1')
    after=table()
    changed=decisions()
    assert changed[3][:-1]==clean[3][:-1] and changed[3][-1]=='UNKNOWN'
    assert changed[4][1:]==['UNKNOWN']*6 and 'UNKNOWN' in p.inner_text('#decisionSummary')
    assert p.locator('#rangeTotals td').all_text_contents()[1:]==['UNKNOWN']*6
    assert all(row[1:]==['UNKNOWN']*6 for row in comparison())
    assert blends()[7][:6]==original[7][:6] and blends()[7][-1]=='UNKNOWN'
    assert blends()[8][4:] == ['UNKNOWN']*3 and 'UNKNOWN' in p.inner_text('#blendSummary')
    assert 'UNKNOWN' in p.inner_text('#trialSummary')
    assert after[7][1]=='UNKNOWN' and after[7][2:]==before[7][2:]
    assert after[8][2:5]==['UNKNOWN']*3 and after[8][5:]==before[8][5:]
    browser.close()
print('PASS',count,'rows, history reads, missing evidence and omission')
