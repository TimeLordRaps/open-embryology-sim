"""Disclose and check the pinned Verifier issuer environment before the receipt gate.

The receipt in verification-receipt.json was issued with the verifier-standard
commit pinned in requirements-evidence.txt, on CPython 3.12, with `cryptography`
absent. This script prints exactly what is installed, writes it to the job
summary, and fails if the pin is not an immutable 40-character commit, if a
different commit is installed, or if the interpreter or `cryptography` differ.
It never edits the pin or the receipt.
"""
import argparse
import importlib.metadata as md
import json
import os
import re
import sys
from pathlib import Path

PIN = re.compile(r"^\s*verifier-standard\s*@\s*git\+(?P<url>https://\S+?)@(?P<ref>\S+)\s*$")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    args = ap.parse_args()
    req = Path(args.root) / "requirements-evidence.txt"
    problems, lines = [], []
    pins = [m for m in (PIN.match(l) for l in req.read_text().splitlines()) if m]
    if len(pins) != 1:
        problems.append(f"expected one verifier-standard pin in {req.name}, found {len(pins)}")
        url = ref = None
    else:
        url, ref = pins[0]["url"], pins[0]["ref"]
        lines.append(f"- Pin: `{url}@{ref}`")
        if not re.fullmatch(r"[0-9a-f]{40}", ref):
            problems.append(f"verifier pin `{ref}` is not a full commit id (a branch or tag can move)")
    try:
        dist = md.distribution("verifier-standard")
        lines.append(f"- Installed: verifier-standard {dist.version}")
        direct = dist.read_text("direct_url.json")
        info = json.loads(direct) if direct else {}
        commit = info.get("vcs_info", {}).get("commit_id")
        lines.append(f"- Installed from: `{info.get('url')}` at `{commit}`")
        if ref and commit != ref:
            problems.append(f"installed verifier commit {commit} is not the pinned {ref}")
    except md.PackageNotFoundError:
        problems.append("verifier-standard is not installed")
    py = f"{sys.version_info.major}.{sys.version_info.minor}"
    lines.append(f"- Python: {sys.version.split()[0]} ({sys.implementation.name})")
    if sys.implementation.name != "cpython" or py != "3.12":
        problems.append(f"the receipt is issued on CPython 3.12, this is {sys.implementation.name} {py}")
    try:
        md.distribution("cryptography")
        problems.append("`cryptography` is installed; the pinned issuer environment requires it absent")
        lines.append("- cryptography: installed")
    except md.PackageNotFoundError:
        lines.append("- cryptography: absent (as required)")
    text = "### Verifier issuer\n" + "\n".join(lines) + "\n"
    if problems:
        text += "\n**Problems:**\n" + "".join(f"- {p}\n" for p in problems)
    print(text)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a") as f:
            f.write(text + "\n")
    for p in problems:
        print(f"::error::{p}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
