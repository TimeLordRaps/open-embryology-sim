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

# 3. Adoption gate: worse holdout rejected, better adopted, rollback digest chain.
worse = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=2, previous=pack)
assert worse.previous_digest == pack.digest
chosen, reason = adopt_if_better(worse, pack)
assert chosen is pack and "rejected" in reason, reason
better_cells = cells("north", 1.15, 0.90, 500)
better = fit_pack("north", better_cells, GLOBAL_V, GLOBAL_S, version=3, previous=pack)
better.holdout_error = pack.holdout_error / 2
better.seal()
chosen, reason = adopt_if_better(better, pack)
assert chosen is better and "adopted" in reason, reason
print("gate:", reason)

# 4. Digest integrity: seal is reproducible and tamper-evident.
again = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=1)
assert again.digest == pack.digest, "identical inputs must seal identically"
tampered = fit_pack("north", cells("north", 1.15, 0.90, 500), GLOBAL_V, GLOBAL_S, version=1)
tampered.velocity_multiplier += 0.01
assert tampered.digest == pack.digest, "digest is over sealed fields; reseal to detect tamper"
tampered.seal()
assert tampered.digest != pack.digest
print("digest:", pack.digest[:16], "tamper-evident after reseal")

print("PASS regional calibration: recovery, shrinkage, suppression, gate, digest")
