"""The dating page shows what src/crl_dating.js and src/dating_offset.js compute."""
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).parent.parent
SCANS = [
    (45, 70, {"Head Circumference": 178, "Abdominal Circumference": 148, "Femur Length": 32.6}),
    (45, 70, {"Head Circumference": 178, "Femur Length": 32.6}),
    (62.5, 98, {"Abdominal Circumference": 210}),
]
CRLS = [15, 45, 62.5, 95]  # 62.5 mm: the wider SD moves the range by a day
expected = json.loads(subprocess.check_output(["node", "-e", """
const d=require('./src/crl_dating'),o=require('./src/dating_offset');
const [crls,scans]=JSON.parse(process.argv[1]);
console.log(JSON.stringify({
 crl:crls.map(c=>{const i=d.datingInterval(c);return {...i,ga:d.formatGestation(i.days),
   from:d.formatGestation(i.low),to:d.formatGestation(i.high),
   wideFrom:d.formatGestation(i.envelopeLow),wideTo:d.formatGestation(i.envelopeHigh)}}),
 scans:scans.map(([c,s,m])=>{const r=o.datingOffset(c,s,m);
   return {...r,at:d.formatGestation(r.datedWeeks*7),best:d.formatGestation(r.datedWeeks*7+r.offsetDays)}})}));
""", json.dumps([CRLS, SCANS])], cwd=root))
IDS = {"Head Circumference": "#hc", "Abdominal Circumference": "#ac", "Femur Length": "#fl"}

with sync_playwright() as driver:
    browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER") == "bundled" else os.environ.get("SIM_TEST_BROWSER", "msedge"), headless=True)
    p = browser.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto((root/"pages/pregnancy.html").as_uri())
    p.get_by_text("Early pregnancy dating").click()
    p.wait_for_url("**/dating.html")

    for crl, want in zip(CRLS, expected["crl"]):
        p.fill("#crl", str(crl))
        assert p.inner_text("#ga") == want["ga"], (crl, p.inner_text("#ga"))
        interval = p.inner_text("#interval")
        assert f"{want['from']} to {want['to']}" in interval and f"±{want['high'] - want['days']:.1f} days" in interval, interval
        # Where the two published SD equations disagree, the wider range is shown too.
        wide = (want["wideFrom"], want["wideTo"]) != (want["from"], want["to"])
        # Look for the second sentence itself: where the two ranges match, its range text
        # is the same as the first sentence's, so the range alone proves nothing.
        assert ("disagree here" in interval) == wide, interval
        if wide:
            assert f"with the wider one the range is {want['wideFrom']} to {want['wideTo']}, about ±{want['envelopeHigh'] - want['days']:.1f} days." in interval, interval
        dot = p.locator("#crlChart circle")
        assert abs(float(dot.get_attribute("cx")) - (60 + (want["days"] - 58) * 520 / 47)) < 1e-6
        assert abs(float(dot.get_attribute("cy")) - (330 - crl * 3)) < 1e-6
        assert p.inner_text("#crlError") == ""
    # Lengths outside the standard are refused, not extrapolated.
    for crl in (14.9, 95.1):
        p.fill("#crl", str(crl))
        assert "15 to 95 mm" in p.inner_text("#crlError") and p.inner_text("#ga") == ""
        assert p.locator("#crlChart circle").count() == 0 and p.locator("#crlChart polygon").count() == 1

    for (crl, since, measurements), want in zip(SCANS, expected["scans"]):
        p.fill("#crl", str(crl))
        p.fill("#since", str(since))
        for metric, field in IDS.items():
            p.fill(field, str(measurements.get(metric, "")))
        text = p.inner_text("#offset")
        direction = "younger" if want["offsetDays"] < 0 else "older"
        assert f"at {want['at']}." in text and f"{abs(want['offsetDays']):.1f} days {direction}, at {want['best']}" in text, text
        assert f"removes {round(100 * want['explainedByDating'])}%" in text, text
        rows = [r.split("\t") for r in p.locator("#scores tbody tr").all_inner_texts()]
        assert len(rows) == len(measurements), rows
        for row, metric in zip(rows, measurements):
            z = want["z"][metric]
            assert row[1:] == [f"{z['atCrlDate']:.2f}", f"{z['atBestDate']:.2f}"], (metric, row)

    for field in IDS.values():
        p.fill(field, "")
    assert p.inner_text("#offsetError") == "Enter at least one later measurement."
    assert p.locator("#scores tbody tr").count() == 0
    p.fill("#hc", "178")
    p.fill("#since", "400")
    assert "between 14 and 40 weeks" in p.inner_text("#offsetError") and p.inner_text("#offset") == ""

    p.set_viewport_size({"width": 390, "height": 800})
    assert p.evaluate("document.documentElement.scrollWidth") <= 390
    assert not errors, errors
    browser.close()
print("PASS dating page matches crl_dating and dating_offset for", len(CRLS), "lengths and", len(SCANS), "later scans")
