"""Line-ending-neutral source digests: both encodings pass, any edit fails."""
import tempfile
from hashlib import sha256
from pathlib import Path

import source_digest

text = b"const a=1;\nconst b=2;\n"
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root / "src").mkdir()
    (root / "src" / "mod.js").write_bytes(text)
    source_digest.ROOT = root
    lf = sha256(text).hexdigest()
    crlf = sha256(text.replace(b"\n", b"\r\n")).hexdigest()
    # Recorded on Linux (LF) or Windows (CRLF), under either name.
    for name in ("src/mod.js", "mod.js"):
        assert source_digest.same_source(name, lf)
        assert source_digest.same_source(name, crlf)
    # The checkout itself may be CRLF.
    (root / "src" / "mod.js").write_bytes(text.replace(b"\n", b"\r\n"))
    assert source_digest.same_source("src/mod.js", lf)
    assert source_digest.same_source("src/mod.js", crlf)
    # Any content change is still caught.
    (root / "src" / "mod.js").write_bytes(text.replace(b"2", b"3"))
    assert not source_digest.same_source("src/mod.js", lf)
    assert not source_digest.same_source("src/mod.js", crlf)
print("source digest checks passed")
