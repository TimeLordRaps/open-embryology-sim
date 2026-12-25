"""Verify seed manifest hashes, claim digests, and epistemic boundaries."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).parent


def canonical(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def sha256(data: bytes | str) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


manifest = json.loads((HERE / "seed_manifest.json").read_text(encoding="utf-8"))
body = {k: v for k, v in manifest.items() if k != "canonical_hash_sha256"}
assert sha256(canonical(body)) == manifest["canonical_hash_sha256"], "manifest digest mismatch"
assert manifest["epistemic"]["biological_validation"] == "NOT_ESTABLISHED"
assert manifest["epistemic"]["clinical_validation"] == "NOT_ESTABLISHED"
assert manifest["epistemic"]["physical_validation"] == "UNKNOWN"

for entry in manifest["claims"]:
    raw = (HERE / entry["filename"]).read_bytes()
    assert sha256(raw) == entry["file_sha256"], f"file digest mismatch: {entry['filename']}"
    record = json.loads(raw)
    claim_body = {k: v for k, v in record.items() if k != "canonical_hash_sha256"}
    assert sha256(canonical(claim_body)) == record["canonical_hash_sha256"], f"claim digest mismatch: {entry['filename']}"
    assert record["epistemic"]["biological_validation"] == "NOT_ESTABLISHED"
    assert record["epistemic"]["clinical_validation"] == "NOT_ESTABLISHED"
    assert record["epistemic"]["physical_validation"] == "UNKNOWN"
    assert record["verification_receipt_digest"], "claim must bind the verification receipt"

print("PASS", len(manifest["claims"]), "seed claims verified; manifest", manifest["canonical_hash_sha256"][:16])
