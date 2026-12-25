"""Tests for src/transport_bounds.py (dimensionless Da, tau, and O2 envelopes)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from transport_bounds import (
    EPISTEMIC_CLASS,
    INTERFACE_PERMEABILITY,
    O2_DIFFUSIVITY_PLASMA,
    PO2_FIRST_TRIMESTER_EARLY,
    PO2_FIRST_TRIMESTER_TRANSITION,
    damkohler_number,
    dimensionless_residence_time,
    exchange_rate_per_s,
)

assert EPISTEMIC_CLASS == "S"
for env in (O2_DIFFUSIVITY_PLASMA, INTERFACE_PERMEABILITY, PO2_FIRST_TRIMESTER_EARLY, PO2_FIRST_TRIMESTER_TRANSITION):
    assert env.low < env.nominal < env.high

# Epistemic labels (docs/grounding_audit.md G13, G14). The diffusivity and permeability
# widths have no recorded source, so they are model choices (I), never literature
# bounds; the pO2 attribution is unverified, so it stays UNKNOWN until checked.
assert O2_DIFFUSIVITY_PLASMA.width_class == "I" and INTERFACE_PERMEABILITY.width_class == "I"
for env in (PO2_FIRST_TRIMESTER_EARLY, PO2_FIRST_TRIMESTER_TRANSITION):
    assert env.width_class == "T" and "unverified" in env.source
    assert "not a confidence interval" in env.width_note
for env in (O2_DIFFUSIVITY_PLASMA, INTERFACE_PERMEABILITY, PO2_FIRST_TRIMESTER_EARLY, PO2_FIRST_TRIMESTER_TRANSITION):
    assert env.attribution_status == "UNKNOWN"
    assert env.width_class in {"B", "T", "F", "S", "I", "N"}

# Physical scaling: doubling area-to-volume doubles exchange rate and halves Da.
k1 = exchange_rate_per_s(1000.0)
k2 = exchange_rate_per_s(2000.0)
assert abs(k2 - 2.0 * k1) < 1e-12
assert abs(damkohler_number(0.1, k2) - 0.5 * damkohler_number(0.1, k1)) < 1e-12
assert abs(dimensionless_residence_time(k1, 10.0) - 10.0 * k1) < 1e-12

# Oxygen tension rises sharply from 8-10w to 12-13w (non-overlapping 1-SD intervals).
assert PO2_FIRST_TRIMESTER_EARLY.high < PO2_FIRST_TRIMESTER_TRANSITION.low

for fn, args in (
    (exchange_rate_per_s, (0.0,)),
    (exchange_rate_per_s, (-1.0,)),
    (damkohler_number, (-0.1, 1.0)),
    (damkohler_number, (0.1, 0.0)),
    (dimensionless_residence_time, (1.0, -5.0)),
):
    try:
        fn(*args)
        raise AssertionError(f"Expected ValueError for {fn.__name__}{args}")
    except ValueError:
        pass

print("PASS transport_bounds: Da/tau scaling, O2 transition separation, domain guards")
