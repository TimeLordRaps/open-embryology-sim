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
    return {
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
    }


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
