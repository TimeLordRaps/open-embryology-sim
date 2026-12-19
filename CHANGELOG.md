# Changelog

All notable changes to `open-embryology-sim` are documented in this file.

## [0.3.0] - Unreleased

Not yet released or tagged. At release, replace `Unreleased` with the date and set the same `date-released` in `CITATION.cff`.

### Removed
- **Copied INTERGROWTH-21st centile tables.** `src/reference_data.js` no longer bundles the 243 head circumference, abdominal circumference and femur length 10th/50th/90th centile values copied from the University of Oxford PDF tables, whose reuse terms are UNKNOWN. It computes the same rows at load time from the published equations (Papageorghiou et al., *Lancet* 2014, Table 2), which reproduce all 243 values within 0.0726 mm. Varied starting profiles and the pregnancy-page chart therefore use unrounded equation values; differences from the printed tables are below 0.073 mm. The old copy remains in git history and in the v0.1.0 to v0.2.1 release assets. `src/verify_reference.py` is replaced by the step below.

### Added
- **Optional table cross-check** (`fetch_sources.py`, `src/local_data.py`, `tests/intergrowth_tables_test.py`), following open-perinatal-sim: downloads the Oxford PDFs, checks their pinned SHA-256s, extracts the three centile columns, checks the extracted table's pinned digest and writes it to the gitignored `data/` folder. The test compares the equations with the tables and is a SKIP, never a PASS, when they are absent (`SIM_REQUIRE_LOCAL_DATA=1` makes it a FAIL in `tests/run_suite.py`).
- **Licence register** (`docs/grounding_sources.md` §15) for every value bundled in `src/`: maternal haemoglobin centiles (Ohuma 2020, Table 3), umbilical venous flow centiles (Ozawa 2023, Tables 2–4), Ishiyama 2018 kidney summaries, derived fetal brain atlas statistics, and the atlas maps that `brain_weeks.py` reads at run time. Licences not recorded in the repository are marked UNKNOWN with how to confirm them.
- Class **N** (numerical solver or precision gate) in the epistemic key of `docs/grounding_audit.md` and the README, matching `AGENTS.md` and `src/parameters.js`. Audit rows G13 to G16 cover `src/transport_bounds.py` and `src/early_crl_bounds.py`; G1a is marked partly closed (stages 13–18) and G6a addressed for crown-rump length.

### Fixed
- `sizeCentile` accepted inherited property names (`"toString"`, `"__proto__"`, `"valueOf"`, `"constructor"`) as centiles and returned NaN; it now accepts own keys only. `compareTable` reported a difference of 0 for an empty table or NaN cells; both are now refused. Python `size_z` read `True` as 1 mm; booleans are refused, as in JavaScript.
- `sizeZ` / `size_z` refuse a z-score beyond ±6 with a message suggesting a units check (millimetres, not centimetres). `early_crl_bounds.stages_consistent_with` refuses a length far outside every stage band that would fit once converted, with the same hint.
- `gaFromCrl(95)` dates to 105.40 days, past the CRL size equations' 105-day range. Above about 94.22 mm the size-equation cross-check SD, the SD disagreement and the dating envelope are now `null` instead of extrapolated (`sizeEquationsInRange: false`).
- `docs/transparency.md`: no longer says "none bundled", "all rates are synthetic and dimensionless" (teaching pages show published means in mL/kg/min) or that every "clinic page" carries the disclaimer; the not-for-clinical-use banner is checked by `tests/disclaimer_visible_test.py`. "Clinic pack" is renamed "offline teaching pack" in the docs.

### Changed
- `src/transport_bounds.py`: the pO2 attribution (Rodesch 1992 / Jauniaux & Burton) is marked unverified (`attribution_status = "UNKNOWN"`); a reviewer recalls the values from Jauniaux et al. 2000, which could not be checked. The diffusivity and permeability low/high widths have no recorded source and are labelled class I; the pO2 widths are mean ± 1 SD (class T), not confidence intervals.
- `src/embryo_volume_prior.py`: the 2–70 mm CRL operating range is labelled class I (no recorded source).
- `src/allocation_worker.js` and `src/allocation_snapshot.js` were rebuilt; the worker embeds the equation module instead of the table text.
- The evidence receipt is re-issued with verifier-standard pinned at `35a470129428b3622831b969dbdb9c276b762b19` (`requirements-evidence.txt`).
- Version 0.3.0 in `pyproject.toml` and `CITATION.cff` (release date to be set at release).

## [0.2.1] - 2026-12-17

