"""Federated aggregate calculator for regional screening summaries.

Run this LOCALLY on records that never leave your custody. It emits only
aggregate cells (region x age band: count, mean velocity, mean size) in the
exact format consumed by src/regional_calibration.py, plus a manifest
recording the code digest, suppression count, and privacy settings.

Privacy properties:
- Record-level values are never written to output.
- Cells with n < MIN_COUNT (20) are suppressed entirely (counted, not shown).
- Optional Laplace noise (epsilon) can be added to means; the epsilon and
  value bounds used are recorded in the manifest. This is NOT a
  differential-privacy guarantee: inputs are not clamped to the bounds, the
  seed is recorded, counts are exact, and velocity and size are each noised
  at the full epsilon.
- Stdlib only; deterministic given --seed when noise is enabled.

Input CSV columns: region, age_band, velocity, size
Usage:
  python federated_aggregate_calculator.py records.csv --out aggregates.json
  python federated_aggregate_calculator.py records.csv --out aggregates.json --epsilon 1.0 --seed 42
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

MIN_COUNT = 20


def canonical(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def sha256(data: bytes | str) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


def aggregate(rows: list[dict], epsilon: float | None, seed: int,
              velocity_bounds: tuple[float, float], size_bounds: tuple[float, float]) -> dict:
    groups: dict[tuple[str, str], list[tuple[float, float]]] = defaultdict(list)
    for row in rows:
        groups[(row["region"], row["age_band"])].append((float(row["velocity"]), float(row["size"])))

    rng = random.Random(seed)
    cells = []
    suppressed = 0
    for (region, band), values in sorted(groups.items()):
        n = len(values)
        if n < MIN_COUNT:
            suppressed += 1
            continue
        mean_v = sum(v for v, _ in values) / n
        mean_s = sum(s for _, s in values) / n
        if epsilon is not None:
            # Laplace noise calibrated to the mean's sensitivity over the declared bounds.
            scale_v = (velocity_bounds[1] - velocity_bounds[0]) / (n * epsilon)
            scale_s = (size_bounds[1] - size_bounds[0]) / (n * epsilon)
            mean_v += _laplace(rng, scale_v)
            mean_s += _laplace(rng, scale_s)
        cells.append({
            "region": region, "age_band": band, "n": n,
            "mean_velocity": mean_v, "mean_size": mean_s,
        })

    manifest = {
        "tool": "open-embryology-sim federated aggregate calculator",
        "tool_sha256": sha256(Path(__file__).read_bytes()),
        "input_rows": len(rows),
        "cells_emitted": len(cells),
        "cells_suppressed_below_min_count": suppressed,
        "min_count": MIN_COUNT,
        "epsilon": epsilon,
        "seed": seed if epsilon is not None else None,
        "velocity_bounds": list(velocity_bounds),
        "size_bounds": list(size_bounds),
        "record_level_data_emitted": False,
    }
    manifest["manifest_sha256"] = sha256(canonical(manifest))
    return {"cells": cells, "manifest": manifest}


def _laplace(rng: random.Random, scale: float) -> float:
    u = rng.random() - 0.5
    if u >= 0:
        return -scale * math_log(1 - 2 * u)
    return scale * math_log(1 + 2 * u)


def math_log(x: float) -> float:
    import math
    return math.log(x)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Federated aggregate calculator (records stay local).")
    parser.add_argument("input_csv")
    parser.add_argument("--out", required=True)
    parser.add_argument("--epsilon", type=float, default=None,
                        help="Differential-privacy epsilon for Laplace noise on means (omit for exact aggregates).")
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--velocity-bounds", type=float, nargs=2, default=[0.0, 5.0])
    parser.add_argument("--size-bounds", type=float, nargs=2, default=[0.0, 5000.0])
    args = parser.parse_args(argv)

    with open(args.input_csv, newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    required = {"region", "age_band", "velocity", "size"}
    if rows and not required.issubset(rows[0].keys()):
        print(f"error: input must have columns {sorted(required)}", file=sys.stderr)
        return 2

    result = aggregate(rows, args.epsilon, args.seed,
                       tuple(args.velocity_bounds), tuple(args.size_bounds))
    Path(args.out).write_bytes((json.dumps(result, indent=2, sort_keys=True) + "\n").encode("utf-8"))
    m = result["manifest"]
    print(f"cells emitted: {m['cells_emitted']}, suppressed: {m['cells_suppressed_below_min_count']}, "
          f"input rows: {m['input_rows']}, manifest: {m['manifest_sha256'][:16]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
