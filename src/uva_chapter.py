"""Recognise the University of Amsterdam copy of de Bakker (2018), Chapter 2.2.

The repository adds a cover page to every download and prints the download
date on it, so the file's own SHA-256 changes from one day to the next. The
chapter's own pages behind that cover do not. A copy is recognised when its
whole-file digest is one already reviewed, or when the content streams of every
page after the cover match the fingerprint below. Each test that reads the
chapter still checks its Table S1 rows against the repository's values.
"""
from hashlib import sha256

SOURCE = 'https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf'
# SHA-256 of the decompressed content streams of pages 2 to 45, first taken
# from a copy downloaded on a GitHub runner on 16 December 2026 (whole-file
# digest 1076c94e...8002a9, cover dated 16 Dec 2026). Whether copies from earlier
# days had the same pages is not known.
CHAPTER_PAGES = '01ad9718fd83c052a9ba71944ee63a320d057e36acf70775bec42f1c9f3d8c8e'
PAGES = 45


def fingerprint(raw):
    """Digest of the pages after the repository's cover, or None if there is no such cover."""
    import fitz
    with fitz.open(stream=raw, filetype='pdf') as doc:
        cover = doc[0].get_text()
        if doc.page_count != PAGES or 'UvA-DARE' not in cover or 'Download date' not in cover:
            return None
        return sha256(b''.join(doc[i].read_contents() for i in range(1, doc.page_count))).hexdigest()


def identify(raw, accepted_files):
    """Return the whole-file digest of a recognised copy, or raise ValueError saying what was found."""
    digest = sha256(raw).hexdigest()
    if digest in accepted_files:
        return digest
    pages = fingerprint(raw)
    if pages == CHAPTER_PAGES:
        return digest
    raise ValueError(f'Unrecognised chapter copy: {len(raw)} bytes, file {digest}, pages after cover {pages}')
