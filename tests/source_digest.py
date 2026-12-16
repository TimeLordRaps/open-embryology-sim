"""Check a recorded source digest without depending on line endings.

Generated data records the sha256 of each source file it was built from. The
owner's Windows checkout stores text with CRLF line endings while the
repository and CI store LF, so the same source has two byte-level digests.
`same_source` accepts the recorded digest when it matches the file's text in
either form; any other change to the file still fails.

Data generated before the src/ move recorded bare names such as
"section_errors.js"; those resolve under src/ when no root-level file exists.
"""
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def source_path(name):
    path = ROOT / name
    if not path.exists() and (ROOT / "src" / name).exists():
        path = ROOT / "src" / name
    return path


def digests(name):
    lf = source_path(name).read_bytes().replace(b"\r\n", b"\n")
    return {sha256(lf).hexdigest(), sha256(lf.replace(b"\n", b"\r\n")).hexdigest()}


def same_source(name, digest):
    return digest in digests(name)
