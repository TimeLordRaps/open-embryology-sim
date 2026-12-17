"""Descriptive comparisons, not validation or interchangeability tests.

Compare the corrected Rousian age fit to its CRL fit fed with INTERGROWTH
mean CRL, and record the Kyoto CS23 comparison without treating stage as age.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from embryo_volume_prior import ev_cm3_from_crl_mm, ev_cm3_from_ga_days

# 1. Cross-check Rousian (2010) EV(GA) against EV(INTERGROWTH meanCrl(GA)) on 58..90 days.
js = """
const { crlMoments } = require("./src/crl_dating");
const out = [];
for (let d = 58; d <= 90; d += 4) out.push([d, crlMoments(d).mean]);
console.log(JSON.stringify(out));
"""
pairs = json.loads(subprocess.check_output(["node", "-e", js], cwd=ROOT, text=True))
ratios = []
for ga_days, mean_crl in pairs:
    ev_ga = ev_cm3_from_ga_days(ga_days)
    ev_crl = ev_cm3_from_crl_mm(mean_crl)
    ratios.append((ga_days, mean_crl, ev_crl / ev_ga))

# Rousian's 2012 corrigendum: doi:10.1093/humrep/des135.
assert [d for d, _, _ in ratios] == list(range(58, 91, 4))
assert all(0.609 < r < 0.992 for _, _, r in ratios), ratios
peak_day, _, peak_ratio = max(ratios, key=lambda row: row[2])
assert peak_day == 70 and abs(peak_ratio - 0.990536) < 1e-6
print("CRL-fed / corrected age-fit ratios:", [(d, round(r, 3)) for d, _, r in ratios])
# Nakashima et al. (2012), doi:10.1111/j.1741-4520.2011.00345.x.
# This is fixed specimen MRI by Carnegie stage, not a matched 70-day cohort.
nakashima_cs23_cm3 = 1357.28 / 1000
rousian_70d_cm3 = ev_cm3_from_ga_days(70.0)
assert abs(rousian_70d_cm3 - 3.6411225920152037) < 1e-12
assert abs(nakashima_cs23_cm3 / rousian_70d_cm3 - 0.37276418) < 1e-6
print(f"Descriptive CS23/70-day comparison: {nakashima_cs23_cm3:.3f} vs {rousian_70d_cm3:.3f} cm^3")
