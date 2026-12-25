"""Build data/derived/atlas_codes.js: label codes derived from the de Bakker et al. 2016 atlas.

The atlas files are CC BY-NC-ND 4.0 and no licence covers values derived from them, so these
codes are not in the repository (docs/grounding_sources.md section 15). build_local_data.py runs
this script in a scratch copy of the repository; it streams the pinned atlas files into memory
(src/atlas_stream.py, src/atlas_6524.py), never saves them, and writes src/atlas_codes.js there:

  stage18  material positions of specimen 6524 that are occupied in its image stack and whose
           palette colour is unique in both directions (the audit in src/atlas_6524.py), used by
           src/stage_names.js and src/intermediate.js;
  palette  for specimens 836 and 9226: the image-stack digest, the number of materials and the
           uniquely matching positions (src/atlas_836_check.py), used by src/palette_evidence.js.

The result must equal the pin in src/derived_registry.js. Whether this script reproduces the
pinned bytes has not been checked against the atlas host: UNKNOWN until someone runs it.
"""
import hashlib
import io
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageSequence

from atlas_836_check import palette_audit
from atlas_stream import PAIRS, fetch
from atlas_6524 import PINS, read


def materials(am):
    block = am[:262144].split(b"# Data section follows")[0].decode("latin1").split("    Materials {\n")[1].split("\n    }")[0]
    return re.findall(r"^        ([^{}\n]+) \{\n([^{}]*)\}", block, re.M)


def image(tif):
    counts = np.zeros(256, dtype=np.int64)
    with Image.open(io.BytesIO(tif)) as stack:
        palette = np.array(stack.getpalette()).reshape(-1, 3)
        for page in ImageSequence.Iterator(stack):
            counts += np.bincount(np.asarray(page).ravel(), minlength=256)
    return palette, counts


def stage18():
    am, tif = read("am"), read("tif")
    entries = materials(am)
    if len(entries) != 98:
        raise ValueError("Unexpected materials")
    palette, counts = image(tif)
    occupied = set(np.flatnonzero(counts).tolist())
    if occupied != set(range(98)) - {95}:
        raise ValueError("Unexpected label occupancy")
    _, _, unique = palette_audit(am, palette, np.arange(98))
    return sorted(occupied.intersection(unique))


def endpoint(case):
    am, tif = fetch(case, "am"), fetch(case, "tif")
    palette, counts = image(tif)
    occupied = np.flatnonzero(counts)
    _, _, unique = palette_audit(am, palette, occupied)
    return hashlib.sha256(am).hexdigest(), dict(reference=PAIRS[case][1], size=len(materials(am)), unique=unique)


def main():
    palette = dict(endpoint(case) for case in ("CS13-836", "CS23-9226"))
    data = dict(stage18=stage18(), palette=palette)
    text = "const atlasCodes=" + json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + ";\n"
    Path(__file__).with_name("atlas_codes.js").write_text(text, encoding="ascii", newline="\n")
    print("stage 18 codes", len(data["stage18"]), "palette records", len(palette))


if __name__ == "__main__":
    main()
