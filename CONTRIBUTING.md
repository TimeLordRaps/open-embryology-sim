# Contributing to Open Embryology Sim

Contributions are welcome from software engineers, biostatisticians, embryologists, and clinicians. Code is licensed under Apache-2.0 (`LICENSE`).

## Where Help Is Most Needed

1. **Early-embryo morphometry with dispersion (`G1a` in [docs/grounding_audit.md](docs/grounding_audit.md))**
   - INTERGROWTH-21st starts at 14 weeks, while the atlas specimens are Carnegie stages 13–23 (~weeks 4–8).
   - Beyond [src/stage_replicates.py](src/stage_replicates.py) (stages 13–18), Kyoto Collection volumetric/CRL studies (Shiraishi et al. 2015, Nakashima et al. 2012, Otani et al. 2008) are logged in [docs/grounding_sources.md](docs/grounding_sources.md) §5 as candidates; we need help verifying per-stage `n` and reuse terms (or finding open-access CS19–23 tables with **mean, SD, and `n`**), plus resolving the Table S1 spacing conflict on specimen 836 (`16.55` vs `15 µm`).
2. **Bound-bearing demographic and regional priors ([docs/grounding_sources.md](docs/grounding_sources.md))**
   - [src/regional_calibration.py](src/regional_calibration.py) supports `ScreeningCell(..., sd_velocity=..., sd_size=..., n_effective=...)`, but no external aggregate dataset is bundled yet.
   - Help verifying reuse terms and wiring aggregate tables with uncertainty intervals (e.g., UN IGME, WHO GHO, INTERGROWTH-21st, DHS) is high value.
3. **Physiological bounds on transport/uptake rates (`G11`)**
   - Exchange and uptake rates in [src/stage_network.js](src/stage_network.js) are currently dimensionless/synthetic. Literature-backed envelopes for embryonic tissue diffusivity, interface permeability, and metabolic uptake—with species, stage, and `n` provenance—will turn invented point values into bounded scenario ranges.
4. **Tests, browser accessibility, and documentation**
   - Improving low-end hardware performance in `pages/stage_view.html` and expanding unit/regression coverage in `tests/`.

## Data Governance & Licensing Rules

- **No patient-level data:** This project never accepts, stores, or transmits individual-level clinical records. Regional calibration operates strictly on aggregate summaries with `n >= 20` suppression.
- **Verify terms before bundling:** Do not commit any external table, dataset, or atlas file without documenting its source, access date, and verified redistribution license in [docs/grounding_sources.md](docs/grounding_sources.md).
- **Label uncertainty honestly:** Follow the `B / T / F / S / I / N` epistemic key in [docs/grounding_audit.md](docs/grounding_audit.md). A single transcribed number without dispersion and `n` is `T`, not `B`.

## Pull Request Workflow

1. Branch from `main` (e.g. `feat/...`, `fix/...`, `docs/...`).
2. Keep changes focused and add or update tests in `tests/` for every behavioral change.
3. Run the affected unit tests locally, plus the offline suite if your change touches shared modules:
   ```powershell
   python -B tests/generate_fixtures.py --jobs 4
   python -B tests/run_suite.py --offline --jobs 4
   ```
4. If you add root-level files, update [INDEX.md](INDEX.md) with `python -B build_index.py`.
5. In your PR description, state which tests you ran, what remains `UNKNOWN` or unverified, and any new parameters' epistemic class.
