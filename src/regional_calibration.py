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
    sd_velocity: float | None = None
    sd_size: float | None = None
    n_effective: int | None = None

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
    fit_error: float
    previous_digest: str | None = None
    digest: str = ""
    n_effective: int = 0
    velocity_interval_kind: str = "prior_only"
    size_interval_kind: str = "prior_only"
    training_bands: tuple[str, ...] | None = None
    reference_means: tuple[float, float] | None = None

    def seal(self) -> "ParameterPack":
        body = {
            "region": self.region,
            "version": self.version,
            "velocity_multiplier": self.velocity_multiplier,
            "size_multiplier": self.size_multiplier,
            "velocity_interval": list(self.velocity_interval),
            "size_interval": list(self.size_interval),
            "n_screenings": self.n_screenings,
            "n_effective": self.n_effective,
            "velocity_interval_kind": self.velocity_interval_kind,
            "size_interval_kind": self.size_interval_kind,
            "fit_error": self.fit_error,
            "training_bands": self.training_bands,
            "reference_means": self.reference_means,
            "previous_digest": self.previous_digest,
        }
        self.digest = sha256(canonical(body))
        return self


def _shrunk_estimate(local_mean: float, global_mean: float, n: int, local_sd: float) -> tuple[float, tuple[float, float]]:
    """Empirical-Bayes style shrinkage: weight local evidence by n/(n+prior)."""
    w = n / (n + PRIOR_STRENGTH)
    estimate = w * local_mean + (1.0 - w) * global_mean
    # Legacy proxy sd when only cell means are available.
    post_sd = local_sd / math.sqrt(n + PRIOR_STRENGTH) if local_sd > 0 else 0.0
    return estimate, (estimate - 1.96 * post_sd, estimate + 1.96 * post_sd)


def _shrunk_pooled_estimate(
    local_mean: float,
    global_mean: float,
    n_eff: int,
    total_sd: float,
    prior_sd: float | None = None,
) -> tuple[float, tuple[float, float]]:
    """Shrinkage estimate using effective sample size and within+between SD.

    Unlike the legacy proxy, the local sampling SE uses w * total_sd / sqrt(n_eff)
    so PRIOR_STRENGTH does not artificially narrow the interval when n_eff is small.
    """
    w = n_eff / (n_eff + PRIOR_STRENGTH)
    estimate = w * local_mean + (1.0 - w) * global_mean
    local_var = (w ** 2) * (total_sd ** 2) / n_eff
    prior_var = ((1.0 - w) ** 2) * (prior_sd ** 2) if prior_sd is not None else 0.0
    se = math.sqrt(local_var + prior_var)
    return estimate, (estimate - 1.96 * se, estimate + 1.96 * se)


