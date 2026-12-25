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

# 1.0.0 was amended twice before any release (anchored patterns,
# required disclosures, closed nested objects; then patterns that refuse a trailing
# newline, non-blank text, no repeats, positive specimen length, the new observed
# statuses). No 1.0.0 record had been published.
SCHEMA_PINS = {"1.0.0": "263a2ce2c1e0a65b59c057c9e38c8c8142c1fd017f88924035997a559002413c"}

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
# The golden file is compared without producer.version, so it may hold an older producer
# version than pyproject.toml. Release step: when the record first ships in a release,
# regenerate this file and open-perinatal-sim's contracts/handoff_record_v1_example.json
# from the released version (the producer version is part of the record; docs/handoff.md).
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
# Anchored patterns, required disclosures, closed nested objects.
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

# Trailing newlines, non-blank text, repeats, statuses.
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
    "printed age outside its envelope": edit(["gestational_age_days_lmp", "printed", "yamada2012_point"], 80.0),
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

# Rules a standard validator does not enforce, in check_record
# (R1 finite numbers, R2 integer stages, R3 from_length's lower end and overlap flag).
# 1. schema_check treats any int as a finite number, without float conversion.
huge = 10 ** 399
assert len(str(huge)) == 400
assert not schema_check.check(huge, {"type": "number"}), "a 400-digit int is a finite number"
assert schema_check.check(huge, {"type": "number", "maximum": 23}), "a 400-digit int is above 23"
assert schema_check.check(float("inf"), {"type": "number"}) and schema_check.check(float("nan"), {"type": "number"})
assert not refused_by_check_record(edit(["length_mm", "specimen"], huge)), "R1: an int is finite"
rnp = next(i for i, x in enumerate(record["milestones"]) if x["id"] == "rostral_neuropore_closed")
assert record["milestones"][rnp]["normal_window_stages"] == [11, 11]
fl23 = record["gestational_age_days_lmp"]["from_length"]
CHECK_RECORD_REFUSED = {  # check_record refuses each, whatever a schema validator says
    "carnegie_stage 23.0": edit(["carnegie_stage"], 23.0),
    "carnegie_stage true": edit_of(hr.build_record(10), ["carnegie_stage"], True),
    "window [11.0, 11.0]": edit(["milestones", rnp, "normal_window_stages"], [11.0, 11.0]),
    "window [11, 11.0]": edit(["milestones", rnp, "normal_window_stages"], [11, 11.0]),
    "specimen Infinity": edit(["length_mm", "specimen"], float("inf")),
    "specimen NaN": edit(["length_mm", "specimen"], float("nan")),
    "printed_envelope NaN": edit(["gestational_age_days_lmp", "printed_envelope"], [float("nan"), 74.0]),
    "stage_range -Infinity": edit(["length_mm", "stage_range"], [float("-inf"), 31.0]),
    "from_length SD NaN": edit(["gestational_age_days_lmp", "from_length", "at_length_min"],
                               [fl23["at_length_min"][0], float("nan")]),
    "from_length range starts at 0": edit(["gestational_age_days_lmp", "from_length", "range_with_1_96_sd"],
                                          [0, fl23["range_with_1_96_sd"][1]]),
    "from_length range starts below 0": edit(["gestational_age_days_lmp", "from_length", "range_with_1_96_sd"],
                                             [-5.0, fl23["range_with_1_96_sd"][1]]),
    "overlap flag false when ranges overlap": edit(["gestational_age_days_lmp", "from_length",
                                                    "overlaps_printed_envelope"], False),
    "overlap flag true when ranges do not": edit(["gestational_age_days_lmp", "from_length",
                                                  "range_with_1_96_sd"], [1.0, 2.0]),
}
for name, rec in CHECK_RECORD_REFUSED.items():
    assert refused_by_check_record(rec), f"check_record accepted: {name}"
# The overlap rule includes the ends, as stage_age computes it.
lo23, hi23 = record["gestational_age_days_lmp"]["printed_envelope"]
touching = edit(["gestational_age_days_lmp", "from_length", "range_with_1_96_sd"], [hi23, hi23 + 5])
assert not refused_by_check_record(touching), "ranges that share an end overlap"
apart = edit(["gestational_age_days_lmp", "from_length", "range_with_1_96_sd"], [hi23 + 0.5, hi23 + 5])
apart["gestational_age_days_lmp"]["from_length"]["overlaps_printed_envelope"] = False
assert not refused_by_check_record(apart), "a correct False flag is accepted"
# The producer meets R1-R3 at every stage, with and without a specimen length. A specimen
# length is recorded as supplied and never checked against the stage (docs/handoff.md).
for stage in range(10, 24):
    for specimen in (None, 0.5, 29.5, 150.0, 7):
        rec = hr.build_record(stage, specimen)
        assert rec["length_mm"]["specimen"] == specimen and not bad(rec)
        fl = rec["gestational_age_days_lmp"]["from_length"]
        if fl is not None:
            env = rec["gestational_age_days_lmp"]["printed_envelope"]
            assert fl["range_with_1_96_sd"][0] > 0
            assert fl["overlaps_printed_envelope"] is (fl["range_with_1_96_sd"][0] <= env[1]
                                                       and env[0] <= fl["range_with_1_96_sd"][1])
for specimen in (float("nan"), float("inf"), 0, -1.0, 200, True, "29"):
    try:
        hr.build_record(23, specimen)
    except ValueError:
        pass
    else:
        raise AssertionError(f"producer accepted specimen {specimen!r}")
# 4. The command line reports a bad argument in one line and exits 2, with no traceback.
import contextlib  # noqa: E402
import io  # noqa: E402

