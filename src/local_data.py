"""Third-party tables this repository may not redistribute, kept outside git.

The INTERGROWTH-21st fetal size centile tables ("(c) University of Oxford";
reuse terms UNKNOWN, docs/grounding_sources.md section 2) are not in the
repository. The repository computes the same quantities from the published
equations (Papageorghiou et al., Lancet 2014, Table 2; src/intergrowth_size.js,
src/intergrowth_prior.py). A user who wants the equations compared with the
official tables runs

    python -B fetch_sources.py

which downloads the PDFs from intergrowth21.com, refuses any PDF whose SHA-256
is not pinned in SOURCES, extracts the 10th/50th/90th centile columns, refuses
any extraction whose canonical JSON digest is not pinned in REGISTRY, and
writes the result to the gitignored data/ folder. Every load re-checks the
digest, so a check never runs on a mistyped or altered copy. A missing or
mismatched file raises LocalDataMissing; tests/run_suite.py reports that as
SKIP, never PASS (FAIL when SIM_REQUIRE_LOCAL_DATA=1).

The pins were taken from the 2023-01 PDFs that v0.2.1 and earlier had
extracted into src/reference_data.js; that copy is removed from the tree (it
remains in git history and in earlier release assets).
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
CENTILES = [10, 50, 90]


class LocalDataMissing(RuntimeError):
    pass


def canonical(obj) -> bytes:
    return (json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + "\n").encode("ascii")


# code -> (measurement, PDF URL, PDF SHA-256)
SOURCES = {
    "hc": ("Head Circumference",
           "https://intergrowth21.com/sites/default/files/2023-01/grow_fetal-ct_hc_table.pdf",
           "fa87fdc0af37ed5e0534432531888539332c3f70d0017be22670fc990d0b84b5"),
    "ac": ("Abdominal Circumference",
           "https://intergrowth21.com/sites/default/files/2023-01/grow_fetal-ct_ac_table.pdf",
           "35f48fdb14eea19eac98dc5a94ec04ae97952846e724f73486a1a9ea8aa1e932"),
    "fl": ("Femur Length",
           "https://intergrowth21.com/sites/default/files/2023-01/grow_fetal-ct_fl_table.pdf",
           "5d373c8cd2f699d955ebe321152f0015f5c516ec97149fcd43569e1eb747a69c"),
}

# file name -> SHA-256 of the canonical JSON extracted by fetch_sources.py
REGISTRY = {
    "intergrowth_hc_table.json": "b255f3af6650bc7407a66da44bee2f47380e37a44841ebfa8d4bf10d41550b25",
    "intergrowth_ac_table.json": "4cd41a8b195357f94c81df3524fe98856d7e3543cde1b6126990232074f4b32f",
    "intergrowth_fl_table.json": "3a776327a3ce24ef9db90a14ad6de9196930b5ba0cfa91947ab6ec3956222d6c",
}


def file_name(code: str) -> str:
    return f"intergrowth_{code}_table.json"


def load(name: str):
    if name not in REGISTRY:
        raise KeyError(name)
    path = DATA / name
    if not path.is_file():
        raise LocalDataMissing(f"data/{name} not supplied (third-party table kept out of the repository). "
                               "To compare the equations with it: python -B fetch_sources.py")
    raw = path.read_bytes()
    try:
        obj = json.loads(raw)
    except ValueError as exc:
        raise LocalDataMissing(f"data/{name} is not JSON ({exc}); fetch it again with python -B fetch_sources.py")
    if canonical(obj) != raw:
        raise LocalDataMissing(f"data/{name} is not in canonical form; fetch it again with python -B fetch_sources.py")
    digest = hashlib.sha256(raw).hexdigest()
    if digest != REGISTRY[name]:
        raise LocalDataMissing(f"data/{name} has SHA-256 {digest}, expected {REGISTRY[name]}: a different or edited copy")
    return obj
