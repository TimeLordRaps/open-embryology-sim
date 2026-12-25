"""Hold real worker results and deliver them out of order on a synthetic grid."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / 'pages' / 'stage_view.html').resolve().as_uri())
    page.evaluate("""()=>{
      const Original=Worker;
      window.pending=[];window.stopped=[];window.launched=0;
      window.Worker=class extends Original {
        constructor(url){super(url);this.serial=++window.launched}
        set onmessage(fn){super.onmessage=e=>pending.push(()=>fn(e))}
        terminate(){stopped.push(this.serial);super.terminate()}
      };
      const runs={used:4,blocks:[Uint32Array.of(0,2,6,2)]};
      const plane={stage:13,section:{dims:[2,2,2],extent:[2,2,2]},
        tissues:[{key:'Example',code:1,runs}]};
      const panel=assemblyPanel(plane,['#76e6d6']);
      document.body.prepend(panel);panel.open=true;
    }""")
    panel=page.locator('.assembly')
    canvas=panel.locator('canvas').first
    manual=panel.get_by_role('button',name='Trace original grid at this angle')
    auto=panel.get_by_role('button',name='Auto trace after movement')
    stop=panel.get_by_role('button',name='Stop automatic tracing')
    state=panel.locator('.trace-status')
    auto.click()
    page.wait_for_function('()=>pending.length===1')
    canvas.evaluate("""c=>{
      for(const key of ['ArrowRight','ArrowLeft','ArrowUp','Home'])
        c.dispatchEvent(new KeyboardEvent('keydown',{key}));
    }""")
    page.wait_for_function('()=>pending.length===2')
    assert page.evaluate('launched===2&&stopped.includes(1)')
    page.evaluate('pending[1]()')
    assert 'Automatic refresh active' in state.inner_text()
    original=canvas.evaluate('c=>c.toDataURL()')
    panel.get_by_role('button',name='Clear selection').click()
    page.wait_for_function('()=>pending.length===3')
    page.evaluate('pending[2]()')
    assert state.inner_text().startswith('0 first hits')
    blank=canvas.evaluate('c=>c.toDataURL()')
    assert blank!=original
    page.evaluate('pending[0]()')
    assert canvas.evaluate('c=>c.toDataURL()')==blank
    assert state.inner_text().startswith('0 first hits')
    panel.get_by_role('button',name='Ten shared candidates').click()
    page.wait_for_function('()=>pending.length===4')
    stop.click()
    page.evaluate('pending[3]()')
    assert manual.is_visible() and not state.inner_text()
    auto.click()
    stop.click()
    page.wait_for_timeout(400)
    assert page.evaluate('launched===4')
    auto.click()
    page.wait_for_function('()=>pending.length===5')
    panel.evaluate('el=>el.remove()')
    page.wait_for_function('()=>stopped.includes(5)')
    assert not errors,errors
    browser.close()
print('PASS coalesced changes, stale replies, cancellation before and after launch, detached viewer')
