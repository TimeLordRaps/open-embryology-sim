"""Handoff record: what open-embryology-sim hands to a later-stage simulator.

A small JSON document, one per embryo, written at the last modelled Carnegie
stage (23 by default). It follows the versioned contract in
schemas/handoff_record.v1.schema.json. Standard library only.

    python -B src/handoff_record.py --stage 23 --out handoff_record.json

Compatibility rule (docs/handoff.md): the version is MAJOR.MINOR.PATCH.
  * PATCH: wording or source notes change; no field, unit or meaning changes.
  * MINOR: a new optional field is added. Readers must ignore fields they do
    not know, so a 1.x reader can read any 1.y record.
  * MAJOR: a field is removed, renamed, made required, or changes unit or
    meaning. Readers refuse a MAJOR they do not know.
tests/handoff_record_test.py fails if the schema file changes without a
version bump, or if the record for stage 23 changes without the golden file
being regenerated in the same change.

A record is valid when it passes the schema AND check_record(), which holds
the rules a schema cannot state, or that standard validators do not enforce
(nesting at most 64 levels deep, finite numbers, stages that are true
integers, ranges in order, statuses that need a window, when from_length may
be null and what it must say).
build_record runs it before returning, and readers must run it after any
schema validator (docs/handoff.md).

A specimen length is a measurement the caller supplies, recorded as given. It
is not checked against the stage's printed length range and the record does
not say the two agree: a stage is never assigned or checked from length, and
the printed ranges are fixed-specimen greatest lengths, not living CRLs.
"""
from __future__ import annotations

import json
import math
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import milestones  # noqa: E402
import stage_age  # noqa: E402

CONTRACT = "open-x-sims.embryo-handoff"
VERSION = "1.0.0"
SCHEMA_PATH = ROOT / "schemas" / "handoff_record.v1.schema.json"
# Objects and lists, the record itself counting as level 1; contract 1.0 needs 4.
# open-perinatal-sim's reader refuses deeper records with the same limit.
MAX_DEPTH = 64


def _producer_version() -> str:
    for line in (ROOT / "pyproject.toml").read_text(encoding="utf-8").splitlines():
        if line.startswith("version"):
            return line.split("=", 1)[1].strip().strip('"')
    return "unknown"


def build_record(stage: int = milestones.LAST_EMBRYONIC_STAGE, specimen_length_mm: float | None = None,
                 observed_milestones: dict | None = None) -> dict:
    """The record for one embryo at `stage`. Deterministic: same inputs, same bytes."""
    ages = stage_age.stage_age(stage)
    # Recorded as supplied: a measurement of a real specimen, not checked against
    # length_mm.stage_range (see the module docstring and docs/handoff.md).
    if specimen_length_mm is not None:
        if not isinstance(specimen_length_mm, (int, float)) or isinstance(specimen_length_mm, bool) \
                or not 0 < specimen_length_mm < 200:
            raise ValueError(f"specimen_length_mm must be a length in mm above 0 and below 200, "
                             f"not {specimen_length_mm!a}")
    return check_record({
        "contract": CONTRACT,
        "version": VERSION,
        "producer": {"repository": "open-embryology-sim", "version": _producer_version(),
                     "module": "src/handoff_record.py"},
        "carnegie_stage": stage,
        "gestational_age_days_lmp": {
            "printed_envelope": ages["ga_days_lmp_envelope"],
            "printed": ages["ga_days_lmp_printed"],
            "from_length": ages["ga_days_lmp_from_length"],
            "convention": ages["convention"],
        },
        "length_mm": {
            "stage_range": ages["length_range_mm"],
            "specimen": specimen_length_mm,
            "measure": ages["length_measure"],
        },
        "milestones": milestones.milestone_report(stage, observed_milestones),
        "epistemic": {
            "printed_ages": "T", "lmp_offset": "I", "length_dating": "I",
            "biological_validation": "NOT_ESTABLISHED", "clinical_validation": "NOT_ESTABLISHED",
        },
        "not_claimed": [
            "a stage assigned from length",
            "an age for any individual embryo",
            "any risk, diagnosis or outcome linked to milestone timing",
        ],
    })


