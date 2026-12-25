"""INTERGROWTH-21st equations vs the official Oxford centile tables, when supplied.

The tables (head circumference, abdominal circumference, femur length; 10th,
50th and 90th centiles, 14 to 40 exact weeks; "(c) University of Oxford", reuse
terms UNKNOWN) are not in this repository. Fetch them into the gitignored data/
folder with `python -B fetch_sources.py`; without them this test raises
LocalDataMissing, which tests/run_suite.py reports as SKIP (never PASS), or as
FAIL when SIM_REQUIRE_LOCAL_DATA=1.

Also checks, without any table, that the pin registry refuses a missing,
edited or non-canonical file.
"""
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import intergrowth_prior as ip  # noqa: E402
import local_data  # noqa: E402

# The loader's refusals, on a scratch folder (no third-party data needed).
real = local_data.DATA
scratch = Path(tempfile.mkdtemp(prefix="emb_local_data_"))
try:
    local_data.DATA = scratch
    name = "intergrowth_fl_table.json"
    for content in (None, b"not json", b'{"rows": []}', local_data.canonical({"rows": []})[:-1]):
        if content is not None:
            (scratch / name).write_bytes(content)
        try:
            local_data.load(name)
            raise AssertionError(f"accepted {content!r}")
        except local_data.LocalDataMissing:
            pass
    try:
        local_data.load("other.json")
        raise AssertionError("accepted an unregistered name")
    except KeyError:
        pass
finally:
    local_data.DATA = real
    shutil.rmtree(scratch)
assert set(local_data.REGISTRY) == {local_data.file_name(c) for c in local_data.SOURCES}

TOLERANCE = 0.1  # tables print one decimal; the paper rounds coefficients
worst = {}
cells = 0
for code, (title, url, pdf_pin) in local_data.SOURCES.items():
    table = local_data.load(local_data.file_name(code))  # LocalDataMissing -> SKIP
    assert table["metric"] == title and table["source"] == url and table["pdf_sha256"] == pdf_pin
    assert table["centiles"] == [10, 50, 90] and table["units"] == "mm"
    assert [r[0] for r in table["rows"]] == list(range(14, 41))
    for week, *values in table["rows"]:
        for centile, value in zip(table["centiles"], values):
            diff = abs(ip.size_centile(title, week, centile) - value)
            worst[title] = max(worst.get(title, 0.0), diff)
            cells += 1
    assert worst[title] < TOLERANCE, (title, worst[title])
assert cells == 243
# The removed in-tree copy agreed within 0.0726 mm; a fetched copy with the pinned
# digest is byte-identical to it, so the same bound must hold.
assert max(worst.values()) < 0.0727, worst
print(f"PASS intergrowth_tables_test: {cells} official table values, largest |table - equation| "
      f"{max(worst.values()):.4f} mm")
