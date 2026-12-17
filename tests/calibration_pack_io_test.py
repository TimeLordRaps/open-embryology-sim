"""Saved calibration packs: save -> JSON -> reload -> evaluate, and v0.2.0 packs.

Section 1 uses only names that existed before v0.2.1's save/load functions, so
it reproduces the original defect (a reloaded incumbent was always rejected as
incompatible because JSON turns tuples into lists).
"""
import json
import re
import sys
from dataclasses import asdict, replace
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from regional_calibration import ParameterPack, ScreeningCell, adopt_if_better, fit_pack

GV, GS = 1.0, 100.0
BANDS = ("20-24w", "25-29w", "30-34w", "35-40w")


def cells(vm, sm, n=500, bands=BANDS, region="north"):
    return [ScreeningCell(region, b, n, GV * vm, GS * sm) for b in bands]


incumbent = fit_pack("north", cells(1.15, 0.90), GV, GS, version=1)
better = fit_pack("north", cells(1.30, 0.80), GV, GS, version=2, previous=incumbent)
worse = fit_pack("north", cells(1.00, 1.00), GV, GS, version=2, previous=incumbent)
panel = [ScreeningCell("north", "independent-1", 100, 1.30, 80.0)]

# 1. Natural save path (dataclasses.asdict + json) must reload as a usable incumbent.
reloaded = ParameterPack(**json.loads(json.dumps(asdict(incumbent))))
for cand in (better, worse):
    want = adopt_if_better(cand, incumbent, validation_cells=panel)
    got = adopt_if_better(cand, reloaded, validation_cells=panel)
    assert got[1] == want[1], f"reloaded incumbent judged differently: {got[1]!r} vs {want[1]!r}"
assert adopt_if_better(better, reloaded, validation_cells=panel)[0] is better
assert adopt_if_better(worse, reloaded, validation_cells=panel)[0] is reloaded

from regional_calibration import (  # noqa: E402  (v0.2.1 save/load API)
    LegacyPack, LegacyPackError, load_legacy_pack, pack_from_json, pack_to_json,
)

# 2. Supported save format round-trips exactly and keeps its seal.
text = pack_to_json(incumbent)
again = pack_from_json(text)
assert again == incumbent and again.digest == incumbent.digest
assert pack_to_json(again) == text, "save -> load -> save must be byte-identical"
assert adopt_if_better(better, again, validation_cells=panel)[0] is better
assert adopt_if_better(worse, again, validation_cells=panel)[0] is again
cand_reloaded = pack_from_json(pack_to_json(better))
assert adopt_if_better(cand_reloaded, again, validation_cells=panel)[0] is cand_reloaded

# 3. Self-reported metadata is not validation: no panel, no adoption.
assert adopt_if_better(cand_reloaded, again)[0] is again
assert adopt_if_better(cand_reloaded, None)[0] is None
# A pack resealed with invented provenance still has to beat the panel, and
# still cannot be validated on a band it claims to have been fitted on.
invented = replace(better, training_bands=("independent-1",)).seal()
chosen, why = adopt_if_better(pack_from_json(pack_to_json(invented)), again, validation_cells=panel)
assert chosen is not invented and "overlaps a fitted age band" in why, why

# 4. Edited after sealing: refused on load, and refused by the gate.
edited = json.loads(text)
edited["training_bands"] = ["independent-9"]
for bad in (edited, {**json.loads(text), "velocity_multiplier": 1.3}):
    try:
        pack_from_json(json.dumps(bad))
    except ValueError as exc:
        assert "edited after sealing" in str(exc), exc
    else:
        raise AssertionError("edited pack loaded")
tampered = replace(better, velocity_multiplier=better.velocity_multiplier + 0.5)  # digest not resealed
assert "candidate digest" in adopt_if_better(tampered, incumbent, validation_cells=panel)[1]
assert "incumbent digest" in adopt_if_better(better, replace(incumbent, training_bands=("x",)), validation_cells=panel)[1]

# 5. Malformed JSON is a ValueError with a reason, never a pass.
base = json.loads(text)
assert '"fit_error":NaN' in re.sub(r'"fit_error":[^,}]+', '"fit_error":NaN', text)
for broken in (
    "[]", "not json", re.sub(r'"fit_error":[^,}]+', '"fit_error":NaN', text),
    json.dumps({k: v for k, v in base.items() if k != "reference_means"}),
    json.dumps({**base, "extra": 1}),
    json.dumps({**base, "format": "something-else"}),
    json.dumps({**base, "version": "1"}),
    json.dumps({**base, "reference_means": [1.0, -100.0]}),
):
    try:
        pack_from_json(broken)
    except ValueError:
        pass
    else:
        raise AssertionError(f"malformed pack accepted: {broken[:60]}")
try:
    pack_to_json(replace(incumbent, digest=""))
except ValueError:
    pass
else:
    raise AssertionError("unsealed pack saved")

# 6. Missing provenance is still rejected after reload.
no_prov = pack_from_json(pack_to_json(replace(better, training_bands=None).seal()))
assert "missing independent validation or fit provenance" in adopt_if_better(no_prov, None, validation_cells=panel)[1]
assert "incompatible incumbent" in adopt_if_better(better, pack_from_json(pack_to_json(
    replace(incumbent, training_bands=None).seal())), validation_cells=panel)[1]