for argv in (["--stage", "5"], ["--stage", "abc"], ["--specimen-length-mm", "-1"],
             ["--specimen-length-mm", "nan"], ["--specimen-length-mm", "1e400"], ["--specimen-length-mm", "x"]):
    err = io.StringIO()
    with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
        try:
            rc = hr.main(argv)
        except SystemExit as e:
            rc = e.code
    lines = err.getvalue().splitlines()
    assert rc == 2 and len(lines) == 1 and lines[0].startswith("handoff_record.py: error: "), (argv, rc, lines)
    assert "Traceback" not in err.getvalue()

# Error text is plain ASCII (a cp1252 console cannot print every character), and a
# repeated id is found however many milestones a record carries.
for argv in (["--stage", "\u00e9\u2603"], ["--specimen-length-mm", "\u2603"]):
    err = io.StringIO()
    with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
        try:
            rc = hr.main(argv)
        except SystemExit as e:
            rc = e.code
    assert rc == 2 and err.getvalue().isascii() and "\\u2603" in err.getvalue(), (argv, err.getvalue())
for rec in (edit(["carnegie_stage"], "\u2603"), edit(["milestones", 0, "reference_status"], "\u00e9\u2603"),
            edit(["milestones"], [record["milestones"][0]] * 2)):
    try:
        hr.check_record(rec)
    except ValueError as e:
        assert str(e).isascii(), str(e)
    else:
        raise AssertionError("check_record accepted a bad record")
many = edit(["milestones"], [dict(record["milestones"][0], id=f"m{i}") for i in range(20000)] * 2)
try:
    hr.check_record(many)
except ValueError as e:
    assert str(e).startswith("milestone id(s) repeated: ['m0', 'm1', "), str(e)[:80]
else:
    raise AssertionError("check_record accepted 20000 repeated milestone ids")

# Nesting: at most 64 levels, the record itself being level 1, checked without recursion,
# matching open-perinatal-sim's reader. An unknown field carries the depth (a 1.y record).
def nested(depth):
    """A record whose deepest object or list is at `depth`, counting the record as 1."""
    inner = []
    for _ in range(depth - 2):
        inner = [inner]
    return dict(record, deep_field=inner)


assert hr.MAX_DEPTH == 64
assert not refused_by_check_record(nested(64)), "64 levels is within the limit"
assert refused_by_check_record(nested(65)), "65 levels accepted"
deep_dict = dict(record)
node = deep_dict
for _ in range(64):  # objects count too: record + 64 nested objects = 65 levels
    node["x"] = {}
    node = node["x"]
assert refused_by_check_record(deep_dict), "65 levels of objects accepted"
for depth in (1000, 100000):
    try:
        hr.check_record(nested(depth))
    except ValueError as e:
        assert "more than 64 levels deep" in str(e) and str(e).isascii(), str(e)
    except RecursionError:
        raise AssertionError(f"{depth} levels raised RecursionError, not ValueError")
    else:
        raise AssertionError(f"check_record accepted {depth} levels")

# --out: written with \n line endings on every platform, byte-identical to stdout;
# a path that cannot be written prints one error line and exits 2, with no traceback.
import tempfile  # noqa: E402

with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp) / "rec.json"
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        assert hr.main(["--stage", "23", "--out", str(out)]) == 0
    assert out.read_bytes() == hr.canonical(hr.build_record(23)).encode("ascii"), "--out bytes differ"
    assert b"\r" not in out.read_bytes()
    for target in (tmp, str(Path(tmp) / "missing" / "rec.json")):
        err = io.StringIO()
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
            try:
                rc = hr.main(["--out", target])
            except SystemExit as e:
                rc = e.code
        lines = err.getvalue().splitlines()
        assert rc == 2 and len(lines) == 1 and lines[0].startswith("handoff_record.py: error: cannot write"), \
            (target, rc, lines)
        assert "Traceback" not in err.getvalue() and err.getvalue().isascii()

# A completion seen before the window is on_time beside expected_not_yet: a valid pair.
early = hr.build_record(12, observed_milestones={"foramen_primum_closed": 12})
fp = next(x for x in early["milestones"] if x["id"] == "foramen_primum_closed")
assert (fp["reference_status"], fp["observed_status"]) == ("expected_not_yet", "on_time")
assert not bad(early) and not refused_by_check_record(early)

# The standard validator agrees (skipped, and said so, when jsonschema is not installed).
if jsonschema is not None:
    v = jsonschema.Draft202012Validator(schema)
    for name, rec in SCHEMA_REFUSED.items():
        assert not v.is_valid(rec), f"jsonschema accepted: {name}"
    # A standard validator accepts 23.0 as an integer and NaN/Infinity as numbers; the
    # schema then check_record (docs/handoff.md) refuses every one of them.
    for name, rec in CHECK_RECORD_REFUSED.items():
        assert not v.is_valid(rec) or refused_by_check_record(rec), f"jsonschema + check_record accepted: {name}"
    for name in ("carnegie_stage 23.0", "window [11.0, 11.0]", "specimen Infinity", "specimen NaN"):
        print(f"  jsonschema alone {'refuses' if not v.is_valid(CHECK_RECORD_REFUSED[name]) else 'accepts'}: "
              f"{name}; check_record refuses it")
    for stage in range(10, 24):
        assert v.is_valid(hr.build_record(stage)), stage
    assert v.is_valid(late_rec)
    print("PASS handoff_record_test: jsonschema refuses every schema-level case schema_check refuses")
else:
    print("SKIP handoff_record_test: jsonschema not installed; schema-level cases checked by schema_check only")

print(f"PASS handoff_record_test: contract {hr.CONTRACT} {hr.VERSION}, schema pinned, golden record, "
      "stand-in reader over stages 10-23")
