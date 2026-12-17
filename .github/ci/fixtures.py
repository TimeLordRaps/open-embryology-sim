#!/usr/bin/env python3
"""Trustworthy cache for the generated scenario fixtures (src/allocation_*.json,
src/observation_*.json, src/middle_*.json).

The fixtures are built by the code's own tests/generate_fixtures.py. This
script wraps it so that a cached copy is used only when it provably matches
what a fresh build would read:

  key       print the cache key. It hashes this harness, the code's
            generate_fixtures.py and its plan, the Node and Python versions, the
            runner OS, every src module a generator loads, and every repository
            file those modules name in a string literal (data files such as
            reference_data.js and page templates), which the old key missed.
  prefix    print the restore-keys prefix (same tool versions, any inputs).
  validate  check restored fixtures against the manifest written when they were
            built: the fixture's own bytes and every file its generator actually
            read, required or tested for (recorded by fixture_trace.js). A
            fixture that fails, and everything built from it, is deleted so
            the next build regenerates it. --strict fails instead of deleting.
  build     run generate_fixtures.py under the tracer, then write the manifest.

The manifest lives at src/.fixtures-manifest.json and is cached with the
fixtures.
"""
import argparse, hashlib, json, os, platform, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANIFEST = "src/.fixtures-manifest.json"
FIXTURE = re.compile(r"^(?:allocation|observation|middle)_[a-z0-9_]+\.json$")
LITERAL = re.compile(r"""["']([A-Za-z0-9_.\-/]+\.(?:js|json|html|txt|csv|tsv))["']""")
SCHEMA = 2


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def generator_module(root):
    sys.path.insert(0, str(root / "tests"))
    import generate_fixtures
    sys.path.pop(0)
    return generate_fixtures


def tools():
    node = subprocess.run(["node", "--version"], capture_output=True, text=True).stdout.strip()
    return {"node": node, "python": "%d.%d" % sys.version_info[:2], "os": f"{platform.system()}-{platform.machine()}"}


def static_inputs(root, gf):
    """Repository files a static reading says the fixtures depend on."""
    plan = gf.writers()
    modules = set()
    for gen, _ in set(plan.values()):
        gf.module_closure(gen, modules)
    files = {f"src/{m}" for m in modules}
    for m in sorted(modules):
        text = (root / "src" / m).read_text(encoding="utf-8", errors="replace")
        for lit in LITERAL.findall(text):
            name = Path(lit).name
            if FIXTURE.match(name):
                continue
            for where in (root / "src" / lit, root / "src" / name, root / "pages" / name, root / lit):
                if where.is_file() and root in where.resolve().parents:
                    files.add(where.resolve().relative_to(root).as_posix())
                    break
    return plan, sorted(files)


def key(root):
    gf = generator_module(root)
    plan, files = static_inputs(root, gf)
    t = tools()
    digest = hashlib.sha256()
    for part in (HERE / "fixtures.py", HERE / "fixture_trace.js", root / "tests" / "generate_fixtures.py"):
        digest.update(part.read_bytes() + b"\0")
    digest.update(json.dumps({k: list(v) + gf.ARGS.get(k, []) for k, v in sorted(plan.items())}, sort_keys=True).encode())
    for f in files:
        digest.update(f.encode() + b"\0" + (root / f).read_bytes() + b"\0")
    return f"{prefix(t)}{digest.hexdigest()[:32]}", files


def prefix(t=None):
    t = t or tools()
    return f"fixtures-v{SCHEMA}-{t['os']}-node{t['node']}-py{t['python']}-"


def present(root):
    return sorted(p.name for p in (root / "src").glob("*.json") if FIXTURE.match(p.name))


def validate(root, strict=False, report_path=None):
    manifest_path = root / MANIFEST
    have = present(root)
    problems = {}
    if not have:
        print("validate: no restored fixtures (cold build)")
        return write_report(report_path, {"restored": 0, "valid": 0, "invalid": {}, "state": "cold"}, 0)
    if not manifest_path.exists():
        problems = {n: "no fixture manifest was restored" for n in have}
    else:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("schema") != SCHEMA or manifest.get("tools") != tools():
            problems = {n: f"built with {manifest.get('tools')}, running {tools()}" for n in have}
        else:
            entries = manifest["fixtures"]
            for n in have:
                e = entries.get(n)
                if not e:
                    problems[n] = "not in the manifest"
                elif sha(root / "src" / n) != e["sha256"]:
                    problems[n] = "fixture bytes differ from the manifest"
                elif not e.get("inputs"):
                    problems[n] = "manifest has no recorded inputs"
            changed = True
            while changed:  # a fixture built from an invalid fixture is invalid too
                changed = False
                for n in have:
                    if n in problems:
                        continue
                    sibling = next((m for m in problems if m in entries and m != n
                                    and entries[m]["generator"] == entries[n]["generator"]), None)
                    if sibling:  # built by the same generator run as an invalid fixture
                        problems[n] = f"built together with invalid {sibling}"
                        changed = True
                        continue
                    for rel, digest in entries[n]["inputs"].items():
                        name = Path(rel).name
                        if FIXTURE.match(name) and name in problems:
                            problems[n] = f"input {name} is invalid"
                        else:
                            target = root / rel
                            now = sha(target) if target.is_file() else None
                            if now != digest:
                                problems[n] = f"input {rel} changed since the fixture was built"
                        if n in problems:
                            changed = True
                            break
    for n, why in sorted(problems.items()):
        print(f"INVALID {n}: {why}")
    valid = len(have) - len(problems)
    state = "warm" if not problems else ("partial" if valid else "rejected")
    print(f"validate: {len(have)} restored, {valid} valid, {len(problems)} invalid ({state})")
    if strict and problems:
        print("validate --strict: a restored fixture failed validation")
        return write_report(report_path, {"restored": len(have), "valid": valid, "invalid": problems, "state": state}, 1)
    for n in problems:
        (root / "src" / n).unlink()
    return write_report(report_path, {"restored": len(have), "valid": valid, "invalid": problems, "state": state}, 0)


