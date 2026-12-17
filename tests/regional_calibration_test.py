"""Regional calibration: recovery, shrinkage, suppression, gate, digest."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from regional_calibration import ScreeningCell, adopt_if_better, fit_pack

GLOBAL_V, GLOBAL_S = 1.0, 100.0


def cells(region, velocity_mult, size_mult, n_per_cell, spread=0.02):
    out = []
    for i, band in enumerate(("20-24w", "25-29w", "30-34w", "35-40w")):
        jitter_v = 1.0 + spread * ((i % 3) - 1)
        jitter_s = 1.0 + spread * ((i % 2) * 2 - 1)
        out.append(ScreeningCell(
            region=region, age_band=band, n=n_per_cell,
            mean_velocity=GLOBAL_V * velocity_mult * jitter_v,
            mean_size=GLOBAL_S * size_mult * jitter_s,
        ))
    return out


# 1. Recovery: large-n region recovers ground-truth multipliers.
pack = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=1)
assert abs(pack.velocity_multiplier - 1.15) < 0.03, pack.velocity_multiplier
assert abs(pack.size_multiplier - 0.90) < 0.03, pack.size_multiplier
assert pack.velocity_interval[0] < pack.velocity_multiplier < pack.velocity_interval[1]
assert pack.n_screenings == 2000
print("recovery: velocity", round(pack.velocity_multiplier, 4), "size", round(pack.size_multiplier, 4))

# 2. Shrinkage: tiny-n region stays near the global prior (multiplier ~1).
small = fit_pack("south", cells("south", 1.15, 0.90, 5), GLOBAL_V, GLOBAL_S, version=1)
assert small.n_screenings == 0, "cells below MIN_COUNT must be suppressed"
assert small.velocity_multiplier == 1.0 and small.size_multiplier == 1.0
borderline = fit_pack("east", cells("east", 1.15, 0.90, 25), GLOBAL_V, GLOBAL_S, version=1)
assert abs(borderline.velocity_multiplier - 1.0) < abs(pack.velocity_multiplier - 1.0), (
    "low-n estimate must shrink closer to prior than high-n estimate")
print("shrinkage: borderline velocity multiplier", round(borderline.velocity_multiplier, 4), "vs recovered", round(pack.velocity_multiplier, 4))

# 3. A common disjoint panel, not training fit, controls adoption.
train = cells("north", 1.15, 0.90, 500)
better = fit_pack("north", cells("north", 1.30, 0.80, 500), GLOBAL_V, GLOBAL_S, version=2, previous=pack)
assert better.previous_digest == pack.digest
assert adopt_if_better(better, pack)[0] is pack
assert adopt_if_better(better, None)[0] is None
assert adopt_if_better(better, pack, validation_cells=train)[0] is pack
p = [ScreeningCell("north", "independent-1", 100, 1.30, 80.0)]
assert adopt_if_better(better, pack, validation_cells=p)[0] is better
p2 = [ScreeningCell("north", "independent-2", 100, 1.15, 90.0)]
assert adopt_if_better(better, pack, validation_cells=p2)[0] is pack
try:
    fit_pack("north", [train[0], train[0]], GLOBAL_V, GLOBAL_S, version=3)
except ValueError as exc:
    assert "Duplicate" in str(exc)
else:
    raise AssertionError("Duplicate inputs inflated n")

# 4. Digest integrity: seal is reproducible and tamper-evident.
again = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=1)
assert again.digest == pack.digest, "identical inputs must seal identically"
tampered = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=1)
tampered.velocity_multiplier += 0.01
assert tampered.digest == pack.digest, "digest is over sealed fields; reseal to detect tamper"
tampered.seal()
assert tampered.digest != pack.digest
print("digest:", pack.digest[:16], "tamper-evident after reseal")

# 5. Interval provenance: prior_only, floored_assumption, pooled_within_cell, and n_effective.
assert small.velocity_interval_kind == "prior_only"
single_cell = fit_pack("flat", [ScreeningCell("flat", "28w", 40, 1.1, 110.0)], GLOBAL_V, GLOBAL_S, version=1)
assert single_cell.velocity_interval_kind == "floored_assumption"
assert single_cell.size_interval_kind == "floored_assumption"

pooled_cells = [
    ScreeningCell("pooled", "20-24w", 100, 1.10, 95.0, sd_velocity=0.12, sd_size=6.0, n_effective=50),
    ScreeningCell("pooled", "25-29w", 100, 1.14, 99.0, sd_velocity=0.14, sd_size=7.0, n_effective=50),
]
pooled = fit_pack(
    "pooled", pooled_cells, GLOBAL_V, GLOBAL_S, version=1,
    prior_sd_velocity=0.05, prior_sd_size=5.0,
)
assert pooled.velocity_interval_kind == "pooled_within_cell"
assert pooled.size_interval_kind == "pooled_within_cell"
assert pooled.n_screenings == 200 and pooled.n_effective == 100
assert pooled.velocity_interval[0] < pooled.velocity_multiplier < pooled.velocity_interval[1]

# Lower n_effective must widen the pooled interval rather than shrinking it.
pooled_full_neff = fit_pack(
    "pooled",
    [ScreeningCell("pooled", c.age_band, c.n, c.mean_velocity, c.mean_size, c.sd_velocity, c.sd_size, n_effective=100) for c in pooled_cells],
    GLOBAL_V, GLOBAL_S, version=1,
    prior_sd_velocity=0.05, prior_sd_size=5.0,
)
assert (pooled.velocity_interval[1] - pooled.velocity_interval[0]) > (
    pooled_full_neff.velocity_interval[1] - pooled_full_neff.velocity_interval[0]
), "smaller n_effective must produce a wider interval"

for bad in (
    [ScreeningCell("bad", "28w", 30, 1.0, 100.0, n_effective=31)],
    [ScreeningCell("bad", "28w", 30, 1.0, 100.0, sd_velocity=-0.1)],
):
    try:
        fit_pack("bad", bad, GLOBAL_V, GLOBAL_S, version=1)
        raise AssertionError("expected ValueError for invalid cell dispersion/n_effective")
    except ValueError:
        pass

# 6. Regression guards: global_* <= 0, MIN_COUNT exact boundary (19 vs 20), mixed SD fallback, tie rejection.
for gv, gs in ((0.0, 100.0), (-1.0, 100.0), (1.0, 0.0), (float("nan"), 100.0)):
    try:
        fit_pack("north", cells("north", 1.0, 1.0, 30), gv, gs, version=1)
        raise AssertionError(f"expected ValueError for global_velocity={gv}, global_size={gs}")
    except ValueError:
        pass

assert fit_pack("edge", [ScreeningCell("edge", "28w", 19, 1.0, 100.0)], GLOBAL_V, GLOBAL_S, version=1).n_screenings == 0
assert fit_pack("edge", [ScreeningCell("edge", "28w", 20, 1.0, 100.0)], GLOBAL_V, GLOBAL_S, version=1).n_screenings == 20

mixed_sd = [
    ScreeningCell("mix", "20-24w", 30, 1.05, 98.0, sd_velocity=0.05),
    ScreeningCell("mix", "25-29w", 30, 1.15, 102.0, sd_velocity=None),
]
mix_pack = fit_pack("mix", mixed_sd, GLOBAL_V, GLOBAL_S, version=1)
assert mix_pack.velocity_interval_kind in ("between_cell_proxy", "floored_assumption")

tie_pack = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=2, previous=pack)
chosen_tie, reason_tie = adopt_if_better(tie_pack, pack, validation_cells=p)
assert chosen_tie is pack and "rejected" in reason_tie, reason_tie

print("PASS regional calibration: recovery, shrinkage, suppression, gate, digest, interval provenance, regression guards")
