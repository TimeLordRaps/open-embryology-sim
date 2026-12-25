#!/usr/bin/env python3
"""Regenerate the gitignored scenario fixtures (allocation_*.json, observation_*.json,
middle_*.json) that tests and pages read from src/.

These files are outputs of the generators in src/ and are not tracked in git, so a
fresh clone has none of them. This script finds, for every fixture that a test or a
source file reads, the src/ generator that produces it (either by writing the file
itself or by printing the JSON to stdout), works out which other fixtures that
generator needs, and runs the generators in dependency order.

Usage:
  python -B tests/generate_fixtures.py            # build every missing fixture
  python -B tests/generate_fixtures.py --list     # show the plan without running
  python -B tests/generate_fixtures.py --force    # rebuild even if present
  python -B tests/generate_fixtures.py NAME.json  # build one fixture and its inputs
  python -B tests/generate_fixtures.py --jobs 4   # run up to 4 generators at once
  python -B tests/generate_fixtures.py --cache-key  # print a hash of every generator input

Generators run in parallel (one per CPU by default). Two generators never run at
the same time when one of them writes a fixture the other reads or writes, or when
they are the same file, so the result is the same as running them one by one in
dependency order.
"""
import argparse, hashlib, json, os, re, subprocess, sys, time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
FIXTURE = re.compile(r"\b((?:allocation|observation|middle)_[a-z0-9_]+\.json)\b")
JSON_REQUIRE = re.compile(r"""require\(\s*["']\./([a-z0-9_]+\.json)["']\s*\)""")
MODULE_REQUIRE = re.compile(r"""require\(\s*["']\./([a-z0-9_]+)(?:\.js)?["']\s*\)""")
WRITE_LINE = re.compile(r"write", re.I)


def read(path):
    return path.read_text(encoding="utf8", errors="replace")


def needed_fixtures():
    names = set()
    for path in list((ROOT / "tests").glob("*.js")) + list((ROOT / "tests").glob("*.py")) + list(SRC.glob("*")):
        if path.is_file() and path.suffix in (".js", ".py"):
            names |= set(FIXTURE.findall(read(path)))
    return names


# Generators that need a command-line flag to write a given fixture.
ARGS = {"allocation_calendar_draw.json": ["--calendar"], "observation_blend.json": ["--blend"]}

# Fixtures whose generator is not named after them (docs/scenarios.md).
OVERRIDES = {"observation_blend.json": ("observation_switch.js", "stdout")}

# Fixtures that only come from runs on the private atlas volumes; they cannot be
# built from a fresh clone, so the tests that read them report SKIP.
ATLAS_ONLY = {
    "middle_tail.json": "src/middle_tail.py on the CS18-6524 atlas volume",
    "middle_exception_panel.json": "src/middle_exception_panel.py on the CS18-6524 atlas volume",
}


def writers():
    """Map fixture name -> (generator file, mode)."""
    found = {}
    for path in sorted(SRC.glob("*.js")):
        for line in read(path).splitlines():
            if WRITE_LINE.search(line) and "writeFile" in line:
                for name in FIXTURE.findall(line):
                    found.setdefault(name, []).append((path.name, "file"))
    plan = {}
    for name in needed_fixtures():
        if name in ATLAS_ONLY:
            continue
        if name in OVERRIDES:
            plan[name] = OVERRIDES[name]
            continue
        candidates = found.get(name, [])
        stem = name[:-5]
        # Prefer the generator whose stem matches the fixture name.
        own = [c for c in candidates if c[0] == stem + ".js"]
        if own:
            plan[name] = own[0]
        elif candidates:
            plan[name] = candidates[0]
        elif (SRC / (stem + ".js")).exists():
            text = read(SRC / (stem + ".js"))
            writes_itself = "writeFileSync" in text and 'file("json")' in text
            plan[name] = (stem + ".js", "file" if writes_itself else "stdout")
    return plan


def json_inputs(module, seen=None):
    """Fixtures that a src module needs, following its local requires."""
    seen = set() if seen is None else seen
    if module in seen or not (SRC / module).exists():
        return set()
    seen.add(module)
    text = read(SRC / module)
    inputs = set(JSON_REQUIRE.findall(text))
    for dep in MODULE_REQUIRE.findall(text):
        inputs |= json_inputs(dep + ".js", seen)
    return {i for i in inputs if FIXTURE.fullmatch(i)}


def module_closure(module, seen=None):
    """The src module plus every local module it requires, transitively."""
    seen = set() if seen is None else seen
    if module in seen or not (SRC / module).exists():
        return seen
    seen.add(module)
    for dep in MODULE_REQUIRE.findall(read(SRC / module)):
        module_closure(dep + ".js", seen)
    return seen


def touched(gen):
    """(reads, writes): fixture names a generator, or a module it requires, names
    on a line that reads or writes a file. A required module's writes count only
    when it has no `require.main === module` guard, since a guarded write does not
    run on require. Used only to keep conflicting generators apart."""
    reads, writes = set(json_inputs(gen)), set()
    for module in module_closure(gen):
        text = read(SRC / module)
        writes_on_load = module == gen or "require.main" not in text
        for line in text.splitlines():
            names = set(FIXTURE.findall(line))
            if not names:
                continue
            if "writeFile" in line or "save(" in line or "appendFile" in line:
                if writes_on_load:
                    writes |= names
            elif "readFile" in line or "existsSync" in line or JSON_REQUIRE.search(line):
                reads |= names
    return reads, writes


