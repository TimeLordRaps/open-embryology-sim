from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,base64
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport={"width":900,"height":950})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/serial_growth.html").resolve().as_uri())
    require_panel("brain_atlas.js","Fetal brain atlas panel")  # the panel stays off without its CHN files
    p.select_option("#atlasAge","30")
    p.click("#atlasLoad")
    p.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
    p.click("#scalePanel summary")
    p.select_option("#scaleHorizon","4")
    assert "Week 30 → 34" in p.inner_text("#scaleStatus")
    assert "Week 34 check" in p.inner_text("#scaleBand"),p.inner_text("#scaleBand")
    def image(key):
        return p.locator("#"+key).evaluate("c=>c.toDataURL()")
    original=image("scaleOriginal")
    future=image("scaleLater")
    assert original==image("atlasSurface") and future!=original
    p.check("#scaleLocal")
    assert "proposed cell changes accepted" in p.inner_text("#scaleStatus")
    assert image("scaleOriginal")==original and image("scaleLater")!=future
    p.uncheck("#scaleLocal")
    assert image("scaleLater")==future
    p.check("#scaleLocal")
    local=image("scaleLater")
    p.check("#scaleAxis")
    assert p.is_disabled("#scaleLocal") and p.is_disabled("#regionalBand")
    assert p.is_visible("#bandSlice") and "Separate axes · Historical" in p.inner_text("#scaleBand")
    assert image("scaleOriginal")==original and image("scaleLater") not in (local,future)
    assert p.inner_text("#scaleStatus").count("×")==3
    p.select_option("#atlasCode","5")
    assert p.is_hidden("#sideControls")
    p.select_option("#scaleHorizon","1")
    assert "Week 30 → 31" in p.inner_text("#scaleStatus")
    p.select_option("#scaleHorizon","4")
    assert p.is_visible("#exchangeControls")
    p.check("#scaleExchange")
    assert "Ventricular exchanges" in p.inner_text("#scaleStatus")
    assert p.is_visible("#bandSlice") and p.is_disabled("#scaleLocal")
    assert "Ventricular exchanges · Historical" in p.inner_text("#scaleBand")
    ventricular=image("scaleLater")
    p.select_option("#atlasCode","0")
    assert image("scaleLater")==future
    p.uncheck("#scaleAxis")
    assert p.is_hidden("#exchangeControls")
    p.uncheck("#scaleLocal")
    p.select_option("#atlasCode","5")
    assert image("scaleLater")!=ventricular
    p.check("#scaleAxis")
    assert image("scaleLater")==ventricular
    p.uncheck("#scaleExchange")
    p.uncheck("#scaleAxis")
    p.check("#scaleLocal")
    p.select_option("#atlasCode","0")
    assert p.is_checked("#scaleLocal") and image("scaleLater")==local
    assert p.is_visible("#bandSlice") and p.is_enabled("#regionalBand")
    if "--preview" in sys.argv:
        print(base64.b64encode(p.locator("#scalePanel").screenshot(type="jpeg",quality=65)).decode())
    p.locator("#atlasYaw").fill("80")
    assert image("scaleOriginal")==image("atlasSurface")!=original and image("scaleLater")!=future
    p.select_option("#atlasCode","6")
    assert image("scaleOriginal")==image("atlasSurface")
    assert "Week 34 check" in p.inner_text("#scaleBand")
    p.select_option("#atlasCode","4")
    assert "UNKNOWN" in p.inner_text("#scaleBand")
    p.select_option("#atlasCode","6")
    assert "Forecast to later" in p.inner_text("#scaleBand") and "UNKNOWN" not in p.inner_text("#scaleBand")
    p.evaluate("delete tissueBands.reverse[4][30][6][1]")
    p.uncheck("#scaleLocal")
    assert "UNKNOWN" not in p.inner_text("#scaleBand")
    p.check("#scaleLocal")
    assert "Forecast to later · UNKNOWN" in p.inner_text("#scaleBand")
    assert "Later to forecast · UNKNOWN" not in p.inner_text("#scaleBand")
    p.evaluate("tissueBands.pins[0]='wrong'")
    p.select_option("#atlasCode","1")
    assert "Missing or inconsistent evidence" in p.inner_text("#scaleBand") and p.is_visible("#scaleViews")
    p.select_option("#atlasAge","38")
    assert not p.inner_text("#scaleBand")
    assert p.is_hidden("#scaleViews") and "UNKNOWN" in p.inner_text("#scaleStatus")
    assert not errors,errors
    b.close()
