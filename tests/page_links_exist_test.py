"""Every relative link in pages/ and offline/ leads to a file that exists.

Parses each page (html.parser) and checks every relative href and src: a page's
link must resolve to a file in the repository, a bundle's link to a file in the
offline teaching pack or, for the larger exercises left out of the pack, in the
repository's pages/ folder. A script in data/derived/ (values whose licence is not
cleared, built by the user with build_local_data.py) need not exist, but must be
pinned in src/derived_registry.js. Links that scripts write as they run are checked
too: every page name a script puts in an href ("encounter.html?case=..."), in
pages/ and inside the bundles, must exist, and every bundle carries the small
script that points such links at the pack. Links that offline_bundle.py turned
into GitHub addresses must name a file that is in the repository.

Standard library only; no browser, no network.
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from offline_bundle import PACK_STEMS, REPO_URL  # noqa: E402
sys.path.insert(0, str(ROOT / "src"))
from local_data import DERIVED, derived_registry  # noqa: E402

EXTERNAL = re.compile(r"^(?:[a-z][a-z0-9+.-]*:|//|#)", re.I)
SCRIPT_HREF = re.compile(r"""href\s*=\s*\\?["']([A-Za-z0-9_]+)\.html(?=[?#"'\\])""")


class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.scripts, self.script_text, self._in_script = [], [], [], False

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ("href", "src") and value:
                self.links.append((tag, key, value))
            if tag == "script" and key == "src" and value:
                self.scripts.append(value)
        self._in_script = tag == "script"

    def handle_endtag(self, tag):
        if tag == "script":
            self._in_script = False

    def handle_data(self, data):
        if self._in_script:
            self.script_text.append(data)


def parse(path):
    links = Links()
    links.feed(path.read_bytes().decode("utf-8"))
    links.close()
    return links


problems = []
checked = 0
pages = sorted((ROOT / "pages").glob("*.html"))
bundles = sorted((ROOT / "offline").glob("*.html"))
for path in pages + bundles:
    name = path.relative_to(ROOT).as_posix()
    doc = parse(path)
    for tag, key, value in doc.links:
        if value.startswith(REPO_URL):
            target = ROOT / unquote(value[len(REPO_URL):].split("#")[0].split("?")[0])
            checked += 1
            if not target.is_file():
                problems.append(f"{name}: <{tag} {key}> {value} names a file that is not in the repository")
            continue
        if EXTERNAL.match(value):
            continue
        rel = unquote(value.split("#")[0].split("?")[0])
        if not rel:
            continue
        checked += 1
        target = (path.parent / rel).resolve()
        if target.parent == DERIVED.resolve():
            # Built on the user's computer (build_local_data.py), never in the repository:
            # the name must be a pinned derived file, and it may be absent.
            if target.name not in derived_registry():
                problems.append(f"{name}: <{tag} {key}=\"{value}\"> is not a pinned file of src/derived_registry.js")
            continue
        if not target.is_file():
            problems.append(f"{name}: <{tag} {key}=\"{value}\"> does not exist")
    # Page names that scripts write into links as they run.
    text = "".join(doc.script_text)
    for src in doc.scripts:
        if not EXTERNAL.match(src) and (path.parent / src).is_file():
            text += (path.parent / src).read_text(encoding="utf-8")
    for stem in sorted(set(SCRIPT_HREF.findall(text))):
        checked += 1
        if path.parent.name == "offline":
            ok = stem.endswith("-offline") and (path.parent / f"{stem}.html").is_file() \
                or stem in PACK_STEMS or (ROOT / "pages" / f"{stem}.html").is_file()
        else:
            ok = (path.parent / f"{stem}.html").is_file()
        if not ok:
            problems.append(f"{name}: a script links {stem}.html, which does not exist")
    # Bundles of pages/ (not the pack's index.html or tutorial.html, which no script writes links into).
    if path.parent.name == "offline" and path.name.endswith("-offline.html") and "MutationObserver" not in text:
        problems.append(f"{name}: no script that points links written later at the offline pack")

for p in problems:
    print("FAIL", p)
if problems:
    sys.exit(1)
print(f"PASS {checked} relative links in {len(pages)} pages and {len(bundles)} offline files all resolve")