def cache_key(plan):
    """Hash of everything the fixtures depend on: this script, the node version,
    and every src module the generators load. CI uses it to reuse fixtures
    between runs; any change to a generator or its modules gives a new key."""
    digest = hashlib.sha256(read(Path(__file__)).encode())
    node = subprocess.run(["node", "--version"], capture_output=True, text=True)
    digest.update(node.stdout.strip().encode())
    modules = set()
    for gen, _ in set(plan.values()):
        module_closure(gen, modules)
    for module in sorted(modules):
        digest.update(module.encode() + b"\0" + (SRC / module).read_bytes() + b"\0")
    for name in sorted(plan):
        digest.update(f"{name}={plan[name]}{ARGS.get(name, [])}".encode())
    return digest.hexdigest()[:32]


def order(targets, plan):
    done, out, stack = set(), [], set()

    def visit(name):
        if name in done:
            return
        if name in stack:
            print(f"warning: dependency cycle through {name}; ordering may be incomplete")
            return
        stack.add(name)
        if name in plan:
            gen = plan[name][0]
            outputs = {n for n, (g, _) in plan.items() if g == gen}
            for dep in sorted(json_inputs(gen) - outputs):
                visit(dep)
        stack.discard(name)
        done.add(name)
        out.append(name)

    for t in sorted(targets):
        visit(t)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--timeout", type=int, default=3600, help="seconds per generator")
    ap.add_argument("--cache-key", action="store_true", help="print the fixture cache key and exit")
    ap.add_argument("--jobs", type=int, default=os.cpu_count() or 1, help="generators to run at once")
    args = ap.parse_args()
    plan = writers()
    if args.cache_key:
        print(cache_key(plan))
        return 0
    targets = set(args.names) or set(plan)
    atlas = sorted(t for t in targets if t in ATLAS_ONLY)
    for name in atlas:
        print(f"ATLAS {name}: built by {ATLAS_ONLY[name]}, not from a fresh clone")
    unknown = sorted(t for t in targets if t not in plan and t not in ATLAS_ONLY)
    if unknown:
        print("No generator found for:", ", ".join(unknown))
    sequence = [n for n in order(targets & set(plan), plan)]
    if args.list:
        for name in sequence:
            if (SRC / name).exists() and not args.force:
                continue
            gen, mode = plan[name]
            print(f"{name:45s} <- node src/{gen} {' '.join(ARGS.get(name, []))} ({mode})")
        return 0

    # One job per distinct generator invocation, in the serial order above.
    jobs, job_of = [], {}
    for name in sequence:
        gen, mode = plan[name]
        key = (gen, *ARGS.get(name, []))
        if key not in job_of:
            job_of[key] = len(jobs)
            jobs.append({"key": key, "gen": gen, "names": []})
        jobs[job_of[key]]["names"].append((name, mode))
    jobs = [j for j in jobs if args.force or any(not (SRC / n).exists() for n, _ in j["names"])]
    for j in jobs:
        j["reads"], j["writes"] = touched(j["gen"])
        j["writes"] |= {n for n, _ in j["names"]}
    # A job waits for every earlier job it conflicts with, so any order the pool
    # picks gives the same files as the serial order.
    for i, b in enumerate(jobs):
        b["after"] = {a for a in range(i) if jobs[a]["gen"] == b["gen"]
                      or jobs[a]["writes"] & (b["reads"] | b["writes"])
                      or b["writes"] & jobs[a]["reads"]}

    failed, built = [], []

    def run(job):
        gen, flags = job["gen"], list(job["key"][1:])
        names = {n for n, _ in job["names"]}
        missing = [d for d in sorted(json_inputs(gen) - names) if not (SRC / d).exists()]
        if missing:
            return [f"SKIP {n}: inputs missing {missing}" for n in sorted(names)], [], sorted(names)
        start = time.time()
        try:
            proc = subprocess.run(["node", str(SRC / gen), *flags], cwd=ROOT, capture_output=True, text=True, timeout=args.timeout)
        except subprocess.TimeoutExpired:
            return [f"TIMEOUT {n} after {args.timeout}s (node src/{gen})" for n in sorted(names)], [], sorted(names)
        if proc.returncode != 0:
            tail = proc.stderr.strip().splitlines()[-1:]
            return [f"FAIL {n} (node src/{gen}): {tail}" for n in sorted(names)], [], sorted(names)
        lines, ok, bad = [], [], []
        for name, mode in job["names"]:
            target = SRC / name
            if mode == "stdout" and not (target.exists() and proc.stdout.strip() == ""):
                text = proc.stdout.strip()
                try:
                    json.loads(text)
                except ValueError:
                    lines.append(f"FAIL {name}: node src/{gen} did not print one JSON document")
                    bad.append(name)
                    continue
                tmp = target.with_suffix(".json.tmp")
                tmp.write_text(text, encoding="utf8")
                tmp.replace(target)
            if not target.exists():
                lines.append(f"FAIL {name}: node src/{gen} finished but did not write {name}")
                bad.append(name)
                continue
            ok.append(name)
            lines.append(f"built {name} in {time.time() - start:.1f}s")
        return lines, ok, bad

    pending, running, done = set(range(len(jobs))), {}, set()
    with ThreadPoolExecutor(max_workers=max(1, args.jobs)) as pool:
        while pending or running:
            for i in sorted(pending):
                if len(running) >= max(1, args.jobs):
                    break
                if jobs[i]["after"] <= done:
                    pending.discard(i)
                    running[pool.submit(run, jobs[i])] = i
            finished, _ = wait(list(running), return_when=FIRST_COMPLETED)
            for fut in finished:
                i = running.pop(fut)
                lines, ok, bad = fut.result()
                for line in lines:
                    print(line, flush=True)
                built += ok
                failed += bad
                done.add(i)
    print(f"{len(built)} built, {len(failed)} failed, {len(unknown)} without a generator")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
