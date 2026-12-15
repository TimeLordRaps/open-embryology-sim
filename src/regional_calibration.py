"""Regional calibration layer: fit region-specific growth multipliers from
aggregate screening summaries, with shrinkage toward the global prior and
versioned, digest-bound parameter packs.

Honest boundary: multipliers are fitted model parameters on aggregate,
de-identified screening summaries. They are not measured physiological
constants, and biological/clinical validation remains NOT_ESTABLISHED.
Cells below the minimum count are suppressed and never fitted.
"""
from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass, field

MIN_COUNT = 20
PRIOR_STRENGTH = 50.0  # pseudo-observations anchoring the global prior


def canonical(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def sha256(data: bytes | str) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


@dataclass
class ScreeningCell:
    region: str
    age_band: str
    n: int
    mean_velocity: float
    mean_size: float

    def suppressed(self) -> bool:
        return self.n < MIN_COUNT


@dataclass
class ParameterPack:
    region: str
    version: int
    velocity_multiplier: float
    size_multiplier: float
    velocity_interval: tuple[float, float]
    size_interval: tuple[float, float]
    n_screenings: int
    holdout_error: float
    previous_digest: str | None = None
    digest: str = ""

    def seal(self) -> "ParameterPack":
        body = {
            "region": self.region,
            "version": self.version,
            "velocity_multiplier": self.velocity_multiplier,
            "size_multiplier": self.size_multiplier,
            "velocity_interval": list(self.velocity_interval),
            "size_interval": list(self.size_interval),
            "n_screenings": self.n_screenings,
            "holdout_error": self.holdout_error,
            "previous_digest": self.previous_digest,
        }
        self.digest = sha256(canonical(body))
        return self


def _shrunk_estimate(local_mean: float, global_mean: float, n: int, local_sd: float) -> tuple[float, tuple[float, float]]:
    """Empirical-Bayes style shrinkage: weight local evidence by n/(n+prior)."""
    w = n / (n + PRIOR_STRENGTH)
    estimate = w * local_mean + (1.0 - w) * global_mean
    # Posterior sd shrinks with total effective observations.
    post_sd = local_sd / math.sqrt(n + PRIOR_STRENGTH) if local_sd > 0 else 0.0
    return estimate, (estimate - 1.96 * post_sd, estimate + 1.96 * post_sd)


def fit_pack(
    region: str,
    cells: list[ScreeningCell],
    global_velocity: float,
    global_size: float,
    version: int,
    previous: ParameterPack | None = None,
) -> ParameterPack:
    """Fit velocity/size multipliers for one region from aggregate cells.

    Suppressed cells (n < MIN_COUNT) are excluded. Multipliers are ratios of
    the shrunk local mean to the global mean, so 1.0 means 'matches global'.
    """
    usable = [c for c in cells if c.region == region and not c.suppressed()]
    n_total = sum(c.n for c in usable)
    if not usable or n_total == 0:
        pack = ParameterPack(
            region=region, version=version,
            velocity_multiplier=1.0, size_multiplier=1.0,
            velocity_interval=(1.0, 1.0), size_interval=(1.0, 1.0),
            n_screenings=0, holdout_error=1e9,  # sentinel: no usable data, never adoptable on merit
            previous_digest=previous.digest if previous else None,
        )
        return pack.seal()

    local_velocity = sum(c.n * c.mean_velocity for c in usable) / n_total
    local_size = sum(c.n * c.mean_size for c in usable) / n_total
    # Pooled within-cell spread proxy from cell means (conservative).
    var_v = sum(c.n * (c.mean_velocity - local_velocity) ** 2 for c in usable) / max(n_total - 1, 1)
    var_s = sum(c.n * (c.mean_size - local_size) ** 2 for c in usable) / max(n_total - 1, 1)
    # A single cell (or identical cell means) yields zero variance and a
    # degenerate zero-width interval. Floor the spread at 5% of the global
    # mean so intervals stay honest when between-cell spread is unobserved.
    var_v = max(var_v, (0.05 * global_velocity) ** 2)
    var_s = max(var_s, (0.05 * global_size) ** 2)

    est_v, int_v = _shrunk_estimate(local_velocity, global_velocity, n_total, math.sqrt(var_v))
    est_s, int_s = _shrunk_estimate(local_size, global_size, n_total, math.sqrt(var_s))

    # Holdout-style error: weighted absolute deviation of cell means from the
    # shrunk estimates, relative to the global means.
    err = 0.0
    for c in usable:
        err += c.n * (abs(c.mean_velocity - est_v) / global_velocity + abs(c.mean_size - est_s) / global_size)
    err /= (2.0 * n_total)

    pack = ParameterPack(
        region=region, version=version,
        velocity_multiplier=est_v / global_velocity,
        size_multiplier=est_s / global_size,
        velocity_interval=(int_v[0] / global_velocity, int_v[1] / global_velocity),
        size_interval=(int_s[0] / global_size, int_s[1] / global_size),
        n_screenings=n_total,
        holdout_error=err,
        previous_digest=previous.digest if previous else None,
    )
    return pack.seal()


def adopt_if_better(candidate: ParameterPack, current: ParameterPack | None) -> tuple[ParameterPack, str]:
    """Adoption gate: a pack activates only if its holdout error improves."""
    if current is None:
        return candidate, "adopted: no current pack"
    if candidate.holdout_error < current.holdout_error:
        return candidate, f"adopted: holdout {candidate.holdout_error:.4f} < {current.holdout_error:.4f}"
    return current, f"rejected: holdout {candidate.holdout_error:.4f} >= {current.holdout_error:.4f}; rolled back to v{current.version}"
