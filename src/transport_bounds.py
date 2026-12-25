"""Literature-bounded dimensionless transport groups and physiological envelopes.

Parameterizes the compartment-exchange/uptake solver (src/stage_network.js) in
canonical dimensionless groups without altering stage_network.js (preserving its
verifier-standard receipt digests):
  - Damkohler number: Da = k_uptake / k_exchange
  - Dimensionless residence time: tau = k_exchange * t

Epistemic status: "S" (literature-bounded scenario envelopes; physical
validation of the full 3D tissue-graph remains UNKNOWN).
Sources documented in docs/grounding_sources.md §8:
  - pO2 17.9±6.9 mmHg (8-10w), 60.7±8.5 mmHg (12-13w), recorded here as
    "Rodesch et al. (1992) / Jauniaux & Burton". That attribution is UNVERIFIED:
    a reviewer recalls these exact values from Jauniaux et al. 2000 (Am J
    Pathol), not Rodesch 1992. The paper could not be reached to confirm, so the
    attribution is left as recorded and marked attribution_status="UNKNOWN"
    (docs/grounding_audit.md G13). The low/high are mean ± 1 SD of the source
    sample (n not recorded here): a dispersion, not a confidence interval.
  - Chernyavsky et al. (2010) / Pearce et al. (2016): D ~ 1.7e-9 m^2/s,
    w ~ 2.8e-5 m/s, c0 ~ 6.7e-2 mol/m^3, c_max in [7.3, 9.8] mol/m^3. Only the
    nominal values are attributed. The low/high widths of D (1.0e-9 to 2.5e-9)
    and w (1.0e-5 to 6.0e-5) have no recorded source: they are model choices
    (width_class="I"), not literature bounds (docs/grounding_audit.md G14).
"""
from __future__ import annotations

import math
from dataclasses import dataclass

EPISTEMIC_CLASS = "S"


@dataclass(frozen=True)
class PhysicalEnvelope:
    name: str
    nominal: float
    low: float
    high: float
    unit: str
    source: str
    # Epistemic class of the low/high width (key in docs/grounding_audit.md):
    # "I" = invented / model choice with no source for the width.
    width_class: str = "I"
    # "UNKNOWN" until the cited paper has been checked against these numbers.
    attribution_status: str = "UNKNOWN"
    width_note: str = ""


O2_DIFFUSIVITY_PLASMA = PhysicalEnvelope(
    name="O2 diffusivity in plasma/blood",
    nominal=1.7e-9,
    low=1.0e-9,
    high=2.5e-9,
    unit="m^2/s",
    source="Chernyavsky et al. (2010)",
    width_class="I",
    width_note="nominal from the cited source; low/high widths have no recorded source",
)

INTERFACE_PERMEABILITY = PhysicalEnvelope(
    name="Effective materno-fetal interface permeability",
    nominal=2.8e-5,
    low=1.0e-5,
    high=6.0e-5,
    unit="m/s",
    source="Chernyavsky et al. (2010) / Pearce et al. (2016)",
    width_class="I",
    width_note="nominal from the cited sources; low/high widths have no recorded source",
)

PO2_FIRST_TRIMESTER_EARLY = PhysicalEnvelope(
    name="Intervillous pO2 (8-10 weeks)",
    nominal=17.9,
    low=17.9 - 6.9,
    high=17.9 + 6.9,
    unit="mmHg",
    source="Rodesch et al. (1992) / Jauniaux & Burton (attribution unverified)",
    width_class="T",
    width_note="mean ± 1 SD of the source sample; n not recorded; not a confidence interval",
)

PO2_FIRST_TRIMESTER_TRANSITION = PhysicalEnvelope(
    name="Intervillous pO2 (12-13 weeks)",
    nominal=60.7,
    low=60.7 - 8.5,
    high=60.7 + 8.5,
    unit="mmHg",
    source="Rodesch et al. (1992) / Jauniaux & Burton (attribution unverified)",
    width_class="T",
    width_note="mean ± 1 SD of the source sample; n not recorded; not a confidence interval",
)


def exchange_rate_per_s(area_to_volume_per_m: float, permeability_m_per_s: float = INTERFACE_PERMEABILITY.nominal) -> float:
    """Compute characteristic inter-compartment exchange rate k_exchange = w * (A / V) [1/s]."""
    if not (math.isfinite(area_to_volume_per_m) and area_to_volume_per_m > 0):
        raise ValueError("area_to_volume_per_m must be finite and positive")
    if not (math.isfinite(permeability_m_per_s) and permeability_m_per_s > 0):
        raise ValueError("permeability_m_per_s must be finite and positive")
    return permeability_m_per_s * area_to_volume_per_m


def damkohler_number(uptake_rate_per_s: float, exchange_rate: float) -> float:
    """Dimensionless Damkohler number Da = k_uptake / k_exchange."""
    if not (math.isfinite(uptake_rate_per_s) and uptake_rate_per_s >= 0):
        raise ValueError("uptake_rate_per_s must be finite and non-negative")
    if not (math.isfinite(exchange_rate) and exchange_rate > 0):
        raise ValueError("exchange_rate must be finite and positive")
    return uptake_rate_per_s / exchange_rate


def dimensionless_residence_time(exchange_rate: float, time_s: float) -> float:
    """Dimensionless residence time tau = k_exchange * t."""
    if not (math.isfinite(exchange_rate) and exchange_rate > 0):
        raise ValueError("exchange_rate must be finite and positive")
    if not (math.isfinite(time_s) and time_s >= 0):
        raise ValueError("time_s must be finite and non-negative")
    return exchange_rate * time_s
