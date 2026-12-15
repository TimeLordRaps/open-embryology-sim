"""Receipt self-check: digest integrity, SIM replay/invariants, epistemic boundary."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from evidence import build_receipt, verify_receipt

receipt = build_receipt()
assert verify_receipt(receipt), "receipt digest mismatch"
assert receipt["schema"] == "open-embryology-sim.verification-receipt.v1"
assert receipt["status"] == "PASS_BOUNDED"
assert receipt["epistemic"]["biological_validation"] == "NOT_ESTABLISHED"
assert receipt["epistemic"]["clinical_validation"] == "NOT_ESTABLISHED"
assert receipt["epistemic"]["physical_validation"] == "UNKNOWN"

checks = receipt["sim_certificate"]["result"]["checks"]
by_name = {v["name"]: v["evaluation"]["outcome"] for v in checks.values()}
assert by_name["replay"] == "PASS", by_name
assert by_name["invariants"] == "PASS", by_name
assert by_name["channels"] == "UNKNOWN", by_name
assert by_name["refinement"] == "UNKNOWN", by_name
assert by_name["shards"] == "UNKNOWN", by_name

on_disk = json.loads(Path("verification-receipt.json").read_text(encoding="utf-8"))
assert verify_receipt(on_disk), "on-disk receipt digest mismatch"
assert on_disk["digest_sha256"] == receipt["digest_sha256"], "receipt not reproducible from current sources"

tampered = json.loads(json.dumps(on_disk))
tampered["status"] = "PASS"
assert not verify_receipt(tampered), "tampered receipt must fail digest verification"

print("PASS evidence receipt: replay+invariants PASS, channels/refinement/shards UNKNOWN, digest", receipt["digest_sha256"][:16])
