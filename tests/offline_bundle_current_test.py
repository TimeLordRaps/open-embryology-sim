"""The committed offline teaching pack is exactly what offline_bundle.py builds from pages/.

Standard library only, no browser: offline_bundle.py has no minifier and
normalises line endings, so the same pages give the same bytes on Linux, macOS
and Windows. Fails when a page or a script it inlines changed and the pack was
not rebuilt (python -B offline_bundle.py), when offline/SHA256SUMS.txt does not
match the files, or when the release ZIP is not reproducible.
"""
import hashlib
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import offline_bundle  # noqa: E402

built = offline_bundle.build()
out = offline_bundle.OUT_DIR
stale = [name for name, data in sorted(built.items()) if not (out / name).is_file() or (out / name).read_bytes() != data]
stray = sorted(p.name for p in out.glob("*-offline.html") if p.name not in built)
sums = {}
for line in (out / "SHA256SUMS.txt").read_text(encoding="utf-8").splitlines():
    digest, name = line.split("  ", 1)
    sums[name] = digest
wrong = sorted(name for name, digest in sums.items()
               if not (out / name).is_file() or hashlib.sha256((out / name).read_bytes()).hexdigest() != digest)
unlisted = sorted(p.name for p in out.glob("*.html") if p.name not in sums)
with tempfile.TemporaryDirectory() as tmp:
    a, b = Path(tmp) / "a.zip", Path(tmp) / "b.zip"
    offline_bundle.write_zip(built, a)
    offline_bundle.write_zip(offline_bundle.build(), b)
    reproducible = a.read_bytes() == b.read_bytes()

for name in stale:
    print(f"FAIL offline/{name} differs from what offline_bundle.py builds now")
for name in stray:
    print(f"FAIL offline/{name} is not in the pack (PACK in offline_bundle.py)")
for name in wrong + unlisted:
    print(f"FAIL offline/SHA256SUMS.txt is wrong or silent about {name}")
if not reproducible:
    print("FAIL two builds of the pack ZIP differ")
if stale or stray or wrong or unlisted or not reproducible:
    print("rebuild with: python -B offline_bundle.py")
    sys.exit(1)
print(f"PASS offline teaching pack current: {len(offline_bundle.PACK)} pages rebuild byte for byte, SHA256SUMS.txt matches, ZIP reproducible")
