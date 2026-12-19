"""Pages that compute INTERGROWTH-21st values load the equations first.

src/reference_data.js and src/serial_growth_chart.js compute their rows at load
time from src/intergrowth_size.js and stop with an error when it is missing. In a
browser page the equations must therefore be loaded, once, before either of them.
Up to the 0.3.0 integration, pages/pregnancy.html loaded reference_data.js alone
and the page stopped. Standard library only; no browser, no network.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = re.compile(r'<script\s+src="\.\./src/([A-Za-z0-9_]+\.js)"')
DEPENDENTS = ("reference_data.js", "serial_growth_chart.js")
problems, checked = [], 0
for page in sorted((ROOT / "pages").glob("*.html")):
    order = SCRIPT.findall(page.read_text(encoding="utf-8"))
    users = [name for name in DEPENDENTS if name in order]
    if not users:
        continue
    checked += 1
    if order.count("intergrowth_size.js") != 1:
        problems.append(f"{page.name}: loads intergrowth_size.js {order.count('intergrowth_size.js')} times (expected once)")
        continue
    for name in users:
        if order.index("intergrowth_size.js") > order.index(name):
            problems.append(f"{page.name}: {name} is loaded before intergrowth_size.js")
for p in problems:
    print("FAIL", p)
assert checked >= 2, checked
assert not problems, problems
print(f"PASS equations load before the INTERGROWTH-21st rows in all {checked} pages that use them")
