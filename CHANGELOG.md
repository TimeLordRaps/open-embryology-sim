# Changelog

All notable changes to `open-embryology-sim` are documented in this file.

## [0.2.1] - 2026-12-17

- Apply the published [Rousian corrigendum](https://doi.org/10.1093/humrep/des135). At day 70 the age-fit estimate is 3.641 cm³, not 1.450 cm³. The nine sampled CRL-fed/age-fit ratios are 0.610–0.991; the old >2× divergence and the claimed CS23 agreement are withdrawn.
- Reject invalid morphometry metadata, negative summary means, and nonfinite dating-interval multipliers. Local imports do not verify license rights.
- Prevent duplicate or overlapping age bands from inflating calibration counts; labels are compared after normalizing dashes, case, spacing and day/week units. Use one independently supplied validation panel for both models; fit error no longer drives adoption, and the gate rechecks both packs' seals.
- Save and reload packs with `pack_to_json` / `pack_from_json`. A reloaded pack can be the incumbent again; its recorded bands and means stay self-reported, so validation panels must still avoid them. Malformed, edited, nonfinite or unsealed packs are refused.
- v0.2.0 packs load read-only through `load_legacy_pack` and must be refit before they can be adopted or compared. See [docs/migration_v0.2.1.md](docs/migration_v0.2.1.md).
- The evidence receipt is now checked in CI on every pull request; a tracked source changed without regenerating the receipt fails `python evidence.py --check`.
- Clarify ClaimGarden status and the distinction between raw datasets and embedded reference tables. Specimen 836's source-spacing discrepancy remains unresolved. This release does not establish clinical validity.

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
