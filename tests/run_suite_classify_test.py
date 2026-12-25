"""tests/run_suite.py reports SKIP only when the missing input is what ended the test.

Runs small throwaway tests (written to a temporary folder) through run_suite.run() and checks
the verdicts. A failing test whose passing lines mention a missing package, the network or a
missing data file must be a FAIL; before this rule the runner matched those words anywhere in
the output and reported such a test as SKIP. A test that really ends on the missing input
(Python traceback or uncaught Node error) stays a SKIP. Standard library and Node only.
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_suite  # noqa: E402

MISSING = "data/derived/example.js not supplied (from a test; not redistributed, licence not cleared). To build it: python -B build_local_data.py"
CASES = [
    # A source site's own server error (HTTP 5xx) is not this repository's failure: SKIP when it
    # ends the test, FAIL when a check had already failed.
    ("py_server_error_test.py",
     "import urllib.error\nprint('PASS offline part')\n"
     "raise urllib.error.HTTPError('https://example.org/source', 503, 'Backend is unhealthy', None, None)\n",
     "SKIP"),
    ("py_server_error_after_fail_test.py",
     "import urllib.error\nprint('FAIL a check')\n"
     "raise urllib.error.HTTPError('https://example.org/source', 503, 'Backend is unhealthy', None, None)\n",
     "FAIL"),
    # name, source, expected status (before SIM_REQUIRE_LOCAL_DATA)
    ("py_missing_data_test.py",
     f"class LocalDataMissing(RuntimeError):\n    pass\nprint('PASS first part')\nraise LocalDataMissing({MISSING!r})\n",
     "SKIP"),
    ("js_missing_data_test.js",
     'class LocalDataMissing extends Error{constructor(m){super(m);this.name="LocalDataMissing"}}\n'
     f'console.log("PASS first part");\nthrow new LocalDataMissing({MISSING!r});\n',
     "SKIP"),
    ("py_missing_package_test.py",
     "raise ModuleNotFoundError(\"No module named 'xlrd'\")\n",
     "SKIP"),
    ("js_network_test.js",
     'console.log("PASS offline part");\nthrow Object.assign(new Error("network blocked by run_suite --offline (SIM_OFFLINE=1)"),{code:"ENETUNREACH"});\n',
     "SKIP"),
    # Passing lines name a missing input; the test then fails on an assertion: FAIL.
    ("py_mentions_then_fails_test.py",
     "print(\"PASS handled: No module named 'numpy' is optional here\")\n"
     "print('PASS handled: network blocked by run_suite --offline earlier, retried')\n"
     f"print('PASS handled: LocalDataMissing: {MISSING}')\n"
     "print('PASS handled: fetch failed once; Executable doesn\\'t exist for the other browser')\n"
     "assert 1 == 2, 'a real failure'\n",
     "FAIL"),
    ("js_mentions_then_fails_test.js",
     f'console.log("PASS handled: fetch failed once, ENOTFOUND, No module named \'numpy\', LocalDataMissing: {MISSING}");\n'
     'require("node:assert/strict").equal(1,2);\n',
     "FAIL"),
    # A check already printed FAIL: no missing input excuses it.
    ("py_fail_line_then_missing_test.py",
     f"class LocalDataMissing(RuntimeError):\n    pass\nprint('FAIL value differs')\nraise LocalDataMissing({MISSING!r})\n",
     "FAIL"),
    # A missing file that is not named in the error that ended the test: FAIL.
    ("py_file_mentioned_then_fails_test.py",
     "print(\"PASS handled: No such file or directory: 'never_committed_output.json'\")\nraise ValueError('a real failure')\n",
     "FAIL"),
]

with tempfile.TemporaryDirectory() as folder:
    problems = []
    for name, source, expected in CASES:
        path = Path(folder) / name
        path.write_text(source, encoding="utf8")
        if expected == "SKIP" and "missing_data" in name and run_suite.REQUIRE_LOCAL_DATA:
            expected = "FAIL"
        result = run_suite.run(path, 60)
        status = result["status"]
        print(("PASS" if status == expected else "MISMATCH"), name, status, result.get("reason", ""))
        if status != expected:
            problems.append(f"{name}: {status}, expected {expected}")
assert not problems, problems
print(f"PASS {len(CASES)} runner verdicts: a SKIP needs the missing input to be what ended the test")
