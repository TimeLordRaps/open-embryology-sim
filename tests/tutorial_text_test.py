"""TUTORIAL.md says what a first-time user needs, and its numbers are the program's own.

Plain-text checks, standard library and Node: the numbers quoted for the 30 mm
example are recomputed from src/ and must appear as the page prints them; every
message a start file or the reference page can show to a confused user has a
row in the troubleshooting table; the uncertainty section names all six evidence
classes and both validation statuses; and the not-for-clinical-use notice and
the atlas licence are stated.
"""
from __future__ import annotations

import re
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


text = (ROOT / "TUTORIAL.md").read_text(encoding="utf-8")
flat = re.sub(r"\s+", " ", text)
check("not for clinical use" in flat.lower() and "NOT_ESTABLISHED" in flat and "UNKNOWN" in flat,
      "the not-for-clinical-use notice and both validation statuses are stated")
check("**Code** button, then **Download ZIP**" in flat and "**Extract All**" in flat, "getting it without git")
check("Windows protected your PC" in flat and "**More info**, then **Run anyway**" in flat
      and "Open File - Security Warning" in flat and "click **Done**" in flat and "Open Anyway" in flat
      and "sh start-linux.sh" in flat, "security prompts on Windows and Mac, and the Linux command")

r = tutorial_shots.reference_answer(tutorial_shots.EXAMPLE_CRL)["values"]
d = r["dating"]
quoted = [f"{d['weeks']} weeks+days ({d['days']:.2f} days", f"{d['lowWeeks']} to {d['highWeeks']} weeks+days",
          f"({d['low']:.2f} to {d['high']:.2f} days)", f"{r['volumeFromLength']['cm3']:.3g} cm³ from the length",
          f"{r['volumeFromAge']['cm3']:.3g} cm³ from the dated age", f"{d['days']:.2f} days in both"]
for q in quoted:
    check(q in flat, f"the 30 mm example quotes the program's own value: {q}")

for message in ("This file is still inside the ZIP", "offline/index.html was not found next to this file",
                "No browser opener was found", "Use a point for decimals", "No date is given",
                "No volume from length", "No volume from age",
                "The stage 13 to 18 table has not been generated in this copy"):
    rows = [line for line in text.splitlines() if line.startswith("| ") and message in line]
    check(bool(rows), f"troubleshooting has a row for: {message}")
sources = "".join((ROOT / p).read_text(encoding="utf-8") for p in
                  ("Start (Windows).bat", "Start (Mac).command", "start-linux.sh", "src/embryo_reference.js"))
for message in ("This file is still inside the ZIP", "offline/index.html was not found next to this file",
                "No browser opener was found", "Use a point for decimals", "No date is given",
                "No volume from length", "No volume from age", "has not been generated in this copy"):
    check(message in sources, f"the message is the program's own wording: {message}")

for cls in ("B", "T", "F", "S", "I", "N"):
    check(f"| **{cls}** |" in text, f"evidence class {cls} is explained")
check("Centile range" in flat and "Confidence interval" in flat and "Prediction band" in flat and "n = 4" in flat,
      "centile range, confidence interval, prediction band and the small-n caveat are explained")
check("CC BY-NC-ND 4.0" in flat and "no atlas file is included" in flat.lower(), "atlas licence and that no atlas file is included")
check("side by side" in flat and "open-perinatal-sim-main" in flat, "the bridge: folders side by side")
print(f"{failures} failure(s)")
sys.exit(1 if failures else 0)
