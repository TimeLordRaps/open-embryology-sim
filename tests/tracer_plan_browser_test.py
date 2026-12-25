import os
from pathlib import Path
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":820,"height":800})
    # Include the whole document before extracting the fast fixture. A duplicate
    # identifier outside the panel can redirect the real viewer's event bindings.
    page=browser.new_page()
    page.goto(Path("pages/stage_view.html").resolve().as_uri())
    ids=page.locator("[id]").evaluate_all("nodes=>nodes.map(n=>n.id)")
    assert len(ids)==len(set(ids)),sorted({i for i in ids if ids.count(i)>1})
    assert page.locator("p#s15Budget").count()==1
    html=Path("pages/stage_view.html").read_text(encoding="utf8")
    js=Path("src/specimen3512.js").read_text(encoding="utf8")
    p.set_content(html[html.index("<style>"):html.index("</style>")+8]+"</head><body><main>"+html[html.index('<div class="controls">',html.index('The first two readings measure')):html.index('<p id="s15Score"')]+"</main></body>")
    p.add_script_tag(path="src/stage_network.js")
    p.add_script_tag(content="""const el=id=>document.getElementById("s15"+id);
    const playback={ensemble:{rows:[.48,.52].map(x=>({weight:.5,inventory:[x,x,x],remaining:x}))}};
    """+js[js.index(" function sensorRows("):js.index(" function updateForecast()")]+"updatePlan();")
    out=p.locator("#s15Plan")
    print(out.inner_text())
    assert "Largest affordable" in out.inner_text()
    p.locator("#s15Planner").screenshot(path="tracer_plan_preview.png")
    def fill(field,value):
        p.locator("#s15"+field).fill(value)
    fill("PlanBudget","0")
    assert "No affordable" in out.inner_text()
    fill("CostQ","0")
    assert "Largest affordable reduction · Quarter-time" in out.inner_text()
    fill("PlanBudget","3")
    fill("AccessQ","0")
    fill("AccessH","0")
    assert "No affordable" in out.inner_text()
    fill("AccessH","")
    assert "Enter whole" in out.inner_text()
    fill("AccessH","90")
    p.select_option("#s15Later","1")
    p.evaluate("updatePlan()")
    assert "No future" in out.inner_text()
    # Last: the real viewer binds the planner only once its six-stage grid catalogue has loaded
    # from data/derived/ (without it the panel stays off, and the test ends here as SKIP).
    require_panel("specimen3512.js","Six-stage grid catalogue")
    assert page.locator("input#s15PlanBudget").evaluate("n=>typeof n.oninput==='function'")
    page.close()
    browser.close()


