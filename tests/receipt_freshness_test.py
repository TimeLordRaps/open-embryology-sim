"""Receipt freshness: the committed receipt must still describe this checkout.

Standard library only, so it can never be skipped for a missing package. It
fails when verification-receipt.json is missing, edited, or bound to source
bytes that have since changed, and it proves the check bites by changing a
tracked source in a scratch copy without refreshing the receipt.
"""
import json
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from evidence import SOURCE_FILES, canonical_json, load_receipt, sha256_digest, stale_receipt_problems

# 1. The committed receipt is current.
receipt = load_receipt()
problems = stale_receipt_problems(receipt)
assert not problems, "verification-receipt.json is stale; rebuild it with `python -B evidence.py`:\n  " + "\n  ".join(problems)

with tempfile.TemporaryDirectory() as tmp:
    scratch = Path(tmp)
    for name in SOURCE_FILES:
        (scratch / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, scratch / name)
    assert stale_receipt_problems(receipt, scratch) == [], "scratch copy must start current"

    # 2. Changing any tracked source without refreshing the receipt fails.
    for name in SOURCE_FILES:
        original = (scratch / name).read_bytes()
        (scratch / name).write_bytes(original + b"\n")
        found = stale_receipt_problems(receipt, scratch)
        assert found == [f"stale: {name} changed since the receipt was issued"], (name, found)
        (scratch / name).write_bytes(original)

    # 3. A deleted tracked source fails.
    target = SOURCE_FILES[0]
    saved = (scratch / target).read_bytes()
    (scratch / target).unlink()
    assert f"bound source missing: {target}" in stale_receipt_problems(receipt, scratch)
    (scratch / target).write_bytes(saved)

# 4. An edited receipt fails, even if the edit looks harmless.
edited = json.loads(json.dumps(receipt))
edited["status"] = "PASS"
assert any("digest_sha256" in p for p in stale_receipt_problems(edited))

# 5. Re-hashing a source by hand without resealing the body still fails.
forged = json.loads(json.dumps(receipt))
forged["source_digests"][SOURCE_FILES[0]] = "0" * 64
assert any("digest_sha256" in p for p in stale_receipt_problems(forged))
assert any("stale:" in p for p in stale_receipt_problems(forged))

# 6. A receipt that stops binding a tracked file fails.
narrowed = json.loads(json.dumps(receipt))
del narrowed["source_digests"][SOURCE_FILES[-1]]
assert f"tracked source not bound by the receipt: {SOURCE_FILES[-1]}" in stale_receipt_problems(narrowed)

# 7. A properly resealed receipt whose scope or falsification text no longer
# matches evidence.py fails (an old claim cannot linger in the receipt).
for field in ("scope", "falsification"):
    reworded = json.loads(json.dumps(receipt))
    reworded[field] = reworded[field] + " Solver correctness is established."
    body = {k: v for k, v in reworded.items() if k != "digest_sha256"}
    reworded["digest_sha256"] = sha256_digest(canonical_json(body))
    found = stale_receipt_problems(reworded)
    assert found == [f"{field} statement differs from the one declared in evidence.py"], (field, found)

# 8. A missing receipt fails loudly rather than passing.
try:
    load_receipt(ROOT / "no-such-receipt.json")
except FileNotFoundError as exc:
    assert "missing" in str(exc)
else:
    raise AssertionError("a missing receipt must fail")

print("PASS receipt freshness:", len(SOURCE_FILES), "bound sources current; stale, missing, edited and reworded receipts fail")
