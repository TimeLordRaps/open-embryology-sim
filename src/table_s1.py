"""Build data/derived/table_s1.js from Table S1 of de Bakker (2018), chapter 2.2 (University of Amsterdam).

The chapter states no licence ("Copyright UvA"), so the repository does not redistribute its
values (docs/grounding_sources.md section 15). build_local_data.py runs this script in a scratch
copy of the repository: it downloads the chapter PDF into memory, recognises the copy (by its
whole-file digest or by its pages after the repository's dated cover, src/uva_chapter.py), reads
the Table S1 rows of the six atlas specimens and writes src/table_s1.js there:

  thickness  section thickness in micrometres            (all six specimens)
  sections   number of captured sections                 (all six)
  depth      calculated depth (Z) resolution, micrometres (all six)
  size       specimen size in millimetres                (836, 6524 and 9226, the rows the
             repository's checks read)

The rows are read by position as tests/sequence_scale_test.py and
tests/atlas_scale_reference_test.py read them. The result must equal the pin in
src/derived_registry.js. Whether this script reproduces the pinned bytes has not been checked
against the repository host: UNKNOWN until someone runs it. Needs the network and PyMuPDF
(pip install pymupdf). If it cannot run, type the values from your own copy of the chapter
(docs/obtaining_data.md).
"""
import json
from pathlib import Path
from urllib.request import Request, urlopen

from uva_chapter import SOURCE, identify

KNOWN = ("a9ee1ab907795bb4f6c8f13b5649b2244fdf516321b8d5e2122fc93d394f8252",
         "b018547ed4155cb95fb48b19eafba57cd3297022df4e8ef6765b767650d37568",
         "ed3ac3a378014cd2a13d5ff8cb1b2506b19ce04258320c837d9f374e31719d2d")
CASES = ["CS13-836", "CS15-3512", "CS16-6517", "CS17-6521", "CS18-6524", "CS23-9226"]
SIZED = {"CS13-836", "CS18-6524", "CS23-9226"}


def number(text):
    value = float(text)
    return int(value) if value.is_integer() else value


def rows(raw):
    import fitz
    identify(raw, set(KNOWN))
    with fitz.open(stream=raw, filetype="pdf") as doc:
        page = doc[40]
        if "Table S1" not in page.get_text() or "Calculated Z-resolution" not in page.get_text():
            raise ValueError("Missing source table")
        words = sorted(page.get_text("words"), key=lambda w: w[1])
    table = {}
    for case in CASES:
        stage, specimen = case[2:].split("-")
        anchor, = [w for w in words if w[4] == specimen]
        row = [w[4] for w in words if abs(w[0] + w[2] - anchor[0] - anchor[2]) < 8]
        if row[:3] != [stage, "CC", specimen] or row[-4] != "t":
            raise ValueError("Unexpected specimen or section plane for " + case)
        thickness, sections, depth = map(int, row[-3:])
        table[case] = dict(thickness=thickness, sections=sections, depth=depth)
        if case in SIZED:
            table[case]["size"] = number(row[4])
    return table


def main():
    request = Request(SOURCE, headers={"User-Agent": "open-embryology-sim local build"})
    with urlopen(request, timeout=60) as response:
        raw = response.read()
    text = "const tableS1=" + json.dumps(rows(raw), sort_keys=True, separators=(",", ":"), ensure_ascii=True) + ";\n"
    Path(__file__).with_name("table_s1.js").write_text(text, encoding="ascii", newline="\n")
    print("Table S1 rows", len(CASES))


if __name__ == "__main__":
    main()
