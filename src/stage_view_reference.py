"""Build the reference results that the atlas viewer's checks compare with, without writing them down.

The atlas viewer (pages/stage_view.html) and its checks compute these from the de Bakker et al.
(2016) atlas files (stages 13, 18 and 23). They are atlas results, whose redistribution licence is
not cleared (docs/grounding_sources.md section 15), so the tests no longer state them; this script
computes them independently and build_local_data.py installs the result as
data/derived/stage_view_reference.js, pinned by SHA-256 in src/derived_registry.js:

  gap       the change in the stage 23 forecast score after the gap rebuild, in percentage points,
            for the "centres" and "edges" spacing models (src/stage_gap_replay.py). The "edges"
            value is kept to 8 decimals, as it was recorded.
  context   the section area of each of the ten shared tissues in the stomach centre plane toward
            the heart lumen, in relative square units, stages 13, 18, 23
            (tests/stage_context_area_test.py, context_areas)
  offsets   the distance of the stomach section's centroid from the stomach centre in that plane,
            stages 13, 18, 23 (tests/stage_section_reference_test.py, section_metrics)

Numbers are rounded to 15 significant digits, so that last-bit differences between Python and
the browser do not change the file; every check that reads them keeps its own tolerance, which is
far wider. Needs the network (the atlas files are streamed into memory, never saved), numpy and
scipy. Whether this script reproduces the pinned bytes has not been checked: UNKNOWN until someone
runs it (docs/obtaining_data.md).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "tests")]


def sig(value):
    return float(f"{value:.15g}")


def build():
    import stage_gap_replay
    from stage_full_grid_test import grids
    from stage_context_area_test import context_areas
    from stage_section_reference_test import section_metrics
    assert [g["specimen"] for g in grids] == ["CS13-836", "CS18-6524", "CS23-9226"]
    gap = {"centres": sig(stage_gap_replay.scores("centres")[3]),
           "edges": round(stage_gap_replay.scores("edges")[3], 8)}
    rows = [context_areas(g) for g in grids]
    context = {name: [sig(r[name]) for r in rows] for name in rows[0]}
    offsets = [sig(section_metrics(g)[1]) for g in grids]
    return {"context": context, "gap": gap, "offsets": offsets}


if __name__ == "__main__":
    text = "const stageViewReference=" + json.dumps(build(), sort_keys=True, separators=(",", ":")) + ";\n"
    (ROOT / "src" / "stage_view_reference.js").write_text(text, encoding="utf8", newline="\n")
