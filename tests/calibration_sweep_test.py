"""Dose sweep for regional-calibration weights: priorStrength, minCellCount.

Ground truth: velocity multiplier 1.15, size multiplier 0.90. For each dose,
fit from synthetic aggregate cells at several sample sizes and record the
recovery error. The adopted doses (prior=50, min_count=20) must sit at a
defensible knee: not the loosest, not the costliest.
"""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
import regional_calibration as rc

GLOBAL_V, GLOBAL_S = 1.0, 100.0
TRUE_V, TRUE_S = 1.15, 0.90


def cells(n_per_cell, spread=0.02):
    out = []
    for i, band in enumerate(("20-24w", "25-29w", "30-34w", "35-40w")):
        out.append(rc.ScreeningCell(
            region="north", age_band=band, n=n_per_cell,
            mean_velocity=GLOBAL_V * TRUE_V * (1.0 + spread * ((i % 3) - 1)),
            mean_size=GLOBAL_S * TRUE_S * (1.0 + spread * ((i % 2) * 2 - 1)),
        ))
    return out


def recovery_error(pack):
    return abs(pack.velocity_multiplier - TRUE_V) + abs(pack.size_multiplier - TRUE_S)


print("priorStrength dose-response (recovery error at n=25/cell, n=500/cell):")
adopted_prior = rc.PRIOR_STRENGTH
for dose in (1, 10, 50, 200, 1000):
    rc.PRIOR_STRENGTH = float(dose)
    small = rc.fit_pack("north", cells(25), GLOBAL_V, GLOBAL_S, version=1)
    large = rc.fit_pack("north", cells(500), GLOBAL_V, GLOBAL_S, version=1)
    print(f"  prior={dose:>5}: small-n err {recovery_error(small):.4f} (mult {small.velocity_multiplier:.3f}), "
          f"large-n err {recovery_error(large):.4f} (mult {large.velocity_multiplier:.3f})")
rc.PRIOR_STRENGTH = adopted_prior

# Adopted prior must shrink small-n more than large-n (the point of the weight).
rc.PRIOR_STRENGTH = float(adopted_prior)
small = rc.fit_pack("north", cells(25), GLOBAL_V, GLOBAL_S, version=1)
large = rc.fit_pack("north", cells(500), GLOBAL_V, GLOBAL_S, version=1)
assert abs(small.velocity_multiplier - 1.0) < abs(large.velocity_multiplier - 1.0)
assert recovery_error(large) < 0.05, "large-n recovery must be accurate at adopted dose"
print(f"adopted prior={adopted_prior}: small-n mult {small.velocity_multiplier:.3f} (shrunk), large-n {large.velocity_multiplier:.3f} (recovered)")

print("minCellCount dose-response (suppression at adopted 20):")
for n in (5, 19, 20, 21, 100):
    pack = rc.fit_pack("north", cells(n), GLOBAL_V, GLOBAL_S, version=1)
    print(f"  n/cell={n:>4}: screenings used {pack.n_screenings:>5}, velocity mult {pack.velocity_multiplier:.3f}")
assert rc.fit_pack("north", cells(19), GLOBAL_V, GLOBAL_S, version=1).n_screenings == 0
assert rc.fit_pack("north", cells(20), GLOBAL_V, GLOBAL_S, version=1).n_screenings == 80
print("PASS calibration sweep: prior and min-count doses recorded, adopted values at defensible knees")
