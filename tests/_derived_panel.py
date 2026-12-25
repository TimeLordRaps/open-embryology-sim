"""The data/derived/ files a page panel needs, read from that panel's own gate.

A page script turns a panel off unless every file in its derivedReady(...) call is present
and matches its pin (src/derived.js), and shows a notice instead. A browser test of such a
panel calls require_panel() before it uses the panel. Without the files the test then ends
with LocalDataMissing ("data/derived/NAME not supplied"), which tests/run_suite.py reports
as SKIP; with a copy that differs from its pin it ends with another LocalDataMissing
message, which stays a FAIL. The list of files is the gate's, not a copy, so the test needs
exactly what the page needs.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(1, str(ROOT / "src"))
from local_data import LocalDataMissing, derived_path  # noqa: E402

GATE_KEY = re.compile(r'"([a-z0-9_]+\.js)":typeof ')


def panel_files(script, label):
    """The file names in the derivedReady(...) call of src/SCRIPT whose notice label is LABEL."""
    text = (ROOT / "src" / script).read_text(encoding="utf8")
    end = text.index(f',"{label}")')
    start = text.rindex("derivedReady(", 0, end)
    names = GATE_KEY.findall(text[start:end])
    if not names:
        raise ValueError(f"no data/derived/ files in the {label!r} gate of src/{script}")
    return names


def require(names):
    """Check every file; a different copy is raised before a missing one (FAIL before SKIP)."""
    missing = []
    for name in names:
        try:
            derived_path(name)
        except LocalDataMissing as error:
            if " not supplied " not in str(error):
                raise
            missing.append(error)
    if missing:
        raise missing[0]
    return names


def require_panel(script, label):
    """require() the files of the panel that src/SCRIPT gates under LABEL."""
    return require(panel_files(script, label))
