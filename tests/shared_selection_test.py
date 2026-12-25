import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,statistics
data=derived_json('shared_paths.js')
policies=['alternate','middle','vote']
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport={'width':375,'height':900})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(Path('pages/section_view.html').resolve().as_uri())
    for case,groups in data.items():
        p.select_option('#pathCase',case)
        for gap,slabs in groups.items():
            p.select_option('#pathGap',gap)
            totals={k:sum(s['labels'].get(k,0) for s in slabs) for k in set().union(*(s['labels'] for s in slabs))}
            for budget in range(1,int(gap)):
                p.select_option('#pathBudget',str(budget))
                cards=p.locator('#pathShared article').all_text_contents()
                assert len(cards)==5 and not errors,errors
                def rate(label,policy):
                    rates=[]
                    for other in data:
                        if other==case: continue
                        rows=[s['plans'][policy]['bins'][label] for s in data[other][gap] if label in s['labels']]
                        if rows: rates.append(sum(sum(r[:budget]) for r in rows)/sum(map(sum,rows)))
                    return statistics.mean(rates or [0])
                rates={(k,q):rate(k,q) for k in totals for q in policies}
                results=[]
                for j,card in enumerate(cards):
                    done=dict.fromkeys(totals,0)
                    planes=set()
                    for s in slabs:
                        def score(q):
                            return sum(rates[k,q]*v/(totals[k] if j==1 else 1) for k,v in s['labels'].items())
                        q=max(policies,key=score) if j<2 else ['vote','alternate','middle'][j-2]
                        plan=s['plans'][q]
                        for k,row in plan['bins'].items():
                            done[k]+=sum(row[:budget])
                            for i,n in enumerate(row):
                                if n:planes.update(s['start']+x for x in plan['order'][:min(i+1,budget)])
                    mean=100*statistics.mean(done[k]/v for k,v in totals.items())
                    assert f"{len(planes)} sections · {sum(done.values())} resolved" in card,card
                    assert abs(float(card.split('Label mean ')[1][:-1])-mean)<=.00501
                    results.append((sum(done.values()),round(mean,2)))
                def best(s,balanced):
                    return max(sum(sum(row[:budget])/(totals[k]*len(totals) if balanced else 1)
                                   for k,row in plan['bins'].items()) for plan in s['plans'].values())
                ceiling=sum(best(s,False) for s in slabs)
                single=max(r[0] for r in results[2:])
                meanmax=sum(best(s,True) for s in slabs)
                assert all(n<=ceiling and pct<=100*meanmax+.00501 for n,pct in results)
                assert p.inner_text('#pathCeiling')==f"Best single schedule {single} · Best group choices {int(ceiling)} of {sum(totals.values())} · Additional windows from tailoring {int(ceiling-single)}"
                assert f"by {int(ceiling-results[0][0])} windows" in p.inner_text('#pathBalance')
                assert f"{100*meanmax:.2f}%" in p.inner_text('#pathBalance')
                if budget==2:print(case,gap,results)
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors
    p.set_viewport_size({'width':1200,'height':900})
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert p.evaluate("""()=>chooseShared([], [{missing:5}],2,true)[0]==='alternate'""")
    b.close()
print('PASS')
