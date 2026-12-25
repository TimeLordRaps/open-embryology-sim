"""build_local_data.py runs each generator as it was written, without the downloads.

Checks, offline and without numpy or any built file:
- every module a generator imports (from src/ or tests/) is in the scratch copy that
  build_local_data.py makes, which holds src/ and tests/ only;
- every Node module a generator or its imports requires as "./NAME", and every script it starts
  with node, resolves (by Node's own resolver) from the folder the node process is started in.
  The folders are read from the scripts (cwd=...; none means the scratch root). A relative
  require in a `node -e` script is resolved from that folder, not from the script's file;
- a generator that reads the file it builds as a baseline gets an empty one (NO_BASELINE), and
  every other file through the normal loader;
- the summary printed with --quiet keeps the place and kind of an error but not a message that
  could hold a computed value, and the difference report gives only lengths and an offset.
"""
import ast, os, re, subprocess, sys, tempfile, textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "src"), str(ROOT)]
import build_local_data as b

LOCAL = {p.stem: p for folder in ("src", "tests") for p in (ROOT / folder).glob("*.py")}


def imports(path):
    found = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf8"))):
        if isinstance(node, ast.Import):
            found |= {a.name.split(".")[0] for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            found.add(node.module.split(".")[0])
    return found


def closure(module):
    seen, todo = set(), [module]
    while todo:
        name = todo.pop()
        if name in seen:
            continue
        seen.add(name)
        todo += [m for m in imports(LOCAL[name]) if m in LOCAL]
    return seen


def root_of(module, path, seen=()):
    """The value of a module's ROOT or root: an assignment from __file__, or an import of it."""
    tree = ast.parse(path.read_text(encoding="utf8"))
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id in ("ROOT", "root") for t in node.targets):
            text = ast.get_source_segment(path.read_text(encoding="utf8"), node.value)
            if "__file__" in text:
                return eval(text, {"Path": Path, "__file__": str(path)})
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module in LOCAL and node.module not in seen \
                and any(a.name in ("ROOT", "root") for a in node.names):
            return root_of(node.module, LOCAL[node.module], (*seen, module))
    return None


def node_calls(module):
    """(line, folder the node process starts in, script argument or None) for each node call."""
    path = LOCAL[module]
    text = path.read_text(encoding="utf8")
    base = root_of(module, path)
    for node in ast.walk(ast.parse(text)):
        if not (isinstance(node, ast.Call) and node.args and isinstance(node.args[0], ast.List)):
            continue
        items = node.args[0].elts
        if not (items and isinstance(items[0], ast.Constant) and items[0].value == "node"):
            continue
        cwd = next((k.value for k in node.keywords if k.arg == "cwd"), None)
        if cwd is None:
            folder = ROOT  # the scratch root, where build_local_data.py starts every generator
        else:
            folder = eval(ast.get_source_segment(text, cwd),
                          {"Path": Path, "__file__": str(path), "ROOT": base, "root": base})
        script = None
        if len(items) > 1 and isinstance(items[1], ast.Constant) and not str(items[1].value).startswith("-"):
            script = items[1].value
        yield node.lineno, Path(folder).resolve(), script


def resolves(folder, specifiers):
    """Node's own answer: which of these relative specifiers cannot be resolved from folder."""
    script = ("const bad=[];for(const s of JSON.parse(process.argv[1])){try{require.resolve(s)}catch(e){bad.push(s)}}"
              "console.log(JSON.stringify(bad))")
    import json
    out = subprocess.check_output(["node", "-e", script, json.dumps(sorted(specifiers))], cwd=folder, text=True)
    return json.loads(out)


generators = sorted({Path(how[0]).stem for _, kind, _, how in b.PLAN if kind == "generate"})
modules = set()
for g in generators:
    modules |= closure(g)
for m in sorted(modules):
    assert LOCAL[m].parent.name in ("src", "tests"), m  # the scratch copy holds src/ and tests/
print("PASS", len(generators), "generators import", len(modules), "local modules, all in src/ or tests/")

