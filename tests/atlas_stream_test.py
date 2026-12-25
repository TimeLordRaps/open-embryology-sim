"""Offline stream checks. Run python -B atlas_stream_test.py."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import hashlib
import io
import unittest
from unittest.mock import patch

import atlas_stream as atlas


class Response(io.BytesIO):
    status = 200

    def __init__(self, data, length=None):
        super().__init__(data)
        self.headers = {} if length is None else {"Content-Length": str(length)}


class AtlasTests(unittest.TestCase):
    def test_multiblock(self):
        data = b"a" * 300001
        digest = hashlib.sha256(data).hexdigest()
        self.assertEqual(atlas.verified_bytes(Response(data), digest), data)
        self.assertEqual(atlas.verified_bytes(Response(data, len(data)), digest), data)

    def test_truncated_tampered_oversize(self):
        digest = hashlib.sha256(b"abc").hexdigest()
        for response in (Response(b"abc", 4), Response(b"abd"), Response(b"abcde"),
                         Response(b"abc", 2), Response(b"abc", 100)):
            with self.assertRaises(ValueError):
                atlas.verified_bytes(response, digest, limit=4)

    def test_no_partial_or_redirect(self):
        response = Response(b"abc")
        response.status = 206
        with self.assertRaises(ValueError):
            atlas.verified_bytes(response, hashlib.sha256(b"abc").hexdigest())
        with self.assertRaises(ValueError):
            atlas.NoRedirect().redirect_request()

    def test_no_decode_before_pins(self):
        with patch.object(atlas,"build_opener") as make:
            make.return_value.open.return_value = Response(b"wrong")
            with self.assertRaises(ValueError):
                atlas.compare(lambda *_: self.fail("decoded unverified input"))
            self.assertEqual(make.return_value.open.call_count, 1)

    def test_only_fixed_catalog(self):
        with self.assertRaises(KeyError):
            atlas.fetch("other","am")
        with self.assertRaises(ValueError):
            atlas.fetch("CS13-836","other")


if __name__ == "__main__":
    unittest.main()
