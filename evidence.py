"""Bounded synthetic evidence receipt for Open Embryology Sim.

Generated with an unreleased verifier-standard 2.0.0 candidate (pinned in
requirements-evidence.txt). The receipt is bounded synthetic numerical
evidence, not certification and not biological or clinical validation. It
wraps the Verifier library's SIM "domain certificate" structure (a schema
name, not a certification claim) over a retained closed-pool trajectory whose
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
import sys
from pathlib import Path

# verifier-standard 2.x is imported lazily, inside the functions that build a
# certificate. The freshness check below (stale_receipt_problems) needs only the
# standard library, so it runs everywhere, including where verifier is absent.

ROOT = Path(__file__).parent
RECEIPT_PATH = ROOT / "verification-receipt.json"
SCHEMA = "open-embryology-sim.verification-receipt.v1"
STATUS = "PASS_BOUNDED"
EPISTEMIC = {
    "biological_validation": "NOT_ESTABLISHED",
    "clinical_validation": "NOT_ESTABLISHED",
    "physical_validation": "UNKNOWN",
    "empirical_benchmark_status": "NOT_ESTABLISHED",
}
# The certificate binds a digest of the checker implementation, which covers the
# verifier-standard source bytes, the CPython minor version and whether
# `cryptography` is installed. Receipts are issued only in this pinned
# environment (requirements-evidence.txt, CPython 3.12, no cryptography), so CI
# can rebuild them byte for byte. See docs/transparency.md.
ISSUER_PYTHON = (3, 12)
ISSUER_MECHANISM_DIGEST = "sha256:8db8084347c07f48ab1adb8ec387e11936b26bf2237788998a05f08e29b86461"
SCOPE = (
    "Bounded numerical identities on synthetic scenarios: the declared closed-pool "
    "transition replays the retained trajectory exactly and conservation holds on "
    "every retained state. The recorded test suites, whose sources are digest-bound above, "
    "compare the solvers with dense matrix-exponential reference calculations on synthetic "
    "test cases; that is agreement on the tested cases, not an independent proof of solver "
    "correctness, and this receipt does not upgrade it. Adopted model weights are bound "
    "in parameter_registry (parsed from src/parameters.js); dose-sweep evidence lives in "
    "tests/parameter_sweep_test.js and tests/calibration_sweep_test.py. No metabolic rates, elapsed "
    "hours, or physiological requirements are measured or claimed."
)
FALSIFICATION = (
    "A replay mismatch, an invariant violation on any retained state, or a digest "
    "mismatch on any bound source file falsifies this receipt."
)
# The receipt must carry exactly these statements; --check fails if the
# committed receipt still says something else (for example an older claim).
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
    "tests/calibration_pack_io_test.py",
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
    from verifier.domains.common import digest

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


def source_digests(root: Path = ROOT) -> dict[str, str]:
    return {name: sha256_digest((root / name).read_bytes()) for name in SOURCE_FILES}


def registry_values(root: Path = ROOT) -> dict:
    """Parse adopted weights from src/parameters.js (single source of truth)."""
    import re
    text = (root / "src/parameters.js").read_text(encoding="utf-8")
    values = {}
    for name, raw in re.findall(r"(\w+):\s*\{\s*value:\s*([0-9.eE+-]+)", text):
        values[name] = float(raw)
    return values


def issuer_environment_problems() -> list[str]:
    """Why this interpreter cannot reproduce the pinned receipt (empty if it can)."""
    from verifier.domains.certification import implementation_digest

    problems = []
    if sys.version_info[:2] != ISSUER_PYTHON:
        problems.append(f"CPython {sys.version_info[0]}.{sys.version_info[1]} is running; receipts are issued with "
                        f"{ISSUER_PYTHON[0]}.{ISSUER_PYTHON[1]}")
    mechanism = implementation_digest()
    if mechanism != ISSUER_MECHANISM_DIGEST:
        problems.append(f"verifier mechanism {mechanism} is not the pinned {ISSUER_MECHANISM_DIGEST}; install "
                        "requirements-evidence.txt and do not install cryptography")
    return problems


def build_receipt() -> dict:
    from verifier.domains.certification import build_domain_certificate, domain_policy, domain_request

    evidence = build_sim_evidence()
    request = domain_request(evidence)
    policy = domain_policy(trust_roots=["local-operator:open-embryology-sim"])
    certificate = build_domain_certificate(request, evidence, policy=policy)
    body = {
        "schema": SCHEMA,
        "subject": "open-embryology-sim",
        "status": STATUS,
        "sim_certificate": certificate,
        "source_digests": source_digests(),
        "parameter_registry": registry_values(),
        "epistemic": dict(EPISTEMIC),
        "scope": SCOPE,
        "falsification": FALSIFICATION,
    }
    return {**body, "digest_sha256": sha256_digest(canonical_json(body))}


def verify_receipt(receipt: dict) -> bool:
    digest_value = receipt.get("digest_sha256")
    if not isinstance(digest_value, str) or len(digest_value) != 64:
        return False
    body = {k: v for k, v in receipt.items() if k != "digest_sha256"}
    return digest_value == sha256_digest(canonical_json(body))


def load_receipt(path: Path = RECEIPT_PATH) -> dict:
    if not path.is_file():
        raise FileNotFoundError(f"verification receipt missing: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def stale_receipt_problems(receipt: dict, root: Path = ROOT) -> list[str]:
    """Every reason the receipt no longer describes the files under ``root``.

    Standard library only. An empty list means the receipt's own digest
    verifies, it binds exactly SOURCE_FILES, every bound file still has the
    recorded SHA-256, and the parameter registry still matches
    src/parameters.js. Any entry falsifies the receipt for this checkout.
    """
    problems = []
    if not verify_receipt(receipt):
        problems.append("receipt digest_sha256 does not match its own body (edited or truncated)")
    if receipt.get("schema") != SCHEMA:
        problems.append(f"schema is {receipt.get('schema')!r}, expected {SCHEMA!r}")
    if receipt.get("status") != STATUS:
        problems.append(f"status is {receipt.get('status')!r}, expected {STATUS!r}")
    if receipt.get("epistemic") != EPISTEMIC:
        problems.append("epistemic boundary differs from the declared one")
    if receipt.get("scope") != SCOPE:
        problems.append("scope statement differs from the one declared in evidence.py")
    if receipt.get("falsification") != FALSIFICATION:
        problems.append("falsification statement differs from the one declared in evidence.py")
    recorded = receipt.get("source_digests")
    if not isinstance(recorded, dict):
        return problems + ["receipt has no source_digests"]
    for name in sorted(set(SOURCE_FILES) - set(recorded)):
        problems.append(f"tracked source not bound by the receipt: {name}")
    for name in sorted(set(recorded) - set(SOURCE_FILES)):
        problems.append(f"receipt binds a file that is no longer tracked: {name}")
    for name in sorted(set(SOURCE_FILES) & set(recorded)):
        path = root / name
        if not path.is_file():
            problems.append(f"bound source missing: {name}")
        elif sha256_digest(path.read_bytes()) != recorded[name]:
            problems.append(f"stale: {name} changed since the receipt was issued")
    try:
        registry = registry_values(root)
    except OSError as exc:
        problems.append(f"cannot read parameter registry: {exc}")
    else:
        if receipt.get("parameter_registry") != registry:
            problems.append("parameter_registry differs from src/parameters.js")
    return problems


USAGE = """usage: python -B evidence.py [--check | --allow-unpinned | --help]

