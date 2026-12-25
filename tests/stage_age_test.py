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
# Spot values as printed (Yamada and Takakuwa 2012, section 2.1; CC BY 3.0).
assert (table[23]["length_min_mm"], table[23]["length_max_mm"], table[23]["age_days"]) == (30.0, 30.0, 52.0)
assert (table[19]["age_days"], table[20]["age_days"]) == (44.0, 46.0)
assert (table[11]["length_min_mm"], table[11]["length_max_mm"]) == (2.5, 3.0)  # printed as 2.5-3 mm
assert table[14]["age_days"] == table[15]["age_days"] == 34.0  # both printed as 34 days
# The printed table is monotone in stage: lengths rise, ages never fall (stages 14 and 15 share 34 days).
for s in range(11, 24):
    a, b = table[s - 1], table[s]
    assert b["length_min_mm"] > a["length_min_mm"] and b["age_days"] >= a["age_days"], s
    assert b["age_days"] > a["age_days"] or s == 15, s

# The LMP convention is +14 days on the printed age, nothing else; one printed age, so the
# envelope is that age twice.
r = sa.stage_age(23)
assert r["ga_days_lmp_printed"] == {"yamada2012_point": 66.0}
assert r["ga_days_lmp_envelope"] == [66.0, 66.0]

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
