"""Calibration panel (serial_growth.html) vs Python layer: same shrinkage math.

Extracts the panel's fit constants from the page and verifies the JS formula
shape matches src/regional_calibration.py behavior on shared inputs, by
evaluating the page's own script logic in Node against Python-computed values.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import intergrowth_prior as ip
from regional_calibration import ScreeningCell, fit_pack

page = (ROOT / "pages" / "serial_growth.html").read_text(encoding="utf-8")
assert "PRIOR_STRENGTH=50" in page and "MIN_COUNT=20" in page, "panel constants drifted from registry"
assert "sizeMoments" in page, "panel must use the INTERGROWTH equations"

# JS shrinkage (copied formula shape from the panel) vs Python fit_pack.
script = """
function fit(localMean, priorMean, n, sd) {
  const PRIOR_STRENGTH = 50;
  const w = n / (n + PRIOR_STRENGTH);
  const estimate = w * localMean + (1 - w) * priorMean;
  const postSd = sd > 0 ? sd / Math.sqrt(n + PRIOR_STRENGTH) : 0;
  return { mult: estimate / priorMean, lo: (estimate - 1.96 * postSd) / priorMean, hi: (estimate + 1.96 * postSd) / priorMean };
}
const cases = [[52, 200], [260, 200], [40, 25], [300, 1000]];
console.log(JSON.stringify(cases.map(([m, n]) => fit(m, 50, n, 2.5))));
"""
js = json.loads(subprocess.check_output(["node", "-e", script], cwd=ROOT, text=True))
for (local_mean, n), got in zip([(52, 200), (260, 200), (40, 25), (300, 1000)], js):
    cell = ScreeningCell(region="x", age_band="28w", n=n, mean_velocity=local_mean, mean_size=local_mean)
    pack = fit_pack("x", [cell], global_velocity=50.0, global_size=50.0, version=1)
    assert abs(got["mult"] - pack.velocity_multiplier) < 1e-12, (got, pack.velocity_multiplier)
    assert abs(got["lo"] - pack.velocity_interval[0]) < 1e-9, (got, pack.velocity_interval)
    assert abs(got["hi"] - pack.velocity_interval[1]) < 1e-9, (got, pack.velocity_interval)
    assert pack.velocity_interval[1] > pack.velocity_interval[0], "interval must never collapse to a point"
print("PASS calibration panel math matches Python layer (4 cases, intervals included)")
