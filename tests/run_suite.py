#!/usr/bin/env python3
"""Run every Node and Python test in tests/ and report each as PASS, FAIL or SKIP.

A test is reported as SKIP, never as PASS, when it could not run here for a reason
outside the code under test: no Playwright or no browser, a third-party Python
package that is not installed, no network access to the pinned atlas sources,
atlas files that were not supplied (--atlas), an input file that is not in the
repository at all (usually an output of an earlier run on those atlas files), a data folder that must be
given on the command line, a generated scenario fixture that has not been built
(see tests/generate_fixtures.py), or a third-party table that may not be
redistributed and was not fetched into data/ (python -B fetch_sources.py;
SIM_REQUIRE_LOCAL_DATA=1 makes that a FAIL).
Everything else that exits non-zero is a FAIL.

Usage:
  python -B tests/run_suite.py                 # everything
  python -B tests/run_suite.py --offline       # no browser, no network (see below)
  python -B tests/run_suite.py -k stage_pool   # only tests whose file name contains a word
  python -B tests/run_suite.py --json report.json --jobs 4 --timeout 600

--offline does not start tests whose own file names a browser or a download, and
runs every other test with the network switched off: tests/_offline_guard makes
any connection to another computer fail at once (Python through sitecustomize,
Node through NODE_OPTIONS, in the test and in any process it starts), and the
runner reports such a test as SKIP ("network blocked by --offline"). This also
catches network use inside src/, which the file-name hints alone missed.

One line is printed per test as it finishes: PASS, FAIL or SKIP, its time, and the
count so far.

Browser tests launch Microsoft Edge by default (channel "msedge"). Set
SIM_TEST_BROWSER=chrome, or SIM_TEST_BROWSER=bundled for Playwright's own Chromium,
to run them elsewhere.
"""
import argparse, json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TESTS = ROOT / "tests"
HELPERS = {"run_suite.py", "generate_fixtures.py"}
GUARD = TESTS / "_offline_guard"
PROXY_VARIABLES = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")

# Static hints, used only by --offline to decide what not to start.
BROWSER_HINT = re.compile(r"playwright")
NETWORK_HINT = re.compile(r"urlopen|urllib\.request|requests\.get|https?://[^\s\"']+\.(?:zip|am|tif|tiff|nii|gz|pdf|xls)")

# Third-party Python packages imported somewhere in src/ or tests/. A missing module
# that is not on this list is a module missing from the repository, and is a FAIL.
THIRD_PARTY = {"PIL", "bs4", "docx", "fitz", "nibabel", "numba", "numpy", "playwright",
               "requests", "scipy", "skimage", "tifffile", "xlrd", "verifier"}

# Packages named in SIM_REQUIRE_PACKAGES (comma-separated) must be present: a test
# that cannot import one is a FAIL, not a SKIP. CI sets it to "verifier" so the
# evidence receipt rebuild can never be silently skipped.
REQUIRED = {name.strip() for name in os.environ.get("SIM_REQUIRE_PACKAGES", "").split(",") if name.strip()}
# Third-party tables that may not be redistributed are fetched into the gitignored
# data/ folder by fetch_sources.py (src/local_data.py). Without them a test raises
# LocalDataMissing and is a SKIP; SIM_REQUIRE_LOCAL_DATA=1 makes that a FAIL.
REQUIRE_LOCAL_DATA = os.environ.get("SIM_REQUIRE_LOCAL_DATA") == "1"

SKIP_RULES = [
    ("network blocked by --offline", re.compile(r"network blocked by run_suite --offline")),
    ("browser unavailable", re.compile(r"No module named 'playwright'|Executable doesn't exist|BrowserType\.launch|Chromium distribution '[^']+' is not found|Looks like Playwright")),
    ("atlas data not supplied", re.compile(r"--atlas|provide two local Amira|Supply label and grayscale paths|middle_tail\.json|middle_exception_panel\.json")),
    ("generated fixture missing", re.compile(r"Cannot find module '[^']*(?:allocation|observation|middle)_[a-z0-9_]+\.json'|No such file or directory: '[^']*(?:allocation|observation|middle)_[a-z0-9_]+\.json'")),
    ("network unavailable", re.compile(r"URLError|getaddrinfo|Temporary failure in name resolution|HTTP Error 403|Tunnel connection failed|ECONNREFUSED|ENOTFOUND|fetch failed|RemoteDisconnected|ConnectionResetError")),
]


