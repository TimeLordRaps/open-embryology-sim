"""Capture and check the tutorial screenshots in docs/tutorial/img.

Every picture in TUTORIAL.md is taken automatically, in a real browser, from the
offline teaching pack (offline/), opened from disk exactly as the start files
open it. docs/tutorial/shots.json lists the pictures and records, for each:

  - the SHA-256 of the pack files it shows (so a changed page makes it stale),
  - the SHA-256 of the PNG,
  - the text visible in it (whitespace tidied, timings in ms replaced by "N ms"),
  - for the reference page's result, the answer behind it: the reference values
    for the length typed, computed again here with Node from src/ (numbers
    rounded to 1e-9), so a change in the science is caught without a browser.

  python -B tools/tutorial_shots.py capture            # needs Playwright and Chrome or Chromium
  python -B tools/tutorial_shots.py capture --verify   # re-take in a browser, compare, write nothing
  python -B tools/tutorial_shots.py check              # standard library (+ Node), no browser

Until the pictures have been taken, `check` reports each one as MISSING and
fails; the `tutorial` CI job takes them on tutorial/** branches and commits them
(see .github/workflows/tutorial.yml), and `check` passes from then on until a
page changes.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "tutorial"
IMG = OUT / "img"
MANIFEST = OUT / "shots.json"
SCHEMA = "open-embryology-sim.tutorial-shots.v1"
VIEWPORT = {"width": 1100, "height": 860}
EXAMPLE_CRL = "30"

# name, pack file, caption, what to do before the picture, what to photograph.
# "region": a CSS selector (the whole element is photographed) or "viewport".
PLAN = [
    {"name": "01-pack-index", "file": "offline/index.html", "region": "body",
     "caption": "The offline teaching pack's start page, which the start file opens in your browser."},
    {"name": "02-reference-form", "file": "offline/reference-offline.html", "region": "viewport",
     "caption": "The reference values page before a length is entered."},
    {"name": "03-reference-result", "file": "offline/reference-offline.html", "region": "#reference-out",
     "steps": [["fill", "#crl", EXAMPLE_CRL], ["click", "#show"], ["wait", "#reference-out h2"]],
     "caption": f"Reference values for a crown-rump length of {EXAMPLE_CRL} mm."},
    {"name": "04-pregnancy-timeline", "file": "offline/pregnancy-offline.html", "region": "viewport",
     "caption": "The pregnancy timeline exercise (fictional cases)."},
    {"name": "05-serial-growth", "file": "offline/serial_growth-offline.html", "region": "viewport",
     "caption": "The serial growth laboratory (fictional cases)."},
    {"name": "06-term-oxygen", "file": "offline/term_oxygen-offline.html", "region": "viewport",
     "caption": "Oxygen uptake at term (synthetic rates)."},
    {"name": "07-atlas-viewer", "file": "offline/stage_view-offline.html", "region": "viewport",
     "caption": "The atlas viewer with no atlas file loaded (none is included)."},
    {"name": "08-anatomy-synthetic-replay", "file": "offline/anatomy-offline.html", "region": "#gapDemo",
     "caption": "The anatomy studio's synthetic section replay (invented shapes)."},
]


def sha256(data: bytes | str) -> str:
    return hashlib.sha256(data.encode("utf-8") if isinstance(data, str) else data).hexdigest()


def tidy(text: str) -> str:
    lines = (" ".join(line.split()) for line in text.splitlines())
    return "\n".join(re.sub(r"\b\d+(?:\.\d+)? ms\b", "N ms", line) for line in lines if line)


def rounded(value):
    if isinstance(value, float):
        return round(value, 9) + 0.0
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    if isinstance(value, list):
        return [rounded(v) for v in value]
    return value


def reference_answer(typed: str) -> dict:
    """The reference page's answer for a typed length, computed with Node from src/."""
    node = shutil.which("node")
    if not node:
        raise FileNotFoundError("node")
    script = ("const d=require(process.argv[1]),v=require(process.argv[2]),b=require(process.argv[3]).earlyCrlBands;"
              "console.log(JSON.stringify(v.computeReference(process.argv[4],d,b)))")
    out = subprocess.run([node, "-e", script, str(ROOT / "src" / "crl_dating.js"),
                          str(ROOT / "src" / "reference_view.js"), str(ROOT / "src" / "early_crl_bands.js"), typed],
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def answer_digest(answer: dict) -> str:
    return sha256(json.dumps(rounded(answer), sort_keys=True, separators=(",", ":"), ensure_ascii=False))


def file_digest(rel: str) -> str:
    return sha256((ROOT / rel).read_bytes())


def planned_manifest() -> dict:
    """shots.json before any picture is taken: the plan, with nothing recorded."""
    return {"schema": SCHEMA, "taken": False, "shots": [
        {"name": s["name"], "file": f"img/{s['name']}.png", "caption": s["caption"], "page": s["file"],
         "page_sha256": None, "png_sha256": None, "visible_text": None, "answers": []} for s in PLAN]}


# ---------------------------------------------------------------- capture

def _settle(page, selector: str, timeout: float = 30.0) -> str:
    """Wait until the region's text stops changing (pages that simulate run for a moment)."""
    last, since, deadline = None, time.time(), time.time() + timeout
    while time.time() < deadline:
        text = tidy(page.inner_text(selector))
        if text != last:
            last, since = text, time.time()
        elif time.time() - since > 1.5:
            break
        page.wait_for_timeout(250)
    return last or ""


def capture(verify: bool) -> int:
    from playwright.sync_api import sync_playwright

    shots = []
    errors: list[str] = []
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel="chrome")
        except Exception:  # noqa: BLE001 - fall back to Playwright's own Chromium
            browser = pw.chromium.launch()
        ctx = browser.new_context(viewport=VIEWPORT, device_scale_factor=1, color_scheme="light",
                                  locale="en-US", timezone_id="UTC", reduced_motion="reduce")
        for plan in PLAN:
            page = ctx.new_page()
            page.on("pageerror", lambda e, n=plan["name"]: errors.append(f"{n}: {e}"))
            page.goto((ROOT / plan["file"]).as_uri())
            page.wait_for_load_state("load")
            answers = []
            for step in plan.get("steps", []):
                if step[0] == "fill":
                    page.fill(step[1], step[2])
                    answers.append({"typed": step[2], "answer_sha256": answer_digest(reference_answer(step[2]))})
                elif step[0] == "click":
                    page.click(step[1])
                elif step[0] == "wait":
                    page.wait_for_selector(step[1])
            region = "body" if plan["region"] == "viewport" else plan["region"]
            if plan["region"] != "viewport":
                page.locator(region).scroll_into_view_if_needed()
            text = _settle(page, region)
            png = (page.screenshot(full_page=False) if plan["region"] == "viewport"
                   else page.locator(region).screenshot())
            if not verify:
                IMG.mkdir(parents=True, exist_ok=True)
                (IMG / f"{plan['name']}.png").write_bytes(png)
            shots.append({"name": plan["name"], "file": f"img/{plan['name']}.png", "caption": plan["caption"],
                          "page": plan["file"], "page_sha256": file_digest(plan["file"]), "png_sha256": sha256(png),
                          "visible_text": text, "answers": answers})
            page.close()
        browser.close()
    for e in errors:
        print("PAGE ERROR", e)
    manifest = {"schema": SCHEMA, "taken": True, "shots": shots}
    if verify:
        recorded = json.loads(MANIFEST.read_text(encoding="utf-8"))
        problems = [] if recorded.get("taken") else ["the pictures have not been taken yet (shots.json holds the plan only)"]
        if [s["name"] for s in recorded["shots"]] != [s["name"] for s in shots]:
            problems.append("the list of screenshots changed")
        for old, new in zip(recorded["shots"], shots):
            if old["visible_text"] != new["visible_text"]:
                problems.append(f"{old['name']}: visible text differs from shots.json")
            if [a["answer_sha256"] for a in old["answers"]] != [a["answer_sha256"] for a in new["answers"]]:
                problems.append(f"{old['name']}: an answer behind the picture changed")
        problems += [f"page error: {e}" for e in errors]
        for p in problems:
            print("STALE", p)
        print("screenshots current" if not problems else "run: python -B tools/tutorial_shots.py capture")
        return 1 if problems else 0
    # Page errors are printed above, not hidden; tests/offline_bundle_test.py fails on them.
    MANIFEST.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {len(shots)} screenshots and {MANIFEST.relative_to(ROOT).as_posix()}")
    return 0


