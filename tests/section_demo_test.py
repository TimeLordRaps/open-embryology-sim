from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    b=driver.chromium.launch(headless=True)
    p=b.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(Path('pages/anatomy.html').resolve().as_uri()+'#gapDemo')
    frame=lambda:p.locator('#demoPathCanvas').evaluate("e=>e.toDataURL()")
    status=lambda:p.inner_text('#demoPathSceneStatus')
    assert p.is_visible('#demoPathScene') and 'UNKNOWN' in status(),errors
    initial=frame(),status()
    p.locator('#demoPathStep').press('End')
    assert '· CONNECTED ·' in status() and '9 of 9' in status(),status()
    p.select_option('#gapChoice','broken')
    assert initial==(frame(),status())
    p.locator('#demoPathStep').press('End')
    assert 'DISCONNECTED' in status() and '0% to 0%' in status(),status()
    before=frame(),status()
    p.uncheck('#demoPathUnits')
    assert frame()!=before[0] and status()==before[1]
    p.select_option('#gapChoice','whole')
    p.check('#demoPathUnits')
    p.locator('#demoPathStep').fill('3')
    for width in [390,1100]:
        p.set_viewport_size(dict(width=width,height=900))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert p.evaluate('new Set([...document.querySelectorAll("[id]")].map(x=>x.id)).size===document.querySelectorAll("[id]").length')
    p.click('#reconstruct')
    assert p.is_hidden('#demoPathScene') and p.is_hidden('#pathScene')
    assert not errors,errors
    b.close()
print('PASS paired demonstration')
