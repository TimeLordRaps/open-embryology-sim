"""Produce a parameter pack with the released v0.2.0 code, for compatibility tests.

Run against a checkout of the v0.2.0 tag (af9da1ed1a128c46ae3b1de150b0d11b39b84bf7),
never against the working tree:

    git worktree add ../oes-v0.2.0 v0.2.0
    python -B tests/legacy_v020/make_pack.py ../oes-v0.2.0 tests/legacy_v020

v0.2.0 had no save function; `json.dumps(dataclasses.asdict(pack))` is how a
v0.2.0 user would have saved a pack, so that is what this writes. It also
writes manifest.json with the SHA-256 of the v0.2.0 module that produced it.
"""
import hashlib
import json
import sys
from dataclasses import asdict
from pathlib import Path

checkout, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2])
module = checkout / "src" / "regional_calibration.py"
sys.path.insert(0, str(module.parent))
import regional_calibration as rc  # noqa: E402  (the v0.2.0 module)

assert "holdout_error" in module.read_text(encoding="utf-8"), "not the v0.2.0 regional_calibration.py"

GLOBAL_V, GLOBAL_S = 1.0, 100.0
BANDS = ("20-24w", "25-29w", "30-34w", "35-40w")
first = rc.fit_pack("north", [rc.ScreeningCell("north", b, 500, 1.15 * (1 + 0.02 * ((i % 3) - 1)),
                                               90.0 * (1 + 0.02 * ((i % 2) * 2 - 1)))
                              for i, b in enumerate(BANDS)], GLOBAL_V, GLOBAL_S, version=1)
second = rc.fit_pack("north", [rc.ScreeningCell("north", b, 400, 1.12, 92.0, sd_velocity=0.1, sd_size=6.0,
                                                n_effective=300) for b in BANDS],
                     GLOBAL_V, GLOBAL_S, version=2, previous=first)
out.mkdir(parents=True, exist_ok=True)
for name, pack in (("pack_v1.json", first), ("pack_v2.json", second)):
    (out / name).write_text(json.dumps(asdict(pack), sort_keys=True, indent=1) + "\n", encoding="utf-8")
manifest = {
    "produced_by": "tests/legacy_v020/make_pack.py",
    "v0.2.0_tag_commit": "af9da1ed1a128c46ae3b1de150b0d11b39b84bf7",
    "v0.2.0_regional_calibration_sha256": hashlib.sha256(module.read_bytes()).hexdigest(),
    "python": ".".join(map(str, sys.version_info[:3])),
    "inputs": {"global_velocity": GLOBAL_V, "global_size": GLOBAL_S, "bands": list(BANDS),
               "region": "north", "note": "synthetic aggregate cells; no real screening data"},
}
(out / "manifest.json").write_text(json.dumps(manifest, sort_keys=True, indent=1) + "\n", encoding="utf-8")
print("wrote", out / "pack_v1.json", out / "pack_v2.json", first.digest[:16], second.digest[:16])
