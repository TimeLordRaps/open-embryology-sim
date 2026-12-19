"""INTERGROWTH prior: Python/JS agreement, table agreement, calibration wiring."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import intergrowth_prior as ip

METRICS = ["Head Circumference", "Biparietal Diameter", "Occipitofrontal Diameter",
           "Abdominal Circumference", "Femur Length"]

# 1. Python vs JS agreement across the full range.
script = """
const {sizeMoments, sizeCentile} = require('./src/intergrowth_size');
const out = {};
for (const m of %s) {
  out[m] = [];
  for (let w = 14; w <= 40; w += 2) {
    const {mean, sd} = sizeMoments(m, w);
    out[m].push([w, mean, sd, sizeCentile(m, w, 10), sizeCentile(m, w, 90)]);
  }
}
console.log(JSON.stringify(out));
""" % json.dumps(METRICS)
js = json.loads(subprocess.check_output(["node", "-e", script], cwd=ROOT, text=True))
worst = 0.0
for metric, rows in js.items():
    for week, mean, sd, p10, p90 in rows:
        py_mean, py_sd = ip.size_moments(metric, week)
        worst = max(worst, abs(py_mean - mean), abs(py_sd - sd),
                    abs(ip.size_centile(metric, week, 10) - p10),
                    abs(ip.size_centile(metric, week, 90) - p90))
assert worst < 1e-9, worst
print("python/js agreement: max diff", worst)

# 2. Range and input guards.
for bad_call in (lambda: ip.size_moments("Head Circumference", 13.9),
                 lambda: ip.size_moments("Head Circumference", 40.1),
                 lambda: ip.size_moments("Nope", 20),
                 lambda: ip.size_centile("Femur Length", 20, 42),
                 lambda: ip.size_z("Femur Length", 20, -1)):
    try:
        bad_call()
        raise AssertionError("expected ValueError")
    except ValueError:
        pass
# Booleans are not millimetres, weeks or centiles (True used to be read as 1 mm; JS refuses it).
for bad_call in (lambda: ip.size_z("Femur Length", 20, True),
                 lambda: ip.size_z("Femur Length", 20, False),
                 lambda: ip.size_z("Femur Length", True, 30.0),
                 lambda: ip.size_moments("Femur Length", "20"),
                 lambda: ip.size_centile("Femur Length", 20, True),
                 lambda: ip.size_z("Femur Length", 20, "30"),
                 lambda: ip.size_z("Femur Length", 20, float("nan"))):
    try:
        bad_call()
        raise AssertionError("expected ValueError")
    except ValueError:
        pass
# Units: more than six SDs from the standard is refused with a units hint, as in JS.
hc_mean, hc_sd = ip.size_moments("Head Circumference", 20)
for mm in (hc_mean / 10, hc_mean + 6.01 * hc_sd):
    try:
        ip.size_z("Head Circumference", 20, mm)
        raise AssertionError("expected ValueError")
    except ValueError as exc:
        assert "check the units (millimetres, not centimetres)" in str(exc), exc
assert abs(ip.size_z("Head Circumference", 20, hc_mean + 5.99 * hc_sd) - 5.99) < 1e-9
assert ip.Z_LIMIT == 6.0
print("guards OK")

# 3. Calibration wiring: INTERGROWTH means as the global prior.
from regional_calibration import ScreeningCell, fit_pack

week = 28.0
prior = ip.prior_means(week)
assert set(prior) == set(METRICS)
# A region exactly at the standard must fit multipliers ~1.0.
cells = [ScreeningCell(region="std", age_band="28w", n=500,
                       mean_velocity=prior["Femur Length"], mean_size=prior["Abdominal Circumference"])]
pack = fit_pack("std", cells, global_velocity=prior["Femur Length"], global_size=prior["Abdominal Circumference"], version=1)
assert abs(pack.velocity_multiplier - 1.0) < 0.02, pack.velocity_multiplier
assert abs(pack.size_multiplier - 1.0) < 0.02, pack.size_multiplier
print("calibration at-standard multipliers:", round(pack.velocity_multiplier, 4), round(pack.size_multiplier, 4))

# A region 10% above standard in size recovers ~1.10 with large n.
cells = [ScreeningCell(region="big", age_band="28w", n=2000,
                       mean_velocity=prior["Femur Length"], mean_size=prior["Abdominal Circumference"] * 1.10)]
pack = fit_pack("big", cells, global_velocity=prior["Femur Length"], global_size=prior["Abdominal Circumference"], version=1)
assert abs(pack.size_multiplier - 1.10) < 0.02, pack.size_multiplier
print("calibration +10% size recovery:", round(pack.size_multiplier, 4))

print("PASS intergrowth prior: JS agreement, guards, calibration wiring")
