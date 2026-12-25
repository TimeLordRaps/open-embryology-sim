"""tests/_offline_guard blocks the network even behind a proxy on this computer.

A local proxy (HTTPS_PROXY=http://127.0.0.1:port) is a connection to this computer,
which the guard allows, and the proxy then reaches any host. The guard drops proxy
settings, so a test under run_suite --offline fails with the guard's own message
instead. Standard library only; nothing leaves this computer.
"""
import os
import subprocess
import sys
from pathlib import Path

GUARD = Path(__file__).resolve().parent / "_offline_guard"
probe = (
    "import os, urllib.request\n"
    "print('proxy vars left:', sorted(k for k in os.environ if k.lower() in ('http_proxy','https_proxy','all_proxy')))\n"
    "try:\n"
    "    urllib.request.urlopen('https://example.org/', timeout=5)\n"
    "    print('REACHED')\n"
    "except Exception as exc:\n"
    "    print('ERROR', exc)\n"
)
env = {**os.environ, "SIM_OFFLINE": "1", "PYTHONPATH": str(GUARD),
       "HTTPS_PROXY": "http://127.0.0.1:9", "https_proxy": "http://127.0.0.1:9", "ALL_PROXY": "http://127.0.0.1:9"}
out = subprocess.run([sys.executable, "-c", probe], env=env, capture_output=True, text=True, timeout=60).stdout
failures = 0
for ok, label in (("proxy vars left: []" in out, "the guard removes proxy settings"),
                  ("network blocked by run_suite --offline" in out, "a request fails with the guard's own message"),
                  ("REACHED" not in out, "nothing is reached")):
    print(("PASS " if ok else "FAIL ") + label)
    failures += not ok
if failures:
    print(out)
sys.exit(1 if failures else 0)
