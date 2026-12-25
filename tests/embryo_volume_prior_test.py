"""Tests for src/embryo_volume_prior.py (Rousian 2010 EV equations & local loader)."""
import json
import math
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
from embryo_volume_prior import (
    CRL_MM_RANGE,
    CRL_MM_RANGE_CLASS,
    EPISTEMIC_CLASS,
    ev_cm3_from_crl_mm,
    ev_cm3_from_ga_days,
    load_authorized_morphometry_json,
)

assert EPISTEMIC_CLASS == "T"
# The 2-70 mm CRL operating range has no recorded source: it is a model choice (I),
# not Rousian 2010's stated range (docs/grounding_audit.md G12).
assert CRL_MM_RANGE == (2.0, 70.0) and CRL_MM_RANGE_CLASS == "I"

# Doubling CRL increases EV by 2**2.72 (~6.59x, reported ~6.5-fold in Rousian 2010).
ev_10 = ev_cm3_from_crl_mm(10.0)
ev_20 = ev_cm3_from_crl_mm(20.0)
ratio = ev_20 / ev_10
assert abs(ratio - (2.0 ** 2.72)) < 1e-12
assert 6.5 < ratio < 6.7

# GA equation spans 40 to 90 days monotonically.
ev_40 = ev_cm3_from_ga_days(40.0)
ev_90 = ev_cm3_from_ga_days(90.0)
assert 0.0 < ev_40 < ev_90
# Independent numerical anchor from the 2012 corrigendum (doi:10.1093/humrep/des135).
assert math.isclose(ev_cm3_from_ga_days(70.0), 3.6411225920152037, rel_tol=1e-12)

# Domain guards must refuse extrapolation.
for bad_crl in (0.5, 1.9, 70.1, float("nan")):
    try:
        ev_cm3_from_crl_mm(bad_crl)
        raise AssertionError(f"Expected ValueError for CRL {bad_crl}")
    except ValueError:
        pass

for bad_ga in (39.9, 90.1, float("inf")):
    try:
        ev_cm3_from_ga_days(bad_ga)
        raise AssertionError(f"Expected ValueError for GA {bad_ga}")
    except ValueError:
        pass

# Local authorized loader validates bound-bearing schema and rejects missing n/sd.
with tempfile.TemporaryDirectory() as tmp:
    good_path = Path(tmp) / "good.json"
    good_path.write_text(json.dumps([
        {"stage": "CS19", "n": 10, "mean": 15.4, "sd": 2.4, "unit": "mm", "source_license": "user-authorized"}
    ]), encoding="utf-8")
    rows = load_authorized_morphometry_json(good_path)
    assert len(rows) == 1 and rows[0].stage == "CS19" and rows[0].n == 10

    for bad_row in (
        [{"stage": None, "n": 10, "mean": 15.4, "sd": 2.4, "unit": "mm", "source_license": "ok"}],
        [{"stage": "CS19", "n": 10, "mean": 15.4, "sd": 2.4, "unit": [], "source_license": None}],
        [{"stage": "CS19", "n": 10, "mean": -2, "sd": 2.4, "unit": "mm", "source_license": "ok"}],
        [{"stage": "CS19", "n": 0, "mean": 15.4, "sd": 2.4, "unit": "mm", "source_license": "ok"}],
        [{"stage": "CS19", "n": 10, "mean": 15.4, "unit": "mm", "source_license": "ok"}],
        [{"stage": "CS19", "n": 10, "mean": 15.4, "sd": 2.4, "unit": "mm", "source_license": ""}],
        # Huge integers used to escape as OverflowError instead of ValueError.
        [{"stage": "CS19", "n": 10, "mean": 10 ** 400, "sd": 2.4, "unit": "mm", "source_license": "ok"}],
        [{"stage": "CS19", "n": 10, "mean": 15.4, "sd": 10 ** 400, "unit": "mm", "source_license": "ok"}],
        # A stage listed twice (after trimming and case folding) would be double-counted.
        [{"stage": "CS19", "n": 10, "mean": 15.4, "sd": 2.4, "unit": "mm", "source_license": "ok"},
         {"stage": " cs19 ", "n": 12, "mean": 15.9, "sd": 2.1, "unit": "mm", "source_license": "ok"}],
    ):
        bad_path = Path(tmp) / "bad.json"
        bad_path.write_text(json.dumps(bad_row), encoding="utf-8")
        try:
            load_authorized_morphometry_json(bad_path)
            raise AssertionError(f"Expected ValueError for {bad_row}")
        except ValueError:
            pass

print("PASS embryo_volume_prior: Rousian 2010 equations, domain guards, local loader")