Writes or checks verification-receipt.json: bounded synthetic numerical evidence,
not certification and not biological or clinical validation.

  --check           check that the committed receipt still matches the sources
                    (standard library only; works without verifier-standard)
  (no option)       write a new receipt; needs verifier-standard 2.x, which is not on
                    PyPI yet (pip install -r requirements-evidence.txt), CPython 3.12
                    and no `cryptography`, so that CI can rebuild it byte for byte
  --allow-unpinned  write one outside that environment, for a local experiment only
  --help            show this message
"""


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if "--help" in args or "-h" in args:
        print(USAGE, end="")
        return 0
    unknown = [a for a in args if a not in ("--check", "--allow-unpinned")]
    if unknown:
        print(f"unknown option: {' '.join(unknown)}\n{USAGE}", end="", file=sys.stderr)
        return 2
    if "--check" in args:
        try:
            problems = stale_receipt_problems(load_receipt())
        except (OSError, ValueError) as exc:
            problems = [str(exc)]
        for problem in problems:
            print("FAIL", problem)
        if not problems:
            print("receipt current:", len(SOURCE_FILES), "bound sources match")
        return 1 if problems else 0
    try:
        env = issuer_environment_problems()
    except ImportError:
        print("Writing a receipt needs verifier-standard 2.x, which is not installed (it is not on PyPI yet):\n"
              "  pip install -r requirements-evidence.txt\n"
              "To check the committed receipt without it, run: python -B evidence.py --check", file=sys.stderr)
        return 2
    if env and "--allow-unpinned" not in args:
        for problem in env:
            print("REFUSED", problem)
        print("A receipt issued here could not be rebuilt by CI. Pass --allow-unpinned only for a local experiment.")
        return 2
    receipt = build_receipt()
    assert verify_receipt(receipt), "receipt digest self-check failed"
    out = ROOT / "verification-receipt.json"
    out.write_bytes((json.dumps(receipt, indent=2, sort_keys=True) + "\n").encode("utf-8"))
    cert = receipt["sim_certificate"]
    print("receipt written:", out)
    print("receipt digest:", receipt["digest_sha256"])
    print("certificate keys:", sorted(cert.keys()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
