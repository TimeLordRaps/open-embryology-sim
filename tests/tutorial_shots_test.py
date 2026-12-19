"""The tutorial's screenshots show what the current pages show, and the start files work.

Standard library (and Node, for the reference page's answer): runs
tools/tutorial_shots.py check, which compares each picture's page file digest
and recomputes the answer behind the reference-result picture. Until the
pictures are taken (by the `tutorial` CI job on tutorial/** branches) each is
reported MISSING and this test fails, as a picture that does not match its page
would.

Also checks the double-click start files: each opens offline/index.html, needs
no Python, says to Extract All when run from inside the ZIP (Windows), the
Windows file is checked out with Windows line endings, the Mac and Linux files
are executable in git, and TUTORIAL.md shows every picture shots.json lists.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import tutorial_shots  # noqa: E402

failures = 0


def check(ok: bool, label: str) -> None:
    global failures
    print(("PASS " if ok else "FAIL ") + label)
    failures += 0 if ok else 1


problems, skipped = tutorial_shots.stale_problems()
for p in problems:
    print("  " + (p if p.startswith("MISSING") else "STALE " + p))
for s in skipped:
    print("  SKIP", s)
check(not problems, "every screenshot is taken and matches the current pages (tools/tutorial_shots.py check)")

manifest = json.loads(tutorial_shots.MANIFEST.read_text(encoding="utf-8"))
tutorial = (ROOT / "TUTORIAL.md").read_text(encoding="utf-8")
for shot in manifest["shots"]:
    check(f"](docs/tutorial/{shot['file']})" in tutorial and f"![{shot['caption']}]" in tutorial,
          f"TUTORIAL.md shows {shot['file']} with its caption")
    check((ROOT / shot["page"]).is_file(), f"{shot['page']} exists")

starts = {"Start (Windows).bat": "offline\\index.html", "Start (Mac).command": "offline/index.html",
          "start-linux.sh": "offline/index.html"}
for name, target in starts.items():
    text = (ROOT / name).read_bytes().decode("ascii")
    check(target in text, f"{name} opens the offline teaching pack")
    check("python" not in text.lower().replace("python is not needed", ""), f"{name} needs no Python")
bat = (ROOT / "Start (Windows).bat").read_bytes().decode("ascii")
check("This file is still inside the ZIP" in bat and "Extract All" in bat,
      "the Windows start file says to Extract All when run from inside the ZIP")
attrs = subprocess.run(["git", "check-attr", "eol", "--", "Start (Windows).bat"], cwd=ROOT, capture_output=True, text=True)
check(attrs.returncode != 0 or "crlf" in attrs.stdout, "the Windows start file is checked out with CRLF line endings")
modes = subprocess.run(["git", "ls-files", "-s", "--", "Start (Mac).command", "start-linux.sh"], cwd=ROOT,
                       capture_output=True, text=True)
if modes.returncode == 0 and modes.stdout.strip():
    check(all(line.startswith("100755") for line in modes.stdout.splitlines()),
          "the Mac and Linux start files are executable in git")
else:
    print("SKIP start file modes: not a git checkout")

print(f"{failures} failure(s)")
sys.exit(1 if failures else 0)
