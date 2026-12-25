"""Read only the four pinned atlas objects, one specimen at a time, in memory."""
import hashlib
import time
from urllib.request import HTTPRedirectHandler, build_opener

BASE = "http://3datlas.3dembryo.nl/"
PAIRS = {
    "CS13-836": (
        "d29865424bc021987287e4949101e62f0276cd1046ebe5fbb0a05fcc02c7a9d7",
        "f72d07b20ce13baeaf5e3f4f728eed2b36350c5ea3df313de1ecc58efd46176b",
    ),
    "CS23-9226": (
        "900323561b0e8e64667ccd39dbd4e3e2e043955c7d1bdc720680e5618a83077e",
        "c38835c0c2552669ca5f951bdc50723bbb611617cef3fbc4aba92c8270a1dd5c",
    ),
}
LIMIT = 256 * 1024 * 1024

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("unexpected atlas redirect")

def verified_bytes(response, expected, limit=LIMIT):
    if response.status != 200:
        raise ValueError("expected a complete atlas response")
    length = response.headers.get("Content-Length")
    if length is not None and not 0 < int(length) <= limit:
        raise ValueError("invalid atlas length")
    digest = hashlib.sha256()
    data = bytearray()
    deadline = time.monotonic() + 300
    while True:
        block = response.read(256 * 1024)
        if time.monotonic() > deadline:
            raise TimeoutError("atlas stream deadline exceeded")
        if not block:
            break
        if len(data) + len(block) > limit:
            raise ValueError("atlas too large")
        digest.update(block)
        data.extend(block)
    if length is not None and len(data) != int(length):
        raise ValueError("truncated atlas")
    if digest.hexdigest() != expected:
        raise ValueError("atlas fingerprint mismatch")
    return bytes(data)

def fetch(specimen, extension):
    expected = PAIRS[specimen][("am", "tif").index(extension)]
    url = BASE + f"3DAtlas_{specimen}-labels-v2016-01.{extension}"
    with build_opener(NoRedirect()).open(url, timeout=60) as response:
        return verified_bytes(response, expected)

def compare(check):
    results = []
    for specimen in PAIRS:
        results.append(check(fetch(specimen, "am"), fetch(specimen, "tif")))
    return results
