# Open Embryology Sim

A multiscale computational simulation of human development, built on pinned
Carnegie-stage atlas specimens (stages 13–23) with bounded, independently
checked numerical solvers. Part of the Open-X-Sims family; verification
evidence is issued under [verifier-standard](https://github.com/TimeLordRaps/verifier)
2.0.0 and published to ClaimGarden.

> **Intended home: in-browser on [claimgarden.com](https://claimgarden.com).**
> The ClaimGarden listing is in preparation. This repository and the
> [v0.1.0 release](https://github.com/TimeLordRaps/open-embryology-sim/releases/tag/v0.1.0)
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

## Documentation

- [STAGE_3512.md](STAGE_3512.md) — atlas viewer methods, numerical results, limitations.
- [anatomy_sources.md](anatomy_sources.md) — anatomy source registry and licensing.
- [docs/scenarios.md](docs/scenarios.md) — archived versioned scenario notes.
- [docs/benchmarks.md](docs/benchmarks.md) — the NeurIPS 2026 Virtual Embryo Challenge: species, stages, tasks, evaluation and data rights, and what it can establish.
- [FULL_GOAL.md](FULL_GOAL.md) — the long-term objective (fertilization to neonatal research).

## License

Code: Apache-2.0 (see [LICENSE](LICENSE)). Atlas specimen data is not
included and remains under its own CC BY-NC-ND 4.0 terms.
