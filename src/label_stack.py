"""Pack one authorized, non-patient label stack for local inspection."""
import argparse
import hashlib
import io
import struct
from pathlib import Path
import numpy as np
import tifffile


def pack(source, output):
    if source.stat().st_size > 256 * 1024**2:
        raise ValueError("Source exceeds 256 mebibytes")
    data = source.read_bytes()
    with tifffile.TiffFile(io.BytesIO(data)) as image:
        if len(image.series) != 1:
            raise ValueError("Expected exactly one series")
        series = image.series[0]
        if series.axes not in ("ZYX", "QYX", "IYX") or series.dtype.kind != "u" or series.dtype.itemsize > 2:
            raise ValueError("Expected unsigned 8 or 16 bit grayscale pages")
        z, y, x = series.shape
        if min(x,y,z)<2 or max(x,y,z)>4096 or x*y*z>32*1024**2:
            raise ValueError("Unsupported stack dimensions")
        # Packed labels preserve storage order and cannot represent orientation tags.
        for page in image.pages:
            orientation = page.tags.get(274)
            if orientation is not None and orientation.value != 1:
                raise ValueError("Unsupported page orientation. Supply a top-left oriented stack.")
        labels = series.asarray().astype("<u2",copy=False)
    payload = struct.pack("<4sIII", b"OES1", x,y,z) + hashlib.sha256(data).digest() + labels.tobytes()
    with output.open("xb") as stream:
        stream.write(payload)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    pack(args.source,args.output)
