"""Checks of src/early_crl_bounds.py that need no download.

Three independent routes: scipy's own interval functions, a Monte Carlo
coverage check on simulated normal samples of every size Santos can give
(n = 2 to 8 measured embryos per stage),
and hand-worked values for one small sample.
"""
import sys
from math import sqrt
from pathlib import Path

import numpy as np
from scipy import stats

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from early_crl_bounds import (EPISTEMIC_CLASS, STAGES, UNCOVERED_STAGES, UNITS,
                              stage_bounds, stages_consistent_with, table)

assert EPISTEMIC_CLASS == "B" and UNITS == "mm"
assert STAGES + UNCOVERED_STAGES == tuple(range(13, 24))

# 1. Hand-worked case: lengths 4, 6, 8 mm. Mean 6, SD 2, n 3, df 2.
b = stage_bounds([4, 6, 8])
t975 = 4.3026527297  # t(0.975, 2); printed tables give 4.303
assert b["n"] == 3 and b["mean"] == 6 and b["sd"] == 2
assert abs(b["mean_ci"][1] - (6 + t975 * 2 / sqrt(3))) < 1e-9
assert abs(b["prediction"][1] - (6 + t975 * 2 * sqrt(4 / 3))) < 1e-9
# chi2(0.025, 2) = 0.0506356 and chi2(0.975, 2) = 7.377759 (printed tables).
assert abs(b["sd_ci"][0] - 2 * sqrt(2 / 7.377759)) < 1e-5
assert abs(b["sd_ci"][1] - 2 * sqrt(2 / 0.0506356)) < 1e-4

# 2. Same answers as scipy's interval functions.
rng = np.random.default_rng(20261218)
for n in (2, 4, 5, 7, 8, 30):
    x = rng.normal(10, 2, n)
    b = stage_bounds(x, 0.9)
    m, s = x.mean(), x.std(ddof=1)
    np.testing.assert_allclose(b["mean_ci"], stats.t.interval(0.9, n - 1, loc=m, scale=s / sqrt(n)), rtol=1e-12)
    np.testing.assert_allclose(b["prediction"], stats.t.interval(0.9, n - 1, loc=m, scale=s * sqrt(1 + 1 / n)), rtol=1e-12)
    lo, hi = stats.chi2.interval(0.9, n - 1)
    np.testing.assert_allclose(b["sd_ci"], (s * sqrt((n - 1) / hi), s * sqrt((n - 1) / lo)), rtol=1e-12)
    assert b["mean_ci"][0] < m < b["mean_ci"][1] and b["sd_ci"][0] < s < b["sd_ci"][1]
    assert b["prediction"][0] < b["mean_ci"][0] and b["widening"] > 1

# The penalty for a small n is real and shrinks with n.
w = [stage_bounds(rng.normal(10, 2, n))["widening"] for n in (4, 8, 30, 300)]
assert w[0] > 1.4 and w[0] > w[1] > w[2] > w[3] > 1.0, w

# 3. Coverage on simulated normal samples, for every measured n Santos can give.
# Each rate has a binomial SE of about 0.0034 over 4000 draws; 0.012 is 3.5 SE.
for n in range(2, 9):
    hits = np.zeros(3)
    for _ in range(4000):
        x = rng.normal(12, 1.5, n)
        b = stage_bounds(x)
        new = rng.normal(12, 1.5)
        hits += [b["mean_ci"][0] <= 12 <= b["mean_ci"][1],
                 b["sd_ci"][0] <= 1.5 <= b["sd_ci"][1],
                 b["prediction"][0] <= new <= b["prediction"][1]]
    rates = hits / 4000
    assert np.all(np.abs(rates - 0.95) < 0.012), (n, rates)
    # A band that treats s as the true SD (mean +/- 1.96 s) covers too little:
    # about 0.82 at n = 4 and 0.89 at n = 8 in expectation.
    naive = np.mean([abs(rng.normal(12, 1.5) - x.mean()) <= 1.96 * x.std(ddof=1)
                     for x in rng.normal(12, 1.5, (4000, n))])
    assert naive < 0.92, (n, naive)

# 4. Table and stage lookup.
per_stage = {k: [4 + k - 13 + d for d in (-0.5, 0, 0.5)] for k in STAGES}
bounds = table(per_stage)
assert list(bounds) == list(STAGES)
# Prediction half-width here is t(0.975, 2) * 0.5 * sqrt(4/3) = 2.48 mm around means 4 to 9 mm.
assert stages_consistent_with(5.0, bounds) == [13, 14, 15, 16]
assert stages_consistent_with(12.0, bounds) == []    # just past the bands: answered, not refused
# The small-length check uses a third of the smallest stage mean (4 mm here -> 1.33 mm), so it
# also fires where a wide band reaches below 0 mm and would otherwise "hold" a centimetre value.
wide = {**bounds, 13: {**bounds[13], "prediction": [-3.0, bounds[13]["prediction"][1]]}}
try:
    stages_consistent_with(0.6, wide)  # 6 mm fits; 0.6 is inside the widened stage 13 range
    raise AssertionError("0.6 mm held by a band reaching below 0")
except ValueError as exc:
    assert "check the units" in str(exc), exc
assert 13 in stages_consistent_with(1.4, wide)  # above a third of the smallest mean: answered
assert stages_consistent_with(1000.0, bounds) == []  # no conversion fits either
# Units: 0.5 (centimetres for 5 mm), 50 and 100 (5 and 10 mm typed ten times too large) fit no
# band but would fit once converted, so they are refused with a units hint.
for slip in (0.5, 50.0, 100.0):
    try:
        stages_consistent_with(slip, bounds)
        raise AssertionError(slip)
    except ValueError as exc:
        assert "check the units" in str(exc), exc
for bad in (True, "5", None):
    try:
        stages_consistent_with(bad, bounds)
        raise AssertionError(bad)
    except ValueError:
        pass

# 5. Domain guards.
for bad in ([5.0], [5.0, float("nan")], [5.0, -1.0], [5.0, 0.0], [5.0, 5.0]):
    try:
        stage_bounds(bad)
        raise AssertionError(bad)
    except ValueError:
        pass
for level in (0, 1, 1.5, float("nan")):
    try:
        stage_bounds([4, 5], level)
        raise AssertionError(level)
    except ValueError:
        pass
for bad in ({13: [1, 2]}, {**per_stage, 19: [1, 2]}):
    try:
        table(bad)
        raise AssertionError(sorted(bad))
    except ValueError:
        pass
try:
    stages_consistent_with(0, bounds)
    raise AssertionError("zero length")
except ValueError:
    pass

print("PASS early_crl_bounds: hand-worked values, scipy agreement, 95% coverage at n=2..8, guards")
