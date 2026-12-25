#!/usr/bin/env python3
"""Build, on this computer, the values open-embryology-sim does not redistribute.

Some panels and checks use values whose licence is not cleared (docs/grounding_sources.md
section 15): numbers derived from the de Bakker et al. (2016) 3D atlas of human embryos
(its files are CC BY-NC-ND 4.0, which allows no derived works), values from the supplement
to the de Bakker PhD thesis, chapter 2.2 (no licence stated), statistics derived from the
CHN fetal brain atlas (no licence or data-use terms), and a few values quoted from papers
whose reuse terms are unknown. They are not in the repository. This script makes them in
the folder data/derived/ (ignored by git; never commit or share it):

  python -B build_local_data.py            # build everything that is missing (internet needed)
  python -B build_local_data.py --check    # what is here, missing, or different; builds nothing
  python -B build_local_data.py --list     # the plan: each file, its source and how it is made
  python -B build_local_data.py --only brain_weeks.js section_errors.js   # just these (and nothing else)
  python -B build_local_data.py --quiet    # scripts' own messages go to data/logs/, not the screen
  python -B build_local_data.py --no-atlas # build nothing from the de Bakker atlas (see below)

Each file is checked against its SHA-256 in src/derived_registry.js, which is the copy that
earlier releases of this repository bundled. A file that comes out different is not installed
(it is kept in data/unpinned/ for inspection) and the script says STOP. Every page and test
checks the same digest again when it loads the file.

Generated files come from scripts in src/ that download the pinned source files into memory
(never saving them) and compute the values; they run in a scratch copy of the repository under
data/ so that no file in src/ is changed. The atlas and CHN scripts need numpy, scipy, pillow
and nibabel; the thesis scripts need requests and xlrd (pip install numpy scipy pillow nibabel
requests xlrd). A full build downloads several gigabytes and takes hours.

Transcribed files have no openly licensed machine-readable source: type them from your own copy
of the publication as described in docs/obtaining_data.md, save the JSON in data/transcribed/,
and run this script; it converts the JSON to the pinned form and checks it. A JSON file in
data/transcribed/ is also used, in place of a download, for any other file it is named after
(for example data/transcribed/table_s1.json when the chapter PDF cannot be downloaded).

The CHN scripts were run where the pins were taken and reproduce them; the four whose results
depended on the processor and the BLAS build (brain_rotation, brain_shape, brain_sectors,
brain_ventricles) now compute those steps in a fixed order and round their results (see
src/brain_shape.py), and were re-pinned. The atlas, thesis and cited-paper scripts could not be
run where the pins were taken (their hosts were not reachable). On one GitHub Actions runner
(2026-12-23, before --no-atlas) every atlas and thesis file reproduced its pin except
atlas_paths.js, which came out 6 bytes longer, and the files built from it; why is UNKNOWN.

--no-atlas (or SIM_NO_ATLAS=1 in the environment, which every GitHub Actions job sets) builds
nothing that reads the de Bakker atlas files: those files are reported as KEPT OFF, not as
failures, and every script runs behind tests/_offline_guard, which refuses any connection to
the atlas site. The atlas files are CC BY-NC-ND 4.0, so they are read only on your own
computer. The thesis workbook (pure.uva.nl), Table S1, the CHN files and the cited values are
still built.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))
import local_data  # noqa: E402

DERIVED = local_data.DERIVED
TRANSCRIBED = local_data.DATA / "transcribed"
UNPINNED = local_data.DATA / "unpinned"
LOGS = local_data.DATA / "logs"
GUARD = ROOT / "tests" / "_offline_guard"
NEEDS = {
    "atlas": ["numpy", "scipy", "PIL"],
    "thesis": ["numpy", "scipy", "PIL", "requests", "xlrd"],
    "chn": ["numpy", "scipy", "nibabel"],
    "cited": [],
    "chapter": ["fitz"],
}
HOSTS = {
    "atlas": "3datlas.3dembryo.nl",
    "thesis": "pure.uva.nl and 3datlas.3dembryo.nl",
    "chn": "raw.githubusercontent.com",
    "cited": "www.ebi.ac.uk (Europe PMC)",
    "chapter": "pure.uva.nl",
}

# In build order. (file, kind, group, command run in the scratch copy or transcription note)
PLAN = [
    ("atlas_codes.js", "generate", "atlas", ["src/atlas_codes.py"]),
    ("thesis_volumes.js", "generate", "thesis", ["src/thesis_volumes.py"]),
    # Table S1 before atlas_spacing.js, whose script reads the section counts and depths from it.
    ("table_s1.js", "generate", "chapter", ["src/table_s1.py"]),
    ("section_errors.js", "generate", "atlas", ["src/section_errors.py", "--export"]),
    ("section_middle.js", "generate", "atlas", ["src/section_middle.py", "--export"]),
    # src/atlas_path.py also compares its result with the atlas_paths.js it is building (written when
    # that file was in src/); with none here yet, that comparison is skipped (NO_BASELINE below) and
    # the SHA-256 check against the pin, which is stricter, takes its place.
    ("atlas_paths.js", "generate", "atlas", ["src/atlas_path.py"]),
    ("atlas_transport.js", "generate", "atlas", ["src/atlas_transport.py"]),
    ("atlas_spacing.js", "generate", "atlas", ["src/atlas_spacing.py"]),
    ("atlas_joint.js", "generate", "atlas", ["src/atlas_joint.py"]),
    ("atlas_identity.js", "generate", "atlas", ["src/atlas_identity.py"]),
    ("atlas_crop_hashes.js", "generate", "atlas", ["src/atlas_crop_hashes.py"]),
    ("atlas_convention.js", "generate", "thesis", ["src/atlas_convention.py"]),
    ("atlas_extension.js", "generate", "thesis", ["src/atlas_extension.py"]),
    ("atlas_boundary.js", "generate", "thesis", ["src/atlas_boundary.py"]),
    ("atlas_distance.js", "generate", "atlas", ["src/atlas_distance.py"]),
    ("section_target.js", "generate", "atlas", ["src/section_target.py"]),
    ("section_registration.js", "generate", "atlas", ["src/section_registration.py"]),
    ("section_sensitivity.js", "generate", "atlas", ["src/section_sensitivity.py"]),
    ("section_bias.js", "generate", "atlas", ["src/section_bias.py"]),
    ("guided_catalog.js", "generate", "atlas", ["src/guided_catalog.py"]),
    ("guided_middle.js", "generate", "atlas", ["src/guided_catalog.py", "--middle"]),
    ("shared_paths.js", "generate", "atlas", ["src/shared_paths.py"]),
    ("subset_paths.js", "generate", "atlas", ["src/subset_paths.py"]),
    ("intermediate_grids.js", "generate", "atlas", ["src/intermediate_grids.py"]),
    ("sequence_grids.js", "generate", "atlas", ["src/sequence_grids.py"]),
    ("stage_palette_audit.js", "generate", "atlas", ["src/stage_palette_audit.py", "--write"]),
    ("mesentery_components.js", "generate", "atlas", ["src/mesentery_components.py", "--write"]),
    ("stage_view_reference.js", "generate", "atlas", ["src/stage_view_reference.py"]),
    ("contact_replay.js", "manual", "atlas",
     "src/contact_replay.py needs five_second_audit.json, envelope_large_five.json and five_second_exports/, "
     "outputs of earlier in-browser runs on the atlas files; no script here makes them (UNKNOWN)"),
    ("chn_grid.js", "generate", "chn", ["src/chn_grid.py"]),
    ("brain_overlap.js", "generate", "chn", ["src/brain_overlap.py", "--initialize"]),
    ("brain_centres.js", "generate", "chn", ["src/brain_centres.py", "--initialize"]),
    ("brain_weeks.js", "generate", "chn", ["src/brain_weeks.py", "--initialize"]),
    ("brain_band_data.js", "generate", "chn", ["src/brain_band.py"]),
    ("brain_exchange_data.js", "generate", "chn", ["src/brain_exchange_band.py"]),
    ("brain_contact_data.js", "generate", "chn", ["src/brain_contact_history.py"]),
    ("brain_rotation_data.js", "generate", "chn", ["src/brain_rotation.py"]),
    ("brain_volume_pair.js", "generate", "chn", ["src/brain_volume_pair.py"]),
    ("brain_stationary.js", "generate", "chn", ["src/brain_stationary.py"]),
    ("brain_shape_data.js", "generate", "chn", ["src/brain_shape.py"]),
    ("brain_bilateral_data.js", "generate", "chn", ["src/brain_bilateral.py"]),
    ("brain_octants_data.js", "generate", "chn", ["src/brain_octants.py"]),
    ("brain_sectors_data.js", "generate", "chn", ["src/brain_sectors.py"]),
    ("brain_ventricles_data.js", "generate", "chn", ["src/brain_ventricles.py"]),
    ("gestation_flow_comparison.js", "generate", "cited", ["src/gestation_flow_source.py", "--write"]),
    ("chn_ages.js", "transcribe", "chn", "CHN atlas paper, Supplementary table 6 (docs/obtaining_data.md)"),
    ("sarris_limits.js", "transcribe", "sarris", "Sarris et al. 2012, abstract (docs/obtaining_data.md)"),
    ("crl_table2.js", "transcribe", "crl_paper", "Papageorghiou et al. 2014, Table 2 (docs/obtaining_data.md)"),
]


# Files whose scripts read the de Bakker atlas files: every "atlas" file, and the three thesis
# files that combine the workbook with the atlas. --no-atlas (SIM_NO_ATLAS=1) builds none of them.
ATLAS_FILES = frozenset([p[0] for p in PLAN if p[2] == "atlas"]
                        + ["atlas_convention.js", "atlas_extension.js", "atlas_boundary.js"])


def no_atlas() -> bool:
    return os.environ.get("SIM_NO_ATLAS") == "1"


def kept_off(name: str) -> bool:
    """True when this file reads the atlas and the atlas is not read on this machine."""
    return no_atlas() and name in ATLAS_FILES


def guarded(env: dict) -> dict:
    """env with tests/_offline_guard in front of Python and Node when the atlas is kept off."""
    if not no_atlas():
        return env
    env = dict(env, SIM_NO_ATLAS="1")
    env["PYTHONPATH"] = os.pathsep.join([str(GUARD)] + ([env["PYTHONPATH"]] if env.get("PYTHONPATH") else []))
    env["NODE_OPTIONS"] = (f'--require "{GUARD / "guard.js"}" ' + env.get("NODE_OPTIONS", "")).strip()
    return env


# Generators that read the file they build as a baseline. The file is not here before its first
# build, so the script runs with that one load returning an empty baseline (no rows to compare).
# Their own bytes are recorded in other built files (src/atlas_transport.py records
# src/atlas_path.py), so the scripts themselves are left unchanged.
NO_BASELINE = {"atlas_paths.js": "atlas_paths.js"}
NO_BASELINE_RUNNER = """import runpy, sys
import section_shared_test
class Absent(dict):
    def __missing__(self, key):
        return Absent()
