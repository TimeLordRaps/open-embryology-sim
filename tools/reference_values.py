"""Precompute the Carnegie stage 13-18 crown-rump length bands for the reference page.

The reference page (pages/reference.html) runs in a browser with no Python, but
the small-sample intervals in src/early_crl_bounds.py need scipy (t and
chi-square quantiles). This tool runs that Python once and writes its output,
as canonical JSON, into src/early_crl_bands.js, with the JSON's SHA-256.

  python -B tools/reference_values.py write     # needs scipy, python-docx and the network
  python -B tools/reference_values.py check     # standard library; scipy and the network if present
  python -B tools/reference_values.py placeholder   # writes null (table not generated)

The per-embryo lengths come from the pinned Santos et al. supplement (eLife
88584, supplementary file 2, version 1; CC BY 4.0), which src/stage_replicates.py
downloads and checks by SHA-256. Only the per-stage summaries are written, not
the lengths. The CI job `tutorial` runs `write` on tutorial/** branches.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

DATA_FILE = ROOT / "src" / "early_crl_bands.js"
SCHEMA = "open-embryology-sim.early-crl-bands.v1"
SOURCE = "Santos et al., eLife 88584, supplementary file 2, version 1 (CC BY 4.0)"
# Santos et al. Table 2: crown-rump length mean and SD in mm, rounded to 0.1 mm.
PUBLISHED_TABLE2 = {13: (6.4, 1.3), 14: (8.4, 2.2), 15: (8.9, 0.8), 16: (11.7, 1.2), 17: (12.2, 1.2), 18: (15.4, 2.2)}
EMBRYOS = {13: 7, 14: 5, 15: 7, 16: 8, 17: 4, 18: 6}  # embryos per stage in the supplement
PATTERN = re.compile(r"// sha256 of the JSON between the markers: ([0-9a-f]{64})\n"
                     r"const earlyCrlBands=/\*json-start\*/(.*?)/\*json-end\*/;", re.S)

HEADER = '''"use strict";
// Crown-rump length bands for Carnegie stages 13 to 18, precomputed by
// tools/reference_values.py from src/early_crl_bounds.py (which needs scipy) and
// the pinned Santos et al. supplement (eLife 88584, supplementary file 2, v1).
// Generated file: do not edit by hand. tests/reference_values_test.py checks the
// digest below and, where scipy and the supplement can be reached, recomputes
// every number. null means the table has not been generated in this copy yet:
//   python -B tools/reference_values.py write
'''


def canonical(value) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def render(value) -> str:
    text = canonical(value)
    return (HEADER + f"// sha256 of the JSON between the markers: {sha256(text)}\n"
            f"const earlyCrlBands=/*json-start*/{text}/*json-end*/;\n"
            'if(typeof module!=="undefined")module.exports={earlyCrlBands};\n')


def read() -> tuple[str, str, object]:
    """(recorded digest, JSON text, parsed value) from src/early_crl_bands.js."""
    match = PATTERN.search(DATA_FILE.read_text(encoding="utf-8"))
    if not match:
        raise ValueError("src/early_crl_bands.js is not in the generated layout")
    return match.group(1), match.group(2), json.loads(match.group(2))


def from_bounds(bounds: dict, level: float = 0.95) -> dict:
    """The page's JSON from early_crl_bounds.table() output."""
    from early_crl_bounds import EPISTEMIC_CLASS, UNCOVERED_STAGES, UNITS
    from stage_replicates import PIN

    stages = []
    for stage, b in sorted(bounds.items()):
        stages.append({"stage": stage, "embryos": EMBRYOS[stage], "n": b["n"], "mean": b["mean"], "sd": b["sd"],
                       "mean_ci": list(b["mean_ci"]), "sd_ci": list(b["sd_ci"]),
                       "prediction": list(b["prediction"]), "widening": b["widening"]})
    return {"schema": SCHEMA, "source": SOURCE, "supplement_sha256": PIN, "level": level, "units": UNITS,
            "epistemic_class": EPISTEMIC_CLASS, "uncovered_stages": list(UNCOVERED_STAGES),
            "generator": "tools/reference_values.py from src/early_crl_bounds.py", "stages": stages}


def compute() -> dict:
    """Needs scipy, python-docx and the network (the pinned supplement)."""
    from early_crl_bounds import load_table

    return from_bounds(load_table())


def synthetic_sample(n: int, mean: float, sd: float) -> list[float]:
    """n values whose sample mean and SD (ddof=1) are exactly mean and sd, up to rounding."""
    base = [i - (n - 1) / 2 for i in range(n)]
    scale = math.sqrt(sum(b * b for b in base) / (n - 1))
    return [mean + sd * b / scale for b in base]