def write_report(path, data, code):
    if path:
        Path(path).write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    return code


def build(root, jobs, report_path=None):
    gf = generator_module(root)
    plan = gf.writers()
    before = set(present(root))
    trace = Path(tempfile.mkdtemp(prefix="fixture-trace-"))
    env = dict(os.environ, FIXTURE_TRACE_DIR=str(trace),
               NODE_OPTIONS=(os.environ.get("NODE_OPTIONS", "") + f" --require {HERE / 'fixture_trace.js'}").strip())
    start = time.time()
    proc = subprocess.run([sys.executable, "-B", "-u", str(root / "tests" / "generate_fixtures.py"), "--jobs", str(jobs)],
                          cwd=root, env=env)
    seconds = round(time.time() - start, 1)
    # Group every traced read by the node process (pid) it came from; worker
    # threads share their parent's pid, so a worker's reads count for its generator.
    by_pid = {}
    for f in trace.glob("*.jsonl"):
        pid = f.name.split("-")[0]
        rec = by_pid.setdefault(pid, {"argv": None, "files": set(), "writes": set()})
        for line in f.read_text(encoding="utf-8").splitlines():
            item = json.loads(line)
            if "argv" in item and item["argv"]:
                rec["argv"] = item["argv"]
            for kind in ("read", "exists", "write"):
                if kind in item:
                    p = Path(item[kind])
                    if root in p.parents:
                        rec["writes" if kind == "write" else "files"].add(p.relative_to(root).as_posix())
    shutil.rmtree(trace, ignore_errors=True)
    inputs_of, writer_of = {}, {}
    for rec in by_pid.values():
        if rec["argv"]:
            cmd = tuple(Path(rec["argv"][0]).name if i == 0 else a for i, a in enumerate(rec["argv"]))
            inputs_of.setdefault(cmd, set()).update(rec["files"])
            for w in rec["writes"]:
                writer_of.setdefault(w, cmd)
    path = root / MANIFEST
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    entries = old.get("fixtures", {}) if old.get("schema") == SCHEMA and old.get("tools") == tools() else {}
    built_now = [n for n in present(root) if n not in before]
    orphans = []
    for n in built_now:
        if n in plan:  # a planned output
            gen, _mode = plan[n]
            cmd = (gen, *gf.ARGS.get(n, []))
        elif f"src/{n}" in writer_of:  # a side output, written by another fixture's generator
            cmd = writer_of[f"src/{n}"]
        else:
            orphans.append(n)
            continue
        files = set(inputs_of.get(cmd, set()))
        files.discard(f"src/{n}")  # its own output (stdout fixtures are written by the wrapper)
        entries[n] = {"generator": " ".join(["node", "src/" + cmd[0], *cmd[1:]]),
                      "sha256": sha(root / "src" / n),
                      "inputs": {f: (sha(root / f) if (root / f).is_file() else None) for f in sorted(files)}}
    entries = {n: e for n, e in entries.items() if (root / "src" / n).exists()}
    path.write_text(json.dumps({"schema": SCHEMA, "tools": tools(), "fixtures": entries}, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    untraced = [n for n in built_now if n not in entries or not entries[n]["inputs"]]
    print(f"build: {len(built_now)} built in {seconds}s, {len(before)} reused, {len(entries)} in manifest"
          + (f", {len(untraced)} with no traced inputs: {untraced}" if untraced else ""))
    write_report(report_path, {"built": len(built_now), "reused": len(before), "seconds": seconds,
                               "exit": proc.returncode, "untraced": untraced}, 0)
    return proc.returncode or (1 if untraced else 0)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["key", "prefix", "inputs", "validate", "build"])
    ap.add_argument("--root", default=".")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--strict", action="store_true")
    ap.add_argument("--report")
    args = ap.parse_args(argv)
    root = Path(args.root).resolve()
    if args.command == "key":
        print(key(root)[0])
    elif args.command == "prefix":
        print(prefix())
    elif args.command == "inputs":
        print("\n".join(key(root)[1]))
    elif args.command == "validate":
        return validate(root, args.strict, args.report)
    else:
        return build(root, args.jobs, args.report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