- Apply the published [Rousian corrigendum](https://doi.org/10.1093/humrep/des135). At day 70 the age-fit estimate is 3.641 cm³, not 1.450 cm³. The nine sampled CRL-fed/age-fit ratios are 0.610–0.991; the old >2× divergence and the claimed CS23 agreement are withdrawn.
- Reject invalid morphometry metadata, negative summary means, and nonfinite dating-interval multipliers. Local imports do not verify license rights.
- Prevent duplicate or overlapping age bands from inflating calibration counts; labels are compared after normalizing dashes, case, spacing and day/week units. Use one independently supplied validation panel for both models; fit error no longer drives adoption, and the gate rechecks both packs' seals.
- Save and reload packs with `pack_to_json` / `pack_from_json`. A reloaded pack can be the incumbent again; its recorded bands and means stay self-reported, so validation panels must still avoid them. Malformed, edited, nonfinite or unsealed packs are refused.
- v0.2.0 packs load read-only through `load_legacy_pack` and must be refit before they can be adopted or compared. See [docs/migration_v0.2.1.md](docs/migration_v0.2.1.md).
- The evidence receipt is now checked in CI on every pull request; a tracked source changed without regenerating the receipt fails `python evidence.py --check`.
- Public wording now describes `verification-receipt.json` as bounded synthetic numerical evidence generated by an unreleased verifier-standard 2.0.0 candidate, not a certificate and not biological or clinical validation (README, AGENTS.md, docs/transparency.md, evidence.py). Solver agreement with matrix-exponential references is stated as agreement on the tested synthetic networks, not established correctness, including in the receipt's own scope text; the receipt was regenerated through the evidence pipeline with the same pinned verifier. `python evidence.py --check` now also fails when the receipt's scope or falsification statement differs from the one declared in evidence.py.
- Clarify ClaimGarden status and the distinction between raw datasets and embedded reference tables. Specimen 836's source-spacing discrepancy remains unresolved. This release does not establish clinical validity.
- Keep Node 24's Maglev optimizer from mixing up follow-up averages in `src/allocation_sequential.js` (#15). Two hot loops were restructured so the optimizer no longer miscompiles them; the arithmetic is unchanged and `src/allocation_worker.js` was rebuilt from it.
- Add `src/early_crl_bounds.py` and [docs/early_crl_bounds.md](docs/early_crl_bounds.md) (#32): crown-rump length for Carnegie stages 13 to 18 from Santos et al. (*eLife* 88584), with per-stage n, a t-based 95% interval for the mean, a chi-square 95% interval for the SD, and a 95% band for one more embryo, in millimetres. With n = 4 that band is 1.82 times as wide as mean ± 1.96 SD. Stages 19 to 23 are still uncovered. The offline test runs in fast CI; the check against the source supplement needs network access and runs in browser CI.
- Make the roster browser test cancel its search deterministically and check that the original schedules survive the cancel, which removes its intermittent "element was detached" failures (#31).
- Link the three pages that were missing from the Review access menu, so every page is reachable from `index.html`, with a new `tests/page_links_test.py` (#18). The offline pack is not rebuilt in this release.
- `tests/uva_chapter_test.py` now refuses copies of the 45-page chapter whose cover lacks the repository name or the download date (#17).

## [0.2.0] - 2026-12-16

### Added
- **Early-embryo volume prior & local authorized loader** (`src/embryo_volume_prior.py`, `tests/embryo_volume_prior_test.py`): Implements Rousian et al. (2010) first-trimester Embryonic Volume regression equations (`40–90` days, `EPISTEMIC_CLASS = "T"`) and `load_authorized_morphometry_json()` so users can validate and load their own authorized summary tables without bundling restricted datasets.
- **Dimensionless transport bounds** (`src/transport_bounds.py`, `tests/transport_bounds_test.py`): Parameterizes compartment exchange/uptake via Damköhler number (`Da`) and dimensionless residence time (`tau`) with literature-bounded envelopes (`EPISTEMIC_CLASS = "S"`) from Rodesch et al. (1992) / Jauniaux & Burton and Chernyavsky et al. (2010) / Pearce et al. (2016), leaving `src/stage_network.js` and its `verifier-standard` receipts untouched.
- **Cross-study checks:** The original numerical comparisons were superseded by the v0.2.1 correction above.
- **Contributor & project governance:** `AGENTS.md`, `CONTRIBUTING.md`, `CITATION.cff`, and `.github/ISSUE_TEMPLATE/` forms.
- **Expanded grounding registry & audit** (`docs/grounding_audit.md`, `docs/grounding_sources.md` §5–§14): Added Kyoto Collection series (Shiraishi 2015 CC BY-NC-ND 4.0 `n=101`, Nakashima 2012, Hirose 2012, Otani 2008, Nishimura 1968, Yamada 2004/2007), UN IGME (`CC BY 3.0 IGO`), WHO GHO OData (`CC BY 4.0`), Sarris et al. (2012) ultrasound repeatability, PMC7788439 (`n=3,502`), *PLOS ONE* CS14–23 candidate, Rotterdam Predict Study, and Belle et al. (2017) 3DISCO atlas.

### Changed
- **Regional calibration interval honesty** (`src/regional_calibration.py`, `tests/regional_calibration_test.py`): Added `sd_velocity`, `sd_size`, `n_effective`, `velocity_interval_kind`, and `size_interval_kind` (`prior_only`, `floored_assumption`, `between_cell_proxy`, `pooled_within_cell`), plus `_shrunk_pooled_estimate` so `PRIOR_STRENGTH` does not artificially narrow within-cell intervals.
- **CRL dating SD disagreement propagation** (`src/crl_dating.js`, `tests/crl_dating_test.js`): `gaFromCrl`, `datingInterval`, and `laterSizeZ` now propagate the ~9% discrepancy between `sdGa` and `sdCrl / slope` via `sdFromCrl`, `sdDisagreement`, `envelopeLow`/`envelopeHigh`, and `zIfOlderEnvelope`/`zIfYoungerEnvelope`.
- **Parameter epistemic metadata** (`src/parameters.js`, `tests/parameter_sweep_test.js`): Added `epistemicClass` (`N` / `I`) to every registered constant.
- **README** (`README.md`): Added `Next research directions` for embryologists, perinatal epidemiologists, and biophysicists.

## [0.1.0] - 2026-12-15

- Initial public release with bounded numerical solvers, `verifier-standard` receipts, offline clinic pack, and Carnegie-stage anatomy studio.
