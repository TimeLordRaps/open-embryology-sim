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
- fictional-case teaching exercises (pregnancy timeline, serial growth, surge
  and capacity planning, supply desk) distributed as single-file pages in the
  offline teaching pack (`offline/`);
- a regional calibration layer that fits region-specific growth multipliers
  from aggregate screening summaries with shrinkage toward a global prior.

## What this is not

- **Not a medical device.** No diagnosis, dosing, treatment, or administration
  decisions. Every page in `pages/` and every page of the offline teaching pack
  in `offline/` shows a not-for-clinical-use banner; `tests/disclaimer_visible_test.py`
  checks that the banner is present and visible on each of them.
- **Not clinically validated.** Biological validation: NOT_ESTABLISHED.
  Clinical validation: NOT_ESTABLISHED. Physical validation: UNKNOWN.
- **Not fitted to patient data.** The simulation's exchange and uptake rates
  are synthetic and dimensionless. Some teaching pages also display published
  population summaries in physical units for comparison: the term-oxygen page
  shows published mean umbilical flow and oxygen uptake (mL/kg/min,
  mmol/kg/min), and the gestation-flow page shows published umbilical venous
  flow centiles (mL/min and mL/kg/min). These are summary statistics from the
  cited studies, not fitted to any patient. No patient-level data of any kind
  is collected, stored, or transmitted.
- **Not a substitute** for local protocols, specialist referral, or clinical
  judgment.

## Verification evidence (bounded, synthetic)

Everything in this section is bounded synthetic numerical evidence generated
by an unreleased Verifier candidate. Replay and conservation checks passed for
the tested scenarios. This is not certification or biological or clinical
validation.

Issued under [verifier-standard](https://github.com/TimeLordRaps/verifier)
2.0.0 (alpha release candidate; PyPI latest is 1.5.0 — the pin is deliberate
for the integration trial and disclosed as such).

From v0.2.1 the receipt is issued only from a pinned environment:
verifier-standard at a pinned commit of TimeLordRaps/verifier
(`requirements-evidence.txt`; for v0.3.0 commit
`35a470129428b3622831b969dbdb9c276b762b19`, replacing v0.2.1's `15ccd7cc…`;
both are commits of an unmerged pull request, not a published release),
CPython 3.12, and `cryptography` not installed. The receipt's mechanism digest depends on all
three, so `evidence.py` refuses to write a receipt elsewhere. Every pull
request runs `python evidence.py --check`, which fails if any bound source or
the receipt itself is stale or missing. The v0.2.0 receipt's mechanism digest
could not be reproduced from any published verifier commit, so that receipt's
issuing environment remains unknown.

| Evidence | Digest / result |
|---|---|
| Bounded synthetic evidence receipt (`verification-receipt.json`) | `eaa58c0f8d96ff669f781a5ae0b53c113a4485611680b0b21b5bac441aba2304` — replay PASS, invariants PASS, channels/refinement/shards UNKNOWN (evidence absent, not failures) |
| Generic-run receipt: stage pool tests | `e1563dfe8424c3976c082575a879151854d173e596e9acc1cd285d3add8ef370` — validate OK, reproduce CONTENT_IDENTICAL |
| Generic-run receipt: stage network tests | `db7f65d8548203efffe8c9463eb69080bdeaabdba3cf68faebee6e84301f0416` — validate OK, reproduce CONTENT_IDENTICAL |
| Generic-run receipt: tissue series tests | `0ded02009b5c2e6011fc6e3f289dc6d0289f18cfc3314f47dfbf7183644947fa` — validate OK, reproduce CONTENT_IDENTICAL |

On the synthetic networks in the test suites, the solvers agree with
independent dense matrix-exponential references (scipy `expm`), with maximum
absolute differences at or below 1.3e-13, and conservation balances hold to
1e-9. That is agreement on the tested networks only; solver correctness has
not been independently established.
Adopted model weights are named in `src/parameters.js`, dose-swept in
`tests/parameter_sweep_test.js` and `tests/calibration_sweep_test.py`, and
bound into the receipt above. Anyone can rerun these checks:
`python -B evidence.py --check`, `python -B tests/evidence_test.py`, `node tests/stage_pool_test.js`,
`python -B tests/stage_network_test.py`, `python -B tests/tissue_series_test.py`.

## Data provenance

- **Atlas specimens:** de Bakker et al. (2016) Carnegie reconstructions,
  CC BY-NC-ND 4.0. **No atlas files are included in this repository.**
  Users supply their own authorized copies locally. See `anatomy_sources.md`.
- **Published and derived values bundled in `src/`:** maternal haemoglobin
  centiles (Ohuma et al. 2020), umbilical venous flow centiles (Ozawa et al.
  2023), kidney summaries (Ishiyama et al. 2018, CC BY 4.0 as recorded), brain
  volumes (Kyriakopoulou et al., CC BY 4.0 as recorded), crown-rump length
  statistics for stages 13–18 (Santos et al., CC BY 4.0 as recorded), derived
  statistics of a public fetal brain atlas (no maps), values derived from the
  de Bakker atlas files (counts, boxes, label names; no files), values copied
  from the de Bakker supplement (volumes, section counts), two Kyoto stage 23
  volumes, and published regression coefficients.
  Several of these have licence terms that are still UNKNOWN; each one's
  status and how to confirm it is in the licence register,
  `docs/grounding_sources.md` §15. No record-level dataset is bundled.
- **INTERGROWTH-21st:** only the published equations are used; v0.3.0 removed
  the copied Oxford centile and z-score tables (terms unverified; `src/reference_data.js`
  and `src/serial_growth_chart.js` now compute them from the equations). They can be fetched
  locally into a gitignored folder for comparison (`python -B fetch_sources.py`)
  and are never committed. The removed copy was in the history and the release
  assets up to v0.2.1; this repository starts again at v0.3.0 without them.
- **External grounding candidates** (not bundled): see
  `docs/grounding_sources.md` for verified access terms — LSHTM SSA
  harmonised pipeline (MIT code; records governed), PRISMA (governed), DHS
  (registered access).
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
