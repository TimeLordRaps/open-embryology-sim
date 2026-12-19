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

# 1.0.0 was amended twice before any release (2026-12-19 reviews: anchored patterns,
# required disclosures, closed nested objects; then patterns that refuse a trailing
# newline, non-blank text, no repeats, positive specimen length, the new observed
# statuses). No 1.0.0 record had been published.
SCHEMA_PINS = {"1.0.0": "31b85d9caad72286c6910d878eef24472443b03348f328ddb668827b881ebe0f"}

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
    hr.check_record(rec)  # what the schema cannot state (docs/handoff.md, "Checking a record")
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
# Review 2026-12-19: anchored patterns, required disclosures, closed nested objects.
def bad(rec):
    return bool(schema_check.check(rec, schema))


def edit(path, value):
    rec = json.loads(json.dumps(record))
    node = rec
    for k in path[:-1]:
        node = node[k]
    node[path[-1]] = value
    return rec


for v in ("21.0.7-rc", "1.0.7-rc", "x1.0.0", "1.0.01", "1.0.\u0663", "1.1.0"):
    assert bad(edit(["version"], v)), f"version {v!r} accepted"
assert not bad(edit(["version"], "1.0.12"))
assert bad(edit(["milestones", 0, "id"], "Not An Id!")) and bad(edit(["milestones", 0, "id"], "x y"))
assert bad(edit(["epistemic"], {})), "empty epistemic accepted"
assert bad(edit(["epistemic", "clinical_validation"], "ESTABLISHED"))
assert bad(edit(["epistemic", "biological_validation"], "ESTABLISHED"))
assert bad(edit(["epistemic", "printed_ages"], "Q")), "unknown evidence class accepted"
assert bad(edit(["not_claimed"], [])), "empty not_claimed accepted"
assert bad(edit(["gestational_age_days_lmp", "from_length"], {})), "empty from_length accepted"
assert bad(edit(["milestones", 0, "normal_window_stages"], [5])), "one-stage window accepted"
assert bad(edit(["producer", "extra"], 1))
try:
    schema_check.check({}, {"type": "object", "minProperties": 1})
except schema_check.SchemaError:
    pass
else:
    raise AssertionError("an unimplemented keyword was silently ignored")
try:
    import jsonschema
except ImportError:
    jsonschema = None
if jsonschema is not None:  # the standard validator agrees with ours on every case above
    v = jsonschema.Draft202012Validator(schema)
    for rec in (record, edit(["version"], "21.0.7-rc"), edit(["milestones", 0, "id"], "Not An Id!"),
                edit(["epistemic"], {}), edit(["not_claimed"], [])):
        assert v.is_valid(rec) == (not bad(rec)), "jsonschema and schema_check disagree"


def open_schema(s):
    """How a 1.x reader checks a newer 1.y record: the 1.0 schema without additionalProperties: false."""
    s = json.loads(json.dumps(s))

    def walk(node):
        if isinstance(node, dict):
            node.pop("additionalProperties", None)
            for x in node.values():
                walk(x)
        elif isinstance(node, list):
            for x in node:
                walk(x)
    walk(s)
    return s


newer = dict(record, version="1.1.0", new_optional_field=1)
newer["milestones"] = [dict(newer["milestones"][0], new_flag=True)] + newer["milestones"][1:]
assert bad(newer), "a 1.1.0 record must not pass the 1.0 schema as-is"
assert not schema_check.check(dict(newer, version="1.0.0"), open_schema(schema)), "1.y record not readable"
assert schema_check.check(dict(newer, version="1.0.0", epistemic={}), open_schema(schema)), \
    "the open schema still enforces the 1.0 fields"

# Review 2026-12-19, second pass.
import milestones  # noqa: E402

assert schema["properties"]["milestones"]["items"]["properties"]["observed_status"]["enum"] == \
    list(milestones.OBSERVED_STATUSES), "schema and milestones.py disagree on observed statuses"


