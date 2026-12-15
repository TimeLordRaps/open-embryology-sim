"""Stage 18 cross-format audit. No decoded volumes or source files saved."""
from atlas_stream import BASE, NoRedirect, build_opener, verified_bytes
from PIL import Image, ImageSequence
import hashlib, io, re
import numpy as np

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
    if len(entries) != 98 or block.count("{") != 98:
        raise ValueError("Unexpected materials")
    counts = np.zeros(256, dtype=np.int64)
    hashes = []
    with Image.open(io.BytesIO(tif)) as image:
        palette = np.array(image.getpalette()).reshape(-1,3)
        for page in ImageSequence.Iterator(image):
            if page.size != (972,1636) or not np.array_equal(palette,np.array(page.getpalette()).reshape(-1,3)):
                raise ValueError("Page geometry or palette changed")
            plane = np.asarray(page)
            hashes.append(hashlib.sha256(plane).hexdigest())
            counts += np.bincount(plane.ravel(),minlength=256)
    print("pages",len(hashes),"occupied",np.count_nonzero(counts),
          "missing",np.flatnonzero(counts[:98]==0),"extra",np.flatnonzero(counts[98:])+98,flush=True)
    script = Path(__file__).with_name("slice_decode.js")
    actual = subprocess.check_output(["node",script],input=am,text=False).decode().splitlines()
    if len(hashes)!=956 or hashes!=actual:
        raise ValueError("Slice disagreement")
    print("Matching slices",len(actual),"samples",counts.sum())
    occupied = set(np.flatnonzero(counts))
    if occupied != set(range(98)) - {95}:
        raise ValueError("Unexpected label occupancy")
    # Keep the unused position in both tables so later labels cannot shift.
    # Test uniqueness against all palette entries in the material range.
    from atlas_836_check import palette_audit
    matches, declared, unique = palette_audit(am, palette, np.arange(98))
    candidates = sorted(occupied.intersection(unique))
    print("Order matches",matches,"declared matches",declared,
          "occupied unique candidates",len(candidates),candidates)

if __name__ == "__main__":
    audit()
