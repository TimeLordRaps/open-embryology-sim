#!/usr/bin/env python3
"""Fetch the third-party tables this repository may not redistribute, into data/.

  python -B fetch_sources.py          # download, check pins, extract to data/
  python -B fetch_sources.py --check  # only check what is already in data/

Optional. Nothing in the simulation needs these files: the repository computes
INTERGROWTH-21st centiles from the published equations. The official Oxford
tables are only used by tests/intergrowth_tables_test.py to compare the
equations with them. Each PDF's SHA-256 must equal its pin in src/local_data.py
and each extracted table must equal its pinned digest; anything else stops with
a message and writes nothing. Needs the network and PyMuPDF (pip install pymupdf).
The downloaded tables are "(c) University of Oxford" with reuse terms UNKNOWN:
keep them in data/ (gitignored) and do not commit or redistribute them.
"""
import hashlib
import sys
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))
import local_data  # noqa: E402

HEADINGS = "3rd 5th 10th 50th 90th 95th 97th".split()


def fetch(url: str) -> bytes:
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "open-embryology-sim source check"})
            with urlopen(req, timeout=60) as response:
                return response.read()
        except HTTPError as exc:
            if exc.code < 500 or attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))
    raise RuntimeError("unreachable")


def extract(code: str, data: bytes) -> dict:
    """10th/50th/90th centile rows, read by text order and checked by page position."""
    import fitz  # PyMuPDF
    title, url, _ = local_data.SOURCES[code]
    with fitz.open(stream=data, filetype="pdf") as document:
        text = document[0].get_text()
        words = document[0].get_text("words")
    tokens = text.split()
    if tokens[:7] != HEADINGS or title + "\n(mm)" not in text or "(exact weeks)" not in text:
        raise ValueError(f"{title}: unexpected source layout")
    rows = []
    for i in range(27):
        pos = 7 + 8 * i
        week = int(tokens[pos])
        values = [float(v) for v in tokens[pos + 1:pos + 8]]
        if week != 14 + i or len(values) != 7 or not all(0 < a < b for a, b in zip(values, values[1:])):
            raise ValueError((title, week, values))
        # Check each kept cell against its visual row and column, independently of text order.
        anchors = [y for x, y, _, _, s, *_ in words if x < 115 and s == str(week)]
        if len(anchors) != 1:
            raise ValueError(f"{title}: ambiguous week {week}")
        for heading, expected in zip(["10th", "50th", "90th"], values[2:5]):
            center, = [(x + right) / 2 for x, _, right, _, s, *_ in words if s == heading]
            cells = [s for x, y, right, _, s, *_ in words if abs(y - anchors[0]) < 3 and abs((x + right) / 2 - center) < 12]
            if len(cells) != 1 or float(cells[0]) != expected:
                raise ValueError((title, week, heading, cells, expected))
        rows.append([week, *values[2:5]])
    return {"source": url, "pdf_sha256": hashlib.sha256(data).hexdigest(), "metric": title,
            "units": "mm", "centiles": local_data.CENTILES, "rows": rows}


def main(argv=None) -> int:
    args = sys.argv[1:] if argv is None else argv
    status = 0
    if "--check" not in args:
        local_data.DATA.mkdir(exist_ok=True)
        for code, (title, url, pin) in local_data.SOURCES.items():
            name = local_data.file_name(code)
            data = fetch(url)
            digest = hashlib.sha256(data).hexdigest()
            if digest != pin:
                print(f"STOP {title}: PDF SHA-256 {digest} is not the pinned {pin}; inspect before re-pinning")
                status = 1
                continue
            raw = local_data.canonical(extract(code, data))
            got = hashlib.sha256(raw).hexdigest()
            if got != local_data.REGISTRY[name]:
                print(f"STOP {name}: extracted table SHA-256 {got} is not the pinned {local_data.REGISTRY[name]}")
                status = 1
                continue
            (local_data.DATA / name).write_bytes(raw)
            print(f"wrote data/{name} ({got})")
    for name in local_data.REGISTRY:
        try:
            local_data.load(name)
            print(f"OK   data/{name}")
        except local_data.LocalDataMissing as exc:
            print(f"MISSING {exc}")
            status = status or ("--check" in args)
    return int(status)


if __name__ == "__main__":
    raise SystemExit(main())