_LATE_NEEDS_PAST_WINDOW = {"late", "complete_timing_unknown"}


def _check_depth(node, limit: int = MAX_DEPTH) -> None:
    """Refuse objects or lists nested more than `limit` levels deep, anywhere (the record is level 1).

    Iterative, so a very deep record raises ValueError here and never reaches the
    recursive checks below (which would raise RecursionError)."""
    stack = [(node, 1)]
    while stack:
        n, depth = stack.pop()
        if depth > limit:
            raise ValueError(f"the record nests objects or lists more than {limit} levels deep "
                             "(contract 1.0 needs 4)")
        children = n.values() if isinstance(n, dict) else n
        stack.extend((c, depth + 1) for c in children if isinstance(c, (dict, list)))


def _ordered(pair, where):
    if pair[0] > pair[1]:
        raise ValueError(f"{where} is inverted: {pair[0]!a} > {pair[1]!a}")


def _is_int(x) -> bool:
    return isinstance(x, int) and not isinstance(x, bool)


def _nonfinite(node, where="$"):
    """The path of the first NaN or infinity anywhere in node, else None. Ints are always finite."""
    if isinstance(node, float):
        return None if math.isfinite(node) else where
    if isinstance(node, dict):
        for k, v in node.items():
            bad = _nonfinite(v, f"{where}.{_ascii(k)}")
            if bad:
                return bad
    elif isinstance(node, list):
        for i, v in enumerate(node):
            bad = _nonfinite(v, f"{where}[{i}]")
            if bad:
                return bad
    return None


