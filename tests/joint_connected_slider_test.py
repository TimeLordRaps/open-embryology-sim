import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # derived files: data/derived/ (build_local_data.py), digest-checked
"""Exercise the actual viewer worker with a synthetic connected pair at each atlas size."""
import os
from pathlib import Path
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import json, math, re
import numpy as np
from scipy.linalg import expm
from tempfile import NamedTemporaryFile
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent.parent
js=(root/'src/specimen3512.js').read_text(encoding='utf8')
html=(root/'pages/stage_view.html').read_text(encoding='utf8')
hook='const models=new Map();'
tag='<script src="../src/specimen3512.js"></script>'
assert js.count(hook)==html.count(tag)==1
fixture="""
for(const g of grids){
const surfaces=g.counts.map((n,i)=>({contacts:{},interfaces:[],pieces:n&&i?[[i,n,i]]:[],owners:[]}));
const [a,b]=Object.keys(g.names).filter(i=>['Liver','Neural_tube'].includes(g.names[i])).map(Number).sort((x,y)=>x-y);
surfaces[b].pieces[0][2]=a;
surfaces[a].contacts[b]=surfaces[b].contacts[a]=[1000,0,0];
surfaces[a].interfaces.push([a,b,1000,0,0]);
models.set(g.case,{...g,surfaces,labels:{},step:[1,1,1],points:g.counts.map(()=>[])});
}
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
        p.on('pageerror',lambda e:errors.append(e.stack))
        p.goto(temp.as_uri())
        assert not errors,errors
        # The synthetic pairs are injected for each grid of the six-stage catalogue, which the
        # page loads from data/derived/: without it the panel stays off.
        require_panel("specimen3512.js","Six-stage grid catalogue")

        for key in ['', 'Pool','Transport']:
            p.click('#s15'+key+' > summary')
        p.check('#s15JointPool')
        for name,rate in [('Liver',2),('Neural tube',.5)]:
            p.locator('#s15JointRates label').filter(has_text=name).locator('input').fill(str(rate))
        def run(duration):
            p.fill('#s15Duration',str(duration))
            p.click('#s15RunPoolMatrix')
            p.wait_for_function("()=>document.querySelector('#s15PoolMatrixStatus').textContent.startsWith('66 of 66 checked')")
            p.locator('#s15PoolMatrixRows button[aria-label^="Liver stage 13 "]').click()
            return p.inner_text('#s15JointReading')
        # Solve independently in amounts. The synthetic interface has 1,000 unit faces.
        grids=sorted([g for file in ('src/sequence_grids.js','src/intermediate_grids.js')
                      for g in json.loads(resolve(file).read_text(encoding='utf8').split('=',1)[1].strip().rstrip(';'))],
                     key=lambda g:g['case'])
        assert len(grids)==6
        full=run(1)
        for g in grids:
            counts={name:g['counts'][int(code)] for code,name in g['names'].items()}
            liver,neural=counts['Liver'],counts['Neural_tube']
            total=sum(g['counts'][1:])
            exchange=1000*.1*math.prod(g['dims'])**(1/3)
            a,beta=exchange/liver,exchange/neural
            m=np.array([[-2-a,beta,0,0],[a,-.5-beta,0,0],[2,0,0,0],[0,.5,0,0]])
            for i,name in enumerate(['Liver','Neural tube']):
                title=name+' stage '+g['case'][2:4]+' '
                p.locator('#s15PoolMatrixRows button[aria-label^="'+title+'"]').click()
                for percent in [100,25,75,0,50]:
                    t=percent/100
                    p.locator('#s15JointPosition').evaluate(" (e,x)=>{e.value=x;e.dispatchEvent(new Event('input'))}",percent)
                    p.wait_for_function("t=>document.querySelector('#s15JointReading').textContent.startsWith('Time '+t.toPrecision(5)+' ')",arg=t,timeout=5000)
                    text=p.inner_text('#s15JointReading')
                    actual=[float(x)/100 for x in re.findall(r'([0-9.eE+-]+)%',text)]
                    end=expm(t*m)@np.array([liver,neural,0,0])
                    remaining=(end[0]+end[1]+(total-liver-neural)*math.exp(-t))/total
                    expected=[end[i]/[liver,neural][i],end[i+2]/total,remaining]
                    np.testing.assert_allclose(actual,expected,rtol=5.1e-7,atol=1e-14)
        print('PASS 60 synthetic frames against independent amount equations')
        assert run(1)==full
        p.locator('#s15JointPosition').evaluate("e=>{e.value=50;e.dispatchEvent(new Event('input'))}")
        p.wait_for_function("()=>document.querySelector('#s15JointReading').textContent.startsWith('Time 0.50000')")
        middle=p.inner_text('#s15JointReading')
        assert middle==run(.5)
        assert float(middle.split('concentration ')[1].split('%')[0])>36.788
        assert not errors,errors
        print('PASS connected synthetic slider and independent duration control',middle)
        b.close()
finally:
    temp.unlink()
    source.unlink()
