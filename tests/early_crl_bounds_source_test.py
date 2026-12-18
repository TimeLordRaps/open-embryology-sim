"""Crown-rump length bounds from the pinned Santos et al. supplement (needs the network).

Checks the bounds table against the paper's own Table 2 and against an
independent numpy and scipy computation on the same per-embryo lengths, then
prints the table so a reader of the log sees n for every stage.
"""
import sys
from math import sqrt
from pathlib import Path

import numpy as np
from scipy import stats

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from early_crl_bounds import STAGES, load_table, stage_bounds, stages_consistent_with
from stage_replicates import COUNTS, load, series

lengths = series(load(), 0)
bounds = load_table()

# Table 2 of Santos et al.: crown-rump length mean and SD in mm, stages 13 to 18
# (the same numbers tests/stage_replicates_test.py checks).
published = {13: (6.4, 1.3), 14: (8.4, 2.2), 15: (8.9, .8), 16: (11.7, 1.2), 17: (12.2, 1.2), 18: (15.4, 2.2)}

assert sum(b["n"] for b in bounds.values()) == 26
for stage in STAGES:
    x = np.asarray(lengths[stage])
    b = bounds[stage]
    # The denominator is the embryos with a length, never more than the stage's embryos.
    assert b["n"] == len(x) and 2 <= b["n"] <= COUNTS[stage], (stage, b["n"])
    assert abs(b["mean"] - published[stage][0]) <= .050001 and abs(b["sd"] - published[stage][1]) <= .050001
    m, s, n = x.mean(), x.std(ddof=1), len(x)
    np.testing.assert_allclose(b["mean_ci"], stats.t.interval(.95, n - 1, loc=m, scale=s / sqrt(n)), rtol=1e-12)
    np.testing.assert_allclose(b["prediction"], stats.t.interval(.95, n - 1, loc=m, scale=s * sqrt(1 + 1 / n)), rtol=1e-12)
    lo, hi = stats.chi2.interval(.95, n - 1)
    np.testing.assert_allclose(b["sd_ci"], (s * sqrt((n - 1) / hi), s * sqrt((n - 1) / lo)), rtol=1e-12)
    # With 2 to 8 embryos the upper SD bound is well above the sample SD.
    assert b["sd_ci"][1] > 1.6 * b["sd"], stage

# Leave-one-out check of the band for one embryo. An embryo always lies inside a
# band fitted on a sample that includes it, so fit each band without it. Under
# the model each held-out embryo falls outside with probability 0.05, so the
# count is binomial. More than its 99th centile says the normal model fits badly.
held_out, outside = 0, []
for k in STAGES:
    x = list(lengths[k])
    if len(x) < 3:
        continue
    for i, v in enumerate(x):
        held_out += 1
        rest = {k: stage_bounds(x[:i] + x[i + 1:])}
        if not stages_consistent_with(v, rest):
            outside.append((k, v))
limit = int(stats.binom.ppf(0.99, held_out, 0.05))
assert len(outside) <= limit, (outside, held_out, limit)

print("stage  n  mean_mm  sd_mm  95%_mean_ci      95%_sd_ci     95%_one_embryo   widening")
for stage, b in bounds.items():
    print(f"CS{stage}  {b['n']}  {b['mean']:6.2f}  {b['sd']:5.2f}  "
          f"{b['mean_ci'][0]:5.2f}-{b['mean_ci'][1]:5.2f}  {b['sd_ci'][0]:5.2f}-{b['sd_ci'][1]:5.2f}  "
          f"{b['prediction'][0]:5.2f}-{b['prediction'][1]:5.2f}  {b['widening']:.2f}")
print(f"PASS early_crl_bounds source: 26 embryos, Table 2 within rounding, "
      f"{len(outside)} of {held_out} held-out embryos outside their band (limit {limit})")
