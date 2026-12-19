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
the rules a schema cannot state (ranges in order, statuses that need a
window, when from_length may be null). build_record runs it before returning,
and readers should run it after the schema (docs/handoff.md).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import milestones  # noqa: E402
import stage_age  # noqa: E402

CONTRACT = "open-x-sims.embryo-handoff"
VERSION = "1.0.0"
SCHEMA_PATH = ROOT / "schemas" / "handoff_record.v1.schema.json"


def _producer_version() -> str:
    for line in (ROOT / "pyproject.toml").read_text(encoding="utf-8").splitlines():
        if line.startswith("version"):
            return line.split("=", 1)[1].strip().strip('"')
    return "unknown"


def build_record(stage: int = milestones.LAST_EMBRYONIC_STAGE, specimen_length_mm: float | None = None,
                 observed_milestones: dict | None = None) -> dict:
    """The record for one embryo at `stage`. Deterministic: same inputs, same bytes."""
    ages = stage_age.stage_age(stage)
    if specimen_length_mm is not None:
        if not isinstance(specimen_length_mm, (int, float)) or isinstance(specimen_length_mm, bool) \
                or not 0 < specimen_length_mm < 200:
            raise ValueError("specimen_length_mm must be a positive length in mm")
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


def _ordered(pair, where):
    if pair[0] > pair[1]:
        raise ValueError(f"{where} is inverted: {pair[0]} > {pair[1]}")


def check_record(record: dict) -> dict:
    """Rules of contract 1.0 beyond the schema. Run after the schema; raises ValueError.

    Only reads fields contract 1.0 defines, so it also applies to a newer 1.y
    record. Returns the record unchanged.
    """
    ga = record["gestational_age_days_lmp"]
    length = record["length_mm"]
    stage = record["carnegie_stage"]
    _ordered(ga["printed_envelope"], "gestational_age_days_lmp.printed_envelope")
    _ordered(ga["printed"]["nmhm_range"], "gestational_age_days_lmp.printed.nmhm_range")
    lo, hi = ga["printed_envelope"]
    for x in (ga["printed"]["orahilly1987_point"], *ga["printed"]["nmhm_range"]):
        if not lo <= x <= hi:
            raise ValueError(f"printed age {x} lies outside printed_envelope {ga['printed_envelope']}")
    _ordered(length["stage_range"], "length_mm.stage_range")
    # Length dating (INTERGROWTH-21st CRL) is defined for 15-95 mm only, so it
    # exists exactly when the stage's whole length range lies inside that.
    dated = stage_age.CRL_DATING_MM[0] <= length["stage_range"][0] \
        and length["stage_range"][1] <= stage_age.CRL_DATING_MM[1]
    fl = ga["from_length"]
    if dated and fl is None:
        raise ValueError(f"from_length is null, but the stage {stage} length range {length['stage_range']} mm "
                         "lies inside the 15-95 mm dating range, so length dating exists and must be given")
    if not dated and fl is not None:
        raise ValueError(f"from_length is given, but length dating is undefined for {length['stage_range']} mm "
                         "(outside 15-95 mm)")
    if fl is not None:
        _ordered(fl["range_with_1_96_sd"], "gestational_age_days_lmp.from_length.range_with_1_96_sd")
        if fl["at_length_min"][0] > fl["at_length_max"][0]:
            raise ValueError("from_length: the age at the shortest length exceeds the age at the longest")
    ids = [m["id"] for m in record["milestones"]]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if dupes:
        raise ValueError(f"milestone id(s) repeated: {dupes}")
    for m in record["milestones"]:
        w, obs, ref = m["normal_window_stages"], m["observed_status"], m["reference_status"]
        where = f"milestone {m['id']}"
        if w is None:
            if ref != "after_embryonic_period":
                raise ValueError(f"{where}: no window, so reference_status must be after_embryonic_period")
            if obs != "not_modelled":
                raise ValueError(f"{where}: observed_status {obs!r} needs a normal window; this one has none")
            continue
        _ordered(w, f"{where} normal_window_stages")
        first, last = w
        expect = "expected_not_yet" if stage < first else "within_normal_window" if stage <= last \
            else "expected_complete"
        if ref != expect:
            raise ValueError(f"{where}: reference_status {ref!r} at stage {stage} with window {w}; expected {expect!r}")
        if obs in _LATE_NEEDS_PAST_WINDOW and stage <= last:
            raise ValueError(f"{where}: {obs!r} needs the record's stage ({stage}) after the window's end ({last})")
        if obs == "not_late_so_far" and stage > last:
            raise ValueError(f"{where}: not_late_so_far at stage {stage} is after the window's end ({last})")
    return record


def canonical(record: dict) -> str:
    return json.dumps(record, sort_keys=True, indent=1, ensure_ascii=True) + "\n"


def main(argv=None) -> int:
    import argparse
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stage", type=int, default=milestones.LAST_EMBRYONIC_STAGE)
    ap.add_argument("--specimen-length-mm", type=float)
    ap.add_argument("--out", help="write here instead of stdout")
    a = ap.parse_args(argv)
    text = canonical(build_record(a.stage, a.specimen_length_mm))
    if a.out:
        Path(a.out).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
