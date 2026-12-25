"""Small-sample bounds on crown-rump length for Carnegie stages 13 to 18.

Source: Santos et al., eLife 88584, supplementary file 2, version 1. The
supplement is pinned by SHA-256 and parsed in src/stage_replicates.py; this
module only summarises the per-stage values that file holds. Table 2 of the
same paper reports the rounded means and SDs that tests/stage_replicates_test.py
already checks.

Why this exists (docs/grounding_audit.md):
  - G6a says an SD from 4 to 8 embryos has a large sampling error, and that any
    interval built on it must state n and widen for it. This module does that.
    Not every embryo has a length, so the measured n per stage is at most the
    stage's 4 to 8 embryos and can be as low as 2.
  - G1a says no source in the repository bounds the size of a Carnegie 13 to 23
    embryo. Santos covers stages 13 to 18 only, so this closes part of G1a.
    Stages 19 to 23 stay uncovered.

What each number is, for one stage with n measured embryos, sample mean m and
sample SD s (ddof=1), at level 1 - a:
  - mean_ci:     m +/- t(1-a/2, n-1) * s / sqrt(n)
                 where the true stage mean lies, for the population this
                 collection samples (not a random sample of pregnancies).
  - sd_ci:       s * sqrt((n-1) / chi2(1-a/2, n-1)) to s * sqrt((n-1) / chi2(a/2, n-1))
                 where the true between-embryo SD lies.
  - prediction:  m +/- t(1-a/2, n-1) * s * sqrt(1 + 1/n)
                 where one further embryo of that stage would fall.
All three assume crown-rump length is normal within a stage and the embryos
are independent draws. With so few embryos a normality test has almost no
power, so these are stated assumptions, not findings. The mean interval is
fairly robust to heavy tails; the SD interval is not, and the band for one
embryo less so. The blank lengths are assumed to be missing for reasons
unrelated to size. s includes measurement error as well as true spread.

Units: crown-rump length in millimetres, as Santos report it. The denominator
of every interval is the number of embryos with a crown-rump length in the
supplement for that stage, which can be smaller than the number of embryos at
that stage, because some rows leave the length blank.

Scope limits, stated so no reader takes these as clinical bounds:
  - Fixed specimens. Fixation and processing shrink tissue, so these lengths are
    not ultrasound lengths of living embryos (see the cross-study notes in
    docs/grounding_audit.md).
  - One collection. Between-collection differences are not in s.
  - Carnegie staging is by morphology, not age, so these are sizes at a stage,
    not sizes at a gestational age. Length has historically been a secondary
    staging criterion; if it was used here, it would narrow the spread within
    a stage.
"""
from __future__ import annotations

from math import isfinite, sqrt
from statistics import mean, stdev

from scipy import stats

EPISTEMIC_CLASS = "B"
STAGES = (13, 14, 15, 16, 17, 18)
UNCOVERED_STAGES = (19, 20, 21, 22, 23)
UNITS = "mm"


def stage_bounds(values, level=0.95):
    """Mean, SD and their small-sample intervals for one stage's lengths in mm."""
    values = [float(v) for v in values]
    if len(values) < 2:
        raise ValueError("Need at least two embryos for an SD")
    if not all(isfinite(v) and v > 0 for v in values):
        raise ValueError("Lengths must be finite and positive")
    if not (isfinite(level) and 0 < level < 1):
        raise ValueError("Level must lie strictly between 0 and 1")
    n = len(values)
    m, s = mean(values), stdev(values)
    if s == 0:
        raise ValueError("All lengths equal; intervals are undefined")
    tail = (1 - level) / 2
    t = stats.t.ppf(1 - tail, n - 1)
    mean_half = t * s / sqrt(n)
    prediction_half = t * s * sqrt(1 + 1 / n)
    sd_low = s * sqrt((n - 1) / stats.chi2.ppf(1 - tail, n - 1))
    sd_high = s * sqrt((n - 1) / stats.chi2.ppf(tail, n - 1))
    return {
        "n": n,
        "mean": m,
        "sd": s,
        "mean_ci": (m - mean_half, m + mean_half),
        "sd_ci": (sd_low, sd_high),
        "prediction": (m - prediction_half, m + prediction_half),
        # How much wider the honest band for one embryo is than a naive
        # mean +/- z * s band that treats s as the true SD.
        "widening": prediction_half / (stats.norm.ppf(1 - tail) * s),
        "level": level,
        "units": UNITS,
    }


def table(per_stage, level=0.95):
    """Bounds for every covered stage. per_stage maps stage to lengths in mm."""
    if sorted(per_stage) != list(STAGES):
        raise ValueError("Expected Carnegie stages 13 to 18 exactly")
    return {stage: stage_bounds(per_stage[stage], level) for stage in STAGES}


def stages_consistent_with(length_mm, bounds):
    """Covered stages whose prediction interval holds a given crown-rump length.

    This says which stages a length does not rule out. It is not a staging
    method: neighbouring stages overlap, and it says nothing about stages
    19 to 23.
    """
    if isinstance(length_mm, bool) or not isinstance(length_mm, (int, float)):
        raise ValueError("Length must be a number of millimetres")
    if not (isfinite(length_mm) and length_mm > 0):
        raise ValueError("Length must be finite and positive")
    def inside(x):
        return [stage for stage, b in bounds.items() if b["prediction"][0] <= x <= b["prediction"][1]]

    found = inside(length_mm)
    # Units check. A length below a third of the smallest stage mean that would fall
    # inside a band once multiplied by ten (typed in cm), or one more than three times
    # beyond every band that would fall inside one divided by ten, is far more likely a
    # units slip than an embryo. It is refused with that hint even when a very wide
    # band (n = 3, lower end below 0 mm) happens to contain it: 1.2 mm is not a stage 14
    # embryo. A length just outside the bands is still answered with [].
    if bounds:
        low = min(b["mean"] for b in bounds.values()) / 3
        high = max(b["prediction"][1] for b in bounds.values())
        if length_mm < low and inside(length_mm * 10):
            raise ValueError(f"{length_mm} mm is below a third of every stage's mean length, and "
                             f"{length_mm * 10:g} mm would fit; check the units (millimetres, not centimetres)")
        if not found and length_mm > 3 * high and inside(length_mm / 10):
            raise ValueError(f"No covered stage allows {length_mm} mm, but {length_mm / 10:g} mm would fit; "
                             "check the units (crown-rump length in millimetres)")
    return found


def load_table(level=0.95):
    """Fetch the pinned Santos supplement and return the bounds table."""
    from stage_replicates import load, series

    return table(series(load(), 0), level)
