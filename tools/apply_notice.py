"""Put the shared not-for-clinical-use notice at the top of every page in pages/.

The notice lives in one place, tools/notice.html. This script copies it,
between two marker comments, to the start of the visible body of every
pages/*.html file (templates included, so regenerated pages keep it), and
replaces an older copy if the text changed. Offline bundles inherit it when
they are rebuilt with offline_bundle.py.

  python -B tools/apply_notice.py           # update pages/ in place
  python -B tools/apply_notice.py --check   # report pages that differ; change nothing

tests/disclaimer_visible_test.py checks the result in every page and bundle.
"""
from __future__ import annotations

import argparse
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOTICE_FILE = ROOT / "tools" / "notice.html"
START = "<!-- clinical-notice:start (shared; edit tools/notice.html, then run python -B tools/apply_notice.py) -->"
END = "<!-- clinical-notice:end -->"
HEAD_TAGS = {"html", "head", "meta", "title", "link", "style", "script", "base", "noscript"}
BLOCK = re.compile(r"<!-- clinical-notice:start[^>]*-->.*?<!-- clinical-notice:end -->\n?", re.S)


def notice_markup() -> str:
    return NOTICE_FILE.read_text(encoding="utf-8").strip()


def block() -> str:
    return f"{START}\n{notice_markup()}\n{END}\n"


class _FirstBody(HTMLParser):
    """Finds where the visible body starts: after <body ...>, or before the first body-content tag."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.position: tuple[int, int, bool] | None = None  # (line, column, after_tag)

    def handle_starttag(self, tag, attrs):
        if self.position is not None:
            return
        if tag == "body":
            self.position = (*self.getpos(), True)
        elif tag not in HEAD_TAGS:
            self.position = (*self.getpos(), False)


def _offset(text: str, line: int, column: int) -> int:
    lines = text.splitlines(keepends=True)
    return sum(len(x) for x in lines[: line - 1]) + column


def with_notice(text: str) -> str:
    text = BLOCK.sub("", text)
    parser = _FirstBody()
    parser.feed(text)
    parser.close()
    if parser.position is None:
        raise ValueError("no body content found")
    line, column, after = parser.position
    at = _offset(text, line, column)
    if after:
        at = text.index(">", at) + 1
        if text[at:at + 1] == "\n":
            at += 1
        return text[:at] + block() + text[at:]
    return text[:at] + block() + text[at:]


def pages() -> list[Path]:
    return sorted((ROOT / "pages").glob("*.html"))  # dot files too: a leftover page can still be opened


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="report pages that need updating; write nothing")
    args = ap.parse_args(argv)
    stale = []
    for page in pages():
        old = page.read_bytes().decode("utf-8")
        new = with_notice(old)
        if new != old:
            stale.append(page.relative_to(ROOT).as_posix())
            if not args.check:
                page.write_bytes(new.encode("utf-8"))
    for name in stale:
        print(("NEEDS UPDATE " if args.check else "updated ") + name)
    print(f"{len(pages())} pages, {len(stale)} {'need updating' if args.check else 'updated'}")
    return 1 if (args.check and stale) else 0


if __name__ == "__main__":
    raise SystemExit(main())
