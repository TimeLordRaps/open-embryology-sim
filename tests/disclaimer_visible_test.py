"""Every page and every offline bundle shows the not-for-clinical-use notice, visibly, at the top.

The HTML is parsed (html.parser, standard library), not searched as text: the
notice must be one element with id "clinical-notice", outside <head>, <template>,
<noscript>, <script>, <style> and closed <details>, not hidden by an attribute or
an inline style on it or any element around it, and no visible text may come
before it. Its text must be the shared notice in tools/notice.html, which says
"Not for clinical use", NOT_ESTABLISHED and UNKNOWN. No stylesheet in the page
may target it. tools/apply_notice.py puts it in pages/; offline_bundle.py copies
it into the bundles.
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
INVISIBLE = {"head", "title", "script", "style", "template", "noscript", "svg"}
HIDING_STYLE = re.compile(r"display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?![.\d])|font-size\s*:\s*0(?![.\d])")


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []            # (tag, hidden)
        self.notices = []          # [text parts, hidden, inside_invisible, text_before]
        self.in_notice = 0
        self.text_before = ""
        self.styles = ""
        self._style = False

    def _hidden(self, tag, attrs):
        a = dict(attrs)
        return ("hidden" in a or a.get("aria-hidden") == "true" or bool(HIDING_STYLE.search(a.get("style") or ""))
                or (tag == "details" and "open" not in a))

    def handle_starttag(self, tag, attrs):
        hidden = self._hidden(tag, attrs) and tag != "details" or any(h for _, h in self.stack)
        closed_details = tag == "details" and "open" not in dict(attrs)
        if dict(attrs).get("id") == "clinical-notice":
            invisible = any(t in INVISIBLE for t, _ in self.stack) or any(
                t == "details" and h for t, h in self.stack)
            self.notices.append([[], hidden, invisible, self.text_before.strip()])
            self.in_notice = len(self.stack) + 1
        if tag == "style":
            self._style = True
        if tag not in VOID:
            self.stack.append((tag, hidden or closed_details))

    def handle_endtag(self, tag):
        if tag == "style":
            self._style = False
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break
        if self.in_notice and len(self.stack) < self.in_notice:
            self.in_notice = 0

    def handle_data(self, data):
        if self._style:
            self.styles += data
        if any(t in INVISIBLE for t, _ in self.stack):
            return
        if self.in_notice:
            self.notices[-1][0].append(data)
        elif not self.notices:
            self.text_before += data


def visible_text(html):
    return " ".join("".join(html).split())


canonical = Page()
canonical.feed((ROOT / "tools" / "notice.html").read_text(encoding="utf-8"))
expected = visible_text(canonical.notices[0][0])
assert expected.startswith("Not for clinical use.") and "NOT_ESTABLISHED" in expected and "UNKNOWN" in expected, expected

files = sorted((ROOT / "pages").glob("*.html")) + sorted((ROOT / "offline").glob("*.html"))
assert len(files) > 40, len(files)
# Every bundle of the offline teaching pack, and its index, must be there to be checked.
sys.path.insert(0, str(ROOT))
from offline_bundle import PACK_STEMS  # noqa: E402
missing = {f"{stem}-offline.html" for stem in PACK_STEMS} | {"index.html"}
missing -= {p.name for p in (ROOT / "offline").glob("*.html")}
assert not missing, f"offline bundles missing (python -B offline_bundle.py): {sorted(missing)}"
problems = []
for path in files:
    page = Page()
    page.feed(path.read_bytes().decode("utf-8"))
    page.close()
    name = path.relative_to(ROOT).as_posix()
    if len(page.notices) != 1:
        problems.append(f"{name}: {len(page.notices)} notices (expected 1)")
        continue
    parts, hidden, invisible, before = page.notices[0]
    if visible_text(parts) != expected:
        problems.append(f"{name}: notice text differs from tools/notice.html")
    if hidden or invisible:
        problems.append(f"{name}: notice is hidden or inside an element that is not shown")
    if before:
        problems.append(f"{name}: visible text comes before the notice: {before[:60]!r}")
    if "clinical-notice" in page.styles:
        problems.append(f"{name}: a stylesheet targets the notice")

for p in problems:
    print("FAIL", p)
print(f"{len(files) - len({p.split(':')[0] for p in problems})} of {len(files)} pages and bundles show the notice first")
if problems:
    sys.exit(1)
print(f"PASS not-for-clinical-use notice visible at the top of all {len(files)} pages and offline bundles")
