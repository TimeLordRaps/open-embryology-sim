import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_boundary import *
from playwright.sync_api import sync_playwright
from itertools import product
import sys
data=load('atlas_boundary.js')
assert data['workbook']==BOOK and (data['am'],data['tif'])==PAIRS[CASE]
rng=np.random.default_rng(29)
# Independent synchronous set operations, including diagonal-only contacts.
for trial in range(25):
    grid=rng.integers(0,4,size=(6,7,8))
    grid[[0,-1]]=0
    grid[:,[0,-1]]=0
    grid[:,:,[0,-1]]=0
    got=measure(grid,1,[2,3],4)
    cells=set(product(*map(range,grid.shape)))
    base={p for p in cells if grid[p]==1}
    partners={p for p in cells if grid[p] in (2,3)}
    def neighbors(s):
        return cells.intersection(tuple(x+delta*(i==j) for i,x in enumerate(p)) for p in s for j in range(3) for delta in [-1,1])
    a=b=c=d=base
    for actual in got['layers']:
        assert actual==list(map(len,(a,b,c,d)))
        a=a-neighbors(cells-a)
        b=b|neighbors(b)
        c=c-neighbors(partners|(base-c))
        d=d|(partners&neighbors(d))

ext=load('atlas_extension.js')['cases'][CASE]
refs={'Q36':data['reference'],**{k:dict(count=v['code'],volume=v['volume']) for k,v in ext.items() if v['status']=='eligible' and k not in GROUPS}}
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=375,height=850))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#paths')
    assert p.is_hidden('#boundaryPanel')
    p.select_option('#pathCase',CASE)
    assert p.is_visible('#boundaryPanel')
    for cell,group in data['groups'].items():
        p.select_option('#boundaryLabel',cell)
        observed=group['parts'][cell]['count']
        for key,r in refs.items():
            p.select_option('#boundaryRef',key)
            target=group['parts'][cell]['volume']/r['volume']*r['count']
            assert f'{target:,.1f}'.removesuffix('.0') in p.inner_text('#boundaryCount')
            for n,row in enumerate(group['layers']):
                p.locator('#boundaryDepth').fill(str(n))
                assert row[0]<=row[2]<=observed<=row[3]<=row[1]
                for offset,id in [(0,'Open'),(2,'Partner')]:
                    text=p.inner_text('#boundary'+id)
                    assert f'{row[offset]:,} to {row[offset+1]:,}' in text
                    assert ('Target inside' in text)==(row[offset]<=target<=row[offset+1])
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate("()=>{atlasBoundary.am='mismatch';document.getElementById('pathTolerance').oninput()}")
    assert p.is_hidden('#boundaryPanel') and not errors,errors
    browser.close()
print('PASS layer and browser checks',flush=True)
if '--atlas' in sys.argv:
    # Traverse the entire volume with a queue for each direction and constraint.
    js="""const {values:v,dims:[w,h,d]}=require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0));
    const plane=w*h;
    function layers(label,partners,growing,restricted){
      const seen=new Uint8Array(v.length),q=[];
      const allowed=i=>!restricted||partners.includes(v[i]);
      let total=0;
      function around(i,visit){
        const x=i%w,y=Math.floor(i/w)%h;
        if(x)visit(i-1);if(x+1<w)visit(i+1);
        if(y)visit(i-w);if(y+1<h)visit(i+w);
        if(i>=plane)visit(i-plane);if(i+plane<v.length)visit(i+plane);
      }
      function push(i){if(!seen[i]){seen[i]=1;q.push(i)}}
      for(let i=0;i<v.length;i++)if(v[i]===label){
        total++;
        around(i,j=>{if(v[j]!==label&&allowed(j))push(growing?j:i)});
      }
      const result=[total];let head=0;
      for(let depth=1;depth<=12;depth++){
        const end=q.length;
        result.push(total+(growing?end:-end));
        while(head<end)around(q[head++],j=>{if(growing?v[j]!==label&&allowed(j):v[j]===label)push(j)});
      }
      return result;
    }
    console.log(JSON.stringify([[59,[58]],[84,[61,62]]].map(([k,ps])=>[0,1,2,3].map(n=>layers(k,ps,n%2,n>=2)))))"""
    runs=json.loads(subprocess.check_output(['node','-e',js],input=fetch(CASE,'am'),cwd=ROOT))
    for run,g in zip(runs,data['groups'].values(),strict=True):
        assert np.array_equal(np.array(run).T,g['layers'])
    print('PASS independent full-grid traversal')