def structural_problems(value) -> list[str]:
    """Checks that need neither scipy nor the supplement."""
    if value is None:
        return ["the stage 13-18 table has not been generated (src/early_crl_bands.js holds null); "
                "run: python -B tools/reference_values.py write (CI's tutorial job does this on tutorial/** branches)"]
    problems = []
    if value.get("schema") != SCHEMA:
        problems.append("schema differs")
    stages = value.get("stages", [])
    if [s["stage"] for s in stages] != list(PUBLISHED_TABLE2):
        problems.append("stages are not 13 to 18")
    if sum(s["n"] for s in stages) != 26:
        problems.append("the stages do not add up to the 26 embryos with a length")
    for s in stages:
        n, m, sd = s["n"], s["mean"], s["sd"]
        pub_m, pub_sd = PUBLISHED_TABLE2[s["stage"]]
        if not (2 <= n <= s["embryos"] == EMBRYOS[s["stage"]]):
            problems.append(f"CS{s['stage']}: n {n} is not between 2 and the stage's embryos")
        if abs(m - pub_m) > 0.050001 or abs(sd - pub_sd) > 0.050001:
            problems.append(f"CS{s['stage']}: mean or SD not within rounding of Santos Table 2")
        mean_half = (s["mean_ci"][1] - s["mean_ci"][0]) / 2
        pred_half = (s["prediction"][1] - s["prediction"][0]) / 2
        # prediction half / mean half = sqrt(1 + 1/n) * sqrt(n) = sqrt(n + 1): same t quantile.
        if abs(pred_half / mean_half - math.sqrt(n + 1)) > 1e-9:
            problems.append(f"CS{s['stage']}: one-embryo band and mean interval use different quantiles")
        if not (s["prediction"][0] < s["mean_ci"][0] < m < s["mean_ci"][1] < s["prediction"][1]):
            problems.append(f"CS{s['stage']}: intervals are not nested around the mean")
        if not (s["sd_ci"][0] < sd < s["sd_ci"][1]):
            problems.append(f"CS{s['stage']}: SD interval does not hold the SD")
        if abs((s["mean_ci"][0] + s["mean_ci"][1]) / 2 - m) > 1e-9 or s["widening"] <= 1:
            problems.append(f"CS{s['stage']}: mean interval not centred, or no widening for small n")
    return problems


def close(a, b, rtol=1e-9) -> bool:
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(close(x, y, rtol) for x, y in zip(a, b))
    if isinstance(a, float) or isinstance(b, float):
        return math.isclose(a, b, rel_tol=rtol, abs_tol=1e-12)
    return a == b


def check(report=print) -> int:
    """0 when the committed table is intact and, where checkable, equals the Python output."""
    failures = 0
    recorded, text, value = read()
    if sha256(text) != recorded:
        report("FAIL the JSON in src/early_crl_bands.js does not match its recorded SHA-256 (edited by hand?)")
        failures += 1
    else:
        report("PASS the JSON in src/early_crl_bands.js matches its recorded SHA-256")
    problems = structural_problems(value)
    for p in problems:
        report("FAIL " + p)
    failures += len(problems)
    if value is None:
        return failures
    try:
        import scipy  # noqa: F401
    except ImportError:
        report("SKIP recomputing the intervals: scipy is not installed (pip install scipy)")
        return failures
    from early_crl_bounds import stage_bounds

    keys = ("n", "mean", "sd", "mean_ci", "sd_ci", "prediction", "widening")
    for s in value["stages"]:
        b = stage_bounds(synthetic_sample(s["n"], s["mean"], s["sd"]), value["level"])
        if not all(close(s[k], b[k]) for k in keys):
            report(f"FAIL CS{s['stage']}: intervals differ from src/early_crl_bounds.py for the same n, mean and SD")
            failures += 1
    report("PASS every interval equals src/early_crl_bounds.py for the recorded n, mean and SD"
           if not failures else "FAIL see above")
    try:
        fresh = compute()
    except Exception as exc:  # noqa: BLE001 - no network, no python-docx, or the host refused
        report(f"SKIP recomputing from the Santos supplement: {type(exc).__name__}: {exc}"[:300])
        return failures
    if [s["stage"] for s in fresh["stages"]] != [s["stage"] for s in value["stages"]] or not all(
            close(a[k], b[k], 1e-12) for a, b in zip(fresh["stages"], value["stages"]) for k in keys):
        report("FAIL the table differs from src/early_crl_bounds.py run on the pinned supplement")
        failures += 1
    else:
        report("PASS the table equals src/early_crl_bounds.py run on the pinned supplement")
    return failures


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["write", "check", "placeholder"])
    a = ap.parse_args(argv)
    if a.command == "check":
        return 1 if check() else 0
    value = None if a.command == "placeholder" else compute()
    if value is not None:
        problems = structural_problems(value)
        if problems:
            raise SystemExit("refusing to write: " + "; ".join(problems))
    DATA_FILE.write_bytes(render(value).encode("utf-8"))
    print(f"wrote {DATA_FILE.relative_to(ROOT).as_posix()}"
          + ("" if value is None else f" ({sum(s['n'] for s in value['stages'])} embryos, stages 13 to 18)"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
