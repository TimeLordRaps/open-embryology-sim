# Transparency dossier — Open Embryology Sim

Public disclosure for the ClaimGarden release. Everything stated here is
checkable against the repository. If any statement below is wrong, the
repository evidence will show it — that is the point of publishing it this way.

## Identity and funding

- **Project:** Open Embryology Sim, part of the Open-X-Sims family.
- **Creator:** Tyler Roost (TimeLordRaps), independent open-source developer.
- **Funding:** Self-funded. No institutional, commercial, or clinical sponsor.
  No revenue model. No data sales, ever.
- **Code license:** Apache-2.0 (see `LICENSE`).
- **Repository:** github.com/TimeLordRaps/open-embryology-sim

## What this is

A multiscale computational simulation of human development built on pinned
Carnegie-stage atlas specimens (stages 13–23), with:

- an interactive anatomy viewer over segmented atlas grids;
- closed-pool and joint-pool exchange/uptake solvers on tissue contact graphs;
- fictional-case clinic exercises (pregnancy timeline, serial growth, surge
  and capacity planning, supply desk) distributed as single-file offline pages;
- a regional calibration layer that fits region-specific growth multipliers
  from aggregate screening summaries with shrinkage toward a global prior.

## What this is not

- **Not a medical device.** No diagnosis, dosing, treatment, or administration
  decisions. Every clinic page carries this disclaimer.
- **Not clinically validated.** Biological validation: NOT_ESTABLISHED.
  Clinical validation: NOT_ESTABLISHED. Physical validation: UNKNOWN.
- **Not fitted to patient data.** All rates are synthetic and dimensionless.
  No patient-level data of any kind is collected, stored, or transmitted.
- **Not a substitute** for local protocols, specialist referral, or clinical
  judgment.

## Verification evidence (all reproducible)

Issued under [verifier-standard](https://github.com/TimeLordRaps/verifier)
2.0.0 (alpha release candidate; PyPI latest is 1.5.0 — the pin is deliberate
for the integration trial and disclosed as such).

| Evidence | Digest / result |
|---|---|
| SIM domain certificate (`verification-receipt.json`) | `e8de8d225c4dbe34c2d0428400682ea754ab2e83aefabc0b93ab8b75d3b35f01` — replay PASS, invariants PASS, channels/refinement/shards UNKNOWN (evidence absent, not failures) |
| Generic-run receipt: stage pool tests | `e1563dfe8424c3976c082575a879151854d173e596e9acc1cd285d3add8ef370` — validate OK, reproduce CONTENT_IDENTICAL |
| Generic-run receipt: stage network tests | `db7f65d8548203efffe8c9463eb69080bdeaabdba3cf68faebee6e84301f0416` — validate OK, reproduce CONTENT_IDENTICAL |
| Generic-run receipt: tissue series tests | `0ded02009b5c2e6011fc6e3f289dc6d0289f18cfc3314f47dfbf7183644947fa` — validate OK, reproduce CONTENT_IDENTICAL |

Solver correctness is established against independent dense matrix-exponential
references (scipy `expm`) on hundreds of synthetic networks — maximum absolute
differences at or below 1.3e-13 — plus conservation balances enforced to 1e-9.
Adopted model weights are named in `src/parameters.js`, dose-swept in
`tests/parameter_sweep_test.js` and `tests/calibration_sweep_test.py`, and
bound into the receipt above. Anyone can rerun every check:
`python -B tests/evidence_test.py`, `node tests/stage_pool_test.js`,
`python -B tests/stage_network_test.py`, `python -B tests/tissue_series_test.py`.

## Data provenance

- **Atlas specimens:** de Bakker et al. (2016) Carnegie reconstructions,
  CC BY-NC-ND 4.0. **No atlas files are included in this repository.**
  Users supply their own authorized copies locally. See `anatomy_sources.md`.
- **External grounding candidates** (none bundled): see
  `docs/grounding_sources.md` for verified access terms — LSHTM SSA
  harmonised pipeline (MIT code; records governed), INTERGROWTH-21st
  standards (terms unverified), PRISMA (governed), DHS (registered access).
- **Screening intake (regional calibration):** aggregate summaries only,
  minimum-count suppression (cells with n < 20 are never fitted), no
  patient-level records by design. Aggregation is designed to be
  **federated**: a stdlib-only calculator
  (`research/federated_aggregate_calculator.py`) runs locally on
  records that never leave the data holder's custody and emits only
  aggregate cells plus a digest-bound manifest (tool hash, suppression
  count, noise settings). Its optional Laplace noise on cell means is
  **not** a differential-privacy guarantee: values are not clamped to the
  declared bounds, the noise seed is written to the manifest, cell counts
  are exact, and each mean is noised at the full epsilon. The project
  neither requests nor accepts record-level data, anonymised or otherwise.

## Known limitations (stated plainly)

1. Six specimens, stages 13–23, eleven shared labels — against a
   fertilization-to-neonatal ambition. Coverage is early and narrow.
2. Segmentation fidelity, physical calibration, and registration of the
   atlas grids are UNKNOWN.
3. Exchange/uptake rates are hypotheses about segmented grids with no
   physiological calibration.
4. The viewer assumes a desktop-class browser; specimen loading is slow on
   low-end hardware.
5. verifier-standard 2.0.0 is an unreleased alpha candidate; receipts issued
   under it may need re-issuance at final release.

## Contact and corrections

Corrections, counterexamples, and data-governance concerns are welcome via
GitHub issues on the repository. If any statement in this dossier is found to
be inaccurate, it will be corrected in place with the correction visible in
git history. Nothing is silently edited.
