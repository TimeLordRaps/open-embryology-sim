"""Values not redistributed stay out of the repository and stay reachable from it.

Checks, without needing the built files:
- every file in src/derived_registry.js has a build step in build_local_data.py, and the reverse;
- no tracked file outside data/ carries a registered name under src/ (the files are only built
  into the gitignored data/derived/);
- every page script under ../data/derived/ is a registered file, and every page that loads one
  also loads the loader (src/derived_registry.js and src/derived.js) first;
- the SHA-256 printed in docs/obtaining_data.md for a transcribed file is the pinned one;
- data/derived/ is ignored by git.
When data/derived/ holds a file, it must match its pin (a different file is a FAIL)."""
import sys, pathlib, re, subprocess, hashlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "src"), str(ROOT)]
import local_data
import build_local_data

registry = local_data.derived_registry()
plan = {name: kind for name, kind, *_ in build_local_data.PLAN}
assert set(registry) == set(plan), (sorted(set(registry) ^ set(plan)))
assert len(plan) == len(build_local_data.PLAN), "a file is built twice"
for name, entry in registry.items():
    assert re.fullmatch(r"[a-z0-9_]+\.js", name), name
    assert re.fullmatch(r"[0-9a-f]{64}", entry["sha256"]), name
    assert entry["source"] in local_data.SHORT, (name, entry["source"])

tracked = subprocess.check_output(["git", "ls-files"], cwd=ROOT, text=True).split("\n")
leaked = [f for f in tracked if f and not f.startswith("data/") and pathlib.PurePosixPath(f).name in registry
          and "/src/" in "/" + f]
assert not leaked, leaked

ignored = subprocess.run(["git", "check-ignore", "-q", "data/derived/x.js"], cwd=ROOT).returncode
assert ignored == 0, "data/derived/ must be gitignored"

tag = re.compile(r'<script src="([^"]+)"></script>')
pages = sorted((ROOT / "pages").glob("*.html"))
checked = 0
for page in pages:
    sources = tag.findall(page.read_text(encoding="utf8"))
    derived = [s for s in sources if s.startswith("../data/derived/")]
    for s in derived:
        assert s[len("../data/derived/"):] in registry, (page.name, s)
        checked += 1
    if derived:
        first = sources.index(derived[0])
        for loader in ("../src/derived_registry.js", "../src/derived.js"):
            assert loader in sources[:first], (page.name, loader)

doc = (ROOT / "docs" / "obtaining_data.md").read_text(encoding="utf8")
for name, kind in plan.items():
    if kind == "transcribe":
        assert registry[name]["sha256"] in doc, name

present = 0
for name, entry in registry.items():
    path = local_data.DERIVED / name
    if path.is_file():
        assert hashlib.sha256(path.read_bytes()).hexdigest() == entry["sha256"], \
            f"FAIL data/derived/{name} differs from its pinned SHA-256"
        present += 1
print(f"{len(registry)} registered files, {checked} page tags, {present} built here")
