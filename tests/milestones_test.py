"""Milestone flags: windows from cited sources, statuses that never overclaim."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import milestones as m  # noqa: E402

ivf = m.BY_ID["interventricular_foramen_closed"]
assert ivf.window == (20, 20)
assert [m.reference_status(ivf, s) for s in (19, 20, 21)] == ["expected_not_yet", "within_normal_window", "expected_complete"]
assert m.observed_status(ivf, 23) == "not_modelled"
assert m.observed_status(ivf, 23, 20) == "on_time"
# Seen complete only after the window: it may have completed any time before, so no timing claim.
assert m.observed_status(ivf, 23, 22) == "complete_timing_unknown"
assert m.observed_status(ivf, 20, "not_complete") == "not_late_so_far"
assert m.observed_status(ivf, 21, "not_complete") == "late"
pal = m.BY_ID["secondary_palate_fused"]
assert m.reference_status(pal, 23) == "after_embryonic_period"
assert m.observed_status(pal, 23, "not_complete") == "not_modelled"  # never "late" inside the embryonic period
rep = m.milestone_report(23)
assert all(r["observed_status"] == "not_modelled" for r in rep)
assert {r["id"] for r in rep} == set(m.BY_ID)
for bad in (lambda: m.observed_status(ivf, 21, 22), lambda: m.reference_status(ivf, 24),
            lambda: m.milestone_report(23, {"nope": 20}), lambda: m.observed_status(ivf, 23, True)):
    try:
        bad()
    except ValueError:
        pass
    else:
        raise AssertionError("bad milestone input answered")
for x in m.MILESTONES:
    assert x.source and x.quote and x.n
    if x.window:
        assert 1 <= x.window[0] <= x.window[1] <= 23
print(f"PASS milestones_test: {len(m.MILESTONES)} milestones, statuses and guards")

# Review 2026-12-19: a value for a milestone completed after stage 23 is still checked.
import milestones as _m  # noqa: E402
late = next(m for m in _m.MILESTONES if m.window is None)
for bad_value in ("garbage", 99, 0, True):
    try:
        _m.observed_status(late, 23, bad_value)
    except ValueError:
        pass
    else:
        raise AssertionError(f"observed {bad_value!r} accepted for {late.id}")
assert _m.observed_status(late, 23, "not_complete") == "not_modelled"
assert _m.observed_status(late, 23, 20) == "not_modelled"
print("PASS milestones_test: observed values are checked for milestones after the embryonic period")

# Review 2026-12-19 (second pass): seen complete after the window is not evidence of lateness.
cnp = m.BY_ID["caudal_neuropore_closed"]  # window 12-13
assert m.observed_status(cnp, 23, 23) == "complete_timing_unknown", "caudal neuropore seen closed at 23 called late"
assert m.observed_status(cnp, 23, 13) == "on_time"
assert m.observed_status(cnp, 23, 10) == "on_time"  # early completion is not distinguished
assert m.observed_status(cnp, 23, "not_complete") == "late"
assert m.observed_status(cnp, 13, "not_complete") == "not_late_so_far"
assert m.observed_status(cnp, 11, "not_complete") == "not_late_so_far"
# Only a sighting of it NOT complete after the window's last stage makes it late.
assert m.observed_status(cnp, 23, 23, last_seen_not_complete=16) == "late"
assert m.observed_status(cnp, 23, 23, last_seen_not_complete=13) == "complete_timing_unknown"
assert m.observed_status(cnp, 23, 13, last_seen_not_complete=12) == "on_time"
for bad in (lambda: m.observed_status(cnp, 23, None, last_seen_not_complete=16),
            lambda: m.observed_status(cnp, 23, "not_complete", last_seen_not_complete=16),
            lambda: m.observed_status(cnp, 23, 20, last_seen_not_complete=20),
            lambda: m.observed_status(cnp, 23, 20, last_seen_not_complete=24),
            lambda: m.milestone_report(23, {"caudal_neuropore_closed": {"last_seen_not_complete": 16}}),
            lambda: m.milestone_report(23, {"caudal_neuropore_closed": {"seen_complete_at": 23, "x": 1}})):
    try:
        bad()
    except ValueError:
        pass
    else:
        raise AssertionError("bad observation accepted")
rep = {r["id"]: r for r in m.milestone_report(23, {
    "caudal_neuropore_closed": 23,
    "rostral_neuropore_closed": {"seen_complete_at": 20, "last_seen_not_complete": 14},
    "interventricular_foramen_closed": "not_complete"})}
assert rep["caudal_neuropore_closed"]["observed_status"] == "complete_timing_unknown"
assert rep["rostral_neuropore_closed"]["observed_status"] == "late"
assert rep["interventricular_foramen_closed"]["observed_status"] == "late"
# A completion seen before the window's first stage is on_time ("by the window's end", no
# claim about early; there is no early status), beside reference_status expected_not_yet.
fp = m.BY_ID["foramen_primum_closed"]
assert fp.window == (16, 17)
assert m.reference_status(fp, 12) == "expected_not_yet"
assert m.observed_status(fp, 12, 12) == "on_time"
assert m.observed_status(fp, 14, 13, last_seen_not_complete=12) == "on_time"
early = {r["id"]: r for r in m.milestone_report(12, {"foramen_primum_closed": 12})}["foramen_primum_closed"]
assert (early["reference_status"], early["observed_status"]) == ("expected_not_yet", "on_time")
assert "early" not in m.OBSERVED_STATUSES
assert set(m.OBSERVED_STATUSES) == {"on_time", "not_late_so_far", "complete_timing_unknown", "late", "not_modelled"}
print("PASS milestones_test: completion seen after the window is complete_timing_unknown, not late")