def refused_by_check_record(rec):
    try:
        hr.check_record(rec)
    except ValueError:
        return True
    return False


# 1. Anchored patterns refuse a trailing newline (Python's $ would match before it).
SCHEMA_REFUSED = {
    "version 1.0.0 + newline": edit(["version"], "1.0.0\n"),
    "version 1.0.0 + two newlines": edit(["version"], "1.0.0\n\n"),
    "milestone id abc + newline": edit(["milestones", 0, "id"], "abc\n"),
    # 2. Required disclosures cannot be empty.
    "not_claimed ['']": edit(["not_claimed"], [""]),
    "not_claimed ['   ']": edit(["not_claimed"], ["   "]),
    "not_claimed tab and newline": edit(["not_claimed"], ["\t\n"]),
    "not_claimed repeated": edit(["not_claimed"], ["a stage assigned from length"] * 2),
    "empty convention": edit(["gestational_age_days_lmp", "convention"], ""),
    "blank convention": edit(["gestational_age_days_lmp", "convention"], "  "),
    "empty producer.repository": edit(["producer", "repository"], ""),
    "blank producer.repository": edit(["producer", "repository"], " "),
    "empty measure": edit(["length_mm", "measure"], ""),
    "blank milestone source": edit(["milestones", 0, "source"], " "),
    "milestones []": edit(["milestones"], []),
    "milestones duplicated": edit(["milestones"], record["milestones"] + record["milestones"][:1]),
    "negative specimen length": edit(["length_mm", "specimen"], -1.0),
    "zero specimen length": edit(["length_mm", "specimen"], 0),
    "unknown observed status": edit(["milestones", 0, "observed_status"], "early"),
}
for name, rec in SCHEMA_REFUSED.items():
    assert bad(rec), f"schema_check accepted: {name}"
assert not bad(edit(["length_mm", "specimen"], 29.5)) and not bad(edit(["not_claimed"], ["x"]))

stage15 = hr.build_record(15)
assert stage15["gestational_age_days_lmp"]["from_length"] is None  # 7-9 mm: outside 15-95 mm dating


def edit_of(base, path, value):
    rec = json.loads(json.dumps(base))
    node = rec
    for k in path[:-1]:
        node = node[k]
    node[path[-1]] = value
    return rec


no_window = next(i for i, x in enumerate(record["milestones"]) if x["normal_window_stages"] is None)
cnp = next(i for i, x in enumerate(record["milestones"]) if x["id"] == "caudal_neuropore_closed")
dup_id = edit(["milestones", 1, "id"], record["milestones"][0]["id"])
SEMANTIC_REFUSED = {
    "inverted printed_envelope": edit(["gestational_age_days_lmp", "printed_envelope"], [80, 10]),
    "inverted nmhm_range": edit(["gestational_age_days_lmp", "printed", "nmhm_range"], [74, 70]),
    "inverted stage_range": edit(["length_mm", "stage_range"], [31.0, 27.0]),
    "inverted normal window": edit(["milestones", cnp, "normal_window_stages"], [20, 11]),
    "from_length null at stage 23": edit(["gestational_age_days_lmp", "from_length"], None),
    "from_length given at stage 15": edit_of(stage15, ["gestational_age_days_lmp", "from_length"],
                                             record["gestational_age_days_lmp"]["from_length"]),
    "late on a milestone with no window": edit(["milestones", no_window, "observed_status"], "late"),
    "on_time on a milestone with no window": edit(["milestones", no_window, "observed_status"], "on_time"),
    "late inside the window": edit_of(hr.build_record(12), ["milestones", cnp, "observed_status"], "late"),
    "not_late_so_far after the window": edit(["milestones", cnp, "observed_status"], "not_late_so_far"),
    "reference_status wrong for the stage": edit(["milestones", cnp, "reference_status"], "expected_not_yet"),
    "duplicated milestone id": dup_id,
}
for name, rec in SEMANTIC_REFUSED.items():
    assert refused_by_check_record(rec), f"check_record accepted: {name}"
    try:
        downstream_reader(rec)
    except ValueError:
        pass
    else:
        raise AssertionError(f"stand-in reader accepted: {name}")
