"""Build data/derived/thesis_volumes.js: cells of "Supplementary Excel 1.xls", sheet "Absolute volumes".

The workbook is part of the supplement to chapter 2.2 of de Bakker's PhD thesis (University of
Amsterdam repository; the record states no licence), so its values are not in the repository
(docs/grounding_sources.md section 15). build_local_data.py runs this script in a scratch copy of
the repository: it downloads the pinned ZIP into memory (src/atlas_convention.py checks the ZIP's
and the workbook's SHA-256), reads the cells listed in CELLS and writes src/thesis_volumes.js
there. Rows 16 and 36 are specimens 836 (stage 13) and 9226 (stage 23). Values are cubic
micrometres as printed; whole numbers are written without a decimal point.

The result must equal the pin in src/derived_registry.js. Whether this script reproduces the
pinned bytes has not been checked against the repository host: UNKNOWN until someone runs it.
Needs the network, requests and xlrd.
"""
import json
from pathlib import Path

from atlas_convention import volume_sheet

# Workbook columns used by src/palette_evidence.js (atlasVolumeColumns) for rows 16 and 36, the
# compartment cells AC, AV, AX (row 16) and AY (row 36), and D36 (total intra-embryonic volume of
# specimen 9226, used by src/stage_scale.js).
COLUMNS = ["P", "Q", "T", "AA", "AJ", "AR", "AW", "AZ", "BE", "BF"]
CELLS = [c + r for c in COLUMNS for r in ("16", "36")] + ["AC16", "AC36", "AV16", "AV36", "AX16", "AY36", "D36"]


def index(column):
    j = 0
    for letter in column:
        j = 26 * j + ord(letter) - 64
    return j - 1


def main():
    sheet = volume_sheet()
    if sheet.row_values(15)[:2] != [13, 836] or sheet.row_values(35)[:2] != [23, 9226]:
        raise ValueError("workbook rows moved")
    cells = {}
    for cell in CELLS:
        column = cell.rstrip("0123456789")
        value = sheet.cell_value(int(cell[len(column):]) - 1, index(column))
        if not isinstance(value, float) or not value > 0:
            raise ValueError(f"{cell}: not a positive number")
        cells[cell] = int(value) if value.is_integer() else value
    text = "const thesisVolumes=" + json.dumps(dict(cells=cells), sort_keys=True, separators=(",", ":"), ensure_ascii=True) + ";\n"
    Path(__file__).with_name("thesis_volumes.js").write_text(text, encoding="ascii", newline="\n")
    print("cells", len(cells))


if __name__ == "__main__":
    main()
