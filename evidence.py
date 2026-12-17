"""Bounded verification receipt for Open Embryology Sim (verifier-standard 2.0.0).

Builds a SIM domain certificate over a retained closed-pool trajectory whose
declared transition program the checker replays exactly, with conservation
invariants on every state. Also records digests of the solver sources and the
bounded numerical test evidence. Epistemic boundary: numerical identities on
synthetic scenarios only; biological and clinical validation NOT_ESTABLISHED,
physical validation UNKNOWN.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

from verifier.domains.certification import build_domain_certificate, domain_policy, domain_request
from verifier.domains.common import digest

ROOT = Path(__file__).parent
SCHEMA = "open-embryology-sim.verification-receipt.v1"
SOURCE_FILES = [
    "src/stage_network.js",
    "src/specimen3512.js",
    "src/parameters.js",
    "src/regional_calibration.py",
    "src/embryo_volume_prior.py",
    "src/transport_bounds.py",
    "pages/stage_view.html",
    "tests/stage_network_test.py",
    "tests/stage_pool_test.js",
    "tests/tissue_series_test.py",
    "tests/specimen3512_test.py",
    "tests/parameter_sweep_test.js",
    "tests/calibration_sweep_test.py",
    "tests/regional_calibration_test.py",
    "tests/embryo_volume_prior_test.py",
    "tests/transport_bounds_test.py",
    "tests/cross_study_consistency_test.py",
]


def canonical_json(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def sha256_digest(data: bytes | str) -> str:
    raw = data.encode("utf-8") if isinstance(data, str) else data
    return hashlib.sha256(raw).hexdigest()


def _var(name: str) -> dict:
    return {"var": name}


def _num(value: float) -> float:
    return float(value)


def _add(*args: object) -> dict:
    tree = args[0]
    for arg in args[1:]:
        tree = {"op": "add", "args": [tree, arg]}
    return tree


def _mul(a: object, b: object) -> dict:
    return {"op": "mul", "args": [a, b]}


def _sub(a: object, b: object) -> dict:
    return {"op": "sub", "args": [a, b]}


def pool_transition(step: float, rate_selected: float, rate_background: float) -> dict:
    """Explicit one-step transition for a two-compartment closed pool.

    State: remaining (fraction of initial pool still present), selected_use and
    background_use (cumulative fractions consumed). One step of size ``step``
    moves ``step * rate * remaining`` from remaining into each use compartment.
    The checker replays these exact expressions; conservation
    remaining + selected_use + background_use == 1 is an invariant, not an
    assumption baked into the transition.
    """
    sel = _mul(_num(step * rate_selected), _var("remaining"))
    bg = _mul(_num(step * rate_background), _var("remaining"))
    return {
        "remaining": _sub(_sub(_var("remaining"), sel), bg),
        "selected_use": _add(_var("selected_use"), sel),
        "background_use": _add(_var("background_use"), bg),
    }


def generate_trajectory(steps: int, step: float, rate_selected: float, rate_background: float) -> tuple[list[dict], list[float], list[float]]:
    program = pool_transition(step, rate_selected, rate_background)
    state = {"remaining": 1.0, "selected_use": 0.0, "background_use": 0.0}
    states = [dict(state)]
    entropy: list[float] = []
    times = [0.0]
    for i in range(steps):
        nxt = {}
        for key, tree in program.items():
            nxt[key] = _eval(tree, state)
        state = nxt
        states.append(dict(state))
        entropy.append(0.0)
        times.append((i + 1) * step)
    return states, entropy, times


def _eval(node: object, variables: dict) -> float:
    if isinstance(node, (int, float)):
        return float(node)
    if set(node) == {"var"}:
        return float(variables[node["var"]])
    op = node["op"]
    args = [_eval(a, variables) for a in node["args"]]
    if op == "add":
        return args[0] + args[1]
    if op == "sub":
        return args[0] - args[1]
    if op == "mul":
        return args[0] * args[1]
    raise ValueError(f"unsupported op in local generator: {op}")


def conservation_invariants() -> list[dict]:
    total = _add(_add(_var("remaining"), _var("selected_use")), _var("background_use"))
    drift = {"op": "abs", "args": [_sub(total, 1.0)]}
    return [
        {"op": "le", "args": [drift, 1e-9]},
        {"op": "ge", "args": [_var("remaining"), 0.0]},
        {"op": "ge", "args": [_var("selected_use"), 0.0]},
        {"op": "ge", "args": [_var("background_use"), 0.0]},
        {"op": "le", "args": [_var("remaining"), 1.0]},
    ]


def build_sim_evidence() -> dict:
    step, rate_selected, rate_background, steps = 0.01, 2.0, 1.0, 50
    states, entropy, times = generate_trajectory(steps, step, rate_selected, rate_background)
    return {
        "schema_version": "verifier-domain-evidence-1",
        "domain": "SIM",
        "subject_id": "open-embryology-sim/closed-pool-trajectory",
        "artifact": {
            "transition": pool_transition(step, rate_selected, rate_background),
            "initial_state": states[0],
            "trajectory_digest": digest(states),
            "entropy_digest": digest(entropy),
            "times_digest": digest(times),
            "invariants": conservation_invariants(),
        },
        "inputs": {"states": states, "entropy": entropy, "times": times},
    }


def source_digests() -> dict[str, str]:
    return {name: sha256_digest((ROOT / name).read_bytes()) for name in SOURCE_FILES}


def registry_values() -> dict:
    """Parse adopted weights from src/parameters.js (single source of truth)."""
    import re
    text = (ROOT / "src/parameters.js").read_text(encoding="utf-8")
    values = {}
    for name, raw in re.findall(r"(\w+):\s*\{\s*value:\s*([0-9.eE+-]+)", text):
        values[name] = float(raw)
    return values


def build_receipt() -> dict:
    evidence = build_sim_evidence()
    request = domain_request(evidence)
    policy = domain_policy(trust_roots=["local-operator:open-embryology-sim"])
    certificate = build_domain_certificate(request, evidence, policy=policy)
    body = {
        "schema": SCHEMA,
        "subject": "open-embryology-sim",
        "status": "PASS_BOUNDED",
        "sim_certificate": certificate,
        "source_digests": source_digests(),
        "parameter_registry": registry_values(),
        "epistemic": {
            "biological_validation": "NOT_ESTABLISHED",
            "clinical_validation": "NOT_ESTABLISHED",
            "physical_validation": "UNKNOWN",
            "empirical_benchmark_status": "NOT_ESTABLISHED",
        },
        "scope": (
            "Bounded numerical identities on synthetic scenarios: the declared closed-pool "
            "transition replays the retained trajectory exactly and conservation holds on "
            "every retained state. Solver correctness against independent matrix-exponential "
            "references is established by the recorded test suites, whose sources are digest-bound "
            "above; this receipt does not upgrade that evidence. Adopted model weights are bound "
            "in parameter_registry (parsed from src/parameters.js); dose-sweep evidence lives in "
            "tests/parameter_sweep_test.js and tests/calibration_sweep_test.py. No metabolic rates, elapsed "
            "hours, or physiological requirements are measured or claimed."
        ),
        "falsification": (
            "A replay mismatch, an invariant violation on any retained state, or a digest "
            "mismatch on any bound source file falsifies this receipt."
        ),
    }
    return {**body, "digest_sha256": sha256_digest(canonical_json(body))}


def verify_receipt(receipt: dict) -> bool:
    digest_value = receipt.get("digest_sha256")
    if not isinstance(digest_value, str) or len(digest_value) != 64:
        return False
    body = {k: v for k, v in receipt.items() if k != "digest_sha256"}
    return digest_value == sha256_digest(canonical_json(body))


if __name__ == "__main__":
    receipt = build_receipt()
    assert verify_receipt(receipt), "receipt digest self-check failed"
    out = ROOT / "verification-receipt.json"
    out.write_bytes((json.dumps(receipt, indent=2, sort_keys=True) + "\n").encode("utf-8"))
    cert = receipt["sim_certificate"]
    print("receipt written:", out)
    print("receipt digest:", receipt["digest_sha256"])
    print("certificate keys:", sorted(cert.keys()))
