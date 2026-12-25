"""Stage 18 cross-format audit. No decoded volumes or source files saved."""
from atlas_stream import BASE, NoRedirect, build_opener, verified_bytes
from PIL import Image, ImageSequence
import hashlib, io, re
import numpy as np
import amira_header

PINS = {
    "am": "e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563",
    "tif": "bef8a40eeddfe7fd0cf19a19ff2eb2c30e9c4634d7514e295ee72d24c7d2b1e0",
}

def read(extension):
    url = BASE + "3DAtlas_CS18-6524-labels-v2016-01." + extension
    with build_opener(NoRedirect()).open(url, timeout=60) as response:
        return verified_bytes(response, PINS[extension])

def audit():
    import subprocess
    from pathlib import Path
    am = read("am")
    tif = read("tif")
    header = am[:262144].split(b"# Data section follows")[0].decode("latin1")
    block = header.split("    Materials {\n")[1].split("\n    }")[0]
    entries = re.findall(r"^        ([^{}\n]+) \{\n([^{}]*)\}", block, re.M)
    # Image size and plane count come from the label file's own header, and the material count
    # and unused codes are checked against data/derived/ (atlas values, licence not cleared, not
    # written here; docs/grounding_sources.md section 15).
    from local_data import derived_json, check_pin
    n = derived_json("atlas_identity.js")["CS18-6524"]["materials"]
    width, height, planes = amira_header.lattice(am)
    if len(entries) != n or block.count("{") != n:
        raise ValueError("Unexpected materials")
    counts = np.zeros(256, dtype=np.int64)
    hashes = []
    with Image.open(io.BytesIO(tif)) as image:
        palette = np.array(image.getpalette()).reshape(-1,3)
        for page in ImageSequence.Iterator(image):
            if page.size != (width,height) or not np.array_equal(palette,np.array(page.getpalette()).reshape(-1,3)):
                raise ValueError("Page geometry or palette changed")
            plane = np.asarray(page)
            hashes.append(hashlib.sha256(plane).hexdigest())
            counts += np.bincount(plane.ravel(),minlength=256)
    print("pages",len(hashes),"occupied",np.count_nonzero(counts),
          "missing",np.flatnonzero(counts[:n]==0),"extra",np.flatnonzero(counts[n:])+n,flush=True)
    script = Path(__file__).with_name("slice_decode.js")
    actual = subprocess.check_output(["node",script],input=am,text=False).decode().splitlines()
    if len(hashes)!=planes or hashes!=actual:
        raise ValueError("Slice disagreement")
    print("Matching slices",len(actual),"samples",counts.sum())
    occupied = set(np.flatnonzero(counts))
    if not occupied <= set(range(n)):
        raise ValueError("Unexpected label occupancy")
    # The declared codes with no grid cell, compared with a SHA-256 pin (local_data.check_pin).
    check_pin(sorted(int(c) for c in set(range(n)) - occupied),
              "ee07a7a0c971fe5da434c6e6b7d12f0dd6c506f8224c3f169db7e0c988dc419e", "unused stage 18 codes")
    # Keep the unused position in both tables so later labels cannot shift.
    # Test uniqueness against all palette entries in the material range.
    from atlas_836_check import palette_audit
    matches, declared, unique = palette_audit(am, palette, np.arange(n))
    candidates = sorted(occupied.intersection(unique))
    print("Order matches",matches,"declared matches",declared,
          "occupied unique candidates",len(candidates),candidates)

if __name__ == "__main__":
    audit()
