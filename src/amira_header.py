"""Read the ASCII header of an AmiraMesh label file (the de Bakker et al. 2016 atlas exports).

Scripts and tests take grid sizes, bounding boxes and data lengths from the file they were
given, instead of writing them down: those values belong to atlas files whose licence is not
cleared (docs/grounding_sources.md section 15). Only the header is read; nothing is saved. Material codes are not read here: in these files a
material's declared Id can differ from the code used in the grid (src/atlas_identity.py).
"""
from __future__ import annotations

import re

MARKER = b"\n# Data section follows\n@1\n"


def header(raw: bytes) -> str:
    end = raw.find(MARKER, 0, 1 << 22)
    if end < 0 or not raw.startswith(b"# AmiraMesh"):
        raise ValueError("not an AmiraMesh file with a data section")
    return raw[:end].decode("latin1")


def lattice(raw: bytes) -> tuple[int, int, int]:
    """Grid size (x, y, z), as declared by `define Lattice`."""
    match = re.search(r"^define Lattice (\d+) (\d+) (\d+)$", header(raw), re.M)
    if not match:
        raise ValueError("no Lattice definition")
    return tuple(int(v) for v in match.groups())


def bounding_box(raw: bytes) -> list[float]:
    """[xmin, xmax, ymin, ymax, zmin, zmax] from the BoundingBox parameter."""
    match = re.search(r"^ +BoundingBox ([0-9eE.+\- ]+),$", header(raw), re.M)
    if not match:
        raise ValueError("no BoundingBox")
    box = [float(v) for v in match[1].split()]
    if len(box) != 6:
        raise ValueError("BoundingBox does not have six numbers")
    return box


def span(raw: bytes) -> list[float]:
    """Bounding-box extent along x, y, z."""
    box = bounding_box(raw)
    return [box[1] - box[0], box[3] - box[2], box[5] - box[4]]


def data_start(raw: bytes) -> int:
    return len(header(raw)) + len(MARKER)


def label_bytes(raw: bytes) -> int:
    """Length of the run-length encoded label data, as declared in the header."""
    match = re.search(r"byte Labels \} @1\(HxByteRLE,(\d+)\)", header(raw))
    if not match:
        raise ValueError("no HxByteRLE label section")
    return int(match[1])
