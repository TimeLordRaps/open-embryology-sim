"""Exercise the actual viewer worker with one injected synthetic, isolated-label specimen."""
import os
from pathlib import Path
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
from tempfile import NamedTemporaryFile
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent.parent
js=(root/'src/specimen3512.js').read_text(encoding='utf8')
html=(root/'pages/stage_view.html').read_text(encoding='utf8')
hook='const models=new Map();'
tag='<script src="../src/specimen3512.js"></script>'
assert js.count(hook)==html.count(tag)==1
fixture="""
const g=grids[0];
const surfaces=g.counts.map((n,i)=>({contacts:{},interfaces:[],pieces:n&&i?[[i,n,i]]:[],owners:[]}));
models.set(g.case,{...g,surfaces,step:[1,1,1],points:g.counts.map(()=>[])});
"""
with NamedTemporaryFile(dir=root/'pages',suffix='.js',mode='w',encoding='utf8',delete=False) as script:
    source=Path(script.name)
    script.write(js.replace(hook,hook+fixture))
with NamedTemporaryFile(dir=root/'pages',suffix='.html',mode='w',encoding='utf8',delete=False) as f:
    temp=Path(f.name)
    f.write(html.replace(tag,tag.replace('../src/specimen3512.js',source.name)))
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
        p=b.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(temp.as_uri())
        assert not errors,errors
        p.evaluate("""()=>{
          const g={counts:[0,1,1],names:{1:'A',2:'A'}};
          for(const [label,reason] of [['A','Ambiguous'],['B','No match']]){
            const row=tissueSeries([g],label)[0];
            if(row.id!==null||row.reason!==reason)throw Error('identity');
          }
          const graph={codes:[1],sizes:[1],regions:[1],weights:[],left:[],right:[],target:1,initial:1};
          if(!sparsePiecePool(graph,100,0,1,[{target:1,initial:1,rate:100}])[0].joint)throw Error('valid rate');
          graph.codes.push(2);graph.sizes.push(1);graph.regions.push(1);
          graph.left=[0];graph.right=[1];graph.weights=[1e6];
          if(!sparsePiecePool(graph,1,1,1,[{target:1,initial:1,rate:1}]).rateLimited)throw Error('rate limit');
        }""")
        # The panel below (and the synthetic specimen injected into it) uses the six-stage grid
        # catalogue, which the page loads from data/derived/: without it the panel stays off.
        require_panel("specimen3512.js","Six-stage grid catalogue")
        for key in ['','Pool','Transport']:
            p.click('#s15'+key+' > summary')
        p.check('#s15JointPool')
        p.evaluate("""()=>{
          const button=document.querySelector('#s15RunPoolMatrix');
          button.click();
          if(!button.textContent.includes('Cancel'))throw Error('worker did not start');
          button.click();
        }""")
        rows=p.locator('#s15PoolMatrixRows')
        assert not rows.locator('tr').count()
        p.click('#s15RunPoolMatrix')
        p.wait_for_function("()=>document.querySelector('#s15PoolMatrixStatus').textContent.startsWith('11 of 11 checked')")
        assert rows.locator('button').count()==11
        assert rows.inner_text().count('Load specimen')==65
        rows.locator('button').first.click()
        assert p.is_visible('#s15LocalPanel') and '1 of 1 pieces shown' in p.inner_text('#s15LocalCoverage')
        slider=p.locator('#s15JointPosition')
        assert slider.is_visible()
        endpoint=p.inner_text('#s15JointReading')
        assert '36.78794%' in endpoint
        slider.press('Home')
        p.wait_for_function("()=>document.querySelector('#s15JointReading').textContent.includes('concentration 100.0000%')")
        slider.evaluate("e=>{e.value=50;e.dispatchEvent(new Event('input'))}")
        p.wait_for_function("()=>document.querySelector('#s15JointReading').textContent.includes('concentration 60.65307%')")
        slider.press('End')
        assert p.inner_text('#s15JointReading')==endpoint
        slider.press('ArrowLeft')
        p.fill('#s15Duration','2')
        assert not slider.is_visible()
        assert not rows.locator('tr').count() and p.is_hidden('#s15LocalPanel')
        assert not errors,errors
        b.close()
        print('PASS identity, rate limit, worker cancellation, restart, missing stages and map invalidation')
finally:
    temp.unlink()
    source.unlink()
