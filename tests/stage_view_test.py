import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_boundary import ROOT,fetch
from local_data import derived_json, check_pin, pin
import re
# Results computed from the atlas files that this test compares with (licence not cleared, so not
# written here): data/derived/stage_view_reference.js (src/stage_view_reference.py), compared with the
# same tolerances as before; exact values by SHA-256 pin (check_pin), or computed from built data.
REFERENCE=derived_json('stage_view_reference.js')
def pinned_in(found,digest,what):
    """AssertionError unless one of the values found has this SHA-256 pin."""
    assert any(pin(x)==digest for x in found),(what,found)
def copied(text):
    return [[int(a),int(b)] for a,b in re.findall(r'Plane (\d+) copied from (\d+)',text)]
import hashlib
import amira_header
CONVENTION=derived_json('atlas_convention.js')['cases']  # data/derived/ (build_local_data.py)
from atlas_6524 import read
from playwright.sync_api import sync_playwright
import os, tempfile
files=[dict(name=str(i)+'.am',mimeType='application/octet-stream',buffer=raw) for i,raw in enumerate(
    [fetch('CS23-9226','am'),read('am'),fetch('CS13-836','am')])]
print('Loaded inputs',flush=True)
with sync_playwright() as driver:
    # Keep repeated canvas readbacks on the same software rasterization path.
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,args=['--disable-accelerated-2d-canvas'])
    p=browser.new_page(viewport=dict(width=1100,height=880))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/anatomy.html').as_uri())
    p.click('#compare')
    p.click('a[href="stage_view.html"]')
    p.set_input_files('#files',files)
    p.wait_for_function("()=>/matched|unavailable/.test(document.querySelector('#status').textContent)",timeout=420000)
    print(p.inner_text('#status'),errors,flush=True)
    assert p.is_visible('#view')
    contact=p.locator('#contactStudy')
    check_pin(contact.locator('tbody tr').count(),'811786ad1ae74adfdd20dd0372abaaebc6246e343aebd01da0bfc4c02bf0106c','contact study rows')
    print("Contact study",contact.locator('[data-scores]').get_attribute('data-scores'),flush=True)
    from stage_contact_reference import verify_contact
    profiles=verify_contact(files,contact.locator('tbody tr').evaluate_all('rs=>rs.map(r=>[JSON.parse(r.dataset.pair),JSON.parse(r.dataset.shares)])'),
                    contact.locator('[data-scores]').evaluate('s=>JSON.parse(s.dataset.scores)'),
                   contact.locator('[data-margin]').evaluate_all('els=>els.map(e=>JSON.parse(e.dataset.margin))'))
    gap=p.locator("#gapStudy")
    gap.locator(":scope > details > summary").click()
    gap.locator("[data-gap-model=centres]").wait_for(state="visible",timeout=10000)
    def gap_score(model):
        return float(gap.locator(f"[data-gap-model={model}]").get_attribute("data-gap"))
    print("Gap study",gap.inner_text()[:750],flush=True)
    assert abs(gap_score("centres")-REFERENCE['gap']['centres'])<1e-11
    assert abs(gap_score("edges")-REFERENCE['gap']['edges'])<5e-9
    pinned_in(copied(gap.inner_text()),'e4add2a4d192cfb43275ce9430fa0d87e4688c0a64a1739068fc4a87ec767c5c','copied plane')
    assert gap.locator("canvas").nth(2).evaluate("""c=>{
      const data=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      for(let i=0;i<data.length;i+=4)if(data[i]===255)return true;
      return false;
    }""")
    gap.locator("input[type=range]").first.press("ArrowRight")
    pinned_in(copied(gap.inner_text()),'5912f4a3de4505302cd5e53665321ea540e035261813ddb7930600b755825c0c','copied plane after one step')
    volume=gap.locator(".gapVolume")
    volume.locator("summary").click()
    volume.get_by_text("Rotation · 35°").wait_for(timeout=30000)
    def volume_images():
        return volume.locator("canvas").evaluate_all("""cs=>cs.map(c=>{
          const p=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
          let count=0,hash=0;
          for(let i=0;i<p.length;i+=4){
            if(p[i]!==8||p[i+1]!==24||p[i+2]!==37)count++;
            hash=(Math.imul(hash,31)+p[i]+p[i+1]*256+p[i+2]*65536)|0;
          }
          return [count,hash];
        })""")
    oblique=volume_images()
    print("Gap volume",oblique,flush=True)
    assert len(oblique)==3 and min(x[0] for x in oblique)>0 and len(set(x[1] for x in oblique))==3
    volume.locator("input").first.press("Home")
    volume.get_by_text("Rotation · -180°").wait_for(timeout=30000)
    assert all(x!=y for x,y in zip(oblique,volume_images()))
    volume.locator("input").first.fill("35")
    volume.get_by_text("Rotation · 35°").wait_for(timeout=30000)
    assert oblique==volume_images()
    volume.locator("select").first.select_option(index=1)
    p.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
    assert volume_images()!=oblique
    volume.locator("select").first.select_option(index=0)
    volume.locator("select").last.select_option("Neural_tube")
    exchange=volume.locator("[data-exchange]")
    exchange.wait_for(state="visible",timeout=10000)
    import json
    initial=json.loads(exchange.get_attribute("data-exchange"))
    print("Gap exchange",initial,flush=True)
    assert max(initial["errors"])<=1e-12 and initial["mass"][0]!=initial["mass"][1]
    painted=volume_images()
    assert painted[2]==oblique[2] and painted[:2]!=oblique[:2]
    volume.locator("input").nth(3).fill("0.5")
    volume.locator("input").nth(4).fill("1")
    volume.get_by_text("source refill 1 toward",exact=False).first.wait_for()
    budget=json.loads(exchange.get_attribute("data-exchange"))
    print("Open balance",budget["balance"],budget["errors"],flush=True)
    for b in budget["balance"]:
        assert b["used"]>0 and b["supplied"]>0 and abs(1+b["supplied"]-b["remaining"]-b["used"])<1e-9
        assert abs(sum(b["consumed"])-b["used"])<1e-12
    assert budget["mass"]!=initial["mass"] and volume_images()[2]==oblique[2]
    volume.locator("input").nth(1).fill("0")
    volume.get_by_text("Time 0 · coupling",exact=False).first.wait_for()
    zero=json.loads(exchange.get_attribute("data-exchange"))
    assert all(m[zero["index"]]==1 and sum(m)==1 for m in zero["mass"])
    volume.locator("select").last.select_option("")
    p.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
    assert volume_images()==oblique and not exchange.count()
    gap.locator("select").nth(2).select_option("left")
    assert not volume.locator("canvas").first.is_visible()
    assert gap_score("centres")>0
    gap.locator("input[type=number]").fill("1")
    gap.locator("input[type=number]").press("Tab")
    assert gap.locator("[data-gap-model]").count()==0 and gap.locator("canvas").first.is_hidden()
    gap.locator("input[type=number]").fill("122")
    gap.locator("input[type=number]").press("Tab")
    gap.locator("select").first.select_option("1")
    gap.locator("select").nth(1).select_option("2")
    assert gap_score("edges")>0 and "Only the forecast input changes" in gap.inner_text()
    gap.locator(":scope > details > summary").click()
    for line in contact.locator('[data-margin]').all():
        print("Contact study",line.text_content(),flush=True)
        import json
        record=json.loads(line.get_attribute("data-margin"))
        names=[name.replace("_"," ") for name,v in record["omitted"] if record["full"]*v<0]
        assert line.text_content().split("Winner reverses when omitting ")[1:]==([" or ".join(names)] if names else [])
        assert ("Neural tube" in names)==(record["model"]!="equal")
    assert p.locator('#radial polyline').count()==3
    assert p.locator('#directional option').count()==9
    original=p.inner_text('#directional')
    image=lambda:p.locator('#scene').evaluate('c=>c.toDataURL()')
    before_axis=image()
    p.check('#showAxis')
    first_axis=image()
    assert first_axis!=before_axis and p.is_visible('#axisNote')
    p.select_option('#directional select',index=1)
    assert original!=p.inner_text('#directional')
    assert image()!=first_axis
    assert p.input_value('#directional select').replace('_',' ') in p.inner_text('#axisNote')
    assert p.input_value('#axisLandmark')==p.input_value('#directional select')
    p.select_option('#axisLandmark',index=0)
    assert original==p.inner_text('#directional'),(original,p.inner_text('#directional'),errors)
    def compare_image(expected,actual=None):
        import base64,io
        from PIL import Image
        import numpy as np
        def pixels(url):
            return np.asarray(Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGBA'),dtype=int)
        delta=np.abs(pixels(expected)-pixels(image() if actual is None else actual))
        print('canvas difference',delta.max(),np.count_nonzero(delta.max(axis=2)),flush=True)
        # Permit only sparse rasterization differences on identical scene redraws.
        assert delta.max()<=3 and np.count_nonzero(delta.max(axis=2))<=10
    compare_image(first_axis)
    p.uncheck('#showAxis')
    assert p.is_hidden('#axisNote')
    compare_image(before_axis)
    p.check('#showSlab')
    counts=p.inner_text('#slabCounts')
    assert counts.count(' of ')==3 and image()!=before_axis
    p.click('#countSlab')
    full=p.inner_text('#fullSlabCounts')
    area=p.inner_text('#sectionArea')
    check_pin(area,'5b489cda4a228ce9218ae338039440a821cacf657abb5939d561c8e171800b5a','central plane area text')
    cards=p.locator('#sectionCuts canvas')
    assert cards.count()==3
    for j,expected in enumerate(REFERENCE['context']['Stomach']):
        observed=float(p.locator('#sectionCuts figure').nth(j).get_attribute('data-polygon-area'))
        assert abs(observed-expected)<1e-10
        assert cards.nth(j).evaluate("c=>c.getContext('2d').getImageData(0,0,480,430).data.some(x=>x)")
    p.click('#contextCut')
    context=p.locator('#contextSlices')
    assert context.locator('canvas').count()==3,context.inner_text()
    assert context.locator('tbody tr').count()==10
    values=context.locator('tbody tr').evaluate_all("rows=>Object.fromEntries(rows.map(r=>[r.dataset.tissue,[...r.querySelectorAll('td')].map(c=>Number(c.dataset.area))]))")
    print('Section context',values,flush=True)
    from stage_context_area_test import check_context
    check_context(values)
    before=context.locator('canvas').first.evaluate('c=>c.toDataURL()')
    highlight=context.locator('[data-tissue="Stomach"] button')
    highlight.click()
    assert highlight.get_attribute('aria-pressed')=='true'
    assert context.locator('canvas').first.evaluate('c=>c.toDataURL()')!=before
    highlight.click()
    assert context.locator('canvas').first.evaluate('c=>c.toDataURL()')==before
    canvas=context.locator('canvas').first
    canvas.press('ArrowRight')
    assert 'Stage 13 · Grid (' in context.locator('output').inner_text()
    canvas.press('Escape')
    assert not context.locator('output').inner_text()
    for number in (13,18,23):
        context.get_by_role('button',name='All codes · stage '+str(number)).click()
        p.wait_for_function("()=>document.querySelector('#contextSlices canvas,#contextSlices [data-failed]')!==null",timeout=150000)
        assert not context.locator('[data-failed]').count(),context.locator('[data-failed]').get_attribute('data-failed')
        assert context.locator('canvas').count()==1,context.inner_text()[:300]
        assembly=context.locator('.assembly')
        assembly.locator(':scope > summary').click()
        scene=assembly.locator('canvas').first
        scene.wait_for(state='visible')
        import re,json
        layers=assembly.locator('[data-code]').evaluate_all('labels=>labels.map(l=>[Number(l.dataset.code),Number(l.dataset.cells)])')
        check_pin(len(layers),{13: '6208ef0f7750c111548cf90b6ea1d0d0a66f6bff40dbef07cb45ec436263c7d6', 18: '7b1a278f5abe8e9da907fc9c29dfd432d60dc76e17b0fabab659d2a508bc65c4', 23: '1be00341082e25c4e251ca6713e767f7131a2823b0052caf9c9b006ec512f6cb'}[number],'labelled codes')
        status=assembly.locator('.assembly-status')
        metrics=list(map(int,re.findall(r'\d+',status.inner_text())))
        print('Assembly',number,metrics,flush=True)
        assert len(metrics)==4 and metrics[0]>metrics[1]>0

        original_assembly=scene.evaluate('c=>c.toDataURL()')
        assembly.get_by_role('button',name='Trace original grid at this angle').click()
        traced=assembly.get_by_role('button',name='Return to block preview')
        traced.wait_for(timeout=90000)
        manual_image=scene.evaluate('c=>c.toDataURL()')
        manual_elapsed=assembly.locator('.trace-status').get_attribute('data-elapsed')
        standard_hits=int(assembly.locator('.trace-status').inner_text().split()[0])
        print("Oblique",number,assembly.locator('.trace-status').inner_text(),flush=True)
        assert scene.evaluate('c=>c.toDataURL()')!=original_assembly
        scene.evaluate("""c=>{
            const box=c.getBoundingClientRect(),pixels=c.getContext('2d').getImageData(0,0,800,500).data;
            for(let y=250;y<490;y++)for(let x=100;x<700;x++){
              if(pixels[(y*800+x)*4]===7||pixels[(y*800+x+1)*4]===7||pixels[((y+1)*800+x)*4]===7)continue;
              c.dispatchEvent(new MouseEvent('click',{clientX:Math.round(box.left+(x+.5)*box.width/800),clientY:Math.round(box.top+(y+.5)*box.height/500)}));
              return;
            }
        }""")
        oblique_text=assembly.locator('.trace-status').evaluate('s=>s.nextElementSibling.innerText')
        print("Oblique hit",number,oblique_text[:100],flush=True)
        oblique_point=list(map(int,re.findall(r'[0-9]+',oblique_text)[:4]))
        assert len(oblique_point)==4 and 'Grid (' in oblique_text
        traced.click()
        compare_image(original_assembly,scene.evaluate('c=>c.toDataURL()'))
        auto=assembly.get_by_role('button',name='Auto trace after movement')
        auto.click()
        stop=assembly.get_by_role('button',name='Stop automatic tracing')
        assert stop.get_attribute('aria-pressed')=='true'
        scene.press('ArrowRight')
        scene.press('ArrowUp')
        scene.press('Home')
        traced.wait_for(timeout=90000)
        compare_image(manual_image,scene.evaluate('c=>c.toDataURL()'))
        print("Interactive trace",number,"manual and automatic milliseconds",manual_elapsed,
              assembly.locator('.trace-status').get_attribute('data-elapsed'),flush=True)
        assembly.get_by_role('button',name='Clear selection').click()
        traced.wait_for(timeout=90000)
        assert assembly.locator('.trace-status').inner_text().startswith('0 first hits')
        assembly.get_by_role('button',name='Ten shared candidates').click()
        traced.wait_for(timeout=90000)
        compare_image(manual_image,scene.evaluate('c=>c.toDataURL()'))
        stop.click()
        compare_image(original_assembly,scene.evaluate('c=>c.toDataURL()'))
        assert auto.get_attribute('aria-pressed')=='false'
        assembly.get_by_label('Trace resolution').select_option('3')
        assembly.get_by_role('button',name='Trace original grid at this angle').click()
        traced.wait_for(timeout=180000)
        fine_text=assembly.locator('.trace-status').inner_text()
        print('Fine trace',number,fine_text,flush=True)
        fine_hits,centres,extra,mixed=map(int,re.findall(r'\d+',fine_text))
        assert centres==standard_hits and extra>0 and mixed>0 and fine_hits>centres
        assert scene.evaluate('c=>c.width===2400&&c.height===1500')
        assembly.get_by_role('button',name='Actual trace pixels').click()
        assert scene.evaluate('c=>c.clientWidth===2400')
        assembly.get_by_role('button',name='Fit trace').click()
        assembly.get_by_role('button',name='Inspect a missed centre').click()
        missed=assembly.locator('.trace-status').evaluate('s=>s.nextElementSibling.innerText')
        print('Off-centre sample',number,missed[:100],flush=True)
        fine_point=list(map(int,re.findall(r'\d+',missed)[:4]))
        assert len(fine_point)==4 and 'Grid (' in missed
        traced.click()
        compare_image(original_assembly,scene.evaluate('c=>c.toDataURL()'))
        scene.press('ArrowLeft')
        assert scene.evaluate('c=>c.toDataURL()')!=original_assembly
        scene.press('Home')
        compare_image(original_assembly,scene.evaluate('c=>c.toDataURL()'))
        assembly.locator('input[type=checkbox]').first.uncheck()
        assert scene.evaluate('c=>c.toDataURL()')!=original_assembly
        assembly.locator('input[type=range]').press('Home')
        assert '1 of ' in status.inner_text()
        assembly.get_by_role('button',name="All nonzero codes").click()
        full_metrics=list(map(int,re.findall(r'\d+',status.inner_text())))
        print("All-code assembly",number,full_metrics,flush=True)
        assert full_metrics[0]>=metrics[0] and full_metrics[1]>=metrics[1]
        native=assembly.locator('.native-section')
        native.locator(':scope > summary').click()
        source=native.locator('.native-image')
        source.wait_for(state="visible")
        z_control=native.locator('input[type=range]')
        assert 'Z = '+z_control.get_attribute('max')+' ' in native.inner_text()
        z_control.fill(str((int(z_control.get_attribute('max'))+1)//2))
        native_hash=source.evaluate("""async c=>{
          const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          const hash=await crypto.subtle.digest("SHA-256",pixels);
          const palette=Array.from(document.querySelectorAll('.assembly [data-code]'),l=>
            [Number(l.dataset.code),...getComputedStyle(l).borderLeftColor.match(/[0-9]+/g).map(Number)]);
          return [Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''),palette];
        }""")
        print('Native section',number,native_hash[0],flush=True)
        view=native.get_by_label("Source view")
        shading=native.get_by_label("Shade by depth in grid units")
        def pixel_digest():
            return source.evaluate("""async c=>{
              const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
              return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,'0')).join('');
            }""")
        view.select_option("front")
        shaded=pixel_digest()
        shading.uncheck()
        front=pixel_digest()
        assert front!=shaded
        view.select_option("back")
        back=pixel_digest()
        assert front!=back
        print("Surface projections",number,front,back,flush=True)
        assembly_check=json.dumps([layers,metrics,full_metrics,native_hash,front,back])
        view.select_option("slice")
        assert pixel_digest()==native_hash[0]
        source.click()
        assert native.locator('.planes canvas').count()==3
        native.get_by_role('button',name='Actual pixels').click()
        assert source.evaluate('c=>c.clientWidth===c.width')
        native.get_by_role('button',name='Fit width').click()
        assembly.get_by_role('button',name="Clear selection").click()
        z_control.fill(str((int(z_control.get_attribute('max'))+1)//2))
        assert '0 visible samples' in native.inner_text()
        assert ' · 0 hidden · ' not in native.inner_text()
        assembly.get_by_role('button',name="All nonzero codes").click()
        native.locator('input[type=range]').press('Home')
        assert 'Z = 0 ' in native.inner_text() and '1 of ' in status.inner_text()
        native.locator(':scope > summary').click()
        source.wait_for(state="detached")
        assert assembly.locator('input:checked').count()==len(layers)
        assembly.get_by_role('button',name="Clear selection").click()
        assert status.inner_text().startswith("0 occupied")
        last_code=layers[-1][0]
        assembly.get_by_role('searchbox').fill("Code "+str(last_code))
        assembly.locator(f'[data-code="{last_code}"] input').check()
        assert "0 mixed" in status.inner_text() and not status.inner_text().startswith("0 occupied")
        assembly.get_by_role('button',name="Ten shared candidates").click()
        compare_image(original_assembly,scene.evaluate('c=>c.toDataURL()'))
        assembly.locator(':scope > summary').click()
        scene.wait_for(state='detached')
        local=context.locator('tbody tr')
        canvas=context.locator('canvas').first
        canvas.click()
        print("Point",context.locator('output').inner_text(),flush=True)
        assert 'Stage '+str(number)+' · Grid (' in context.locator('output').inner_text()
        import re,subprocess,json
        def probe():
            text=context.locator('output').inner_text()
            match=re.search(r'Grid [(]([0-9]+), ([0-9]+), ([0-9]+)[)] · Code ([0-9]+)',text)
            assert match,text
            return list(map(int,match.groups()))
        locations=[probe()]
        def verify_windows():
            assert context.locator('.planes canvas').count()==4
            x,y,z,k=locations[-1]
            assert context.locator('figcaption').all_text_contents()[-3:]==[
                f'X × Y · Z = {z}',f'X × Z · Y = {y}',f'Y × Z · X = {x}']
            assert context.locator('.planes canvas').evaluate_all("""(cs,k)=>cs.slice(1).every(c=>
              c.getAttribute('aria-label').endsWith('through code '+k))""",k)
        verify_windows()
        canvas.press('Escape')
        # Locate an interior display pixel from a specimen-local label.
        # The reference crop is anchored to a particular voxel. Synthetic
        # MouseEvent coordinates round to screen pixels as layout changes.
        # The pinned voxel is identified by the SHA-256 of [x, y, z] (atlas-derived; licence not
        # cleared, so not written here; src/stage_reconnect_reference.py uses the same pins).
        reference={13:'a815fc3a3489fe46baac0a638ca5720699bbf07a9638174c108f88e88c8c9729',
                   18:'74aca4f7c344c50fb371465ae847cbb2905451ae4bf31837a07149a67c979f55',
                   23:'57340991a7b7d24e56584515a91af10c9adfc99defcaf8d3ed59af52a69aef9a'}[number]
        code=canvas.evaluate("""(c,reference)=>{
            const rows=[...document.querySelectorAll('#contextSlices tbody tr')].slice(10);
            const row=rows.sort((a,b)=>Number(b.cells[1].dataset.area)-Number(a.cells[1].dataset.area))[0];
            const colour=getComputedStyle(row.querySelector('button')).borderLeftColor;
            const ctx=c.getContext('2d'),data=ctx.getImageData(0,0,540,540).data;
            const rgb=colour.match(/[0-9]+/g).map(Number);
            const hit=(x,y)=>rgb.every((v,i)=>data[4*(540*y+x)+i]===v)&&data[4*(540*y+x)+3]===255;
            const box=c.getBoundingClientRect();
            for(let y=4;y<486;y++)for(let x=4;x<536;x++){
              if(hit(x,y)&&hit(x+3,y)&&hit(x-3,y)&&hit(x,y+3)&&hit(x,y-3)){
                c.dispatchEvent(new MouseEvent('click',{clientX:box.left+(x+.5)*box.width/540,
                  clientY:box.top+(y+.5)*box.height/540}));
                const output=document.querySelector('#contextSlices output');
                const atPin=()=>{
                  const m=output.textContent.match(/Grid [(]([0-9]+), ([0-9]+), ([0-9]+)[)]/);
                  return !!m&&derivedSha256(new TextEncoder().encode(JSON.stringify(m.slice(1).map(Number))))===reference;
                };
                const label=Number(row.dataset.tissue.split(' ')[1]);
                if(!output.textContent.includes('Code '+label+' ·'))throw Error('Interior click missed label');
                if(!atPin()){
                  // Reproduce the pinned local window within two canvas pixels
                  // of the real label hit, independent of page scroll position.
                  const offsets=[0,-.5,.5,-1,1,-1.5,1.5,-2,2];
                  for(const dy of offsets)for(const dx of offsets){
                    c.onclick({clientX:box.left+(x+.5+dx)*box.width/540,
                               clientY:box.top+(y+.5+dy)*box.height/540});
                    if(atPin())return label;
                  }
                  throw Error('Pinned voxel outside local hit neighbourhood: '+output.textContent);
                }
                return label;
              }
            }
        }""",reference)
        locations.append(probe())
        check_pin(locations[-1][:3],reference,'pinned voxel')
        verify_windows()
        assert locations[-1][-1]==code,(code,locations)
        message=context.locator('output').inner_text()
        print('Local point',message,flush=True)
        assert code==1
        if number==13:
            assert 'candidate Skin' in message and 'Unique colour match' in message
        else:
            # The remaining palette slots are a result of the palette audit on the atlas file: pinned.
            assert 'unresolved' in message
            pinned_in(re.findall(r'remaining slots for this code are ([0-9, ]+)\.',message),
                      {18: '499b5e55679b96d1ae35793ac225751fd3146182838fadaaa87fef14373e234d', 23: '92c68c13f6b62b809a63cd5ecd6a89f91f5591a7eaf80a64a25d25e0dd24b0bd'}[number],'remaining slots')
        surface=context.locator('details').filter(has_text='Explore the local three-dimensional surface')
        surface.locator('summary').click()
        orbit=surface.locator('canvas')
        surface.locator('div').first.filter(has_text='code-change faces').wait_for()
        orbit.wait_for(state='visible')
        initial=orbit.evaluate('c=>c.toDataURL()')
        orbit.press('ArrowRight')
        assert orbit.evaluate('c=>c.toDataURL()')!=initial
        orbit.press('Home')
        compare_image(initial,orbit.evaluate('c=>c.toDataURL()'))
        stats=surface.locator('div').first.inner_text()
        print("Surface",number,stats,flush=True)
        surface_counts=list(map(int,re.findall(r'\d+',stats)))
        assert len(surface_counts)==5 and surface_counts[0]==1
        isolate=surface.get_by_label("Isolate the piece under the cursor")
        isolate.check()
        piece_counts=list(map(int,re.findall(r'\d+',surface.locator('div').first.inner_text())))
        summary=surface.locator('.piece-summary').inner_text()
        print("Pieces",number,summary,flush=True)
        assert "Showing cursor piece" in summary
        sizes=list(map(int,re.findall(r'\d+',summary)))
        assert sizes[1:]==[piece_counts[1],surface_counts[1]]
        follow=surface.get_by_label("Follow connections through the full specimen grid")
        local_image=orbit.evaluate('c=>c.toDataURL()')
        follow.check()
        report=surface.locator('.specimen-trace').inner_text()
        print("Reconnected",number,report,flush=True)
        joined=list(map(int,re.findall(r'\d+',report)))
        assert joined[1]==sizes[0] and sizes[1]<=joined[2]<=sizes[2]
        assert joined[2]<=joined[3] and joined[4]>=1
        # Piece and cell counts are computed from the atlas files (licence not cleared): pinned.
        check_pin(joined,{13:'0d54dbf1014ab04f2fb65733156474abbc35b66b6f8c1b691fb32db2c7ad101c',
                          18:'942738ebec131d6d8c9c0c97628cceb16c67b3e6fc93223a9df6c4a1cf9e38c4',
                          23:'e6b156f5ce1998ab33f0d9e3a6c10d52af67e8af29b8a8c07a909a40577b50a0'}[number],'reconnected counts')
        assert str(joined[2])+" cells" in surface.locator('div').first.inner_text()
        overview=surface.get_by_label("Show whole component")
        before_overview=orbit.evaluate('c=>c.toDataURL()')
        overview.check()
        coverage=surface.locator('.component-coverage').inner_text()
        print("Overview",number,coverage,flush=True)
        metrics=list(map(int,re.findall(r'\d+',coverage)))
        check_pin(metrics[1:],{13:'fdb7ab61f22795a106f89e8a25153931267a1375a7639435296e354f75ad755e',
                               18:'7815f3752ce2f2db54492fbe37055b777dab1c326563be2faac088edb1aa3dc5',
                               23:'0f0196efc27107c9c706f0d9848020e17ee9cea293a2ee721aeebffae4332ae1'}[number],'component coverage')
        assert metrics[0]==joined[3] and 0<metrics[1]<=64**3 and len(metrics)==5
        assert orbit.is_visible() and orbit.evaluate('c=>c.toDataURL()')!=before_overview
        rotated=orbit.evaluate('c=>c.toDataURL()')
        orbit.press('ArrowRight')
        assert orbit.evaluate('c=>c.toDataURL()')!=rotated
        orbit.press('Home')
        compare_image(rotated,orbit.evaluate('c=>c.toDataURL()'))
        overview.uncheck()
        compare_image(before_overview,orbit.evaluate('c=>c.toDataURL()'))
        follow.uncheck()
        assert overview.is_disabled()
        compare_image(local_image,orbit.evaluate('c=>c.toDataURL()'))
        isolate.uncheck()
        assert follow.is_disabled()
        assert surface.locator('div').first.inner_text()==stats
        compare_image(initial,orbit.evaluate('c=>c.toDataURL()'))
        anchor=context.locator('output').inner_text()
        position=context.locator('.volume-position')
        def volume_point():
            match=re.search(r'centre [(](\d+), (\d+), (\d+)[)] · Code (\d+)',position.inner_text())
            assert match,position.inner_text()
            return list(map(int,match.groups()))
        assert volume_point()==locations[1]
        if number==13:
            # The pinned stage 13 point lies within ten planes of the last plane, so adding ten must leave the cursor unchanged.
            context.locator('canvas').nth(2).press('Shift+ArrowDown')
            assert volume_point()==locations[1]
        for panel,key,axis,delta in [(1,'ArrowRight',0,1),(2,'Shift+ArrowUp',2,-10),(3,'PageUp',0,1),(1,'PageDown',2,-1),(3,'ArrowLeft',1,-1)]:
            cut=context.locator('canvas').nth(panel)
            before=locations[-1][:3]
            cut.press(key)
            before[axis]+=delta
            locations.append(volume_point())
            assert orbit.is_visible()==bool(locations[-1][-1])
            assert locations[-1][:3]==before,(number,panel,key,before,locations)
            assert context.locator('output').inner_text()==anchor
            assert cut.evaluate('c=>document.activeElement===c')
            verify_windows()
        cut.press('Home')
        assert volume_point()==locations[1]
        cut.evaluate("""c=>{
            const box=c.getBoundingClientRect();
            c.dispatchEvent(new MouseEvent('click',{clientX:Math.round(box.left+box.width*.525),clientY:Math.round(box.top+box.height*.5)}));
        }""")
        clicked=volume_point()
        assert clicked[1]>locations[1][1] and clicked[0]==locations[1][0] and clicked[2]==locations[1][2],(number,clicked,locations)
        locations.append(clicked)
        verify_windows()
        context.get_by_role('button',name='Return to marked cell').click()
        assert volume_point()==locations[1]
        print('Volume navigation',number,locations,flush=True)
        check=r"""
const bytes=require('fs').readFileSync(0),points=JSON.parse(process.argv[1]);
const [cx,cy,cz,label]=points[1],cells=new Set(),expected=JSON.parse(process.argv[3]);
const key=(x,y,z)=>x+2048*(y+2048*z);
const [layers,assemblyStats,fullStats,[digest,palette],front,back]=JSON.parse(process.argv[6]);
const flags=new Uint16Array(256),totals=new Uint32Array(256),blocks=new Uint16Array(80**3);
layers.slice(0,10).forEach(([code],i)=>flags[code]=1<<i);
const allBlocks=new Uint16Array(80**3);
let near,far;
function assemblyPlane(bytes,offset,w,h,d,z){
 if(z===0){near=new Uint8Array(w*h);far=new Uint8Array(w*h)}
 if(z<=Math.floor(d/2)){
   for(let i=0;i<w*h;i++){
     const code=bytes[offset+i];
     if(!code)continue;
     if(!near[i])near[i]=code;
     far[i]=code;
   }
 }
 if(z===Math.floor(d/2)){
   const rgba=Buffer.alloc(w*h*4,255),lookup=new Map(palette.map(([code,...rgb])=>[code,rgb]));
   lookup.set(0,[16,43,59]);
   for(const [source,expectedHash] of [[near,front],[far,back]]){
     for(let i=0;i<w*h;i++)rgba.set(lookup.get(source[i]),4*i);
     require("node:assert/strict").equal(require("node:crypto").createHash("sha256").update(rgba).digest("hex"),expectedHash);
   }
   for(let i=0;i<w*h;i++)rgba.set(lookup.get(bytes[offset+i]),4*i);
   require("node:assert/strict").equal(require("node:crypto").createHash("sha256").update(rgba).digest("hex"),digest);
 }
 const sx=Math.ceil(w/80),sy=Math.ceil(h/80),sz=Math.ceil(d/80);
 for(let y=0;y<h;y++){
   const row=offset+y*w,base=80*(Math.floor(y/sy)+80*Math.floor(z/sz));
   for(let x=0;x<w;x++){
     const code=bytes[row+x];
     if(!code)continue;
     totals[code]++;
     const k=base+Math.floor(x/sx);
     blocks[k]|=flags[code];
     if(!allBlocks[k])allBlocks[k]=code;
     else if(allBlocks[k]!==code)allBlocks[k]=256;
   }
 }
}
function scan(z,w,h,read){
 if(Math.abs(z-cz)>16)return;
 for(let y=Math.max(0,cy-16);y<=Math.min(h-1,cy+16);y++)
   for(let x=Math.max(0,cx-16);x<=Math.min(w-1,cx+16);x++)
     if(read(x,y)===label)cells.add(key(x,y,z));
}
let dims;
if(process.argv[2]==='18'){
 const {dims:[W,H,D]}=require('./src/slice_decode').stage18Frame(bytes);
 require('./src/slice_decode').stage18(bytes,(plane,z)=>{
   dims=[W,plane.length/W,z+1];
   assemblyPlane(plane,0,W,H,D,z);
   scan(z,dims[0],dims[1],(x,y)=>plane[y*W+x]);
   for(const [x,y,k,code] of points)if(k===z&&plane[y*W+x]===code)points.find(p=>p[0]===x&&p[1]===y&&p[2]===k).push(true);
 });
 if(!points.every(p=>p.length===5))throw Error('Source disagreement');
}else{
 const {values,dims:[w,h]}=require('./src/amira_volume').decodeAmira(bytes);
 dims=[w,h,values.length/(w*h)];
 for(let z=0;z<dims[2];z++)assemblyPlane(values,z*w*h,w,h,dims[2],z);
 for(let z=Math.max(0,cz-16);z<=Math.min(cz+16,dims[2]-1);z++)scan(z,w,h,(x,y)=>values[(z*h+y)*w+x]);
 for(const [x,y,z,code] of points)if(values[(z*h+y)*w+x]!==code)throw Error('Source disagreement');
}
const centre=[cx,cy,cz],unseen=new Set(),cursor=new Set();
for(let z=cz-15;z<=cz+15;z++)for(let y=cy-15;y<=cy+15;y++)for(let x=cx-15;x<=cx+15;x++)
 if(cells.has(key(x,y,z)))unseen.add(key(x,y,z));
let pieces=0;
while(unseen.size){
 const stack=[pieces?unseen.values().next().value:key(cx,cy,cz)];
 while(stack.length){
   const n=stack.pop();
   if(!unseen.delete(n))continue;
   if(!pieces)cursor.add(n);
   for(const delta of [1,2048,2048**2])stack.push(n-delta,n+delta);
 }
 pieces++;
}
const assert=require('node:assert/strict');
for(const [code,n] of layers)assert.equal(totals[code],n);
assert.equal(totals.filter(Boolean).length,layers.length);
assert.equal(allBlocks.filter(Boolean).length,fullStats[0]);
assert.equal(allBlocks.filter(v=>v===256).length,fullStats[1]);
assert.equal(blocks.filter(v=>v).length,assemblyStats[0]);
assert.equal(blocks.filter(v=>v&(v-1)).length,assemblyStats[1]);
assert.deepEqual([pieces,cursor.size,expected[1]],JSON.parse(process.argv[5]));
for(const isolated of [false,true]){
const actual=[label,0,0,0,0];
for(let z=cz-15;z<=cz+15;z++)for(let y=cy-15;y<=cy+15;y++)for(let x=cx-15;x<=cx+15;x++){
 if(!(isolated?cursor:cells).has(key(x,y,z)))continue;
 actual[1]++;
 for(let i=0;i<3;i++)for(const sign of [-1,1]){
   const q=[x,y,z];q[i]+=sign;
   if(q[i]<0||q[i]>=dims[i])actual[4]++;
   else if(!cells.has(key(...q)))actual[2]++;
   else if(Math.abs(q[i]-centre[i])>15)actual[3]++;
 }
}
assert.deepEqual(actual,isolated?JSON.parse(process.argv[4]):expected);
}
"""
        subprocess.run(['node','-e',check,json.dumps(locations+[oblique_point,fine_point]),str(number),json.dumps(surface_counts),json.dumps(piece_counts),json.dumps(sizes),assembly_check],cwd=ROOT,
                       input=files[{13:2,18:1,23:0}[number]]['buffer'],check=True)
        canvas.press('Escape')
        print("All codes",number,local.count(),context.locator('p').inner_text(),flush=True)
        check_pin(local.count(),{13: '6208ef0f7750c111548cf90b6ea1d0d0a66f6bff40dbef07cb45ec436263c7d6', 18: '7b1a278f5abe8e9da907fc9c29dfd432d60dc76e17b0fabab659d2a508bc65c4', 23: '1be00341082e25c4e251ca6713e767f7131a2823b0052caf9c9b006ec512f6cb'}[number],'labelled codes')
        for key,expected in values.items():
            value=context.locator('[data-tissue="'+key+'"] td').get_attribute('data-area')
            assert float(value)==expected[(13,18,23).index(number)]
        check_pin(context.locator('tbody button:enabled').count(),{13: '624b60c58c9d8bfb6ff1886c2fd605d2adeb6ea4da576068201b6c6958ce93f4', 18: 'c6f3ac57944a531490cd39902d0f777715fd005efac9a30622d5f5205e7f6894', 23: '86e50149658661312a9e0b35558d84f6c6d3da797f552a9657fe0558ca40cdef'}[number],'codes with a section')
    context.get_by_role('button',name='Ten shared tissues').click()
    assert context.locator('canvas').count()==3
    captions=p.locator('#sectionCuts figcaption').all_text_contents()
    assert len(set(s.split('↑ ')[1].split(' · Offset ')[0] for s in captions))==1
    original_cut=cards.first.evaluate('c=>c.toDataURL()')
    def cut_metrics():
        return p.locator('#sectionCuts figure').evaluate_all('rows=>rows.map(r=>[r.dataset.span,r.dataset.centroid])')
    shared=cut_metrics()
    p.click('#overlapPanel summary')
    pairs=p.locator('#cutOverlap figure')
    p.wait_for_selector('#cutOverlap canvas')
    assert pairs.count()==3
    print('Overlap',pairs.all_text_contents(),flush=True)
    p.click('#cutOverlap button')
    sensitivity=p.locator('#guideSensitivity')
    assert sensitivity.locator('tbody tr').count()==p.locator('#sectionUp option').count()-3
    assert sensitivity.locator('tbody tr[aria-current=true]').count()==1
    assert sensitivity.locator('tbody td').count()==3*sensitivity.locator('tbody tr').count()
    print('Guide sensitivity',sensitivity.inner_text().replace('\n',' | '),flush=True)
    assert pairs.evaluate_all("rows=>rows.every(r=>Number(r.dataset.areaError)<0.02&&JSON.parse(r.dataset.ratios).every(x=>x>0&&x<1))")
    p.click('#overlapPanel summary')
    import json,math
    for (_,value),distance in zip(shared,REFERENCE['offsets'],strict=True):
        assert abs(math.hypot(*json.loads(value))-distance)<1e-12
    assert len(set(s for s,c in shared))==1 and p.is_visible('#cutLegend')
    p.uncheck('#commonCut')
    separate=cut_metrics()
    assert p.is_hidden('#overlapPanel') and pairs.count()==0
    assert len(set(s for s,c in separate))>1 and p.is_hidden('#cutLegend')
    assert [c for s,c in shared]==[c for s,c in separate]
    assert p.inner_text('#sectionArea')==area and p.inner_text('#fullSlabCounts')==full
    p.check('#commonCut')
    assert cut_metrics()==shared and cards.first.evaluate('c=>c.toDataURL()')==original_cut
    print('Cut metrics',shared,flush=True)
    p.select_option('#sectionUp','consensus')
    p.click('#countSlab')
    assert cards.count()==3 and p.inner_text('#sectionArea')==area and p.inner_text('#fullSlabCounts')==full
    assert p.locator('#guideCheck p').count()==3
    assert p.locator('#guideCheck p').evaluate_all('rows=>rows.every(r=>r.textContent.includes("reflection allowed")&&Number.isFinite(Number(r.dataset.parity)))')
    print('Held out',p.locator('#guideCheck p').all_text_contents(),flush=True)
    p.click('#overlapPanel summary')
    p.wait_for_selector('#cutOverlap canvas')
    print('Consensus',pairs.all_text_contents(),flush=True)
    p.click('#overlapPanel summary')
    p.select_option('#sectionUp','local')
    assert context.locator('canvas').count()==0 and p.is_hidden('#contextCut')
    assert cards.count()==0
    p.click('#countSlab')
    assert p.inner_text('#sectionArea')==area and p.inner_text('#fullSlabCounts')==full
    assert p.is_hidden('#overlapPanel')
    assert cards.first.evaluate('c=>c.toDataURL()')!=original_cut
    p.select_option('#sectionUp',index=1)
    p.click('#countSlab')
    assert cards.first.evaluate('c=>c.toDataURL()')==original_cut
    p.select_option('#sectionUp','auto')
    p.click('#countSlab')
    print('Full section',full,area,captions,flush=True)
    # Atlas-derived counts are not in the repository (licence not cleared): the whole-grid totals come
    # from the locally built data/derived/atlas_convention.js, and the exact text is pinned by digest.
    totals=[CONVENTION[c]['Stomach']['code'] for c in ('CS13-836','CS18-6524','CS23-9226')]
    assert [int(part.split(' of ')[1]) for part in full.split(' / ')]==totals,full
    assert hashlib.sha256(full.encode('utf8')).hexdigest()=='db423afd0d9fd31acf0b5e9cf9dd0a0401c10158eb17974f646ab0031d4c8a99',full
    p.fill('#slabPosition','1')
    assert cards.count()==0
    assert not p.text_content('#fullSlabCounts')
    assert counts.split('Stage')[1:]!=p.inner_text('#slabCounts').split('Stage')[1:]
    p.fill('#slabPosition','0')
    assert counts==p.inner_text('#slabCounts')
    p.select_option('#axisLandmark',index=1)
    assert counts!=p.inner_text('#slabCounts')
    p.select_option('#axisLandmark',index=0)
    assert counts==p.inner_text('#slabCounts')
    p.click('#countSlab')
    assert full==p.inner_text('#fullSlabCounts')
    p.fill('#slabWidth','0.5')
    assert not p.text_content('#fullSlabCounts') and not p.text_content('#sectionArea')
    p.click('#countSlab')
    assert area==p.inner_text('#sectionArea') and full!=p.inner_text('#fullSlabCounts')
    assert counts.split('Stage')[1:]!=p.inner_text('#slabCounts').split('Stage')[1:]
    p.uncheck('#showSlab')
    assert p.is_hidden('#slabControls') and not p.text_content('#slabCounts')
    compare_image(before_axis)
    assert 'Mean of stages 13 and 18' in p.inner_text('#directional')
    p.click('#samplingEvidence summary')
    assert p.locator('#fullGridScores tbody tr:visible').count()==4
    assert p.locator('#fullGridScores tbody tr:visible').first.get_attribute('data-tissue')==p.input_value('#target')
    p.check('#allGridTissues')
    assert p.locator('#fullGridScores tbody tr:visible').count()==40
    p.uncheck('#allGridTissues')
    p.click('#samplingEvidence summary')
    assert float(p.locator('[data-direction-error]').get_attribute('data-direction-error'))>0
    initial_radial=p.locator('[data-radial-trend]').get_attribute('data-radial-trend')
    assert float(initial_radial)>0
    import os,json
    from pathlib import Path
    if os.environ.get('STAGE_SHARE_REPORT'):
        path=Path(os.environ['STAGE_SHARE_REPORT'])
        data=json.loads(path.read_bytes())
        scene=p.locator('#scene').evaluate('c=>c.toDataURL()')
        p.set_input_files('#shareFile',str(path))
        p.wait_for_selector('#predictions .specimenCard')
        p.select_option('#predictionModel','logistic')
        p.select_option('#ahead','3')
        p.check('#trainingPairs')
        assert scene==p.locator('#scene').evaluate('c=>c.toDataURL()')
        headings=['Oesophagus','Stomach','Liver','Mesonephros','Surrounding_mesenchyme_and_mesentery',
                  'Thyroid_gland','Myocardium','Heart_lumen','Neural_tube','Neural_canal']
        for k,target in enumerate(headings):
            p.select_option('#target',target)
            cards=p.locator('#predictions .specimenCard')
            assert cards.count()==3
            for j,(stage,id) in enumerate([(13,'836'),(18,'6524'),(23,'9226')]):
                card=cards.nth(j)
                assert card.get_attribute('data-specimen')==id
                expected=next(r[3][k][1] for r in data['rows'] if r[:2]==[stage,id])
                assert float(card.get_attribute('data-observed'))==expected
                enough=all(sum(s==i and f[k][0]=='matched' for s,_,_,f in data['rows'])==2
                           for i in range(stage-5,stage-2))
                assert (card.get_attribute('data-prediction') is not None)==enough
        p.select_option('#target','Stomach')
        p.click('#unlink')
        assert not p.locator('#predictions .specimenCard').count()
        bad=bytearray(path.read_bytes())
        bad[30]^=1
        p.set_input_files('#shareFile',dict(name='bad.json',mimeType='application/json',buffer=bytes(bad)))
        p.locator('#shareStatus').filter(has_text='unrecognized').wait_for()
        assert p.is_hidden('#predictionControls')
        print('PASS specimen predictions and unchanged rendering',flush=True)
    assert p.locator('.interfaces').count()==3
    for i in range(3):
        panel=p.locator('.interfaces').nth(i)
        panel.locator('summary').click()
        assert panel.locator('[data-faces]').count()>0
        print('Stomach',i,panel.locator('summary').inner_text(),flush=True)
        neighbour=panel.locator('button').first
        expected=sum(map(int,neighbour.locator('..').get_attribute('data-faces').split(',')))
        neighbour.click()
        assert f'{min(expected,2048)} of {expected} faces' in p.inner_text('#faceNote')
        assert p.evaluate("document.querySelector('#scene').getContext('2d').getImageData(0,0,1100,690).data.some((v,i,a)=>i%4===0&&v===255&&a[i+1]===82&&a[i+2]===205)")
        measurements=p.inner_text('#faceNote')
        p.locator('#exchange summary').click()
        p.select_option('#tracer','on')
        result=p.locator('#exchangeResults [data-balance]')
        assert result.count()==1 and float(result.get_attribute('data-balance'))<=1e-12
        assert 0<float(result.get_attribute('data-transfer'))<1
        p.locator('#elapsed').fill('0')
        assert float(result.get_attribute('data-transfer'))==0
        p.locator('#elapsed').fill('0.1')
        p.select_option('#tracer','network')
        assert result.locator('details div').count()==10
        assert float(result.get_attribute('data-balance'))<=1e-12
        print('Network',i,result.get_attribute('data-transfer'),flush=True)
        p.select_option('#tracer','slabs')
        assert 10<result.locator('details div').count()<=30
        assert float(result.get_attribute('data-balance'))<=1e-12
        limit=result.get_attribute('data-limit')
        print('Pooled bands',i,result.get_attribute('data-pooled'),flush=True)
        print('Bands',i,'limit',limit,'extra groups',result.get_attribute('data-split'),flush=True)
        for mode in ['0','linked','1','100']:
            p.select_option('#internalMix',mode)
            assert result.get_attribute('data-limit')==limit
            assert float(result.get_attribute('data-balance'))<=1e-12
            print('Mix',i,mode,result.get_attribute('data-transfer'),result.get_attribute('data-gap'),flush=True)
        p.select_option('#internalMix','linked')
        p.select_option('#tracer','resolved')
        assert float(result.get_attribute('data-balance'))<1e-10
        assert result.get_attribute('data-solver')=='series'
        print('Pieces',i,result.locator('details div').count(),result.get_attribute('data-transfer'),result.get_attribute('data-gap'),flush=True)
        previous=result.locator('details div').count()
        for resolution in ['6','12']:
            p.select_option('#resolution',resolution)
            count=result.locator('details div').count()
            assert count>=previous and float(result.get_attribute('data-balance'))<=1e-10
            print('Refined',i,resolution,count,result.get_attribute('data-solver'),result.get_attribute('data-transfer'),flush=True)
            previous=count
        p.select_option('#distanceRule','axial')
        for resolution in ['3','6','12']:
            p.select_option('#resolution',resolution)
            assert 'axial diffusion' in result.inner_text()
            assert float(result.get_attribute('data-balance'))<=1e-10
            if i==1:
                assert result.get_attribute('data-solver')=='chebyshev'
                pinned_in(map(int,re.findall(r'degree (\d+)',result.inner_text())),'cbfad02f9ed2a8d1e08d8f74f5303e9eb93637d47f82ab6f1c15871cf8dd0481','Chebyshev degree')
            print('Axial',i,resolution,result.get_attribute('data-solver'),result.get_attribute('data-transfer'),result.get_attribute('data-gap'),flush=True)
        p.select_option('#resolution','27')
        assert 'axial diffusion' in result.inner_text()
        assert float(result.get_attribute('data-balance'))<=1e-10
        if i==1:
            assert result.get_attribute('data-solver')=='chebyshev'
            pinned_in(map(int,re.findall(r'degree (\d+)',result.inner_text())),'cbfad02f9ed2a8d1e08d8f74f5303e9eb93637d47f82ab6f1c15871cf8dd0481','Chebyshev degree')
        print('Spatial blocks',i,result.locator('details div').count(),result.get_attribute('data-solver'),result.get_attribute('data-transfer'),result.get_attribute('data-gap'),flush=True)
        p.check('#adaptive')
        for resolution in ['216','1728']:
            p.select_option('#resolution',resolution)
            assert float(result.get_attribute('data-balance'))<=1e-10
            weighted,peak=[float(result.get_attribute('data-spatial-'+k)) for k in ['gap','max']]
            assert 0<weighted<=peak<=1
            shift,spread=[float(result.get_attribute('data-'+k)) for k in ['shift','spread']]
            assert abs(weighted**2-shift**2-spread**2)<1e-12
            regions=result.locator('[data-region]')
            assert regions.count()==10
            for field in ('volume','share'):
                assert abs(sum(regions.evaluate_all('(rows,key)=>rows.map(r=>Number(r.dataset[key]))',field))-1)<1e-10
            if i==1:
                assert float(regions.first.get_attribute('data-share'))>.9
                assert 'mesenchyme' in regions.first.text_content().lower()
            assert float(result.get_attribute('data-adaptive-balance'))<=1e-10
            assert 0<float(result.get_attribute('data-adaptive-gap'))<=1
            print("Selective",i,resolution,result.get_attribute('data-adaptive-count'),result.get_attribute('data-adaptive-gap'),flush=True)
            print("Components",i,resolution,shift,spread,flush=True)
            print('Nested',i,resolution,result.get_attribute('data-solver'),result.get_attribute('data-transfer'),weighted,peak,flush=True)
        p.uncheck('#adaptive')
        p.select_option('#distanceRule','fixed')
        p.select_option('#resolution','3')
        p.locator('#coupling').fill('0')
        assert float(result.get_attribute('data-transfer'))==0
        p.locator('#coupling').fill('0.1')
        p.select_option('#tracer','off')
        p.locator('#exchange summary').click()
        assert ' · centre (' in measurements and 'NaN' not in measurements
        assert p.evaluate("document.querySelector('#scene').getContext('2d').getImageData(0,0,1100,690).data.some((v,i,a)=>i%4===0&&v===255&&a[i+1]===255&&a[i+2]===255)")
        p.select_option('#method','rotation')
        assert p.inner_text('#faceNote')==measurements
        p.select_option('#method','pair')
        assert p.input_value('#layer')==str(i)
        assert p.input_value('#context') or p.input_value('#materials')
    p.select_option('#layer','all')
    p.select_option('#context','')
    p.select_option('#materials','')
    p.select_option('#colour','pieces')
    assert p.is_visible('#pieceNote')
    assert p.inner_text('#stats').count('Outside largest pieces')==3
    p.select_option('#colour','stage')
    for ref in range(3):
        p.select_option('#frame',str(ref))
        options=p.locator('#target option').all_text_contents()
        assert len(options)==10
        for name in options:
            p.select_option('#target',label=name)
            assert p.inner_text('#stats').count('Largest shift')==2
            assert 'Reference frame' in p.locator('article').nth(ref).inner_text()
    p.select_option('#frame','0')
    p.select_option('#target','Neural_canal')
    # The shift value is computed from the atlas files (licence not cleared), so it is not written here:
    # the largest single-omission shift must come from omitting Stomach, and selecting that omission
    # below must report the same shift.
    import re
    stomach_shift=re.search(r'Largest shift (\d+\.\d{4}) when omitting Stomach',p.inner_text('#stats'))
    assert stomach_shift,p.inner_text('#stats')
    stomach_shift=stomach_shift.group(1)
    assert 'Neural tube' not in p.inner_text('#notes')
    print(p.inner_text('#stats'),flush=True)
    assert p.inner_text('#stats').count('Axis orientation changed')==2
    p.select_option('#colour','shift')
    assert p.is_visible('#shiftKey') and p.inner_text('#stats').count('95th percentile')==2
    assert p.evaluate("document.querySelector('#scene').getContext('2d').getImageData(0,0,1100,690).data.some((v,i,a)=>i%4===0&&v===255&&a[i+1]===228&&a[i+2]===70)")
    key=p.inner_text('#shiftKey')
    stats=p.inner_text('#stats')
    image=p.locator('#scene').evaluate('c=>c.toDataURL()')
    counts=p.locator('#materials optgroup').evaluate_all('groups=>groups.map(g=>g.children.length)')
    print('Additional nonzero codes',counts,flush=True)
    named=p.locator('#materials optgroup').evaluate_all("groups=>groups.map(g=>[...g.children].filter(o=>o.text.includes(' · candidate ')).length)")
    print('Palette candidates',named,flush=True)
    pair_options=p.locator('#materials option[value^="pair/"]').all_text_contents()
    print('Matched groups',len(pair_options),flush=True)
    # Code, candidate and group counts are computed from the atlas files (licence not cleared): pinned.
    check_pin({'codes':counts,'candidates':named,'groups':len(pair_options)},
              '7abf8d09ebd3f6f036ab277ee50994a485cba5541df47c3657442a8eccd0a367','material counts')
    rankings=[]
    for i in range(len(pair_options)):
        p.select_option('#materials','pair/'+str(i))
        assert not errors,errors
        assert 'Centre separation' in p.inner_text('#materialNote')
        assert p.inner_text('#stats')==stats
        values=p.locator('#materialNote span').evaluate_all('els=>els.map(e=>({...e.dataset}))')
        assert len(values) in (2,6)
        rankings.extend(values)
    assert all(int(r['total'])==8 for r in rankings)
    print('Directions, unique nearest, stable nearest, changed nearest status',
          len(rankings),sum(r['full']=='true' for r in rankings),
          sum(r['full']=='true' and r['wins']=='8' for r in rankings),
          sum(int(r['wins'])!=(8 if r['full']=='true' else 0) for r in rankings),flush=True)
    p.locator('#benchmark summary').click()
    for spacing in ['cube','centres','edges','table']:
        p.select_option('#spacing',spacing)
        assert not p.locator('#studyResults p').count()
        p.click('#runStudy')
        scores=p.locator('#studyResults p').evaluate_all('els=>els.map(e=>JSON.parse(e.dataset.score))')
        assert len(scores)==6 and all(s['n']==scores[0]['n'] and s['robust']<=min(s['stable']) for s in scores)
        check_pin(scores[0]['n'],'ff5a1ae012afa5d4c889c50ad427aaf545d31a4fac04ffc1c4d03d403ba4250a','direction count')
        print(spacing,[(s['full'],s['stable'],s['robust']) for s in scores],flush=True)
        assert p.locator('#inspectDirection option').count()==scores[0]['n']
        print(spacing,p.inner_text('#membership'),flush=True)
        direction=p.input_value('#inspectDirection')
        k,i,j=direction.split('/')
        p.click('[data-inspect="jointProper"]')
        assert p.input_value('#materials')=='pair/'+k and p.input_value('#method')=='jointProper'
        assert p.locator('[data-direction="'+i+'/'+j+'"]').evaluate("e=>!!e.style.borderLeft")
        selected=p.locator('[data-direction="'+i+'/'+j+'"]')
        first=selected.get_attribute('data-current')
        assert p.input_value('#inspectDirection')==direction
        p.click('[data-inspect="joint"]')
        assert p.input_value('#method')=='joint' and selected.get_attribute('data-current')!=first
        p.select_option('#frame','0')
        p.select_option('#omit','')
        p.select_option('#method','pair')
        if spacing=='cube':
            check_pin([scores[0]['full'][0],scores[0]['stable'][0]],
                      'c3c443eb9231177525696a3d77e0d2f8032c1c1ad81dca6edae9108505b5cb9d','cube scores')
    p.select_option('#spacing','cube')
    p.locator('#benchmark summary').click()
    p.select_option('#materials','pair/0')
    assert 'Centre separation' in p.inner_text('#materialNote')
    assert 'NaN' not in p.inner_text('#materialNote') and p.inner_text('#stats')==stats
    assert image!=p.locator('#scene').evaluate('c=>c.toDataURL()')
    assert p.locator('#materials option[value="1/95"]').count()==0
    assert 'candidate' in p.locator('#materials option[value="1/96"]').inner_text()
    p.select_option('#materials','*')
    assert p.is_visible('#materialNote') and p.inner_text('#stats')==stats
    assert p.locator('#scene').evaluate('c=>c.toDataURL()')!=image
    p.select_option('#materials',index=2)
    assert p.inner_text('#shiftKey')==key and p.inner_text('#stats')==stats
    p.select_option('#materials','')
    assert p.is_hidden('#materialNote') and p.locator('#scene').evaluate('c=>c.toDataURL()')==image
    assert p.locator('#context option').count()==11
    assert not p.locator('#context option[value="Neural_canal"]').count()
    p.select_option('#context','Neural_tube')
    assert p.is_visible('#contextNote') and p.inner_text('#stats')==stats
    assert image!=p.locator('#scene').evaluate('c=>c.toDataURL()')
    p.select_option('#context','*')
    assert p.inner_text('#stats')==stats and p.inner_text('#shiftKey')==key
    p.select_option('#omit','Stomach')
    assert p.inner_text('#shiftKey')==key
    p.select_option('#omit','')
    p.select_option('#context','Stomach')
    p.select_option('#target','Stomach')
    assert p.input_value('#context')=='' and p.is_hidden('#contextNote')
    p.select_option('#target','Neural_canal')
    p.select_option('#colour','stage')
    assert p.is_hidden('#shiftKey')
    before=p.locator('#scene').evaluate('c=>c.toDataURL()')
    p.select_option('#omit','Stomach')
    assert 'Selected shift '+stomach_shift in p.inner_text('#stats')
    assert 'Stomach' not in p.inner_text('#notes')
    assert before!=p.locator('#scene').evaluate('c=>c.toDataURL()')
    p.select_option('#method','jointProper')
    assert 'Joint comparison' in p.inner_text('#stats') and not errors,errors
    p.select_option('#method','joint')
    assert 'Pairwise comparison' in p.inner_text('#stats')
    assert p.input_value('#omit')=='Stomach'
    assert 'Selected shift '+stomach_shift in p.inner_text('#stats')
    for method in ('proper','rotation'):
        p.select_option('#method',method)
        assert p.input_value('#omit')=='Stomach'
        assert p.inner_text('#stats').count('Pairwise comparison')==2
        assert p.inner_text('#stats').count('Selected shift')==2
    assert p.inner_text('#stats').count('Largest rotation change')==2
    assert 'orientation retained' not in p.inner_text('#stats')
    print(p.inner_text('#stats'),flush=True)
    assert p.is_disabled('#units')
    cube=p.locator('#scene').evaluate('c=>c.toDataURL()')
    for spacing in ['edges','centres','table']:
        p.select_option('#spacing',spacing)
        assert p.is_enabled('#units')
        for unit in ['shape','length']:
            p.select_option('#units',unit)
            assert p.inner_text('#stats').count('Input grid box')==3
            assert p.inner_text('#stats').count('Largest rotation change')==2
            assert p.locator('#scene').evaluate('c=>c.toDataURL()')!=cube
            assert ('assumed millimetres' in p.inner_text('#stats'))==(unit=='length')
    assert f'{amira_header.lattice(files[1]["buffer"])[2]} planes' in p.inner_text('#scaleNote')  # stage 18 grid, from its header
    assert initial_radial!=p.locator('[data-radial-trend]').get_attribute('data-radial-trend')
    print(p.inner_text('#stats'),flush=True)
    fixed=p.locator('#scene').evaluate('c=>c.toDataURL()')
    p.select_option('#sizeMatch','match')
    assert p.inner_text('#stats').count('Applied scale')==2
    assert p.inner_text('#stats').count('before omission')==2
    assert fixed!=p.locator('#scene').evaluate('c=>c.toDataURL()')
    print(p.inner_text('#stats'),flush=True)
    rigid=p.locator('#scene').evaluate('c=>c.toDataURL()')
    p.select_option('#method','regional')
    assert p.is_visible('#regionalNote')
    assert p.inner_text('#stats').count('Local correction gain')==2
    assert p.inner_text('#stats').count('Continuous rotation comparison')==2
    assert p.input_value('#omit')=='Stomach'
    assert rigid!=p.locator('#scene').evaluate('c=>c.toDataURL()')
    print(p.inner_text('#stats'),flush=True)
    stats=p.inner_text('#stats')
    wide=p.locator('#scene').evaluate('c=>c.toDataURL()')
    p.select_option('#focus','close')
    assert p.inner_text('#stats')==stats and p.locator('#scene').evaluate('c=>c.toDataURL()')!=wide
    if __import__('os').environ.get('STAGE_RENDER_CHECK')=='1':
        import base64
        print('RENDER '+base64.b64encode(p.locator('figure').screenshot(type='jpeg',quality=70)).decode(),flush=True)
    initial=p.locator('#scene').evaluate('c=>c.toDataURL()')
    for mode in ['0','1','2']:
        p.select_option('#layer',mode)
        assert p.locator('#scene').evaluate('c=>c.toDataURL()')!=initial
    p.select_option('#focus','grid')
    p.locator('#orbit').fill('-41')
    p.set_viewport_size(dict(width=375,height=840))
    p.select_option('#materials','1/96')
    assert 'candidate' in p.inner_text('#materialNote')
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.select_option('#target','Stomach')
    assert p.input_value('#omit')==''
    assert 'Selected shift' not in p.inner_text('#stats')
    p.select_option('#target','Liver')
    p.select_option('#units','length')
    # Stage 23 liver: its cells (thesis workbook comparison, atlas_convention.js) times the grid pitch of
    # each spacing model (atlas_spacing.js), as src/stage_scale.js stageVolume computes it; the share of
    # intra-embryonic volume from workbook cells T36 and D36 (thesis_volumes.js). All built locally.
    liver_cells=CONVENTION['CS23-9226']['Liver']['code']
    liver_grid=next(g for g in derived_json('sequence_grids.js') if g['case']=='CS23-9226')['dims']
    def liver_volume(model):
        pitches=derived_json('atlas_spacing.js')['cases']['CS23-9226']['pitches'][model]
        volume=liver_cells
        for n,x in zip(liver_grid,pitches,strict=True):
            volume*=(n*x/1000)/n
        return volume
    cells=derived_json('thesis_volumes.js')['cells']
    liver_share=cells['T36']/cells['D36']
    for model,expected in [(m,liver_volume(m)) for m in ('edges','centres','table')]:
        p.select_option('#spacing',model)
        item=p.locator('[data-kyoto-ratio]')
        assert item.count()==1 and p.locator('[data-original-volume]').count()==3
        assert abs(float(item.get_attribute('data-original-volume'))-expected)<1e-9
        assert abs(float(item.get_attribute('data-kyoto-ratio'))-expected/77.4)<1e-10
        assert f'{liver_cells:,}' in item.inner_text()
        assert 'Liver' in p.inner_text('#radial')
        assert 'Direction from Liver' in p.inner_text('#directional')
        print('Directional',model,p.locator('[data-direction-error]').inner_text(),flush=True)
        print('Radial liver',model,p.inner_text('#radial'),flush=True)
        comparison=p.locator('[data-liver-proportion]')
        assert comparison.count()==1
        comparison.locator('summary').click()
        # 5.31% is the Kyoto ratio of means (77.40 / 1458.40 cubic millimetres), a cited fact.
        assert f'{100*liver_share:.2f}%' in comparison.inner_text() and '5.31%' in comparison.inner_text()
        assert abs(float(comparison.get_attribute('data-liver-proportion'))-liver_share/(77.40/1458.40))<1e-12
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('Liver comparison',model,item.inner_text(),flush=True)
    p.check('#showSlab')
    p.click('#countSlab')
    assert 'assumed square millimetres' in p.inner_text('#sectionArea')
    p.uncheck('#showSlab')
    p.select_option('#units','shape')
    assert not p.locator('[data-original-volume]').count()
    assert comparison.count()==1
    p.select_option('#target','Stomach')
    assert not comparison.count()
    original_pitch=p.evaluate("atlasSpacing.cases['CS18-6524'].pitches.centres[0]")
    p.evaluate("atlasSpacing.cases['CS18-6524'].pitches.centres[0]=0")
    p.select_option('#spacing','centres')
    assert 'unavailable' in p.inner_text('#scaleNote') and not p.locator('article').count()
    p.select_option('#spacing','cube')
    assert p.is_disabled('#units') and p.locator('article').count()==3
    p.check('#showAxis')
    p.select_option('#axisLandmark',index=4)
    key=p.input_value('#axisLandmark')
    p.select_option('#focus','close')
    assert key==p.input_value('#axisLandmark')==p.input_value('#directional select')
    p.select_option('#layer','1')
    p.select_option('#target',key)
    assert key!=p.input_value('#axisLandmark')
    p.select_option('#target','Neural_canal')
    p.check('#showSlab')
    p.click('#countSlab')
    large=p.inner_text('#fullSlabCounts')
    assert cards.count()==1
    print('Single layer full section',large,flush=True)
    assert large.startswith('Stage 18') and large.endswith(f" of {CONVENTION['CS18-6524']['Neural_canal']['code']}") and large.count(' of ')==1
    p.select_option('#axisLandmark',index=(p.locator('#axisLandmark').evaluate('s=>s.selectedIndex')+1)%9)
    assert not p.text_content('#fullSlabCounts')
    p.click('#countSlab')
    contact.locator("summary").first.click()
    stress=contact.locator("details details")
    stress.locator("summary").click()
    assert stress.locator("[data-replacements]").count()==4,stress.inner_text()
    for line in stress.locator("[data-replacements]").all():
        record=json.loads(line.get_attribute("data-replacements"))
        print("Replacements",record,flush=True)
        for stage,result in zip((13,18,23),record["results"],strict=True):
            d=len(profiles[stage]["counts"])
            assert result["n"]==2*(d-2) and result["unknown"]==0
            assert result["min"]["gap"]<=result["max"]["gap"]
            for item in (result["min"],result["max"]):
                assert 1<item["plane"]<d and abs(item["plane"]-item["copy"])==1
    first=contact.locator('tbody tr').first
    pair=json.loads(first.get_attribute('data-pair'))
    first.locator('button').click()
    assert [p.input_value('#target'),p.input_value('#context')]==pair
    assert p.input_value('#layer')=='all' and p.is_visible('#scene')
    neural=contact.locator('tbody tr').filter(has_text="Neural canal / Neural tube")
    neural.locator("button").click()
    sections=p.locator(".contactSections")
    assert sections.count()==3
    middle=sections.nth(1)
    middle.locator("summary").click()
    middle.locator("[data-fractions]").wait_for(state="visible",timeout=5000)
    assert "header centres unavailable" in middle.inner_text()
    assert json.loads(middle.locator("[data-fractions]").get_attribute("data-fractions"))[1] is None
    p.evaluate("x=>atlasSpacing.cases['CS18-6524'].pitches.centres[0]=x",original_pitch)
    neural.locator("button").click()
    for stage,section in zip((13,18,23),sections.all()):
        section.locator("summary").click()
        canvas=section.locator("canvas")
        section.locator("p").filter(has_text="Plane ").wait_for(state="visible",timeout=5000)
        canvas.wait_for(state="visible",timeout=5000)
        peak=section.locator("p").inner_text()
        print("Contact plane",peak,flush=True)
        assert canvas.evaluate("""c=>{
          const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          for(let i=0;i<pixels.length;i+=4)if(pixels[i]===255)return true;
          return false;
        }""")
        slider=section.locator("input")
        record=profiles[stage]
        counts=record["counts"]
        j=counts.index(max(counts))
        assert int(slider.input_value())==j+1
        readout=section.locator("[data-fractions]")
        print("Profile",stage,readout.inner_text(),flush=True)
        def check_profile(k):
            import math
            changes=json.loads(section.locator("[data-changes]").get_attribute("data-changes"))
            for pair,m in zip(changes,("edges","centres","table"),strict=True):
                expected=record[m+"_changes"][k]
                assert all(math.isclose(x,y,abs_tol=1e-13) for x,y in zip(pair,expected,strict=True)) if expected else pair is None
            actual=json.loads(readout.get_attribute("data-fractions"))
            assert len(actual)==3 and all(math.isclose(v,record[m][k],abs_tol=1e-14)
                for v,m in zip(actual,("edges","centres","table")))
        for key,k in [(None,j),("ArrowLeft",j-1),("ArrowRight",j),("ArrowRight",j+1)]:
            if key: slider.press(key)
            check_profile(k)
        for index,m in enumerate(("edges","centres","table")):
            impacts=record[m+"_changes"]
            largest=max(max(map(abs,pair)) for pair in impacts if pair)
            section.locator("select").select_option(str(index))
            k=int(slider.input_value())-1
            assert abs(max(map(abs,impacts[k]))-largest)<1e-13
            check_profile(k)
            print("Replacement",stage,m,"peak",j+1,impacts[j],"worst",k+1,impacts[k],flush=True)
        section.locator("svg").click(position={"x":12,"y":20})
        assert int(slider.input_value())!=j+2
        check_profile(int(slider.input_value())-1)
        for key in ("Home","End"):
            slider.press(key)
            assert canvas.is_visible()
            check_profile(int(slider.input_value())-1)
            assert section.locator("p").inner_text().startswith("Plane "+slider.input_value()+" of ")
        section.locator("button").click()
        assert section.locator("p").inner_text()==peak
    p.click('#clear')
    assert not contact.text_content() and not gap.text_content()
    assert not p.text_content('#fullSlabCounts')
    assert p.is_hidden('#view') and not p.locator('article').count()
    assert not p.locator('#radial svg').count()
    assert not p.locator('#directional select').count()
    assert not p.locator('#axisLandmark option').count() and p.is_disabled('#showAxis')
    p.set_input_files('#files',[files[2]]*3)
    p.locator('#status').filter(has_text='unavailable').wait_for(timeout=15000)
    assert p.is_hidden('#view') and not errors,errors
    browser.close()
print('PASS stage comparison browser')