_load = section_shared_test.load
section_shared_test.load = lambda name: Absent() if name == {baseline!r} else _load(name)
sys.argv = {argv!r}
runpy.run_path({script!r}, run_name="__main__")
"""

# With --quiet, a failed script's messages are summarised without anything they computed: the
# file and line of each traceback frame, Node's "Cannot find module" lines, and the last error,
# with its message only for errors whose message is a path, a module, a host or an HTTP status.
SAFE_ERRORS = ("LocalDataMissing", "local_data.LocalDataMissing", "FileNotFoundError", "ModuleNotFoundError",
               "ImportError", "urllib.error.HTTPError", "urllib.error.URLError", "socket.gaierror",
               "ConnectionError", "TimeoutError", "requests.exceptions.ConnectionError",
               "requests.exceptions.HTTPError")


def summary(text: str, work: Path) -> list[str]:
    import re
    lines, last = [], None
    for line in text.splitlines():
        frame = re.match(r'\s*File "([^"]+)", line (\d+), in (\S+)', line)
        if frame:
            path = frame[1].replace(str(work) + os.sep, "").replace(str(work) + "/", "")
            lines.append(f"  at {path}:{frame[2]} ({frame[3]})")
        elif re.match(r"Error: Cannot find module '[^']+'", line):
            lines.append("  node: " + line.replace(str(work) + os.sep, "").replace(str(work) + "/", ""))
        elif re.match(r"^([A-Za-z_][\w.]*(Error|Exception|Missing|Exit))(:|$)", line):
            last = line
    if last:
        kind = last.split(":", 1)[0]
        lines.append("  " + (last.replace(str(work) + os.sep, "").replace(str(work) + "/", "")
                             if kind in SAFE_ERRORS else kind + " (message not shown)"))
    return lines


def difference(raw: bytes, pinned: bytes) -> str:
    """Lengths and the offset of the first differing byte; nothing of either file's content."""
    first = next((i for i, (a, b) in enumerate(zip(raw, pinned)) if a != b), min(len(raw), len(pinned)))
    return f"built {len(raw)} bytes, pinned {len(pinned)} bytes, first difference at byte {first}"


