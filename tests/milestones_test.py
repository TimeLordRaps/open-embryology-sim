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
assert m.observed_status(ivf, 23, 22) == "late"
assert m.observed_status(ivf, 20, "not_complete") == "on_time"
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