# 7. Duplicate and overlapping bands, including look-alike labels.
for pair in (("8-10w", "8\u201310w"), ("8-10w", "8-10 w"), ("8-10w", "8-10W"),
             ("8-10w", "9-11w"), ("8-10w", "56-70d"), ("28w", "196-200d")):
    try:
        fit_pack("r", [ScreeningCell("r", pair[0], 100, 1.0, 100.0), ScreeningCell("r", pair[1], 100, 1.0, 100.0)],
                 GV, GS, version=1)
    except ValueError as exc:
        assert "Duplicate" in str(exc) or "Overlapping" in str(exc), exc
    else:
        raise AssertionError(f"bands {pair} double-counted")
adjacent = fit_pack("r", [ScreeningCell("r", "8-10w", 100, 1.0, 100.0), ScreeningCell("r", "11-13w", 100, 1.0, 100.0)],
                    GV, GS, version=1)
assert adjacent.n_screenings == 200
fitted_810 = fit_pack("r", [ScreeningCell("r", "8-10w", 100, 1.1, 100.0)], GV, GS, version=1)
for label in ("56-70d", "9-11w", "8\u201310 W"):
    why = adopt_if_better(fitted_810, None, validation_cells=[ScreeningCell("r", label, 100, 1.1, 100.0)])[1]
    assert "overlaps a fitted age band" in why, (label, why)
assert "adopted" in adopt_if_better(fitted_810, None, validation_cells=[ScreeningCell("r", "77-90d", 100, 1.1, 100.0)])[1]

# 8. Counts and magnitudes that are not numbers fail as ValueError.
for bad_cell in (
    ScreeningCell("x", "28w", True, 1.0, 100.0),        # bool is not a count, even though True < 20
    ScreeningCell("x", "28w", "100", 1.0, 100.0),
    ScreeningCell("x", "28w", 10 ** 400, 1.0, 100.0),
    ScreeningCell("x", "28w", 100, 10 ** 400, 100.0),
    ScreeningCell("x", "28w", 100, 1.0, 100.0, sd_velocity=1e200),
    ScreeningCell("x", "28w", 100, 1.0, 100.0, n_effective=True),
):
    try:
        fit_pack("x", [bad_cell, ScreeningCell("x", "30w", 100, 1.0, 100.0)], GV, GS, version=1)
    except ValueError:
        pass
    else:
        raise AssertionError(f"accepted {bad_cell}")
    try:
        adopt_if_better(fitted_810, None, validation_cells=[replace(bad_cell, region="r")])
    except ValueError:
        pass
    else:
        if not bad_cell.sd_velocity:  # the panel never uses sd; every other bad cell must fail
            raise AssertionError(f"panel accepted {bad_cell}")

# 9. Real v0.2.0 packs (produced by tests/legacy_v020/make_pack.py from the v0.2.0 tag).
LEGACY = ROOT / "tests" / "legacy_v020"
manifest = json.loads((LEGACY / "manifest.json").read_text(encoding="utf-8"))
assert manifest["v0.2.0_tag_commit"] == "af9da1ed1a128c46ae3b1de150b0d11b39b84bf7"
v1_text = (LEGACY / "pack_v1.json").read_text(encoding="utf-8")
v2_text = (LEGACY / "pack_v2.json").read_text(encoding="utf-8")
try:
    pack_from_json(v2_text)
except LegacyPackError as exc:
    assert "v0.2.0" in str(exc) and "load_legacy_pack" in str(exc) and "migration_v0.2.1.md" in str(exc), exc
else:
    raise AssertionError("v0.2.0 pack silently accepted as v0.2.1")
old1, old2 = load_legacy_pack(v1_text), load_legacy_pack(v2_text)  # safe read, seal checked
assert isinstance(old2, LegacyPack) and old2.previous_digest == old1.digest
assert (old2.region, old2.version, round(old2.velocity_multiplier, 4)) == ("north", 2, 1.1152)
edited_legacy = json.loads(v2_text)
edited_legacy["velocity_multiplier"] = 1.5
try:
    load_legacy_pack(json.dumps(edited_legacy))
except ValueError as exc:
    assert "edited after sealing" in str(exc)
else:
    raise AssertionError("edited v0.2.0 pack read as genuine")
# A legacy pack can never be blessed by the gate, as incumbent or candidate.
assert adopt_if_better(better, old2, validation_cells=panel)[0] is old2
assert "refit it first" in adopt_if_better(better, old2, validation_cells=panel)[1]
assert adopt_if_better(old2, None, validation_cells=panel)[0] is None
# Migration: refit from the original aggregate cells, chaining to the legacy digest.
original = [ScreeningCell("north", b, 400, 1.12, 92.0, sd_velocity=0.1, sd_size=6.0, n_effective=300) for b in BANDS]
refit = fit_pack("north", original, GV, GS, version=3, previous=old2)
assert refit.previous_digest == old2.digest
assert abs(refit.velocity_multiplier - old2.velocity_multiplier) < 1e-12, "same cells, same multipliers"
assert refit.training_bands == tuple(BANDS) and refit.reference_means == (GV, GS)
holdout = [ScreeningCell("north", "independent-1", 100, 1.12, 92.0)]
chosen, why = adopt_if_better(refit, None, validation_cells=holdout)
assert chosen is refit, why
assert pack_from_json(pack_to_json(refit)) == refit

print("PASS calibration pack IO: reload keeps incumbency, seals checked, overlaps rejected, v0.2.0 packs read-only until refit")
