# Open Embryology Sim

A multiscale computational simulation of human development, built on pinned
Carnegie-stage atlas specimens (stages 13–23) with bounded, independently
checked numerical solvers. Part of the Open-X-Sims family; verification
evidence is issued under [verifier-standard](https://github.com/TimeLordRaps/verifier)
2.0.0 and published to ClaimGarden.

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

**Verification suites.** Tests are tiered: `fast` (Node unit tests +
non-browser Python tests; the CI gate) and `browser` (Playwright-driven
suites). Run everything with the tiered runner:

```powershell
python -B run_tests.py --tier fast      # CI gate, ~450 tests
python -B run_tests.py --tier browser   # Playwright suites (slow)
python -B run_tests.py --tier fast --pattern stage_pool   # single test
```

GitHub Actions runs the fast tier on every push/PR and the browser tier
nightly. Key suites individually:

```powershell
node tests/stage_pool_test.js
python -B tests/tissue_series_test.py
python -B tests/stage_network_test.py
python -B tests/evidence_test.py
```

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
| `docs/` | Archived scenario notes (`scenarios.md`) |
| `snapshots/`, `scratch/`, `generated/` | Gitignored working material (preserved on disk) |

[INDEX.md](INDEX.md) maps every root-level file by family (regenerate with
`python -B build_index.py`). Generated `allocation_*` / `observation_*`
scenario outputs remain at the root because tracked tests read them by bare
filename; they are regenerable from the corresponding sources.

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
- [FULL_GOAL.md](FULL_GOAL.md) — the long-term objective (fertilization to neonatal research).

## License

Code: Apache-2.0 (see [LICENSE](LICENSE)). Atlas specimen data is not
included and remains under its own CC BY-NC-ND 4.0 terms.
