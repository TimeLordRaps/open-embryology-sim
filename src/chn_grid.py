"""Build data/derived/chn_grid.js: the template grid size of the CHN fetal brain atlas.

The grid size (cells along x, y and z of the canonical, RAS-ordered template) is a property of the
CHN atlas files, whose repository has no licence or data-use terms (docs/grounding_sources.md
section 15), so the repository does not write it down. The brain pages read it from the header of
each label map they load; this file gives it to the panels that work from built statistics before
a map is loaded (src/brain_trend.js, src/brain_projection.js through src/brain_grid.js), and the
page checks every map it loads against it. build_local_data.py runs this script in a scratch copy:
it reads the pinned week 23 tissue map into memory (src/brain_weeks.py, never saved) and writes
src/chn_grid.js there. Needs the network, numpy and nibabel.
"""
import json
from pathlib import Path

from brain_weeks import read

ROOT = Path(__file__).resolve().parent.parent

if __name__ == "__main__":
    grid, _, _ = read(23, "tissue")
    text = "const chnGrid=" + json.dumps({"dims": [int(n) for n in grid.shape]}, separators=(",", ":")) + ";\n"
    (ROOT / "src" / "chn_grid.js").write_text(text, encoding="utf8", newline="\n")
