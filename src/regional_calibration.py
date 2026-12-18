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
import re
import unicodedata
from dataclasses import dataclass, fields

MIN_COUNT = 20
PRIOR_STRENGTH = 50.0  # pseudo-observations anchoring the global prior

PACK_FORMAT = "open-embryology-sim.parameter-pack.v0.2.1"
MIGRATION_DOC = "docs/migration_v0.2.1.md"


def canonical(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def sha256(data: bytes | str) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


class LegacyPackError(ValueError):
    """A v0.2.0 pack was offered where a v0.2.1 pack is required."""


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

    def __post_init__(self) -> None:
        # JSON has no tuples. Normalize sequences so a pack reloaded from JSON
        # compares equal to the in-memory pack it was saved from. Values are
        # kept as given (no float coercion) so the sealed digest is unchanged.
        for name in ("velocity_interval", "size_interval", "training_bands", "reference_means"):
            value = getattr(self, name)
            if isinstance(value, list):
                setattr(self, name, tuple(value))

    def sealed_body(self) -> dict:
        return {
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

    def seal(self) -> "ParameterPack":
        self.digest = sha256(canonical(self.sealed_body()))
        return self

    def seal_verifies(self) -> bool:
        """True if the stored digest still matches the sealed fields.

        This shows the pack was not edited after sealing. It says nothing about
        whether its fit was independent of any validation panel.
        """
        try:
            return isinstance(self.digest, str) and self.digest == sha256(canonical(self.sealed_body()))
        except (TypeError, ValueError):
            return False


# v0.2.0 sealed these fields, in this form, and nothing else.
_LEGACY_V020_FIELDS = (
    "region", "version", "velocity_multiplier", "size_multiplier", "velocity_interval",
    "size_interval", "n_screenings", "holdout_error", "previous_digest", "digest",
    "n_effective", "velocity_interval_kind", "size_interval_kind",
)


@dataclass(frozen=True)
class LegacyPack:
    """A v0.2.0 parameter pack, readable but never adoptable.

    v0.2.0 packs record neither the age bands they were fitted on nor the
    reference means their multipliers are relative to, and their only quality
    figure (holdout_error) was an in-sample fit error. v0.2.1 therefore cannot
    compare one on an independent validation panel. Use it to read the old
    multipliers and as ``previous=`` when refitting, so the digest chain
    continues. See docs/migration_v0.2.1.md.
    """
    region: str
    version: int
    velocity_multiplier: float
    size_multiplier: float
    velocity_interval: tuple[float, float]
    size_interval: tuple[float, float]
    n_screenings: int
    holdout_error: float
    previous_digest: str | None
    digest: str
    n_effective: int
    velocity_interval_kind: str
    size_interval_kind: str


def _strict_json(text: str) -> dict:
    def no_constants(name: str) -> None:
        raise ValueError(f"pack JSON contains {name}, which is not valid JSON")
    try:
        data = json.loads(text, parse_constant=no_constants)
    except json.JSONDecodeError as exc:
        raise ValueError(f"pack is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError("pack JSON must be an object")
    return data


def pack_to_json(pack: ParameterPack) -> str:
    """Canonical JSON for a sealed v0.2.1 pack (the only supported save format)."""
    if not isinstance(pack, ParameterPack):
        raise TypeError("pack_to_json needs a ParameterPack")
    if not pack.seal_verifies():
        raise ValueError("pack is unsealed or was edited after sealing; call seal() deliberately first")
    return canonical({"format": PACK_FORMAT, **pack.sealed_body(), "digest": pack.digest})


def pack_from_json(text: str) -> ParameterPack:
    """Reload a pack saved by pack_to_json and check its seal.

    A verified seal shows only that the fields are the ones that were sealed.
    The recorded training_bands and reference_means are the saver's own claims;
    adopt_if_better still requires an independent validation panel and still
    rejects panels that overlap those bands.
    """
    data = _strict_json(text)
    if "holdout_error" in data and "fit_error" not in data:
        raise LegacyPackError(
            "This is a v0.2.0 parameter pack. It does not record the age bands it was fitted on or its "
            "reference means, so v0.2.1 cannot test it on an independent validation panel. Read it with "
            "load_legacy_pack(), refit from the original aggregate cells with fit_pack(..., previous=<legacy pack>), "
            f"and compare the refit on a validation panel. Steps: {MIGRATION_DOC}"
        )
    if data.get("format") != PACK_FORMAT:
        raise ValueError(f"unknown pack format {data.get('format')!r}; expected {PACK_FORMAT!r}")
    expected = {f.name for f in fields(ParameterPack)} | {"format"}
    missing, extra = expected - set(data), set(data) - expected
    if missing or extra:
        raise ValueError(f"pack fields differ from v0.2.1: missing {sorted(missing)}, unexpected {sorted(extra)}")
    data.pop("format")
    pack = ParameterPack(**data)
    _check_pack_types(pack)
    if not pack.seal_verifies():
        raise ValueError("pack digest does not match its fields; it was edited after sealing")
    return pack


def load_legacy_pack(text: str) -> LegacyPack:
    """Read a v0.2.0 pack (dataclasses.asdict JSON) and check its v0.2.0 seal."""
    data = _strict_json(text)
    if set(data) != set(_LEGACY_V020_FIELDS):
        raise ValueError(f"not a v0.2.0 pack: fields {sorted(data)}")
    for name in ("velocity_interval", "size_interval"):
        if not isinstance(data[name], list) or len(data[name]) != 2:
            raise ValueError(f"v0.2.0 pack {name} must be a pair")
    body = {k: data[k] for k in _LEGACY_V020_FIELDS if k != "digest"}
    if data["digest"] != sha256(canonical(body)):
        raise ValueError("v0.2.0 pack digest does not match its fields; it was edited after sealing")
    return LegacyPack(**{**data, "velocity_interval": tuple(data["velocity_interval"]),
                         "size_interval": tuple(data["size_interval"])})


def _check_pack_types(pack: ParameterPack) -> None:
    num = _finite_number
    ok = (
        isinstance(pack.region, str) and type(pack.version) is int
        and num(pack.velocity_multiplier) and num(pack.size_multiplier) and num(pack.fit_error)
        and all(isinstance(t, tuple) and len(t) == 2 and all(num(v) for v in t)
                for t in (pack.velocity_interval, pack.size_interval))
        and type(pack.n_screenings) is int and type(pack.n_effective) is int
        and (pack.previous_digest is None or isinstance(pack.previous_digest, str))
        and isinstance(pack.digest, str)
        and (pack.training_bands is None or all(isinstance(b, str) for b in pack.training_bands))
        and (pack.reference_means is None or (len(pack.reference_means) == 2
                                              and all(num(v) and v > 0 for v in pack.reference_means)))
    )
    if not ok:
        raise ValueError("pack has fields of the wrong type or nonfinite values")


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
    previous: ParameterPack | LegacyPack | None = None,
    prior_sd_velocity: float | None = None,
    prior_sd_size: float | None = None,
) -> ParameterPack:
    """Fit velocity/size multipliers for one region from aggregate cells.

    Suppressed cells (n < MIN_COUNT) are excluded. Multipliers are ratios of
    the shrunk local mean to the global mean, so 1.0 means 'matches global'.
    ``previous`` may be a LegacyPack, so a refit of a v0.2.0 pack keeps the
    digest chain.
    """
    try:
        return _fit_pack(region, cells, global_velocity, global_size, version, previous,
                         prior_sd_velocity, prior_sd_size)
    except OverflowError as exc:
        raise ValueError(f"aggregate values overflow float arithmetic: {exc}") from exc


def _fit_pack(region, cells, global_velocity, global_size, version, previous, prior_sd_velocity, prior_sd_size):
    if not (math.isfinite(global_velocity) and global_velocity > 0):
        raise ValueError(f"global_velocity must be finite and positive, got {global_velocity}")
    if not (math.isfinite(global_size) and global_size > 0):
        raise ValueError(f"global_size must be finite and positive, got {global_size}")
    for c in cells:
        _check_count(c)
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

    n_eff_total = sum(_effective_n(c) for c in usable)

    local_velocity = sum(c.n * c.mean_velocity for c in usable) / n_total
    local_size = sum(c.n * c.mean_size for c in usable) / n_total
    between_v = sum(c.n * (c.mean_velocity - local_velocity) ** 2 for c in usable) / max(n_total - 1, 1)
    between_s = sum(c.n * (c.mean_size - local_size) ** 2 for c in usable) / max(n_total - 1, 1)

    # Any SD a cell reports must be a finite, non-negative number whose
    # pooled variance term is representable, even when the pooled path is not
    # taken because another cell lacks one.
    for c in usable:
        for name in ("sd_velocity", "sd_size"):
            value = getattr(c, name)
            if value is None:
                continue
            if not (_finite_number(value) and value >= 0 and math.isfinite(float(value) * float(value) * c.n)):
                raise ValueError(f"Invalid {name}={value}")

    has_within_v = all(c.sd_velocity is not None for c in usable)
    has_within_s = all(c.sd_size is not None for c in usable)

    if has_within_v:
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

    if not all(math.isfinite(x) for x in (est_v, est_s, *int_v, *int_s, err)):
        raise ValueError("fit produced a nonfinite multiplier or interval; check the aggregate values")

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


_DASHES = dict.fromkeys(map(ord, "\u2010\u2011\u2012\u2013\u2014\u2015\u2212\ufe58\ufe63\uff0d"), "-")
_BAND_RANGE = re.compile(r"(\d+)(?:-(\d+))?(w|wk|wks|week|weeks|d|day|days)")


def _band_key(label: str) -> str:
    """Normalize a band label: NFKC, one hyphen for every dash, no spaces, casefold."""
    text = unicodedata.normalize("NFKC", label).translate(_DASHES)
    return "".join(text.split()).casefold()


def _band_days(key: str) -> tuple[int, int] | None:
    """Half-open day range for labels like '8-10w', '28w' or '56-70d'; None if opaque.

    Week bands count completed weeks, so '8-10w' is days 56 to 76 inclusive.
    """
    match = _BAND_RANGE.fullmatch(key)
    if not match:
        return None
    lo, hi = int(match.group(1)), int(match.group(2) or match.group(1))
    if hi < lo:
        raise ValueError(f"Age band {key!r} ends before it starts")
    scale = 7 if match.group(3).startswith("w") else 1
    return lo * scale, (hi + 1) * scale


def _overlapping(a: tuple[str, ...], b: tuple[str, ...]) -> list[tuple[str, str]]:
    found = []
    for x in a:
        for y in b:
            if x == y:
                found.append((x, y))
                continue
            rx, ry = _band_days(x), _band_days(y)
            if rx and ry and rx[0] < ry[1] and ry[0] < rx[1]:
                found.append((x, y))
    return found


def _finite_number(x: object) -> bool:
    """A real int or float that converts to a finite float (bool and 10**400 do not)."""
    if type(x) not in (int, float):
        return False
    try:
        return math.isfinite(float(x))
    except OverflowError:
        return False


def _finite_positive(x: object) -> bool:
    return _finite_number(x) and x > 0


def _check_count(cell: ScreeningCell) -> None:
    """Counts must be real integers before suppression is decided (bool is not a count)."""
    if type(cell.n) is not int or cell.n < 0:
        raise ValueError(f"Cell count must be a non-negative integer, got {cell.n!r}")
    try:
        float(cell.n)
    except OverflowError as exc:
        raise ValueError(f"Cell count {cell.n} is too large for float arithmetic") from exc


def _effective_n(cell: ScreeningCell) -> int:
    eff = cell.n if cell.n_effective is None else cell.n_effective
    if type(eff) is not int or eff <= 0 or eff > cell.n:
        raise ValueError(f"Invalid n_effective={eff!r} for cell n={cell.n}")
    return eff


def _checked_bands(cells: list[ScreeningCell]) -> tuple[str, ...]:
    """Validate usable cells and return their normalized bands, sorted.

    Rejects exact duplicates after normalization (so '8-10w', '8–10w' and
    '8-10 W' are one band) and overlapping day ranges ('8-10w' with '9-11w',
    or '8-10w' with '56-70d'). Labels that do not parse as a week or day range
    can only be checked for exact duplicates.
    """
    bands = []
    for cell in cells:
        if not isinstance(cell.age_band, str) or not cell.age_band.strip():
            raise ValueError("Each aggregate cell needs an age band")
        _check_count(cell)
        if cell.n <= 0 or not all(_finite_positive(x) for x in (cell.mean_velocity, cell.mean_size)):
            raise ValueError("Cell needs a positive integer count and positive finite means")
        bands.append(_band_key(cell.age_band))
    if len(set(bands)) != len(bands):
        raise ValueError("Duplicate age band in region; reconcile overlapping counts first")
    ordered = tuple(sorted(bands))
    for i, band in enumerate(ordered):
        clash = _overlapping((band,), ordered[i + 1:])
        if clash:
            raise ValueError(f"Overlapping age bands {clash[0][0]!r} and {clash[0][1]!r}; reconcile overlapping counts first")
    return ordered


def adopt_if_better(
    candidate: ParameterPack, current: ParameterPack | None, *,
    validation_cells: list[ScreeningCell] | None = None,
) -> tuple[ParameterPack | None, str]:
    """Compare both packs on one caller-supplied independent panel.

    Disjoint band labels are a guard, not proof of subject independence.
    The caller must ensure validation participants were not used in either fit.
    A pack's recorded training_bands and reference_means are its own claims,
    including after pack_from_json; a verified seal only shows they were not
    edited after sealing. Without validation evidence, retain the incumbent
    (or no pack). A v0.2.0 LegacyPack never takes part; refit it first.
    """
    if isinstance(current, LegacyPack) or isinstance(candidate, LegacyPack):
        return current, f"rejected: v0.2.0 pack has no fit provenance; refit it first ({MIGRATION_DOC})"
    if not candidate.seal_verifies():
        return current, "rejected: candidate digest does not match its sealed fields"
    if current is not None and not current.seal_verifies():
        return current, "rejected: incumbent digest does not match its sealed fields"
    validation_cells = validation_cells or []
    for c in validation_cells:
        _check_count(c)
    panel = [c for c in validation_cells
             if c.region == candidate.region and not c.suppressed()]
    bands = _checked_bands(panel)
    for c in panel:
        _effective_n(c)
    if not panel or not candidate.training_bands or not candidate.reference_means:
        return current, "rejected: missing independent validation or fit provenance"
    if current is not None and (
        current.region != candidate.region or current.reference_means != candidate.reference_means
        or current.training_bands is None
    ):
        return current, "rejected: incompatible incumbent or missing fit provenance"
    fitted = tuple(_band_key(b) for b in candidate.training_bands) + tuple(
        _band_key(b) for b in (current.training_bands if current else ()))
    if _overlapping(fitted, bands):
        return current, "rejected: validation contains or overlaps a fitted age band"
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