for stage in range(10, 24):
    hr.check_record(hr.build_record(stage))  # the producer's own records all pass
late_rec = hr.build_record(23, observed_milestones={"caudal_neuropore_closed": "not_complete",
                                                    "interventricular_foramen_closed": 23})
assert not bad(late_rec) and not refused_by_check_record(late_rec)
assert late_rec["milestones"][cnp]["observed_status"] == "late"

# 4. schema_check walks the whole schema up front and refuses unknown type names.
hidden = json.loads(json.dumps(schema))
hidden["properties"]["gestational_age_days_lmp"]["properties"]["from_length"]["properties"]["at_length_min"][
    "format"] = "x"
for name, s in (("keyword in a branch the record never reaches", hidden),
                ("unknown type name", {"type": "strng"}),
                ("unknown type name in a list", {"type": ["string", "nul"]}),
                ("unknown type deep inside", {"properties": {"a": {"items": {"type": "float"}}}}),
                ("bad pattern", {"pattern": "("}),
                ("negative minLength", {"minLength": -1})):
    try:
        schema_check.check(stage15, s)
    except schema_check.SchemaError:
        pass
    else:
        raise AssertionError(f"schema_check did not raise SchemaError: {name}")

# 1b. schema_check reads $ as ECMA-262 does, even in a pattern without the lookahead.
for value, pattern, ok in (("abc", "^abc$", True), ("abc\n", "^abc$", False), ("abc\n\n", "^abc$", False),
                           ("1.0.0\n", "^1\\.0\\.0$", False), ("a$b", "a[$]b", True), ("a$", "a\\$", True),
                           ("x", "^x(?![\\s\\S])", True), ("x\n", "^x$(?![\\s\\S])", False)):
    assert (not schema_check.check(value, {"type": "string", "pattern": pattern})) == ok, (value, pattern)
assert schema_check.ecma_pattern(r"^a[$\]]$\$") == r"^a[$\]]\Z\$"
# minLength / maxLength (code points) / uniqueItems / exclusiveMinimum.
assert schema_check.check("", {"minLength": 1}) and not schema_check.check("a", {"minLength": 1})
assert schema_check.check("abc", {"maxLength": 2}) and not schema_check.check("\u00e9\u00e9", {"maxLength": 2})
assert schema_check.check([1, 1.0], {"uniqueItems": True}), "1 and 1.0 are equal in JSON"
assert not schema_check.check([1, True], {"uniqueItems": True}), "true and 1 are different in JSON"
assert schema_check.check([{"a": [1]}, {"a": [1]}], {"uniqueItems": True})
assert not schema_check.check([1, 1], {"uniqueItems": False})
assert schema_check.check(0, {"exclusiveMinimum": 0}) and not schema_check.check(0.1, {"exclusiveMinimum": 0})

# The standard validator agrees (skipped, and said so, when jsonschema is not installed).
if jsonschema is not None:
    v = jsonschema.Draft202012Validator(schema)
    for name, rec in SCHEMA_REFUSED.items():
        assert not v.is_valid(rec), f"jsonschema accepted: {name}"
    for stage in range(10, 24):
        assert v.is_valid(hr.build_record(stage)), stage
    assert v.is_valid(late_rec)
    print("PASS handoff_record_test: jsonschema refuses every schema-level case schema_check refuses")
else:
    print("SKIP handoff_record_test: jsonschema not installed; schema-level cases checked by schema_check only")

print(f"PASS handoff_record_test: contract {hr.CONTRACT} {hr.VERSION}, schema pinned, golden record, "
      "stand-in reader over stages 10-23")
