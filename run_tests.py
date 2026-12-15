"""Tiered test runner for Open Embryology Sim.

Tiers:
  fast    — Node unit tests + Python tests without Playwright (CI gate)
  browser — Python tests that drive a real browser via Playwright
  all     — fast + browser

Usage:
  python -B run_tests.py --tier fast
  python -B run_tests.py --tier browser --timeout 600
  python -B run_tests.py --tier all --pattern stage_pool

Exit code is nonzero if any selected test fails or times out.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).parent
TESTS = ROOT / "tests"


def classify(path: Path) -> str:
    if path.suffix == ".py":
        text = path.read_text(encoding="utf-8", errors="ignore")
        if "playwright" in text:
            return "browser"
    return "fast"


def discover(pattern: str | None) -> list[tuple[str, Path]]:
    found = []
    for path in sorted(TESTS.glob("*_test.*")):
        if path.suffix not in (".py", ".js"):
            continue
        if pattern and pattern not in path.name:
            continue
        found.append((classify(path), path))
    return found


def run_one(path: Path, timeout: int) -> tuple[bool, float, str]:
    command = [sys.executable, "-B", str(path)] if path.suffix == ".py" else ["node", str(path)]
    env = dict(__import__("os").environ)
    env["PYTHONPATH"] = str(ROOT / "src") + ";" + str(ROOT) if sys.platform == "win32" else str(ROOT / "src") + ":" + str(ROOT)
    start = time.time()
    try:
        proc = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=timeout, env=env)
        elapsed = time.time() - start
        tail = (proc.stdout + proc.stderr).strip().splitlines()
        return proc.returncode == 0, elapsed, tail[-1] if tail else ""
    except subprocess.TimeoutExpired:
        return False, time.time() - start, f"TIMEOUT after {timeout}s"


def main() -> int:
    parser = argparse.ArgumentParser(description="Tiered test runner.")
    parser.add_argument("--tier", choices=["fast", "browser", "all"], default="fast")
    parser.add_argument("--timeout", type=int, default=300, help="per-test timeout seconds")
    parser.add_argument("--pattern", default=None, help="only run tests whose filename contains this")
    args = parser.parse_args()

    selected = [(t, p) for t, p in discover(args.pattern) if args.tier == "all" or t == args.tier]
    print(f"tier={args.tier} tests={len(selected)} timeout={args.timeout}s")
    failures = []
    started = time.time()
    for tier, path in selected:
        ok, elapsed, last = run_one(path, args.timeout)
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {tier:7} {path.name} ({elapsed:.1f}s) {last[:100]}", flush=True)
        if not ok:
            failures.append(path.name)
    print(f"done in {time.time() - started:.0f}s: {len(selected) - len(failures)}/{len(selected)} passed")
    if failures:
        print("failures:", ", ".join(failures))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
