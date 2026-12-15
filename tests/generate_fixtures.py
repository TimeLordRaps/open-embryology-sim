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
"""
import argparse, json, re, subprocess, sys, time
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
    args = ap.parse_args()
    plan = writers()
    targets = set(args.names) or set(plan)
    atlas = sorted(t for t in targets if t in ATLAS_ONLY)
    for name in atlas:
        print(f"ATLAS {name}: built by {ATLAS_ONLY[name]}, not from a fresh clone")
    unknown = sorted(t for t in targets if t not in plan and t not in ATLAS_ONLY)
    if unknown:
        print("No generator found for:", ", ".join(unknown))
    sequence = [n for n in order(targets & set(plan), plan)]
    failed, built, ran = [], [], set()
    for name in sequence:
        gen, mode = plan[name]
        target = SRC / name
        if target.exists() and not args.force:
            continue
        if args.list:
            print(f"{name:45s} <- node src/{gen} {' '.join(ARGS.get(name, []))} ({mode})")
            continue
        outputs = {n for n, (g, _) in plan.items() if g == gen}
        missing = [d for d in json_inputs(gen) - outputs if not (SRC / d).exists()]
        if missing:
            print(f"SKIP {name}: inputs missing {missing}")
            failed.append(name)
            continue
        flags = ARGS.get(name, [])
        if (gen, *flags) in ran and target.exists():
            continue
        start = time.time()
        try:
            proc = subprocess.run(["node", str(SRC / gen), *flags], cwd=ROOT, capture_output=True, text=True, timeout=args.timeout)
        except subprocess.TimeoutExpired:
            print(f"TIMEOUT {name} after {args.timeout}s (node src/{gen})")
            failed.append(name)
            continue
        ran.add((gen, *flags))
        if proc.returncode != 0:
            print(f"FAIL {name} (node src/{gen}): {proc.stderr.strip().splitlines()[-1:] }")
            failed.append(name)
            continue
        if mode == "stdout" and not (target.exists() and proc.stdout.strip() == ""):
            text = proc.stdout.strip()
            try:
                json.loads(text)
            except ValueError:
                print(f"FAIL {name}: node src/{gen} did not print one JSON document")
                failed.append(name)
                continue
            tmp = target.with_suffix(".json.tmp")
            tmp.write_text(text, encoding="utf8")
            tmp.replace(target)
        if not target.exists():
            print(f"FAIL {name}: node src/{gen} finished but did not write {name}")
            failed.append(name)
            continue
        built.append(name)
        print(f"built {name} in {time.time() - start:.1f}s")
    if not args.list:
        print(f"{len(built)} built, {len(failed)} failed, {len(unknown)} without a generator")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
