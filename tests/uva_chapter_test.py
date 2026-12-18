"""The chapter check ignores the repository's dated cover and nothing else."""
from hashlib import sha256
from pathlib import Path
import sys
import fitz

sys.path.insert(0, str(Path(__file__).resolve().parent.parent/'src'))
import uva_chapter  # noqa: E402


def copy(date, pages=uva_chapter.PAGES, table='Table S1 836 6524 9226',
         cover_lines=('UvA-DARE (Digital Academic Repository)', 'Download date:{date}')):
    doc = fitz.open()
    cover = doc.new_page()
    for row, line in enumerate(cover_lines):
        cover.insert_text((72, 72 + 24*row), line.format(date=date))
    for i in range(1, pages):
        doc.new_page().insert_text((72, 72), table if i == 40 else f'Chapter page {i}')
    raw = doc.tobytes()
    doc.close()
    return raw


monday, tuesday = copy('14 Dec 2026'), copy('15 Dec 2026')
assert sha256(monday).digest() != sha256(tuesday).digest()
pages = uva_chapter.fingerprint(monday)
assert pages and pages == uva_chapter.fingerprint(tuesday), 'a new download date changed the fingerprint'
assert uva_chapter.fingerprint(copy('14 Dec 2026', table='Table S1 836 6524 9227')) != pages, \
    'an edited table page kept the fingerprint'
assert uva_chapter.fingerprint(copy('14 Dec 2026', pages=44)) is None, 'a missing page was accepted'

# Without the cover the file is not the repository's copy, so it is not fingerprinted.
doc = fitz.open(stream=monday, filetype='pdf')
doc.delete_page(0)
assert uva_chapter.fingerprint(doc.tobytes()) is None

# With the full page count, a first page that is not the repository's dated
# cover is refused too, so only that cover is ever left out of the digest.
for lines in (('UvA-DARE (Digital Academic Repository)',), ('Download date:{date}',), ('Chapter page 0',)):
    assert uva_chapter.fingerprint(copy('14 Dec 2026', cover_lines=lines)) is None, \
        f'a first page with only {lines} was taken for the cover'

# A reviewed whole-file digest is accepted as before, and anything else is refused
# with its size and both digests, so a failing run says what it downloaded.
assert uva_chapter.identify(monday, {sha256(monday).hexdigest()}) == sha256(monday).hexdigest()
saved = uva_chapter.CHAPTER_PAGES
uva_chapter.CHAPTER_PAGES = pages
assert uva_chapter.identify(tuesday, set()) == sha256(tuesday).hexdigest()
uva_chapter.CHAPTER_PAGES = saved
try:
    uva_chapter.identify(tuesday, set())
except ValueError as error:
    assert str(len(tuesday)) in str(error) and pages in str(error), error
else:
    raise AssertionError('an unrecognised copy was accepted')
print('PASS chapter fingerprint ignores the dated cover only')
