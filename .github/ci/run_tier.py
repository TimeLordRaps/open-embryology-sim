#!/usr/bin/env python3
"""Run one CI tier of the test suite and write a JSON report.

The tier lists live in .github/ci/tiers.json. Each test is run and classified by
the code-under-test's own tests/run_suite.py (its run() decides PASS, FAIL or
SKIP), so CI and a local `python -B tests/run_suite.py` agree on what a result
means. This script only chooses which tests make up a tier and refuses to let a
tier pass on less than it claims:

  * a test named in the tier that is missing from the checkout is a failure;
  * a SKIP is a failure unless tiers.json lists that exact test as an expected
    skip with a reason that matches;
  * an expected skip that suddenly passes is reported, so the list stays honest.

Usage (from the repository root):
  python -B .github/ci/run_tier.py --tier quick --json quick.json
  python -B .github/ci/run_tier.py --tier offline --root path/to/sha --jobs 4
"""
import argparse, json, os, re, subprocess, sys, time, uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
TIERS = ("quick", "offline", "outside")


def load_config(path=HERE / "tiers.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def import_suite(root):
    sys.path.insert(0, str(root / "tests"))
    import run_suite
    sys.path.pop(0)
    return run_suite


def select(tier, suite, config):
    """Return (tests to run, names that are expected but missing)."""
    if tier == "quick":
        names = [t["test"] for t in config["quick"]]
        present = {p.name: p for p in suite.discover(None)}
        return [present[n] for n in names if n in present], [n for n in names if n not in present]
    network = set(config["network_tests"])
    every = suite.discover(None)
    outside = [p for p in every if suite.needs_outside(p) or p.name in network]
    if tier == "outside":
        return outside, sorted(n for n in network if n not in {p.name for p in every})
    held = {p.name for p in outside}
    return [p for p in every if p.name not in held], []


FAIL_LOG_LINES = 200


def make_execute(logs):
    """Like run_suite.execute, but keeps the whole output of every run (also of
    a timeout, whose partial output run_suite drops) so failures can be read."""
    def execute(cmd, timeout):
        name = Path(cmd[-1] if not cmd[-1].startswith("--") else cmd[-2]).name
        start = time.time()
        try:
            proc = subprocess.run(cmd, cwd=execute.root, capture_output=True, timeout=timeout)
            code, out = proc.returncode, proc.stdout + proc.stderr
        except subprocess.TimeoutExpired as exc:
            code, out = None, (exc.stdout or b"") + (exc.stderr or b"")
        text = out.decode("utf-8", errors="replace")
        if logs:
            with open(logs / (name + ".log"), "a", encoding="utf-8") as fh:
                fh.write(f"$ {' '.join(map(str, cmd))}\n# exit {code} after {time.time() - start:.1f}s\n{text}\n")
        return code, text
    return execute


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tier", choices=TIERS, required=True)
    ap.add_argument("--root", default=".", help="checkout of the code under test")
    ap.add_argument("--config", default=str(HERE / "tiers.json"))
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--timeout", type=int, default=900, help="seconds per test (run_suite overrides still apply)")
    ap.add_argument("--json", required=True, help="write the report here")
    ap.add_argument("--logs", help="keep each test's output in this folder")
    args = ap.parse_args(argv)
    root = Path(args.root).resolve()
    config = load_config(args.config)
    suite = import_suite(root)
    logs = Path(args.logs) if args.logs else None
    if logs:
        logs.mkdir(parents=True, exist_ok=True)
    execute = make_execute(logs)
    execute.root = root
    suite.execute = execute
    tests, missing = select(args.tier, suite, config)
    if args.tier == "quick":
        limits = {t["test"]: t.get("timeout", args.timeout) for t in config["quick"]}
    else:
        limits = {}
    expected = config["expected_skips"]
    started = time.time()

    def one(path):
        limit = max(limits.get(path.name, args.timeout), suite.TIMEOUT_OVERRIDES.get(path.name, 0))
        result = suite.run(path, limit)
        result["timeout"] = limit
        if result["status"] == "FAIL" and str(result.get("reason", "")).startswith("timed out"):
            result["timed_out"] = True
        print(f"{result['status']} {result['test']} ({result['seconds']}s)"
              + (f": {result.get('reason')}" if result["status"] != "PASS" else ""), flush=True)
        return result

    with ThreadPoolExecutor(max(1, args.jobs)) as pool:
        results = list(pool.map(one, tests))
    results += [{"test": n, "status": "FAIL", "reason": "expected test is missing from the checkout", "seconds": 0} for n in missing]

    unexpected, stale_expectations = [], []
    for r in results:
        allowed = expected.get(r["test"])
        if r["status"] == "SKIP":
            if args.tier == "quick" or not allowed or not re.search(allowed, r.get("reason", "")):
                r["status"] = "FAIL"
                r["reason"] = f"unexpected skip ({r.get('reason')})"
                unexpected.append(r["test"])
            else:
                r["expected_skip"] = True
        elif allowed and r["status"] == "PASS":
            stale_expectations.append(r["test"])

    results.sort(key=lambda r: r["test"])
    counts = {s: sum(r["status"] == s for r in results) for s in ("PASS", "FAIL", "SKIP")}
    sha = subprocess.run(["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True).stdout.strip()
    report = {"tier": args.tier, "sha": sha, "counts": counts, "selected": len(results),
              "unexpected_skips": unexpected, "expected_skips_that_passed": stale_expectations,
              "network": "blocked" if os.environ.get("CI_NETWORK") == "blocked" else "allowed",
              "wall_seconds": round(time.time() - started, 1), "results": results}
    Path(args.json).parent.mkdir(parents=True, exist_ok=True)
    Path(args.json).write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")
    print(f"\n[{args.tier}] {counts['PASS']} passed, {counts['FAIL']} failed, {counts['SKIP']} skipped of {len(results)}"
          f" at {sha[:12]} in {report['wall_seconds']}s")
    if logs:
        # Show each failure's own output in the job log too, not only in the
        # uploaded logs artifact, so a failure can be read from the run page.
        for r in results:
            log = logs / (r["test"] + ".log")
            if r["status"] == "FAIL" and log.exists():
                lines = log.read_text(encoding="utf-8", errors="replace").splitlines()
                tail = lines[-FAIL_LOG_LINES:]
                token = uuid.uuid4().hex  # test output must not run workflow commands
                print(f"::group::FAIL {r['test']}: last {len(tail)} of {len(lines)} lines of output")
                print(f"::stop-commands::{token}")
                print("\n".join(tail))
                print(f"::{token}::")
                print("::endgroup::")
    if not results:
        print(f"[{args.tier}] no tests selected: a tier that runs nothing is a failure")
        return 1
    return 1 if counts["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
