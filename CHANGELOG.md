# Changelog

All notable changes to `open-embryology-sim` are documented in this file.

## [0.2.0] - 2026-12-16

### Added
- **Early-embryo volume prior & local authorized loader** (`src/embryo_volume_prior.py`, `tests/embryo_volume_prior_test.py`): Implements Rousian et al. (2010) first-trimester Embryonic Volume regression equations (`40–90` days, `EPISTEMIC_CLASS = "T"`) and `load_authorized_morphometry_json()` so users can validate and load their own authorized summary tables without bundling restricted datasets.
- **Dimensionless transport bounds** (`src/transport_bounds.py`, `tests/transport_bounds_test.py`): Parameterizes compartment exchange/uptake via Damköhler number (`Da`) and dimensionless residence time (`tau`) with literature-bounded envelopes (`EPISTEMIC_CLASS = "S"`) from Rodesch et al. (1992) / Jauniaux & Burton and Chernyavsky et al. (2010) / Pearce et al. (2016), leaving `src/stage_network.js` and its `verifier-standard` receipts untouched.
- **Cross-study consistency & contradiction tests** (`tests/cross_study_consistency_test.py`): Documents and tests the `1.53×–2.49×` volume divergence between INTERGROWTH-21st `meanCrl(GA)` and Rousian (2010) `EV(GA)`, as well as the CS23 comparison against Nakashima et al. (2012) fixed Kyoto MR microscopy (`1.357` vs `1.450 cm³`).
- **Contributor & project governance:** `AGENTS.md`, `CONTRIBUTING.md`, `CITATION.cff`, and `.github/ISSUE_TEMPLATE/` forms.
- **Expanded grounding registry & audit** (`docs/grounding_audit.md`, `docs/grounding_sources.md` §5–§14): Added Kyoto Collection series (Shiraishi 2015 CC BY-NC-ND 4.0 `n=101`, Nakashima 2012, Hirose 2012, Otani 2008, Nishimura 1968, Yamada 2004/2007), UN IGME (`CC BY 3.0 IGO`), WHO GHO OData (`CC BY 4.0`), Sarris et al. (2012) ultrasound repeatability, PMC7788439 (`n=3,502`), *PLOS ONE* CS14–23 candidate, Rotterdam Predict Study, and Belle et al. (2017) 3DISCO atlas.

### Changed
- **Regional calibration interval honesty** (`src/regional_calibration.py`, `tests/regional_calibration_test.py`): Added `sd_velocity`, `sd_size`, `n_effective`, `velocity_interval_kind`, and `size_interval_kind` (`prior_only`, `floored_assumption`, `between_cell_proxy`, `pooled_within_cell`), plus `_shrunk_pooled_estimate` so `PRIOR_STRENGTH` does not artificially narrow within-cell intervals.
- **CRL dating SD disagreement propagation** (`src/crl_dating.js`, `tests/crl_dating_test.js`): `gaFromCrl`, `datingInterval`, and `laterSizeZ` now propagate the ~9% discrepancy between `sdGa` and `sdCrl / slope` via `sdFromCrl`, `sdDisagreement`, `envelopeLow`/`envelopeHigh`, and `zIfOlderEnvelope`/`zIfYoungerEnvelope`.
- **Parameter epistemic metadata** (`src/parameters.js`, `tests/parameter_sweep_test.js`): Added `epistemicClass` (`N` / `I`) to every registered constant.
- **README** (`README.md`): Added `Next research directions` for embryologists, perinatal epidemiologists, and biophysicists.

## [0.1.0] - 2026-12-15

- Initial public release with bounded numerical solvers, `verifier-standard` receipts, offline clinic pack, and Carnegie-stage anatomy studio.
