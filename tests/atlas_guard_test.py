"""SIM_NO_ATLAS=1 keeps the de Bakker atlas off the machine, and nothing else.

Every GitHub Actions job sets SIM_NO_ATLAS=1 (.github/workflows/ci.yml): the atlas files
are CC BY-NC-ND 4.0 and are read only on the user's own computer. Checked here, without
reaching any host:
- tests/_offline_guard refuses the atlas site (and every name under 3dembryo.nl) in Python
  and in Node, with its own message, also when a proxy is set;
- it refuses no other host when only SIM_NO_ATLAS=1 is set (the name check, not a lookup);
- tests/run_suite.py puts the guard in front of every test when SIM_NO_ATLAS=1, and reports a
  test that ended on the guard's message as SKIP, but a test that printed FAIL as FAIL;
- build_local_data.py with SIM_NO_ATLAS=1 keeps every atlas file off (KEPT OFF, not a failure),
  keeps the CHN, thesis-workbook, Table S1 and cited files, and runs its scripts behind the guard.
"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUARD = ROOT / "tests" / "_offline_guard"
sys.path[:0] = [str(ROOT), str(ROOT / "tests"), str(ROOT / "src")]
failures = 0


def check(ok, label):
    global failures
    print(("PASS " if ok else "FAIL ") + label, flush=True)
    failures += not ok


base = {k: v for k, v in os.environ.items() if k not in ("SIM_OFFLINE", "SIM_NO_ATLAS")}
env = {**base, "SIM_NO_ATLAS": "1", "PYTHONPATH": str(GUARD),
       "HTTP_PROXY": "http://127.0.0.1:9", "http_proxy": "http://127.0.0.1:9", "HTTPS_PROXY": "http://127.0.0.1:9"}
probe = (
    "import os, urllib.request\n"
    "import sitecustomize as g\n"
    "print('no_proxy', os.environ.get('no_proxy'))\n"
    "print('other host refused:', g.refusal('example.org'), g.refusal('3dembryo.nl.example.org'))\n"
    "print('atlas names refused:', all(g.refusal(h) for h in ('3datlas.3dembryo.nl', '3DATLAS.3dembryo.nl.', '3dembryo.nl', b'3datlas.3dembryo.nl')))\n"
    "for url in ('http://3datlas.3dembryo.nl/3DAtlas_CS13-836-labels-v2016-01.am', 'https://www.3dembryo.nl/'):\n"
    "    try:\n"
    "        urllib.request.urlopen(url, timeout=5)\n"
    "        print('REACHED', url)\n"
    "    except Exception as exc:\n"
    "        print('ERROR', exc)\n"
)
out = subprocess.run([sys.executable, "-c", probe], env=env, capture_output=True, text=True, timeout=60).stdout
check("other host refused: None None" in out, "only the atlas hosts are refused when SIM_NO_ATLAS=1 alone is set")
check("atlas names refused: True" in out, "every spelling of an atlas host name is refused")
check(out.count("atlas download blocked (SIM_NO_ATLAS=1)") == 2, "a Python download from the atlas fails with the guard's message, past a proxy")
check("REACHED" not in out, "nothing is reached")
check("3dembryo.nl" in out.split("no_proxy", 1)[1].splitlines()[0], "the atlas hosts are taken out of the proxy")

node_probe = (
    "fetch('http://3datlas.3dembryo.nl/x.am').then(()=>console.log('REACHED'),e=>console.log('ERROR',String(e)));"
    "require('node:dns').lookup('3datlas.3dembryo.nl',e=>console.log('LOOKUP',String(e)));"
)
node = subprocess.run(["node", "--require", str(GUARD / "guard.js"), "-e", node_probe],
                      env={**base, "SIM_NO_ATLAS": "1"}, capture_output=True, text=True, timeout=60).stdout
check(node.count("atlas download blocked (SIM_NO_ATLAS=1)") == 2 and "REACHED" not in node,
      "a Node fetch and lookup of the atlas fail with the guard's message")

import run_suite  # noqa: E402

saved = os.environ.get("SIM_NO_ATLAS")
os.environ["SIM_NO_ATLAS"] = "1"
run_suite.OFFLINE = False
child = run_suite.child_environment()
check(str(GUARD) in child.get("PYTHONPATH", "") and "guard.js" in child.get("NODE_OPTIONS", ""),
      "run_suite puts the guard in front of every test when SIM_NO_ATLAS=1")
check("SIM_OFFLINE" not in child, "SIM_NO_ATLAS=1 alone does not switch the rest of the network off")
blocked = ("Traceback (most recent call last):\n  File \"x.py\", line 1, in <module>\n"
           "urllib.error.URLError: <urlopen error atlas download blocked (SIM_NO_ATLAS=1): the de Bakker atlas is not read on this machine>\n")
check(run_suite.classify("x_test.py", 1, blocked)[0] == "SKIP", "a test that ended on the guard's message is a SKIP")
check(run_suite.classify("x_test.py", 1, "FAIL a check\n" + blocked)[0] == "FAIL", "a test that printed FAIL stays a FAIL")

import build_local_data as b  # noqa: E402

names = [p[0] for p in b.PLAN]
atlas_scripts = {p[0] for p in b.PLAN if isinstance(p[3], list) and any(
    m in (ROOT / p[3][0]).read_text(encoding="utf8") for m in ("atlas_stream", "atlas_6524", "stage_inputs"))}
check(atlas_scripts <= b.ATLAS_FILES, "every file whose script imports the atlas readers is kept off")
check(all(b.kept_off(n) == (n in b.ATLAS_FILES) for n in names), "kept_off follows SIM_NO_ATLAS for the atlas files")
kept = [n for n in names if not b.kept_off(n)]
check({"thesis_volumes.js", "table_s1.js", "chn_grid.js", "gestation_flow_comparison.js"} <= set(kept),
      "the CHN, thesis-workbook, Table S1 and cited files are still built")
g = b.guarded({"PYTHONPATH": "a"})
check(g["PYTHONPATH"].split(os.pathsep)[0] == str(GUARD) and g["SIM_NO_ATLAS"] == "1" and "guard.js" in g["NODE_OPTIONS"],
      "build_local_data runs its scripts behind the guard")
os.environ.pop("SIM_NO_ATLAS")
check(not any(b.kept_off(n) for n in names) and b.guarded({"A": "1"}) == {"A": "1"},
      "without SIM_NO_ATLAS nothing is kept off and no guard is added")
if saved is not None:
    os.environ["SIM_NO_ATLAS"] = saved
sys.exit(1 if failures else 0)
