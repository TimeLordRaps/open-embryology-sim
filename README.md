# Open Embryology Sim

A multiscale computational simulation of human development, built on pinned
Carnegie-stage atlas specimens (stages 13–23) with bounded, independently
checked numerical solvers. Part of the Open-X-Sims family; verification
evidence is issued under [verifier-standard](https://github.com/TimeLordRaps/verifier)
2.0.0 and available in this repository.

> **Intended home: in-browser on [claimgarden.com](https://claimgarden.com).**
> The ClaimGarden listing is in preparation. This repository and the
> [latest release](https://github.com/TimeLordRaps/open-embryology-sim/releases/latest)
> (including the 1.2 MB offline clinic pack) are made freely available ahead
> of that listing, in case some good comes from it sooner. Everything runs
> locally in your browser — no account, server, or install required.

> **Honest boundary.** All rates are synthetic and dimensionless. Results are
> numerical identities on scenarios, not measured metabolism. Biological and
> clinical validation are **NOT_ESTABLISHED**; physical validation is
> **UNKNOWN**. Nothing here supports diagnosis, dosing, treatment, or
> administration decisions. See [STAGE_3512.md](STAGE_3512.md) for methods
> and limitations.

## Quickstart

**Offline clinic pack (no install, no internet).** Copy the `offline/` folder
to a laptop or USB stick and open `offline/index.html` in any modern browser.
Eleven single-file pages (pregnancy timeline, serial growth, surge exercise,
anatomy studio, and more) run standalone. Rebuild with:

```powershell
python -B offline_bundle.py pages/pregnancy.html pages/allocation.html `
  pages/serial_growth.html pages/anatomy.html pages/cohort.html pages/surge.html `
  pages/capacity.html pages/index.html pages/research.html `
  pages/term_oxygen.html pages/gestation_flow.html
python -B tests/offline_bundle_test.py
```

**Atlas viewer.** Open `pages/stage_view.html` in a browser and add authorized
atlas label files (`.am`) one at a time. Atlas files are **not** included in
this repository: the de Bakker et al. (2016) reconstructions are
CC BY-NC-ND 4.0 — see [anatomy_sources.md](anatomy_sources.md) for terms and
the local-file workflow.

**Verification suites.** Single tests run from the repository root:

```powershell
node tests/stage_pool_test.js
python -B tests/tissue_series_test.py
python -B tests/stage_network_test.py
python -B tests/evidence_test.py
```

The whole suite (about 600 Node and Python tests) runs with one command. First
build the generated scenario fixtures (`allocation_*`, `observation_*`,
`middle_*` JSON in `src/`, git-ignored; the first build takes a while):

```powershell
python -B tests/generate_fixtures.py          # builds what is missing, in dependency order
python -B tests/run_suite.py                  # PASS / FAIL / SKIP for every test
python -B tests/run_suite.py --offline        # leave out browser and network tests
python -B tests/run_suite.py -k stage_pool    # only matching test files
```

A test is reported as SKIP, never PASS, when it cannot run for a reason outside
the code: no browser, a missing third-party package, no network, atlas files
not supplied (`--atlas`), or a fixture not yet built. Browser tests use
Microsoft Edge by default; set `SIM_TEST_BROWSER=chrome`, or
`SIM_TEST_BROWSER=bundled` for Playwright's own Chromium, to run them elsewhere.
`evidence.py` needs `verifier-standard` 2.x (`pip install .[evidence]`), which is
not on PyPI yet.

## Repository layout

| Path | Contents |
|---|---|
| `pages/` | HTML entry points (viewer, clinic pages) |
| `src/` | JavaScript and Python sources |
| `tests/` | Node and Python test suites (run via `run_tests.py` tiers) |
| `fixtures/` | Shared JSON fixtures required by both `src/` and `tests/` |
| `offline/` | Single-file clinic bundles + pack index |
| `receipts/` | verifier-standard generic-run receipt bundles |
| `research/` | ClaimGarden seed claims and study notes |
| `docs/` | Scenario notes, grounding sources and external benchmark records |
| `snapshots/`, `scratch/`, `generated/` | Gitignored working material (preserved on disk) |

[INDEX.md](INDEX.md) maps every root-level file by family (regenerate with
`python -B build_index.py`). Generated `allocation_*` / `observation_*`
scenario outputs are written next to their generators in `src/` and are
git-ignored; `tests/generate_fixtures.py` rebuilds them.

## Verification evidence

- `verification-receipt.json` — SIM domain certificate (verifier-standard
  2.0.0): transition replay and conservation invariants PASS; channels,
  refinement, and shards UNKNOWN (evidence absent, not failures).
- `receipts/stage_pool`, `receipts/stage_network`, `receipts/tissue_series` —
  generic-run receipts; each validates and reproduces byte-identically via
  `vstd validate` / `vstd reproduce --rerun`.
- `research/claimgarden_seeds/` — three bounded seed claims with canonical
  hashes and epistemic status fields.

## Next research directions

Domain specialists (embryologists, perinatal epidemiologists, and
developmental biophysicists) can move the simulator forward fastest by
targeting the open grounding gaps tracked in
[docs/grounding_audit.md](docs/grounding_audit.md):

1. **Close the early-embryo morphometry gap (`G1a`, Carnegie stages 13–23).**
   Fetal standards such as INTERGROWTH-21st start at 14 weeks, whereas the
   atlas reconstructions cover weeks 4–8 (Carnegie stages 13–23). Beyond
   stages 13–18 ([src/stage_replicates.py](src/stage_replicates.py)),
   Kyoto Collection volumetric and CRL studies (Shiraishi et al. 2015,
   Nakashima et al. 2012, Otani et al. 2008) are now queued in
   [docs/grounding_sources.md](docs/grounding_sources.md) §5; we still need
   full-text per-stage `n` and verified reuse terms (or open-access
   equivalents) for CS13–23, plus resolution of the CS13 specimen 836 spacing
   discrepancy (`16.55` vs `15 µm`). Neither value is a resolved absolute calibration. For the same voxel grid, the higher spacing changes depth and volume by 10.3%; report these as separate scenarios, not confidence bounds.
2. **Ground dimensionless transport/uptake rates in physiological envelopes (`G11`).**
   Compartment exchange and uptake rates in
   [src/stage_network.js](src/stage_network.js) are currently synthetic and
   dimensionless. Literature-backed ranges for first-trimester embryonic
   oxygen tension, tissue diffusivity, interface permeability, and
   histiotrophic/metabolic uptake (weeks 4–10, with `n` and species caveats)
   will turn invented point rates into bounded scenario envelopes (`S`/`B`).
3. **Wire bound-bearing aggregate demographic priors (`docs/grounding_sources.md`).**
   [src/regional_calibration.py](src/regional_calibration.py) supports
   federated aggregate calibration (`n >= 20` suppression, within-cell SD, and
   effective sample size `n_effective`) with zero patient-level data. Adoption compares both packs on a separate validation panel. Disjoint age bands alone do not prove independent participants. No
   external aggregate dataset is bundled yet. Verifying reuse terms and
   integrating aggregate regional tables with uncertainty intervals (e.g.
   UN IGME, WHO GHO, INTERGROWTH-21st, LSHTM SSA, PRISMA, DHS) is high value.
4. **Anchor longitudinal ultrasound repeatability & error-correlation knobs.**
   Multi-visit forecast exercises in [docs/scenarios.md](docs/scenarios.md)
   sweep dimensionless inter-visit error correlation (`[-1, 1]`) and persistence
   parameters; published scan–rescan reproducibility studies with `n` can
   anchor default operating bands.

See [CONTRIBUTING.md](CONTRIBUTING.md) for data-governance rules and PR
workflow.

## Documentation

- [STAGE_3512.md](STAGE_3512.md) — atlas viewer methods, numerical results, limitations.
- [anatomy_sources.md](anatomy_sources.md) — anatomy source registry and licensing.
- [docs/grounding_audit.md](docs/grounding_audit.md) — epistemic classification (`B/T/F/S/I`) and open grounding gaps.
- [docs/grounding_sources.md](docs/grounding_sources.md) — candidate external sources and verified access terms.
- [docs/transparency.md](docs/transparency.md) — public disclosure, verification receipts, and known limitations.
- [docs/scenarios.md](docs/scenarios.md) — archived versioned scenario notes.
- [docs/benchmarks.md](docs/benchmarks.md) — the NeurIPS 2026 Virtual Embryo Challenge: species, stages, tasks, evaluation and data rights, and what it can establish.
- [CONTRIBUTING.md](CONTRIBUTING.md) & [AGENTS.md](AGENTS.md) — contributor and agent guidelines.
- [FULL_GOAL.md](FULL_GOAL.md) — the long-term objective (fertilization to neonatal research).

## License

Code: Apache-2.0 (see [LICENSE](LICENSE)). Atlas specimen data is not
included and remains under its own CC BY-NC-ND 4.0 terms.