# ---------------------------------------------------------------- offline check

def stale_problems() -> tuple[list[str], list[str]]:
    """(problems, skipped) for the recorded screenshots, without a browser."""
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    problems, skipped = [], []
    if manifest.get("schema") != SCHEMA:
        problems.append("docs/tutorial/shots.json has another schema")
    if [s["name"] for s in manifest["shots"]] != [p["name"] for p in PLAN]:
        problems.append("docs/tutorial/shots.json lists other pictures than tools/tutorial_shots.py plans")
    if not manifest.get("taken"):
        for shot in manifest["shots"]:
            problems.append(f"MISSING docs/tutorial/{shot['file']}: not taken yet (CI's tutorial job takes the "
                            "pictures on tutorial/** branches: python -B tools/tutorial_shots.py capture)")
        return problems, skipped
    for shot in manifest["shots"]:
        png = OUT / shot["file"]
        if not png.is_file():
            problems.append(f"MISSING docs/tutorial/{shot['file']}")
        elif sha256(png.read_bytes()) != shot["png_sha256"]:
            problems.append(f"docs/tutorial/{shot['file']} is not the picture shots.json records")
        if not (ROOT / shot["page"]).is_file() or file_digest(shot["page"]) != shot["page_sha256"]:
            problems.append(f"{shot['name']}: {shot['page']} changed since the picture was taken")
        for answer in shot["answers"]:
            try:
                fresh = answer_digest(reference_answer(answer["typed"]))
            except FileNotFoundError:
                skipped.append(f"{shot['name']}: recomputing the answer needs Node")
                continue
            if fresh != answer["answer_sha256"]:
                problems.append(f"{shot['name']}: the reference values for {answer['typed']} mm changed")
    return problems, skipped


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("capture")
    c.add_argument("--verify", action="store_true", help="re-take in a browser and compare; write nothing")
    sub.add_parser("check")
    sub.add_parser("plan", help="write shots.json with the planned pictures and nothing recorded")
    a = ap.parse_args(argv)
    if a.cmd == "capture":
        return capture(a.verify)
    if a.cmd == "plan":
        MANIFEST.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST.write_text(json.dumps(planned_manifest(), indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {MANIFEST.relative_to(ROOT).as_posix()} with {len(PLAN)} planned pictures")
        return 0
    problems, skipped = stale_problems()
    for s in skipped:
        print("SKIP", s)
    for p in problems:
        print(p if p.startswith("MISSING") else "STALE " + p)
    print("screenshots current" if not problems else "run: python -B tools/tutorial_shots.py capture")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
