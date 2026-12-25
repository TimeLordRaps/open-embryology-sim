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
mismatched file raises LocalDataMissing; tests/run_suite.py reports a missing
one as SKIP, never PASS (FAIL when SIM_REQUIRE_LOCAL_DATA=1), and a mismatched
one (not JSON, not canonical, another digest) as FAIL.

The pins were taken from the 2023-01 PDFs that v0.2.1 and earlier had
extracted into src/reference_data.js; that copy is removed (it was in the
history and release assets up to v0.2.1; this repository starts again at v0.3.0).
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


# Values derived from sources whose licence is not cleared (docs/grounding_sources.md
# section 15): the de Bakker et al. 2016 atlas, the de Bakker thesis supplement, the CHN
# fetal brain atlas, and values quoted from papers with unknown reuse terms. They are not
# in the repository. build_local_data.py builds them on the user's computer into the
# gitignored data/derived/ folder; src/derived_registry.js pins each file's SHA-256, and
# every load re-checks it. A missing file raises LocalDataMissing ("not supplied", a SKIP in
# tests/run_suite.py); a different one raises LocalDataMissing with another message (FAIL).
DERIVED = DATA / "derived"
BUILD = "python -B build_local_data.py"
SHORT = {'atlas': 'the de Bakker et al. 2016 atlas', 'atlas+thesis': 'the de Bakker atlas and thesis supplement', 'thesis': 'the de Bakker thesis supplement', 'chn': 'the CHN fetal brain atlas', 'sarris': 'Sarris et al. 2012', 'crl_paper': 'Papageorghiou et al. 2014, Table 2', 'cited': 'two studies quoted in Ozawa et al. 2023, Table 4'}
_REGISTRY = None


def derived_registry() -> dict:
    global _REGISTRY
    if _REGISTRY is None:
        text = (ROOT / "src" / "derived_registry.js").read_text(encoding="utf8")
        body = text.split("const derivedRegistry=", 1)[1].split(";\nif(", 1)[0]
        _REGISTRY = json.loads(body)
    return _REGISTRY


def is_derived(name: str) -> bool:
    return Path(name).name in derived_registry() and Path(name).as_posix() in (Path(name).name, "src/" + Path(name).name)


def derived_path(name: str) -> Path:
    """data/derived/NAME after checking its SHA-256 against src/derived_registry.js."""
    name = Path(name).name
    entry = derived_registry()[name]
    path = DERIVED / name
    if not path.is_file():
        raise LocalDataMissing(f"data/derived/{name} not supplied (from {SHORT[entry['source']]}; not "
                               f"redistributed, licence not cleared). To build it: {BUILD} (docs/obtaining_data.md)")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != entry["sha256"]:
        raise LocalDataMissing(f"data/derived/{name} has SHA-256 {digest}, expected {entry['sha256']}: "
                               f"a different or edited copy. Build it again: {BUILD}")
    return path


def derived_bytes(name: str) -> bytes:
    return derived_path(name).read_bytes()


def derived_text(name: str) -> str:
    return derived_bytes(name).decode("utf8")


def derived_json(name: str):
    """The JSON value assigned to the file's global (const NAME=...;)."""
    name = Path(name).name
    prefix = "const " + derived_registry()[name]["global"] + "="
    line = next(ln for ln in derived_text(name).splitlines() if ln.startswith(prefix))
    return json.loads(line[len(prefix):].rstrip().removesuffix(";"))


def resolve(relative: str) -> Path:
    """A repository path, with src/NAME of a derived file mapped to the checked data/derived/NAME."""
    return derived_path(relative) if is_derived(relative) else ROOT / relative


class _DerivedRoot(type(Path())):
    """A repository root whose `root / "src/NAME"` is the checked data/derived/NAME for derived files.

    Used only to read: some generators whose own bytes are recorded in the files they build
    (atlas_transport.py, atlas_spacing.py, atlas_joint.py) hash their inputs as ROOT / "src/NAME".
    Their module ROOT is swapped for this one by use_derived_root(), so the same bytes are hashed
    from data/derived/ (or LocalDataMissing is raised when a file is not supplied). Changing one of
    these generators changes the digest it records, so the files it builds must be re-pinned."""

    def __truediv__(self, key):
        key = str(key)
        return derived_path(key) if is_derived(key) else Path(self) / key


def use_derived_root(*modules) -> None:
    """Point each module's ROOT at _DerivedRoot, for reading derived files through ROOT / "src/NAME"."""
    for module in modules:
        if not isinstance(module.ROOT, _DerivedRoot):
            module.ROOT = _DerivedRoot(module.ROOT)


# Checks of results computed from the atlas files. Their expected values are derived from files
# whose licence is not cleared, so they are not written in the repository: a check compares the
# SHA-256 of the canonical JSON of what it computed with a pin, and prints the value only when the
# check fails. A pin identifies a value without stating it; a pin of a few small numbers can still
# be found again by trying every possible value, so it is a fingerprint, not a secret.
def pin(value) -> str:
    """SHA-256 of json.dumps(value, sort_keys=True, separators=(",", ":"))."""
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode("utf8")).hexdigest()


def check_pin(value, digest: str, what: str) -> None:
    """AssertionError (showing the computed value) unless pin(value) == digest."""
    if pin(value) != digest:
        raise AssertionError(f"{what}: computed {json.dumps(value, sort_keys=True)}, whose SHA-256 "
                             f"{pin(value)} is not the pinned {digest}")
