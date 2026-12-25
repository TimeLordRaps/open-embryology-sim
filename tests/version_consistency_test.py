"""Release metadata must agree: pyproject.toml, CITATION.cff and the newest CHANGELOG entry.

v0.2.1 shipped with CITATION.cff still at 0.2.0. This test fails on that
mismatch. Stdlib only, so it runs in the offline suite.

A version being prepared has the top entry `## [x.y.z] - Unreleased`; then
CITATION.cff must carry the same version and no date-released yet (a date
there would claim a release that has not happened). At release both get the
same date.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def one(pattern: str, text: str, what: str) -> str:
    found = re.findall(pattern, text, flags=re.MULTILINE)
    if len(found) != 1:
        raise AssertionError(f"expected exactly one {what}, found {found!r}")
    return found[0]


def metadata(root: Path) -> dict:
    pyproject = (root / "pyproject.toml").read_text(encoding="utf-8")
    project = one(r"^\[project\]\n((?:(?!^\[).*\n?)*)", pyproject, "[project] table")
    citation = (root / "CITATION.cff").read_text(encoding="utf-8")
    changelog = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    heading = re.search(r"^## \[.*$", changelog, flags=re.MULTILINE)
    top = heading and re.fullmatch(r"## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2}|Unreleased)\s*", heading.group(0))
    if not top:
        raise AssertionError("CHANGELOG.md's first entry is not '## [x.y.z] - YYYY-MM-DD' or '## [x.y.z] - Unreleased'")
    dates = re.findall(r'^date-released:\s*"?([^"\s]+)"?\s*$', citation, flags=re.MULTILINE)
    if len(dates) > 1:
        raise AssertionError(f"expected at most one CITATION.cff date-released, found {dates!r}")
    return {
        "pyproject version": one(r'^version\s*=\s*"([^"]+)"\s*$', project, "pyproject version"),
        "CITATION.cff version": one(r'^version:\s*"?([^"\s]+)"?\s*$', citation, "CITATION.cff version"),
        "CHANGELOG top version": top.group(1),
        "CITATION.cff date-released": dates[0] if dates else None,
        "CHANGELOG top date": top.group(2),
    }


def problems(meta: dict) -> list[str]:
    out = []
    versions = {k: v for k, v in meta.items() if k.endswith("version")}
    if len(set(versions.values())) != 1:
        out.append("versions disagree: " + ", ".join(f"{k}={v}" for k, v in versions.items()))
    if meta["CHANGELOG top date"] == "Unreleased":
        if meta["CITATION.cff date-released"] is not None:
            out.append(f"CITATION.cff date-released={meta['CITATION.cff date-released']} "
                       "but the CHANGELOG top entry is Unreleased")
    elif meta["CITATION.cff date-released"] != meta["CHANGELOG top date"]:
        out.append(f"CITATION.cff date-released={meta['CITATION.cff date-released']} "
                   f"but CHANGELOG top date={meta['CHANGELOG top date']}")
    return out


def main() -> int:
    found = problems(metadata(ROOT))
    assert not found, "; ".join(found)
    # The check itself must catch the v0.2.1 defect: CITATION.cff left at the previous release.
    stale = dict(metadata(ROOT), **{"CITATION.cff version": "0.2.0", "CITATION.cff date-released": "2026-12-16"})
    assert any("versions disagree" in p for p in problems(stale)), problems(stale)
    assert any("date-released" in p for p in problems(stale)), problems(stale)
    # An unreleased entry must not sit beside a release date, and a dated entry needs one.
    pending = {"pyproject version": "9.9.9", "CITATION.cff version": "9.9.9", "CHANGELOG top version": "9.9.9",
               "CHANGELOG top date": "Unreleased"}
    assert not problems(dict(pending, **{"CITATION.cff date-released": None}))
    assert problems(dict(pending, **{"CITATION.cff date-released": "2026-12-17"}))
    assert problems(dict(pending, **{"CITATION.cff date-released": None, "CHANGELOG top date": "2026-12-20"}))
    print("PASS version consistency: pyproject, CITATION.cff and CHANGELOG agree on "
          f"{metadata(ROOT)['pyproject version']} ({metadata(ROOT)['CHANGELOG top date']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
