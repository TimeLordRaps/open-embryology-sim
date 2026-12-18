"""The handoff record is a versioned contract. Fails on any unannounced change.

1. The stage 23 record validates against the schema and equals the golden file
   (tests/golden/handoff_record_cs23.json), producer version aside. Regenerate the
   golden file only on purpose, in the same change, with a CHANGELOG line.
2. The schema's bytes are pinned per contract version below. Changing the schema
   without bumping the version (and adding a pin) fails here.
3. A stand-in downstream reader, written only against what version 1 promises,
   reads every stage's record; it must keep working for every 1.x.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import handoff_record as hr  # noqa: E402
import schema_check  # noqa: E402

SCHEMA_PINS = {"1.0.0": "a842b4766daa7d5863257d4084619c3c25754e31cd5fe85732f5299a80c5ee80"}

schema_bytes = hr.SCHEMA_PATH.read_bytes()
schema = json.loads(schema_bytes)
assert re.fullmatch(r"\d+\.\d+\.\d+", hr.VERSION)
assert schema["$id"] == f"{hr.CONTRACT}/{hr.VERSION}", "schema $id and handoff_record.VERSION disagree"
assert hr.VERSION in SCHEMA_PINS, f"version {hr.VERSION} has no schema pin: add one when you bump"
digest = hashlib.sha256(schema_bytes).hexdigest()
assert digest == SCHEMA_PINS[hr.VERSION], (
    f"schema bytes changed ({digest}) but the version is still {hr.VERSION}: bump the version "
    "(PATCH for wording, MINOR for a new optional field, MAJOR otherwise) and pin the new digest")


def without_producer_version(rec):
    rec = json.loads(json.dumps(rec))
    rec["producer"].pop("version")
    return rec


record = hr.build_record(23)
problems = schema_check.check(record, schema)
assert not problems, problems
golden = json.loads((ROOT / "tests" / "golden" / "handoff_record_cs23.json").read_text(encoding="utf-8"))
assert without_producer_version(record) == without_producer_version(golden), \
    "stage 23 record differs from tests/golden/handoff_record_cs23.json"
assert hr.canonical(record) == hr.canonical(hr.build_record(23)), "record is not deterministic"


def downstream_reader(rec):
    """What a later-stage simulator may rely on under contract version 1."""
    assert rec["contract"] == "open-x-sims.embryo-handoff"
    major = int(rec["version"].split(".")[0])
    if major != 1:
        raise ValueError(f"unsupported major version {major}")
    lo, hi = rec["gestational_age_days_lmp"]["printed_envelope"]
    assert 0 < lo <= hi < 120
    return {"start_day_range": (lo, hi), "stage": rec["carnegie_stage"],
            "flags": {x["id"]: (x["reference_status"], x["observed_status"]) for x in rec["milestones"]}}


for stage in range(10, 24):
    rec = hr.build_record(stage)
    assert not schema_check.check(rec, schema), stage
    out = downstream_reader(rec)
    assert out["stage"] == stage
# A reader must ignore a field it does not know (MINOR additions) ...
extra = dict(record, new_optional_field=1)
assert downstream_reader(extra)["stage"] == 23
# ... and refuse a MAJOR it does not know.
try:
    downstream_reader(dict(record, version="2.0.0"))
except ValueError:
    pass
else:
    raise AssertionError("reader accepted an unknown major version")
# The schema itself rejects malformed records.
for broken in (dict(record, carnegie_stage=24), dict(record, contract="other"),
               {k: v for k, v in record.items() if k != "milestones"}):
    assert schema_check.check(broken, schema), "schema accepted a broken record"
print(f"PASS handoff_record_test: contract {hr.CONTRACT} {hr.VERSION}, schema pinned, golden record, "
      "stand-in reader over stages 10-23")
