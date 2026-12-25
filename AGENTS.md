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
- `offline/` — the offline teaching pack: standalone single-file pages built by `offline_bundle.py` from `pages/`, listed in `offline/index.html` and `offline/SHA256SUMS.txt`.
- `tools/` — `notice.html` (the shared not-for-clinical-use notice) and `apply_notice.py`, the tutorial screenshot pipeline (`tutorial_shots.py`), `reference_values.py` and `zip_install_check.py`.
- Generated scenario fixtures (`src/allocation_*.json`, `src/observation_*.json`) are gitignored outputs of the generators in `src/`; `tests/generate_fixtures.py` builds them. There is no `fixtures/` folder.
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

`--offline` does not start tests whose own file names a browser (Playwright) or a download, and runs every other test with the network switched off: `tests/_offline_guard` makes any connection to another computer fail at once (Python through `sitecustomize`, Node through `NODE_OPTIONS`, in the test and in every process it starts), and proxy variables are removed. A test stopped that way is reported as `SKIP` ("network blocked by --offline"), never `PASS`. One line is printed per test as it finishes (status, seconds, count so far).

Browser tests default to Microsoft Edge (`SIM_TEST_BROWSER=chrome` or `SIM_TEST_BROWSER=bundled` for Playwright Chromium). Never report a `SKIP` as a `PASS`.

The not-for-clinical-use notice lives in one place, `tools/notice.html`. Never edit the copy inside a page: edit `tools/notice.html`, then run `python -B tools/apply_notice.py` (`--check` reports pages that differ). The report generators (`src/*_report.py`) rewrite their page whole and put the notice back themselves; a page regenerated any other way needs `tools/apply_notice.py` again. The report generators read their fixtures from `src/` (build them with `tests/generate_fixtures.py`) and refuse to render when a recorded source digest no longer matches.

If you modify `pages/` or any script a page loads, rebuild `offline/` (every bundle, `offline/index.html` and `offline/SHA256SUMS.txt`; pure Python, byte-for-byte reproducible) and verify:

```powershell
python -B tools/apply_notice.py
python -B offline_bundle.py
python -B tests/offline_bundle_current_test.py
python -B tests/page_links_exist_test.py
python -B tests/disclaimer_visible_test.py
python -B tests/offline_bundle_test.py    # browser
```

`python -B offline_bundle.py --check` reports bundles that differ without writing; `--zip PATH` also writes the pack as one ZIP.

The evidence receipt is re-issued last, after every `src/` and `pages/` change, with verifier-standard pinned in `requirements-evidence.txt` (installed without `cryptography`): `python -B evidence.py`, then `python -B evidence.py --check`, `python -B tests/receipt_freshness_test.py` and `python -B tests/evidence_test.py`. `evidence.py` with no arguments rewrites `verification-receipt.json`; the installed console script for it is `open-embryology-sim-evidence`.

## 4. Key Code Invariants

- **Registry agreement:** Constants in `src/parameters.js` (`balanceTolerance = 1e-9`, `eligibilityChange = 1e-6`, `poissonTailBound = 1e-16`, `poissonMaxTerms = 128`, `maxIntervals = 1024`) must stay synchronized with in-function constants in `src/stage_network.js` and `src/regional_calibration.py` (`MIN_COUNT = 20`, `PRIOR_STRENGTH = 50.0`).
- **Domain guards:** Never silently extrapolate `intergrowth_prior.py` / `intergrowth_size.js` outside `14.0–40.0` weeks or `crl_dating.js` outside `58–105` days / `15–95` mm. Above about 94.22 mm a CRL dates past day 105; `gaFromCrl` then reports the size-equation cross-check SD as `null` rather than extrapolating.
- **No copied INTERGROWTH tables:** `src/reference_data.js` computes centiles from the published equations. The Oxford tables (reuse terms UNKNOWN) may only be fetched into the gitignored `data/` folder by `fetch_sources.py`; never commit them.
- **The de Bakker atlas stays off GitHub:** no GitHub Actions job may download the atlas files. Every job sets `SIM_NO_ATLAS=1` (`tests/_offline_guard` refuses 3dembryo.nl; atlas tests SKIP, atlas-derived files are KEPT OFF by `build_local_data.py`); never remove it or add a job without it. Atlas files are read only on the user's own computer.
- **Values whose licence is not cleared stay out:** values derived from the de Bakker atlas and its thesis supplement, from the CHN brain atlas, the Sarris 2012 limits and the Italy/Norway flow rows live only in the gitignored `data/derived/`, built by `build_local_data.py` and pinned by SHA-256 in `src/derived_registry.js` (`src/derived.js`, `src/local_data.py`). Never commit them back into `src/`, receipts or docs; code reads them through `derived(...)` / `derived_json(...)`, and a missing file is a notice or a SKIP, never a silent fallback value. The same holds for grid sizes, counts and results computed from those files, in code and in tests: read a grid size from the file's own header (`src/amira_header.py`; for the CHN maps `src/brain_grid.js`, or `data/derived/chn_grid.js` before a map is loaded), compare an exact result with a SHA-256 pin (`check_pin` in `src/local_data.py`) and a result checked within a tolerance with a value read from `data/derived/`. A built file that records the SHA-256 of the script that made it (for example `atlas_spacing.js`) must be re-pinned when that script changes.
- **Privacy & suppression:** `ScreeningCell` rows with `n < MIN_COUNT` (`20`) must remain suppressed and never fitted.
- **Determinism & digests:** Parameter packs and receipts use canonical JSON (`sort_keys=True`, compact separators) and SHA-256 digests. Update tests when adding sealed fields.
