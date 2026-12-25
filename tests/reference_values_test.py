"""The reference page's numbers equal the Python that the repository already checks.

1. src/early_crl_bands.js: its JSON matches the SHA-256 recorded with it, and its
   structure holds without scipy (n per stage, Santos Table 2 within rounding,
   nested intervals). With scipy, every interval is recomputed by
   src/early_crl_bounds.py for the recorded n, mean and SD; with the network and
   python-docx too, the whole table is recomputed from the pinned supplement. A
   check that cannot run is printed as SKIP, never PASS. A table not generated
   yet (null) fails: run `python -B tools/reference_values.py write`.
2. src/embryo_reference.js: its Rousian volume equations and ranges equal
   src/embryo_volume_prior.py (needs Node; SKIP without it).
"""
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tools"))
import embryo_volume_prior as evp  # noqa: E402
import reference_values  # noqa: E402

failures = reference_values.check()

node = shutil.which("node")
if not node:
    print("SKIP Rousian volumes in JavaScript against Python: Node is not installed")
else:
    crls = [2.0, 2.5, 5.0, 10.0, 15.0, 30.0, 45.5, 69.9, 70.0]
    days = [40.0, 41.5, 55.0, 68.98671586552987, 80.0, 90.0]
    script = ("const {embryoVolume:v}=require(process.argv[1]);const a=JSON.parse(process.argv[2]);"
              "console.log(JSON.stringify({crlRange:v.crlRange,daysRange:v.daysRange,"
              "crl:a.crl.map(x=>v.fromCrl(x)),days:a.days.map(x=>v.fromDays(x)),"
              "refused:[1.99,70.01].map(x=>{try{v.fromCrl(x);return false}catch(e){return e instanceof RangeError}})"
              ".concat([39.99,90.01].map(x=>{try{v.fromDays(x);return false}catch(e){return e instanceof RangeError}}))}))")
    out = json.loads(subprocess.run([node, "-e", script, str(ROOT / "src" / "embryo_reference.js"),
                                     json.dumps({"crl": crls, "days": days})],
                                    capture_output=True, text=True, check=True).stdout)
    ok = (tuple(out["crlRange"]) == evp.CRL_MM_RANGE and tuple(out["daysRange"]) == evp.GA_DAYS_RANGE
          and all(out["refused"])
          and all(math.isclose(js, evp.ev_cm3_from_crl_mm(x), rel_tol=1e-13) for js, x in zip(out["crl"], crls))
          and all(math.isclose(js, evp.ev_cm3_from_ga_days(x), rel_tol=1e-13) for js, x in zip(out["days"], days)))
    print(("PASS" if ok else "FAIL") + " Rousian volumes and ranges in src/embryo_reference.js equal src/embryo_volume_prior.py")
    failures += 0 if ok else 1

print(f"{failures} failure(s)")
sys.exit(1 if failures else 0)
