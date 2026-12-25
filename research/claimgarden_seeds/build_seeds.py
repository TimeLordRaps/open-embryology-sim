"""Generate ClaimGarden seed claims for Open Embryology Sim.

Mirrors the open-factory-sim seed pattern: canonical JSON (sorted keys,
compact separators, ASCII, no NaN), SHA-256 file and canonical digests, a
manifest binding every claim, and per-claim epistemic status. All claims are
bounded numerical identities on synthetic scenarios; biological and clinical
validation remain NOT_ESTABLISHED and physical validation UNKNOWN.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).parent

EPISTEMIC = {
    "biological_validation": "NOT_ESTABLISHED",
    "clinical_validation": "NOT_ESTABLISHED",
    "economic_validation": "NOT_ESTABLISHED",
    "physical_validation": "UNKNOWN",
}


def canonical(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def sha256(data: bytes | str) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


def receipt_digest() -> str:
    receipt = json.loads((ROOT / "verification-receipt.json").read_text(encoding="utf-8"))
    return receipt["digest_sha256"]


def run_receipt_digests() -> dict:
    digests = {}
    for name in ("stage_pool", "stage_network", "tissue_series"):
        path = ROOT / "receipts" / name / "receipt.json"
        if path.exists():
            digests[name] = json.loads(path.read_text(encoding="utf-8"))["canonical_digest"]
    return digests


def claim(claim_id: str, title: str, statement: str, evidence: list[str], falsification: str) -> dict:
    return {
        "claim_id": claim_id,
        "title": title,
        "statement": statement,
        "scope": "Synthetic dimensionless scenarios on small graphs and six atlas specimens (stages 13-23). No measured metabolic rates, elapsed hours, or physiological requirements are claimed.",
        "evidence": evidence,
        "falsification_condition": falsification,
        "epistemic": dict(EPISTEMIC),
        "verification_receipt_digest": receipt_digest(),
        "generic_run_receipt_digests": run_receipt_digests(),
        "generator": "research/claimgarden_seeds/build_seeds.py",
    }


CLAIMS = [
    claim(
        "claim_01_sparse_solver_matches_matrix_exponential",
        "Sparse uniformization solver matches independent matrix exponential on small networks",
        "stage_network_test.py compares sparsePiecePool against scipy expm on 61 sparse networks (maximum absolute difference 1.29e-13) and the joint mode on 60 networks (maximum absolute difference 6.51e-15), at tolerance 1e-10.",
        ["stage_network_test.py", "verification-receipt.json"],
        "Any network where the solver and the dense exponential differ by more than 1e-10, or a digest mismatch on the bound test source, refutes this claim.",
    ),
    claim(
        "claim_02_joint_pool_conservation",
        "Joint closed-pool runs conserve the initial pool to 1e-9 per specimen",
        "In joint mode the eleven named uses plus background use plus whole-pool remaining sum to 1 within 1e-9 (enforced by a hard throw in sparsePiecePool); the browser gate verified all six specimen balances and zero consumption at rate 0.",
        ["stage_network.js", "specimen3512_test.py", "verification-receipt.json"],
        "A joint run whose displayed uses and remaining do not sum to 100% within 1e-4 percentage points, or nonzero use at rate 0, refutes this claim.",
    ),
    claim(
        "claim_03_joint_equivalences",
        "Joint mode reduces to the individual solver at one non-background rate and to uniform exponential decay at equal rates",
        "180 joint-single-rate cases match the individual solver (maximum absolute difference 5.9e-15); 300 uniform-rate cases match exp(-rate*time) on every piece (maximum absolute difference 1.0e-14) with zero background use.",
        ["stage_network_test.py", "verification-receipt.json"],
        "Any case where the joint result differs from the individual solver or from exp(-rate*time) by more than 1e-12 refutes this claim.",
    ),
]


def main() -> None:
    entries = []
    for item in CLAIMS:
        body = {k: v for k, v in item.items() if k != "canonical_hash_sha256"}
        record = {**body, "canonical_hash_sha256": sha256(canonical(body))}
        filename = f"{item['claim_id']}.json"
        text = json.dumps(record, indent=2, sort_keys=True) + "\n"
        (OUT / filename).write_bytes(text.encode("utf-8"))
        entries.append({
            "claim_id": item["claim_id"],
            "filename": filename,
            "canonical_hash_sha256": record["canonical_hash_sha256"],
            "file_sha256": sha256(text.encode("utf-8")),
            "overall_status": "PASS_BOUNDED",
            "epistemic": dict(EPISTEMIC),
        })
    manifest_body = {
        "schema": "claimgarden.seed-manifest.v1",
        "generator": "research/claimgarden_seeds/build_seeds.py",
        "canonical_serialization": {
            "allow_nan": False,
            "digest_algorithm": "SHA-256",
            "ensure_ascii": True,
            "separators": [",", ":"],
            "sort_keys": True,
        },
        "epistemic": dict(EPISTEMIC),
        "claims": entries,
    }
    manifest = {**manifest_body, "canonical_hash_sha256": sha256(canonical(manifest_body))}
    (OUT / "seed_manifest.json").write_bytes((json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode("utf-8"))
    print("wrote", len(entries), "claims; manifest digest", manifest["canonical_hash_sha256"][:16])


if __name__ == "__main__":
    main()
