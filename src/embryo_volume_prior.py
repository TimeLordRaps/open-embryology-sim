"""First-trimester Embryonic Volume (EV) equations and local authorized loader.

Implements the published logarithmic regression equations from:
  Rousian M et al. (2010), Human Reproduction (Rotterdam Periconceptional
  Cohort / Predict Study; GA fit corrected by doi:10.1093/humrep/des135), spanning 5+5 to 12+6 weeks (40 to 90 days).

Epistemic status: "T" (transcribed mean equations only; residual SD and n are
not yet extracted into this module, so no confidence interval is emitted).
No external tables or cohort datasets are bundled. Users who hold authorized
summary tables (from Predict, Kyoto Collection, or 3DISCO) can validate and
load them locally via load_authorized_morphometry_json().
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

EPISTEMIC_CLASS = "T"
GA_DAYS_RANGE = (40.0, 90.0)  # 5+5 to 12+6 weeks
# Operating bounds for ev_cm3_from_crl_mm. Class I (model choice): no source for
# 2 and 70 mm is recorded in this repository, and the CRL span of the embryos in
# Rousian et al. (2010) is UNKNOWN here (not yet extracted), so this is not the
# study's stated range of validity. See docs/grounding_audit.md G12.
CRL_MM_RANGE = (2.0, 70.0)
CRL_MM_RANGE_CLASS = "I"


def ev_cm3_from_crl_mm(crl_mm: float) -> float:
    """Return expected Embryonic Volume (cm^3) from CRL (mm).

    log10(EV [cm^3]) = -3.56 + 2.72 * log10(CRL [mm])
    """
    if not (math.isfinite(crl_mm) and CRL_MM_RANGE[0] <= crl_mm <= CRL_MM_RANGE[1]):
        raise ValueError(f"CRL {crl_mm} mm outside supported range {CRL_MM_RANGE}")
    return 10.0 ** (-3.56 + 2.72 * math.log10(crl_mm))


def ev_cm3_from_ga_days(ga_days: float) -> float:
    """Return expected Embryonic Volume (cm^3) from gestational age (days).

    log10(EV [cm^3]) = -16.10 + 9.03 * log10(GA [days])
    """
    if not (math.isfinite(ga_days) and GA_DAYS_RANGE[0] <= ga_days <= GA_DAYS_RANGE[1]):
        raise ValueError(f"GA {ga_days} days outside supported range {GA_DAYS_RANGE}")
    return 10.0 ** (-16.10 + 9.03 * math.log10(ga_days))


@dataclass(frozen=True)
class MorphometryRow:
    stage: str
    n: int
    mean: float
    sd: float
    unit: str
    source_license: str


def _finite_non_negative(value: object) -> bool:
    """A real int or float that converts to a finite float >= 0 (bool and 10**400 do not)."""
    if type(value) not in (int, float):
        return False
    try:
        return math.isfinite(float(value)) and value >= 0
    except OverflowError:
        return False


def load_authorized_morphometry_json(path: str | Path) -> list[MorphometryRow]:
    """Validate and load a user-supplied local morphometry summary JSON file.

    Required per-row fields: stage (str), n (int > 0), mean (finite float >= 0),
    sd (finite float >= 0), unit (non-empty str), source_license (non-empty str).
    Each stage may appear only once (compared after trimming and case folding).
    This enforces the bound-bearing rule (docs/grounding_audit.md) on any
    locally supplied external table without bundling restricted data.
    source_license is recorded as supplied; this loader does not verify that
    the caller holds rights to the data, and it does not check units.
    """
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(raw, list) or not raw:
        raise ValueError("Expected a non-empty JSON list of morphometry rows")
    rows: list[MorphometryRow] = []
    seen_stages: dict[str, int] = {}
    for idx, item in enumerate(raw):
        if not isinstance(item, dict):
            raise ValueError(f"Row {idx} must be a JSON object")
        fields = [item.get(k) for k in ("stage", "unit", "source_license")]
        if any(not isinstance(value, str) or not value.strip() for value in fields):
            raise ValueError(f"Row {idx} requires non-empty string stage, unit, and source_license")
        stage, unit, source_license = (value.strip() for value in fields)
        n = item.get("n")
        mean = item.get("mean")
        sd = item.get("sd")
        if not stage or not unit or not source_license:
            raise ValueError(f"Row {idx} missing stage, unit, or source_license")
        if not isinstance(n, int) or isinstance(n, bool) or n <= 0:
            raise ValueError(f"Row {idx} must have positive integer n")
        if not _finite_non_negative(mean):
            raise ValueError(f"Row {idx} must have finite non-negative numeric mean")
        if not _finite_non_negative(sd):
            raise ValueError(f"Row {idx} must have finite non-negative numeric sd")
        key = stage.casefold()
        if key in seen_stages:
            raise ValueError(f"Row {idx} repeats stage {stage!r} from row {seen_stages[key]}")
        seen_stages[key] = idx
        rows.append(MorphometryRow(stage=stage, n=n, mean=float(mean), sd=float(sd), unit=unit, source_license=source_license))
    return rows