# Tests whose solo runtime exceeds any sane global timeout (measured locally:
# sequence_centres 551s, stage_full_grid 674s; specimen3512 and contact_lens
# run the full six-specimen browser matrix with atlas downloads). They verify
# hundreds of atlas-derived quantities; the override is a floor, not a target.
TIMEOUT_OVERRIDES = {
    "sequence_centres_test.py": 1200,
    "stage_full_grid_test.py": 1200,
    "specimen3512_test.py": 1800,
    "contact_lens_test.py": 1800,
}


def discover(keyword):
    files = sorted(p for p in TESTS.iterdir() if p.suffix in (".js", ".py") and p.name not in HELPERS and not p.name.startswith("_"))
    return [p for p in files if not keyword or any(k in p.name for k in keyword)]


def needs_outside(path):
    text = path.read_text(encoding="utf8", errors="replace")
    return bool(BROWSER_HINT.search(text) or NETWORK_HINT.search(text))


def local_output(output):
    """Name of a missing input file that exists nowhere in the checkout.

    Such files are outputs of runs on the private atlas volumes (for example
    envelope_large_five.json) and are not committed, so a fresh clone cannot have them.
    A missing file that does exist under another folder is a path bug, and stays a FAIL.
    """
    match = re.search(r"No such file or directory: '([^']+)'|path: '([^']+)'", output)
    if not match:
        return None
    name = Path(match.group(1) or match.group(2)).name
    if not name or any(ROOT.glob("**/" + name)):
        return None
    return name


# A reference test that reads a published source either from a local copy given on the
# command line or, with --fetch, from the publisher. Run without arguments it stops with
# this message; the runner then reruns it once with --fetch. --offline never starts these
# (their source URLs match NETWORK_HINT).
FETCH_PROMPT = re.compile(r"Supply a local [^\n]* or --fetch")


OFFLINE = False


def child_environment():
    """The tests' environment: unchanged, or with the network guard when --offline."""
    env = dict(os.environ)
    if not OFFLINE:
        return env
    env["SIM_OFFLINE"] = "1"
    env["PYTHONPATH"] = os.pathsep.join([str(GUARD)] + ([env["PYTHONPATH"]] if env.get("PYTHONPATH") else []))
    env["NODE_OPTIONS"] = (f'--require "{GUARD / "guard.js"}" ' + env.get("NODE_OPTIONS", "")).strip()
    for name in PROXY_VARIABLES:  # a proxy on this computer would otherwise relay the connection
        env.pop(name, None)
    return env


def execute(cmd, timeout):
    try:
        proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=timeout, errors="replace",
                              env=child_environment())
        return proc.returncode, proc.stdout + proc.stderr
    except subprocess.TimeoutExpired as exc:
        return None, (exc.stdout or "") + (exc.stderr or "") if isinstance(exc.stdout, str) else ""


ERROR_LINE = re.compile(r"^(?:\w+Error|AssertionError)\b")
CALL_SITE = re.compile(r"^at .*?((?:tests|src)/[^\s:()]+:\d+)")


def failure_reason(output):
    """Name the error, where it was raised and how the output ended.

    Node prints an assertion's message near the top, above its stack, and the
    last lines alone were often just "Node.js v24 ...", which hid what failed.
    """
    lines = [line.strip() for line in output.strip().splitlines() if line.strip()]
    tail = lines[-3:]
    first = next((i for i, line in enumerate(lines) if ERROR_LINE.match(line)), None)
    if first is None:
        return " | ".join(tail)[:600]
    head = [line for line in lines[first:first + 4] if not line.startswith("at ")][:3]
    where = next((m.group(1) for line in lines[first:] if (m := CALL_SITE.match(line))), None)
    parts = head + ([f"at {where}"] if where else []) + [line for line in tail if line not in head]
    return " | ".join(parts)[:600]