problems, checked = [], 0
REQUIRE = re.compile(r"""require\(\s*['"](\.{1,2}/[^'"]+)['"]\s*\)""")
for m in sorted(modules):
    calls = list(node_calls(m))
    if not calls:
        continue
    relative = set(REQUIRE.findall(LOCAL[m].read_text(encoding="utf8")))
    for line, folder, script in calls:
        wanted = set(relative) | ({"./" + script} if script else set())
        bad = resolves(folder, wanted) if wanted else []
        checked += len(wanted)
        problems += [f"{LOCAL[m].relative_to(ROOT).as_posix()}:{line}: {s} from {folder.relative_to(ROOT).as_posix() or '.'}"
                     for s in bad]
assert not problems, "Node modules that do not resolve where the node process starts:\n" + "\n".join(problems)
print("PASS", checked, "Node requires and scripts resolve from the folder their node process starts in")

# A generator that compares its result with the file it builds gets an empty baseline; other loads
# go through the loader (here: a registered file that is not built is still LocalDataMissing).
with tempfile.TemporaryDirectory() as tmp:
    work = Path(tmp)
    (work / "src").mkdir()
    (work / "tests").mkdir()
    (work / "tests" / "section_shared_test.py").write_text(textwrap.dedent("""
        class LocalDataMissing(RuntimeError):
            pass
        def load(name):
            raise LocalDataMissing(name + " not supplied")
        """), encoding="utf8")
    target = next(iter(b.NO_BASELINE))
    (work / "src" / "fake_generator.py").write_text(textwrap.dedent(f"""
        import sys
        from section_shared_test import load, LocalDataMissing
        baseline = load({target!r})
        assert baseline["any"]["1"]["name"] == {{}} and not list(baseline["any"]["1"]["name"].items())
        try:
            load("section_errors.js")
        except LocalDataMissing:
            pass
        else:
            raise AssertionError("other files must still go through the loader")
        assert sys.argv[1:] == ["--flag"], sys.argv
        print("baseline empty")
        """), encoding="utf8")
    script = str(work / "src" / "fake_generator.py")
    runner = b.NO_BASELINE_RUNNER.format(baseline=b.NO_BASELINE[target], argv=[script, "--flag"], script=script)
    env = dict(os.environ, PYTHONPATH=os.pathsep.join([str(work / "src"), str(work / "tests")]))
    out = subprocess.run([sys.executable, "-B", "-c", runner], cwd=work, env=env, capture_output=True, text=True)
    assert out.returncode == 0 and "baseline empty" in out.stdout, (out.stdout, out.stderr)
print("PASS the no-baseline runner gives", target, "an empty baseline and loads other files as usual")

work = Path("/tmp/build-x")
log = "\n".join([
    'Traceback (most recent call last):',
    f'  File "{work}/src/some_generator.py", line 12, in <module>',
    "Error: Cannot find module './helper'",
    "AssertionError: ('example', 7, [0.5, 0.25])",
])
lines = b.summary(log, work)
assert lines == ["  at src/some_generator.py:12 (<module>)", "  node: Error: Cannot find module './helper'",
                 "  AssertionError (message not shown)"], lines
assert b.summary("local_data.LocalDataMissing: data/derived/x.js not supplied", work)[-1].endswith("x.js not supplied")
assert b.summary("urllib.error.HTTPError: HTTP Error 500: ", work) == ["  urllib.error.HTTPError: HTTP Error 500: "]
assert b.summary("ValueError: 0.123456", work) == ["  ValueError (message not shown)"]
assert b.difference(b"const a=[1,2,3];\n", b"const a=[1,2,4];\n") == \
    "built 17 bytes, pinned 17 bytes, first difference at byte 13"
assert b.difference(b"abc", b"abcd") == "built 3 bytes, pinned 4 bytes, first difference at byte 3"
assert b.pinned_copy("brain_weeks.js", "HEAD") is None  # not bundled in src/ at HEAD
print("PASS --quiet summaries keep places and kinds of errors, not their values; differences are lengths and an offset")
