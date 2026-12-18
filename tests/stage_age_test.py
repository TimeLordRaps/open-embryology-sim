"""Carnegie stage to gestational age: printed values, conventions, and the two routes."""
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import stage_age as sa  # noqa: E402

table = sa.load_table()
assert sorted(table) == list(range(10, 24))
# Spot values as printed (O'Rahilly and Muller 1987 Table 0-1; NMHM copy; 2010 via EHD).
assert (table[23]["length_min_mm"], table[23]["length_max_mm"], table[23]["age_1987_days"]) == (27.0, 31.0, 56.5)
assert (table[19]["age_1987_days"], table[20]["age_1987_days"]) == (47.5, 50.5)
assert (table[23]["age_2010_min_days"], table[23]["age_2010_max_days"]) == (53, 58)
assert (table[13]["age_nmhm_min_days"], table[13]["age_nmhm_max_days"]) == (28, 32)
# Printed tables are monotone in stage.
for s in range(11, 24):
    a, b = table[s - 1], table[s]
    assert b["length_min_mm"] >= a["length_min_mm"] and b["age_1987_days"] > a["age_1987_days"], s
    assert b["age_2010_min_days"] >= a["age_2010_min_days"], s

# The LMP convention is +14 days on every printed age, nothing else.
r = sa.stage_age(23)
assert r["ga_days_lmp_printed"]["orahilly1987_point"] == 70.5
assert r["ga_days_lmp_printed"]["orahilly2010_range"] == [67.0, 72.0]
assert r["ga_days_lmp_envelope"] == [67.0, 74.0]

# Length dating only where every length in the range is inside 15-95 mm.
covered = [s for s in table if sa.stage_age(s)["ga_days_lmp_from_length"] is not None]
assert covered == [19, 20, 21, 22, 23], covered
for s in covered:
    d = sa.stage_age(s)["ga_days_lmp_from_length"]
    assert d["overlaps_printed_envelope"] is True, s
    lo, hi = d["range_with_1_96_sd"]
    assert lo < hi

# The Python dating equation is the same as src/crl_dating.js, checked with Node.
node = shutil.which("node")
if node:
    mms = [15 + 0.5 * i for i in range(161)]
    js = json.loads(subprocess.run([node, "-e",
        "const c=require(process.argv[1]);console.log(JSON.stringify(JSON.parse(process.argv[2]).map(m=>c.gaFromCrl(m))))",
        str(ROOT / "src" / "crl_dating.js"), json.dumps(mms)], capture_output=True, text=True, check=True).stdout)
    worst = max(max(abs(j["days"] - sa.ga_days_from_crl(m)[0]), abs(j["sd"] - sa.ga_days_from_crl(m)[1]))
                for j, m in zip(js, mms))
    assert worst == 0.0, worst
    print(f"stage_age: Python CRL dating equals crl_dating.js at {len(mms)} lengths")
else:
    print("stage_age: Node not found, JS cross-check not run")

# Golden file: the whole map. Regenerate only on purpose:
#   python -B -c "import sys,json;sys.path.insert(0,'src');import stage_age as s;open('tests/golden/stage_age_table.json','w').write(json.dumps(s.stage_age_table(),sort_keys=True,indent=1)+chr(10))"
golden = json.loads((ROOT / "tests" / "golden" / "stage_age_table.json").read_text(encoding="utf-8"))
assert sa.stage_age_table() == golden, "stage-to-age map differs from tests/golden/stage_age_table.json"

for bad in (9, 24, 23.0, True, "23"):
    try:
        sa.stage_age(bad)
    except ValueError:
        pass
    else:
        raise AssertionError(f"stage {bad!r} answered")
for bad in (14.9, 95.1, float("nan")):
    try:
        sa.ga_days_from_crl(bad)
    except ValueError:
        pass
    else:
        raise AssertionError(f"CRL {bad!r} answered")
print("PASS stage_age_test: printed table, +14 day convention, length dating for stages 19-23 overlaps "
      "the printed ages at every covered stage")