def pinned_copy(name: str, revision: str):
    """The pinned bytes from an earlier commit that bundled the file in src/, if they match the pin."""
    try:
        raw = subprocess.run(["git", "show", f"{revision}:src/{name}"], cwd=ROOT, capture_output=True,
                             check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    return raw if hashlib.sha256(raw).hexdigest() == local_data.derived_registry()[name]["sha256"] else None


def number(value):
    return int(value) if isinstance(value, float) and value.is_integer() else value


def normal(value):
    if isinstance(value, dict):
        return {k: normal(v) for k, v in value.items()}
    if isinstance(value, list):
        return [normal(v) for v in value]
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return value
    return number(float(value)) if isinstance(value, (int, float)) else value


def transcribed_bytes(name: str, path: Path) -> bytes:
    """A hand-typed JSON file in the pinned form: keys sorted, no spaces, whole numbers without .0."""
    value = normal(json.loads(path.read_text(encoding="utf8")))
    glob = local_data.derived_registry()[name]["global"]
    return ("const " + glob + "=" + json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + ";\n").encode("ascii")


def status(name: str) -> str:
    try:
        local_data.derived_path(name)
        return "ok"
    except local_data.LocalDataMissing as error:
        return "missing" if "not supplied" in str(error) else "different"


def install(name: str, raw: bytes, history: str | None = None) -> bool:
    digest = hashlib.sha256(raw).hexdigest()
    if digest != local_data.derived_registry()[name]["sha256"]:
        UNPINNED.mkdir(parents=True, exist_ok=True)
        (UNPINNED / name).write_bytes(raw)
        print(f"STOP {name}: SHA-256 {digest} is not the pinned {local_data.derived_registry()[name]['sha256']}; "
              f"kept as data/unpinned/{name}, not installed")
        if history:
            pinned = pinned_copy(name, history)
            print(f"     {name}: " + (difference(raw, pinned) + f" (pinned bytes from {history})" if pinned is not None
                                       else f"built {len(raw)} bytes; no copy of the pinned bytes at {history}"))
        return False
    DERIVED.mkdir(parents=True, exist_ok=True)
    (DERIVED / name).write_bytes(raw)
    print(f"OK   data/derived/{name}")
    return True


def scratch() -> Path:
    """A copy of src/ and tests/ under data/ with the files built so far, so that src/ stays unchanged."""
    local_data.DATA.mkdir(exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="build-", dir=local_data.DATA))
    for folder in ("src", "tests"):
        shutil.copytree(ROOT / folder, work / folder, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    (work / "data" / "derived").mkdir(parents=True)
    return work


def generate(name: str, command: list[str], work: Path, quiet: bool = False, history: str | None = None) -> bool:
    for built in DERIVED.glob("*.js"):
        # Generators read earlier outputs as src/NAME (their recorded inputs) or data/derived/NAME.
        shutil.copyfile(built, work / "data" / "derived" / built.name)
        shutil.copyfile(built, work / "src" / built.name)
    target = work / "src" / name
    if target.exists():
        target.unlink()
    env = guarded(dict(os.environ, PYTHONPATH=os.pathsep.join([str(work / "src"), str(work / "tests")])))
    print(f"...  {name}: python -B {' '.join(command)}", flush=True)
    run = [sys.executable, "-B", *command]
    if name in NO_BASELINE:
        script = str(work / command[0])
        run = [sys.executable, "-B", "-c", NO_BASELINE_RUNNER.format(
            baseline=NO_BASELINE[name], argv=[script, *command[1:]], script=script)]
    if quiet:
        LOGS.mkdir(parents=True, exist_ok=True)
        result = subprocess.run(run, cwd=work, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        text = result.stdout.decode("utf8", "replace")
        (LOGS / (name + ".log")).write_text(text, encoding="utf8")
    else:
        result = subprocess.run(run, cwd=work, env=env)
    if name == "gestation_flow_comparison.js":
        target = work / "data" / "derived" / name
    if result.returncode != 0 or not target.is_file():
        where = f"its messages are in data/logs/{name}.log" if quiet else "see its messages above"
        print(f"FAILED {name}: the script stopped (exit code {result.returncode}); {where}")
        if quiet:
            print("\n".join(summary(text, work)))
        return False
    return install(name, target.read_bytes(), history)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="report each file's state; build nothing")
    ap.add_argument("--list", action="store_true", help="show the plan")
    ap.add_argument("--only", nargs="+", metavar="FILE", help="build only these files")
    ap.add_argument("--keep", action="store_true", help="keep the scratch copy under data/ (for debugging)")
    ap.add_argument("--quiet", action="store_true",
                    help="write each script's messages to data/logs/NAME.log; print only a summary of a failure "
                         "(file, line and kind of error, nothing the script computed)")
    ap.add_argument("--compare-history", metavar="REVISION",
                    help="when a file differs from its pin, compare it with the copy bundled in src/ at this git "
                         "revision (used only if that copy matches the pin): print both lengths and the offset "
                         "of the first differing byte, nothing of their content")
    ap.add_argument("--no-atlas", action="store_true",
                    help="build nothing that reads the de Bakker atlas files, and refuse any connection to the "
                         "atlas site (the same as SIM_NO_ATLAS=1, which GitHub Actions sets)")
    args = ap.parse_args(argv)
    if args.no_atlas:
        os.environ["SIM_NO_ATLAS"] = "1"
    registry = local_data.derived_registry()
    names = [p[0] for p in PLAN]
    assert sorted(names) == sorted(registry), "PLAN and src/derived_registry.js disagree"
    if args.only:
        unknown = [n for n in args.only if n not in registry]
        if unknown:
            ap.error("not a derived file: " + ", ".join(unknown))
    plan = [p for p in PLAN if not args.only or p[0] in args.only]
    if args.list or args.check:
        counts = {}
        for name, kind, group, how in plan:
            state = status(name)
            counts[state] = counts.get(state, 0) + 1
            line = f"{state.upper():9} {name:30} {kind:10} {group:7}"
            if args.list:
                line += "  " + (("python -B " + " ".join(how)) if isinstance(how, list) else how)
            print(line)
        print(", ".join(f"{n} {s}" for s, n in sorted(counts.items())))
        return 1 if args.check and counts.get("different") else 0
    work, failed, off = None, [], []
    try:
        for name, kind, group, how in plan:
            if status(name) == "ok":
                print(f"OK   data/derived/{name} (already built)")
                continue
            if kept_off(name):
                print(f"KEPT OFF {name}: reads the de Bakker atlas, which is not downloaded on this machine "
                      "(SIM_NO_ATLAS=1)")
                off.append(name)
                continue
            typed = TRANSCRIBED / name.replace(".js", ".json")
            if kind != "transcribe" and typed.is_file():
                # A value typed from the user's own copy of the source stands in for a download.
                if not install(name, transcribed_bytes(name, typed), args.compare_history):
                    failed.append(name)
                continue
            if kind == "transcribe":
                source = TRANSCRIBED / name.replace(".js", ".json")
                if not source.is_file():
                    print(f"TODO {name}: type {how} into data/transcribed/{source.name}, then run this again")
                    failed.append(name)
                elif not install(name, transcribed_bytes(name, source), args.compare_history):
                    failed.append(name)
                continue
            if kind == "manual":
                print(f"TODO {name}: {how}")
                failed.append(name)
                continue
            lacking = [m for m in NEEDS[group] if importlib.util.find_spec(m) is None]
            if lacking:
                print(f"SKIP {name}: install the Python packages {', '.join(lacking)} first")
                failed.append(name)
                continue
            work = work or scratch()
            host = "pure.uva.nl" if group == "thesis" and no_atlas() else HOSTS[group]
            print(f"     (downloads from {host})")
            if not generate(name, how, work, args.quiet, args.compare_history):
                failed.append(name)
    finally:
        if work and not args.keep:
            shutil.rmtree(work, ignore_errors=True)
    if off:
        print(f"{len(off)} kept off because they read the de Bakker atlas (SIM_NO_ATLAS=1); "
              "build them on your own computer without it.")
    if failed:
        print(f"{len(failed)} not built: {', '.join(failed)}. The pages show a notice where these are needed.")
        return 1
    print(("Everything else is built." if off else "All values built.") + " Open the pages again (reload) to use them.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