def check_record(record: dict) -> dict:
    """Rules of contract 1.0 beyond the schema. Run after any schema validator; raises ValueError.

    Only reads fields contract 1.0 defines, so it also applies to a newer 1.y
    record. Returns the record unchanged. The first two rules repeat what this
    repository's schema_check already enforces, because a standard Draft 2020-12
    validator accepts 23.0 as an integer, and Python's json reads NaN and
    Infinity as numbers that pass "type": "number".
    """
    # R0. Nothing is nested more than MAX_DEPTH levels deep (checked first, without recursion).
    _check_depth(record)
    # R1. Every number anywhere in the record is finite.
    bad = _nonfinite(record)
    if bad:
        raise ValueError(f"{bad} is not a finite number (NaN and infinities are not JSON numbers)")
    # R2. Stages are ints: 23.0 is not a Carnegie stage here, and neither is true.
    stage = record["carnegie_stage"]
    if not _is_int(stage):
        raise ValueError(f"carnegie_stage must be an integer, not {stage!a}")
    for m in record["milestones"]:
        w = m["normal_window_stages"]
        if w is not None and not all(_is_int(x) for x in w):
            raise ValueError(f"milestone {m['id']!a} normal_window_stages must be integers, not {w!a}")
    ga = record["gestational_age_days_lmp"]
    length = record["length_mm"]
    _ordered(ga["printed_envelope"], "gestational_age_days_lmp.printed_envelope")
    _ordered(ga["printed"]["nmhm_range"], "gestational_age_days_lmp.printed.nmhm_range")
    lo, hi = ga["printed_envelope"]
    for x in (ga["printed"]["orahilly1987_point"], *ga["printed"]["nmhm_range"]):
        if not lo <= x <= hi:
            raise ValueError(f"printed age {x!a} lies outside printed_envelope {ga['printed_envelope']!a}")
    _ordered(length["stage_range"], "length_mm.stage_range")
    # Length dating (INTERGROWTH-21st CRL) is defined for 15-95 mm only, so it
    # exists exactly when the stage's whole length range lies inside that.
    dated = stage_age.CRL_DATING_MM[0] <= length["stage_range"][0] \
        and length["stage_range"][1] <= stage_age.CRL_DATING_MM[1]
    fl = ga["from_length"]
    if dated and fl is None:
        raise ValueError(f"from_length is null, but the stage {stage!a} length range {length['stage_range']!a} mm "
                         "lies inside the 15-95 mm dating range, so length dating exists and must be given")
    if not dated and fl is not None:
        raise ValueError(f"from_length is given, but length dating is undefined for {length['stage_range']!a} mm "
                         "(outside 15-95 mm)")
    if fl is not None:
        rng = fl["range_with_1_96_sd"]
        _ordered(rng, "gestational_age_days_lmp.from_length.range_with_1_96_sd")
        if fl["at_length_min"][0] > fl["at_length_max"][0]:
            raise ValueError("from_length: the age at the shortest length exceeds the age at the longest")
        # R3. A dated range starts after day 0, and the overlap flag says what the ranges say
        # (stage_age.stage_age computes it the same way, ends included).
        if not rng[0] > 0:
            raise ValueError(f"from_length.range_with_1_96_sd starts at {rng[0]!a}, not after day 0")
        overlap = rng[0] <= hi and lo <= rng[1]
        if fl["overlaps_printed_envelope"] is not overlap:
            raise ValueError(f"from_length.overlaps_printed_envelope is {fl['overlaps_printed_envelope']!a}, but "
                             f"{rng!a} and printed_envelope {ga['printed_envelope']!a} "
                             f"{'overlap' if overlap else 'do not overlap'}")
    # Counter, not ids.count: linear in the number of milestones, however many a record carries.
    dupes = sorted(i for i, n in Counter(m["id"] for m in record["milestones"]).items() if n > 1)
    if dupes:
        raise ValueError(f"milestone id(s) repeated: {dupes!a}")
    for m in record["milestones"]:
        w, obs, ref = m["normal_window_stages"], m["observed_status"], m["reference_status"]
        where = f"milestone {m['id']!a}"
        if w is None:
            if ref != "after_embryonic_period":
                raise ValueError(f"{where}: no window, so reference_status must be after_embryonic_period")
            if obs != "not_modelled":
                raise ValueError(f"{where}: observed_status {obs!a} needs a normal window; this one has none")
            continue
        _ordered(w, f"{where} normal_window_stages")
        first, last = w
        expect = "expected_not_yet" if stage < first else "within_normal_window" if stage <= last \
            else "expected_complete"
        if ref != expect:
            raise ValueError(f"{where}: reference_status {ref!a} at stage {stage!a} with window {w!a}; "
                             f"expected {expect!a}")
        if obs in _LATE_NEEDS_PAST_WINDOW and stage <= last:
            raise ValueError(f"{where}: {obs!a} needs the record's stage ({stage!a}) after the window's end ({last!a})")
        if obs == "not_late_so_far" and stage > last:
            raise ValueError(f"{where}: not_late_so_far at stage {stage!a} is after the window's end ({last!a})")
    return record


def _ascii(text: str) -> str:
    """Text safe for any stderr encoding (cp1252 included): non-ASCII becomes a backslash escape."""
    return str(text).encode("ascii", "backslashreplace").decode("ascii")


def canonical(record: dict) -> str:
    return json.dumps(record, sort_keys=True, indent=1, ensure_ascii=True) + "\n"


def main(argv=None) -> int:
    """Command line. A bad argument prints one line to stderr and exits 2, with no traceback."""
    import argparse

    class _Parser(argparse.ArgumentParser):
        def error(self, message):
            sys.stderr.write(f"handoff_record.py: error: {_ascii(message)}\n")
            raise SystemExit(2)

    ap = _Parser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stage", type=int, default=milestones.LAST_EMBRYONIC_STAGE)
    ap.add_argument("--specimen-length-mm", type=float)
    ap.add_argument("--out", help="write here instead of stdout")
    a = ap.parse_args(argv)
    try:
        text = canonical(build_record(a.stage, a.specimen_length_mm))
    except ValueError as e:
        sys.stderr.write(f"handoff_record.py: error: {_ascii(e)}\n")
        return 2
    if a.out:
        try:
            # newline="\n": the same bytes on every platform, Windows included.
            with open(a.out, "w", encoding="utf-8", newline="\n") as f:
                f.write(text)
        except OSError as e:
            sys.stderr.write(f"handoff_record.py: error: cannot write --out {_ascii(a.out)}: "
                             f"{_ascii(e.strerror or e)}\n")
            return 2
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
