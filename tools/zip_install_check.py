"""Follow the tutorial's "Download ZIP" route on this computer and check that it works.

Used by the `zip-install` CI job on Linux, macOS and Windows, with the ZIP that
GitHub serves for a commit. It:

  1. extracts the ZIP with Python's zipfile, keeping the Unix permissions stored
     in it, as the Mac's Archive Utility and Linux's unzip do (Windows has none),
     into a folder named open-embryology-sim-main, as "Download ZIP" names it, or
     the name given with --folder: "open-embryology-sim-main (1)" is what a
     browser makes of a second download, and the brackets must not break the
     start files;
  2. checks this computer's start file is there and right for it: Windows line
     endings for the .bat, permission to run for the Mac and Linux files;
  3. runs it as a double-click would, with the browser replaced by a stand-in
     that records what it was asked to open (BROWSER / a dummy xdg-open or open
     on PATH; SIM_START_DRY_RUN on Windows), and checks that this is the
     extracted offline/index.html;
  4. on Windows, runs the start file alone from another folder, as Explorer
     does from inside a ZIP, and checks it says to Extract All;
  5. runs tests/page_links_exist_test.py and tests/disclaimer_visible_test.py in
     the extracted copy, so every link resolves and every page shows the notice.

  python -B tools/zip_install_check.py PATH_TO.zip WORK_FOLDER [--folder NAME]
"""
from __future__ import annotations

import argparse
import os
import shutil
import stat
import subprocess
import sys
import zipfile
from pathlib import Path

failures = 0


def check(ok: bool, label: str) -> None:
    global failures
    print(("PASS " if ok else "FAIL ") + label, flush=True)
    failures += 0 if ok else 1


def extract(archive: Path, work: Path, folder: str) -> Path:
    with zipfile.ZipFile(archive) as zf:
        tops = {name.split("/", 1)[0] for name in zf.namelist()}
        if len(tops) != 1:
            raise SystemExit(f"expected one top folder in the ZIP, found {sorted(tops)}")
        zf.extractall(work)
        if os.name == "posix":
            for info in zf.infolist():
                mode = (info.external_attr >> 16) & 0o777
                if mode and not info.is_dir():
                    os.chmod(work / info.filename, mode)
    top = work / tops.pop()
    target = work / folder
    if target.exists() and target != top:
        shutil.rmtree(target)
    if target != top:
        top.rename(target)
    return target


def run(cmd, cwd: Path, env=None, shell=False) -> str:
    proc = subprocess.run(cmd, cwd=cwd, env=env, shell=shell, capture_output=True, text=True,
                          stdin=subprocess.DEVNULL, timeout=120)
    out = proc.stdout + proc.stderr
    print(out.rstrip())
    return out


def main(argv) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("archive", type=Path)
    ap.add_argument("work", type=Path)
    ap.add_argument("--folder", default="open-embryology-sim-main",
                    help='name of the unzipped folder (default: open-embryology-sim-main)')
    args = ap.parse_args(argv)
    archive, work = args.archive.resolve(), args.work.resolve()
    work.mkdir(parents=True, exist_ok=True)
    root = extract(archive, work, args.folder)
    print(f"unzipped into {root}", flush=True)
    page = (root / "offline" / "index.html").resolve()
    check(page.is_file(), "offline/index.html is in the download")
    for name in ("Start (Windows).bat", "Start (Mac).command", "start-linux.sh", "TUTORIAL.md"):
        check((root / name).is_file(), f"{name} is in the download")

    if os.name == "nt":
        bat = root / "Start (Windows).bat"
        data = bat.read_bytes()
        check(data.count(b"\r\n") == data.count(b"\n") > 0, "the .bat has Windows line endings")
        # "call" keeps cmd from stripping the quotes around a path with spaces and brackets.
        out = run(["cmd", "/c", "call", str(bat)], root, env=dict(os.environ, SIM_START_DRY_RUN="1"))
        opened = next((line.split("Would open:", 1)[1].strip().strip('"') for line in out.splitlines()
                       if "Would open:" in line), "")
        check(bool(opened) and Path(opened).resolve() == page, f"the .bat opens the extracted offline\\index.html ({opened})")
        alone = work / "only-the-bat"
        alone.mkdir(exist_ok=True)
        shutil.copy2(bat, alone / bat.name)
        out = run(["cmd", "/c", "call", str(alone / bat.name)], alone)
        check("This file is still inside the ZIP" in out and "Extract All" in out,
              "run alone, as from inside the ZIP, the .bat says to Extract All")
    else:
        mac = sys.platform == "darwin"
        start = root / ("Start (Mac).command" if mac else "start-linux.sh")
        check(bool(start.stat().st_mode & stat.S_IXUSR), f"{start.name} may be run (permission kept from the ZIP)")
        stand_in = work / "stand-in"
        stand_in.mkdir(exist_ok=True)
        record = work / "opened.txt"
        for opener in ("open", "xdg-open"):
            path = stand_in / opener
            path.write_text(f'#!/bin/sh\nprintf "%s" "$1" > "{record}"\n', encoding="utf-8")
            path.chmod(0o755)
        env = {k: v for k, v in os.environ.items() if k != "BROWSER"}
        env["PATH"] = f"{stand_in}{os.pathsep}{env.get('PATH', '')}"
        record.unlink(missing_ok=True)
        run([str(start)], root, env=env)
        opened = record.read_text(encoding="utf-8") if record.exists() else ""
        check(bool(opened) and Path(opened).resolve() == page, f"{start.name}, double-clicked, opens offline/index.html ({opened})")
        if not mac:
            record.unlink(missing_ok=True)
            run(["sh", str(start)], root, env=dict(env, BROWSER=str(stand_in / "xdg-open")))
            opened = record.read_text(encoding="utf-8") if record.exists() else ""
            check(Path(opened).resolve() == page if opened else False, "sh start-linux.sh with BROWSER set opens offline/index.html")
            # BROWSER may list several browsers, separated by colons: the first that starts is used.
            record.unlink(missing_ok=True)
            listed = f"no-such-browser-here:{stand_in / 'xdg-open'}"
            run(["sh", str(start)], root, env=dict(env, BROWSER=listed))
            opened = record.read_text(encoding="utf-8") if record.exists() else ""
            check(Path(opened).resolve() == page if opened else False,
                  "sh start-linux.sh with BROWSER=missing:working tries the next browser and opens offline/index.html")

    for test in ("tests/page_links_exist_test.py", "tests/disclaimer_visible_test.py"):
        proc = subprocess.run([sys.executable, "-B", test], cwd=root, capture_output=True, text=True, timeout=300)
        print((proc.stdout + proc.stderr).rstrip())
        check(proc.returncode == 0, f"{test} passes in the extracted download")
    print(f"{failures} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
