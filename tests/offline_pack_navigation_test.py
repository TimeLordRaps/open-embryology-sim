"""The offline teaching pack can be found around in, and its page links stay in the pack.

Standard library only; no browser, no network. Checks the files in offline/:

  * no file links a page (.html) as a GitHub source view ("github.com/.../blob/...html"):
    a link to another page must open that page, the pack's copy where there is one
    (offline_bundle.py once rewrote ../pages/X.html into such a link);
  * a link to a page of pages/ that has a copy in the pack goes to that copy;
  * every bundle has the "All pages" link back to the pack's start page, offline/index.html,
    written as ./index.html so the bundles' link fixer does not turn it into the supply desk;
  * offline/tutorial.html, TUTORIAL.md made into one page, is there, linked from the start
    page, shows its pictures from inside itself, and links back to the start page;
  * the converter that makes it handles what TUTORIAL.md uses, and refuses a missing file.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import offline_bundle  # noqa: E402

failures = 0


def check(ok: bool, label: str) -> None:
    global failures
    print(("PASS " if ok else "FAIL ") + label)
    failures += 0 if ok else 1


OUT = ROOT / "offline"
files = sorted(OUT.glob("*.html"))
blob_page = re.compile(r"""https://github\.com/[^"'\s<>]*/blob/[^"'\s<>#?]*\.html?\b""")
for path in files:
    text = path.read_text(encoding="utf-8")
    found = sorted(set(blob_page.findall(text)))
    check(not found, f"offline/{path.name} links no page as a GitHub source view {found[:3]}")
    stale = sorted(set(re.findall(r'href="\.\./pages/([A-Za-z0-9_]+)\.html', text)) & set(offline_bundle.PACK_STEMS))
    check(not stale, f"offline/{path.name} links pack pages to their pack copies, not ../pages/ {stale}")

for stem in offline_bundle.PACK_STEMS:
    text = (OUT / f"{stem}-offline.html").read_text(encoding="utf-8")
    end = text.find(offline_bundle.NOTICE_END)
    check(end >= 0 and text.startswith(offline_bundle.ALL_PAGES, end + len(offline_bundle.NOTICE_END)),
          f"offline/{stem}-offline.html has the All pages link just under the notice")
check('href="./index.html"' in offline_bundle.ALL_PAGES and "All pages" in offline_bundle.ALL_PAGES,
      "the All pages link goes to ./index.html")

index = (OUT / "index.html").read_text(encoding="utf-8")
tutorial = OUT / "tutorial.html"
check(tutorial.is_file(), "offline/tutorial.html is in the pack")
check('href="tutorial.html"' in index, "offline/index.html links the tutorial page")
check("TUTORIAL.md file in the full download" not in index, "offline/index.html no longer sends people to TUTORIAL.md")
sums = (OUT / "SHA256SUMS.txt").read_text(encoding="utf-8")
check(sums.count("  tutorial.html\n") == 1, "SHA256SUMS.txt lists tutorial.html")
page = tutorial.read_text(encoding="utf-8")
md = (ROOT / "TUTORIAL.md").read_text(encoding="utf-8")
pictures = re.findall(r"!\[[^\]]*\]\(([^)]+)\)", md)
check(len(pictures) > 0 and page.count('src="data:image/png;base64,') == len(pictures),
      f"tutorial.html carries all {len(pictures)} pictures of TUTORIAL.md inside itself")
check("docs/tutorial/img" not in page, "tutorial.html points at no picture file")
check(offline_bundle.ALL_PAGES in page, "tutorial.html links back to the start page")
for heading in re.findall(r"^## (.+)$", md, re.M):
    check(offline_bundle._inline(heading, offline_bundle.PACK_STEMS) in page, f"tutorial.html has the section {heading!r}")
check(page == offline_bundle.tutorial_page(), "tutorial.html is what offline_bundle.py builds (deterministic)")

# The converter on the Markdown TUTORIAL.md uses.
sample = """# Title

Text with **bold**, `a <code>`, [a page](pages/reference.html), [a doc](README.md),
[out of the pack](pages/allocation_growth_mixture.html) and <https://example.org/x>.

1. First
   continued.
2. Second

- One
- Two

> **Quoted** text

| A | B |
|---|---|
| `x` | y & z |

```
python -B x.py   # <kept>
```
"""
html = offline_bundle.markdown_html(sample)
for want in ('<h1 id="title">Title</h1>', "<strong>bold</strong>", "<code>a &lt;code&gt;</code>",
             '<a href="reference-offline.html">a page</a>', f'<a href="{offline_bundle.REPO_URL}README.md">a doc</a>',
             '<a href="../pages/allocation_growth_mixture.html">out of the pack</a>',
             '<a href="https://example.org/x">https://example.org/x</a>', "<li>First continued.</li>",
             "<ol>", "<ul>\n<li>One</li>\n<li>Two</li>\n</ul>", "<blockquote><p><strong>Quoted</strong> text</p></blockquote>",
             "<th>A</th><th>B</th>", "<td><code>x</code></td><td>y &amp; z</td>",
             "<pre><code>python -B x.py   # &lt;kept&gt;</code></pre>"):
    check(want in html, f"converter: {want!r}")
try:
    offline_bundle.markdown_html("[gone](docs/no_such_file.md)")
    check(False, "converter refuses a link to a missing file")
except ValueError:
    check(True, "converter refuses a link to a missing file")

print(f"{failures} failure(s)")
sys.exit(1 if failures else 0)