def fit_pack(
    region: str,
    cells: list[ScreeningCell],
    global_velocity: float,
    global_size: float,
    version: int,
    previous: ParameterPack | None = None,
    prior_sd_velocity: float | None = None,
    prior_sd_size: float | None = None,
) -> ParameterPack:
    """Fit velocity/size multipliers for one region from aggregate cells.

    Suppressed cells (n < MIN_COUNT) are excluded. Multipliers are ratios of
    the shrunk local mean to the global mean, so 1.0 means 'matches global'.
    """
    if not (math.isfinite(global_velocity) and global_velocity > 0):
        raise ValueError(f"global_velocity must be finite and positive, got {global_velocity}")
    if not (math.isfinite(global_size) and global_size > 0):
        raise ValueError(f"global_size must be finite and positive, got {global_size}")
    usable = [c for c in cells if c.region == region and not c.suppressed()]
    bands = _checked_bands(usable)
    n_total = sum(c.n for c in usable)
    if not usable or n_total == 0:
        pack = ParameterPack(
            region=region, version=version,
            velocity_multiplier=1.0, size_multiplier=1.0,
            velocity_interval=(1.0, 1.0), size_interval=(1.0, 1.0),
            n_screenings=0, fit_error=0.0,
            training_bands=bands, reference_means=(global_velocity, global_size),
            previous_digest=previous.digest if previous else None,
            n_effective=0,
            velocity_interval_kind="prior_only",
            size_interval_kind="prior_only",
        )
        return pack.seal()

    n_eff_total = 0
    for c in usable:
        eff = c.n if c.n_effective is None else c.n_effective
        if type(eff) is not int or eff <= 0 or eff > c.n:
            raise ValueError(f"Invalid n_effective={eff} for cell n={c.n}")
        n_eff_total += eff

    local_velocity = sum(c.n * c.mean_velocity for c in usable) / n_total
    local_size = sum(c.n * c.mean_size for c in usable) / n_total
    between_v = sum(c.n * (c.mean_velocity - local_velocity) ** 2 for c in usable) / max(n_total - 1, 1)
    between_s = sum(c.n * (c.mean_size - local_size) ** 2 for c in usable) / max(n_total - 1, 1)

    has_within_v = all(c.sd_velocity is not None for c in usable)
    has_within_s = all(c.sd_size is not None for c in usable)

    if has_within_v:
        for c in usable:
            if not (math.isfinite(c.sd_velocity) and c.sd_velocity >= 0):
                raise ValueError(f"Invalid sd_velocity={c.sd_velocity}")
        within_v = sum((c.n - 1) * (c.sd_velocity ** 2) for c in usable) / max(n_total - len(usable), 1)
        var_v = within_v + between_v
        if var_v <= 0.0:
            var_v = (0.05 * global_velocity) ** 2
            vel_kind = "floored_assumption"
        else:
            vel_kind = "pooled_within_cell"
        est_v, int_v = _shrunk_pooled_estimate(
            local_velocity, global_velocity, n_eff_total, math.sqrt(var_v), prior_sd_velocity
        )
    else:
        floor_v = (0.05 * global_velocity) ** 2
        floored_v = between_v < floor_v
        var_v = max(between_v, floor_v)
        vel_kind = "floored_assumption" if floored_v else "between_cell_proxy"
        est_v, int_v = _shrunk_estimate(local_velocity, global_velocity, n_eff_total, math.sqrt(var_v))

    if has_within_s:
        for c in usable:
            if not (math.isfinite(c.sd_size) and c.sd_size >= 0):
                raise ValueError(f"Invalid sd_size={c.sd_size}")
        within_s = sum((c.n - 1) * (c.sd_size ** 2) for c in usable) / max(n_total - len(usable), 1)
        var_s = within_s + between_s
        if var_s <= 0.0:
            var_s = (0.05 * global_size) ** 2
            size_kind = "floored_assumption"
        else:
            size_kind = "pooled_within_cell"
        est_s, int_s = _shrunk_pooled_estimate(
            local_size, global_size, n_eff_total, math.sqrt(var_s), prior_sd_size
        )
    else:
        floor_s = (0.05 * global_size) ** 2
        floored_s = between_s < floor_s
        var_s = max(between_s, floor_s)
        size_kind = "floored_assumption" if floored_s else "between_cell_proxy"
        est_s, int_s = _shrunk_estimate(local_size, global_size, n_eff_total, math.sqrt(var_s))

    # In-sample diagnostic only. Never used to decide adoption.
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
        fit_error=err,
        training_bands=bands, reference_means=(global_velocity, global_size),
        previous_digest=previous.digest if previous else None,
        n_effective=n_eff_total,
        velocity_interval_kind=vel_kind,
        size_interval_kind=size_kind,
    )
    return pack.seal()


def _checked_bands(cells: list[ScreeningCell]) -> tuple[str, ...]:
    bands = []
    for cell in cells:
        if not isinstance(cell.age_band, str) or not cell.age_band.strip():
            raise ValueError("Each aggregate cell needs an age band")
        if type(cell.n) is not int or cell.n <= 0 or any(
            not math.isfinite(x) or x <= 0 for x in (cell.mean_velocity, cell.mean_size)
        ):
            raise ValueError("Cell needs a positive integer count and positive finite means")
        bands.append(cell.age_band.strip().casefold())
    if len(set(bands)) != len(bands):
        raise ValueError("Duplicate age band in region; reconcile overlapping counts first")
    return tuple(sorted(bands))


def adopt_if_better(
    candidate: ParameterPack, current: ParameterPack | None, *,
    validation_cells: list[ScreeningCell] | None = None,
) -> tuple[ParameterPack | None, str]:
    """Compare both packs on one caller-supplied independent panel.

    Disjoint band labels are a guard, not proof of subject independence.
    The caller must ensure validation participants were not used in either fit.
    Without validation evidence, retain the incumbent (or no pack).
    """
    panel = [c for c in (validation_cells or [])
             if c.region == candidate.region and not c.suppressed()]
    bands = _checked_bands(panel)
    if not panel or not candidate.training_bands or not candidate.reference_means:
        return current, "rejected: missing independent validation or fit provenance"
    if current is not None and (
        current.region != candidate.region or current.reference_means != candidate.reference_means
        or current.training_bands is None
    ):
        return current, "rejected: incompatible incumbent or missing fit provenance"
    fitted = set(candidate.training_bands) | set(current.training_bands if current else ())
    if fitted.intersection(bands):
        return current, "rejected: validation contains a fitted age band"
    gv, gs = candidate.reference_means
    total = sum(c.n for c in panel)

    def loss(vm: float, sm: float) -> float:
        return sum(c.n * (abs(c.mean_velocity / gv - vm) + abs(c.mean_size / gs - sm))
                   for c in panel) / (2 * total)

    new = loss(candidate.velocity_multiplier, candidate.size_multiplier)
    old = loss(current.velocity_multiplier, current.size_multiplier) if current else loss(1.0, 1.0)
    if new < old:
        return candidate, f"adopted: validation {new:.4f} < {old:.4f}"
    return current, f"rejected: validation {new:.4f} >= {old:.4f}"
