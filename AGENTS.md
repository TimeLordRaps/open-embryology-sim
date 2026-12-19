# AGENTS.md

Guidance for AI coding agents and automated contributors working in `open-embryology-sim`.

## 1. Honest Boundaries (Non-Negotiable)

- **Not a medical device.** Nothing in this repository supports clinical diagnosis, dosing, treatment, or administration decisions.
- **Validation status:** Biological validation is `NOT_ESTABLISHED`. Clinical validation is `NOT_ESTABLISHED`. Physical validation is `UNKNOWN`. Do not weaken or remove these disclosures in `README.md`, `docs/transparency.md`, or `pages/`.
- **No governed or patient-level data:** Never commit de Bakker et al. (2016) atlas files (CC BY-NC-ND 4.0), patient-level records, or external datasets whose redistribution terms are unverified in [docs/grounding_sources.md](docs/grounding_sources.md).
- **Epistemic discipline:** Follow [docs/grounding_audit.md](docs/grounding_audit.md). Distinguish:
  - `B`: bound-bearing external source (dispersion + `n`)
  - `T`: transcribed single value / centile without `n`
  - `F`: floored or assumed interval width
  - `S`: scenario range across assumptions (not a CI)
  - `I`: invented / model choice
  - `N`: numerical solver / precision gate (grounded by convergence or residual sweeps)
  Never present `T`, `F`, `S`, or `I` quantities as empirical confidence intervals.

## 2. Repository Layout

- `src/` — JavaScript and Python simulation, calibration, and reference modules (`parameters.js`, `regional_calibration.py`, `crl_dating.js`, `intergrowth_size.js`, `intergrowth_prior.py`, `stage_network.js`, `stage_replicates.py`, `uva_chapter.py`, etc.).
- `tests/` — Node (`*_test.js`) and Python (`*_test.py`) test suites, orchestrated by `tests/run_suite.py` and `tests/generate_fixtures.py`.
- `pages/` — HTML entry points for the anatomy studio and teaching exercises.
- `offline/` — the offline teaching pack: standalone single-file pages built by `offline_bundle.py`.
- `fixtures/` — Shared JSON fixtures required by `src/` and `tests/`.
- `docs/` — [grounding_audit.md](docs/grounding_audit.md), [grounding_sources.md](docs/grounding_sources.md), [transparency.md](docs/transparency.md), [scenarios.md](docs/scenarios.md), [benchmarks.md](docs/benchmarks.md).
- `receipts/` & `verification-receipt.json` — bounded synthetic numerical evidence from an unreleased `verifier-standard` 2.0.0 candidate (not certification or biological or clinical validation).

## 3. Running Tests and Checks

Run individual tests from the repo root:

```powershell
node tests/parameter_sweep_test.js
node tests/crl_dating_test.js
python -B tests/regional_calibration_test.py
python -B tests/calibration_panel_test.py
python -B tests/calibration_sweep_test.py
```

Run the offline suite (no browser, no network):

```powershell
python -B tests/generate_fixtures.py --jobs 4
python -B tests/run_suite.py --offline --jobs 4
```

Browser tests default to Microsoft Edge (`SIM_TEST_BROWSER=chrome` or `SIM_TEST_BROWSER=bundled` for Playwright Chromium). Never report a `SKIP` as a `PASS`.

If you modify `pages/` or bundled scripts, rebuild `offline/` and verify:

```powershell
python -B offline_bundle.py pages/pregnancy.html pages/allocation.html `
  pages/serial_growth.html pages/anatomy.html pages/cohort.html pages/surge.html `
  pages/capacity.html pages/index.html pages/research.html `
  pages/term_oxygen.html pages/gestation_flow.html
python -B tests/offline_bundle_test.py
```

## 4. Key Code Invariants

- **Registry agreement:** Constants in `src/parameters.js` (`balanceTolerance = 1e-9`, `eligibilityChange = 1e-6`, `poissonTailBound = 1e-16`, `poissonMaxTerms = 128`, `maxIntervals = 1024`) must stay synchronized with in-function constants in `src/stage_network.js` and `src/regional_calibration.py` (`MIN_COUNT = 20`, `PRIOR_STRENGTH = 50.0`).
- **Domain guards:** Never silently extrapolate `intergrowth_prior.py` / `intergrowth_size.js` outside `14.0–40.0` weeks or `crl_dating.js` outside `58–105` days / `15–95` mm. Above about 94.22 mm a CRL dates past day 105; `gaFromCrl` then reports the size-equation cross-check SD as `null` rather than extrapolating.
- **No copied INTERGROWTH tables:** `src/reference_data.js` computes centiles from the published equations. The Oxford tables (reuse terms UNKNOWN) may only be fetched into the gitignored `data/` folder by `fetch_sources.py`; never commit them.
- **Privacy & suppression:** `ScreeningCell` rows with `n < MIN_COUNT` (`20`) must remain suppressed and never fitted.
- **Determinism & digests:** Parameter packs and receipts use canonical JSON (`sort_keys=True`, compact separators) and SHA-256 digests. Update tests when adding sealed fields.