def run(path, timeout):
    cmd = ["node", str(path)] if path.suffix == ".js" else [sys.executable, "-B", str(path)]
    start = time.time()
    code, output = execute(cmd, timeout)
    if code not in (0, None) and FETCH_PROMPT.search(output):
        code, output = execute(cmd + ["--fetch"], max(1, timeout - int(time.time() - start)))
    seconds = round(time.time() - start, 1)
    if code == 0:
        return {"test": path.name, "status": "PASS", "seconds": seconds}
    if code is None:
        return {"test": path.name, "status": "FAIL", "reason": f"timed out after {timeout}s", "seconds": seconds}
    missing = re.search(r"No module named '([A-Za-z0-9_.]+)", output)
    if missing and missing.group(1).split(".")[0] in REQUIRED:
        return {"test": path.name, "status": "FAIL", "reason": f"required Python package not installed: {missing.group(1)}", "seconds": seconds}
    if missing and missing.group(1).split(".")[0] in THIRD_PARTY:
        return {"test": path.name, "status": "SKIP", "reason": f"Python package not installed: {missing.group(1)}", "seconds": seconds}
    if "LocalDataMissing" in output:
        if REQUIRE_LOCAL_DATA:
            return {"test": path.name, "status": "FAIL", "reason": "third-party table required but not in data/ (python -B fetch_sources.py)", "seconds": seconds}
        return {"test": path.name, "status": "SKIP", "reason": "third-party table not supplied (python -B fetch_sources.py)", "seconds": seconds}
    for reason, pattern in SKIP_RULES:
        if pattern.search(output):
            return {"test": path.name, "status": "SKIP", "reason": reason, "seconds": seconds}
    if re.search(r"sys\.argv\[\d\]", output) and "IndexError" in output:
        return {"test": path.name, "status": "SKIP", "reason": "needs a local data folder on the command line", "seconds": seconds}
    absent = local_output(output)
    if absent:
        return {"test": path.name, "status": "SKIP", "reason": f"input file not in the repository: {absent}", "seconds": seconds}
    return {"test": path.name, "status": "FAIL", "reason": failure_reason(output), "seconds": seconds}


def main():
    global OFFLINE
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-k", dest="keyword", action="append", help="only run files whose name contains this text")
    ap.add_argument("--offline", action="store_true", help="do not start tests that need a browser or the network")
    ap.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    ap.add_argument("--timeout", type=int, default=900, help="seconds per test")
    ap.add_argument("--json", help="write the per-test results to this file")
    args = ap.parse_args()
    tests = discover(args.keyword)
    OFFLINE = args.offline
    results, held = [], []
    if args.offline:
        held = [p for p in tests if needs_outside(p)]
        tests = [p for p in tests if p not in held]
        results += [{"test": p.name, "status": "SKIP", "reason": "needs browser or network (--offline)", "seconds": 0} for p in held]
    total = len(tests) + len(held)
    for p in held:
        print(f"SKIP {p.name}: needs browser or network (--offline)", flush=True)
    with ThreadPoolExecutor(args.jobs) as pool:
        futures = [pool.submit(run, p, max(args.timeout, TIMEOUT_OVERRIDES.get(p.name, 0))) for p in tests]
        for future in as_completed(futures):
            result = future.result()
            results.append(result)
            done = len(results)
            detail = f": {result['reason']}" if result["status"] != "PASS" else ""
            print(f"[{done}/{total}] {result['status']} {result['test']} ({result['seconds']}s){detail}", flush=True)
    results.sort(key=lambda r: r["test"])
    counts = {s: sum(r["status"] == s for r in results) for s in ("PASS", "FAIL", "SKIP")}
    reasons = {}
    for r in results:
        if r["status"] == "SKIP":
            reasons[r["reason"]] = reasons.get(r["reason"], 0) + 1
    print(f"\n{counts['PASS']} passed, {counts['FAIL']} failed, {counts['SKIP']} skipped of {len(results)}")
    for reason, n in sorted(reasons.items(), key=lambda x: -x[1]):
        print(f"  skipped, {reason}: {n}")
    if args.json:
        Path(args.json).write_text(json.dumps({"counts": counts, "results": results}, indent=1) + "\n", encoding="utf8")
    return 1 if counts["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
