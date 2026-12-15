# VSTD Generic Run Receipt — EMBRYO-TISSUE-000001

> **Canonical Digest:** `0ded02009b5c2e6011fc6e3f289dc6d0289f18cfc3314f47dfbf7183644947fa`
> **Schema:** `VSTD-1` (`receipt_kind=generic_computational_run`)
> **Execution Outcome:** `COMPLETED`

---

## 1. Declared Claim

- **Title:** Tissue series, pool, replenished-liver, and finite-supply scenarios compute over the six atlas specimens
- **Statement:** The recorded command ran tissue_series_test.py over the six pinned atlas specimens (stages 13, 15, 16, 17, 18, 23), printing per-specimen grid counts, closed-pool balances, replenished-liver scenarios, and finite-supply scenarios. An explicit rerun can compare the captured stdout bytes.
- **Scope:** Scenario computation over pinned atlas inputs with synthetic dimensionless rates. Balances are internal-consistency checks; the scenarios do not measure embryonic metabolism and must not be read as individual developmental trajectories.
- **Falsification condition:** A vstd reproduce --rerun stdout mismatch falsifies byte-identical reproducibility for that rerun. Any missing specimen row or balance outside the printed values falsifies the recorded claim.

### Bounded Limitations
- Atlas inputs are pinned local files; their redistribution terms are inventoried separately and are not granted by this receipt.
- All rates are hypothetical and dimensionless.

---

## 2. What Was and Was Not Checked (distinct claims — not flattened)

| Claim | Value |
| :--- | :--- |
| Execution completed (exit 0, no missing declared inputs) | `True` |
| Output digests recorded (all declared outputs hashed) | `True` |
| All declared artifacts present | `True` |

### Evaluator Claims (local, reference-computed unless noted)
_(no evaluator claims declared)_

### External Evaluation Evidence (explicit, non-authoritative slot)
_(no external evaluation evidence declared — this run makes no claim about any external score, leaderboard, or organizer report)_

---

## 3. Source State

- **Repository:** `local/open-embryology-sim`
- **Git commit:** `NOT_A_GIT_REPO`
- **Branch:** `UNKNOWN` (dirty: `False`)
- **Dirty files:** `[]`

## 4. Execution Record

- **Command:** `C:\Users\tyler\miniforge3\python.exe -B vstd_capture.py tissue_series_stdout.txt -- C:\Users\tyler\miniforge3\python.exe -B tests/tissue_series_test.py`
- **CWD:** `.`
- **Exit code:** `0`
- **Determinism declared:** `UNKNOWN`
- **Stdout SHA-256:** `09f7108be0ff0e3846dc9ce89cffcd4b552a7d0ae99102955d4456403b0a8f06`
- **Stderr SHA-256:** `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`

## 5. Declared Inputs

| Path | Role | Status | SHA-256 (prefix) | Bytes |
| :--- | :--- | :--- | :--- | :--- |
| `tests/tissue_series_test.py` | entrypoint_source | present | `01125b957c81f11a` | 17708 |
| `vstd_capture.py` | entrypoint_source | present | `a5484f2316426438` | 847 |
| `src/sequence_grids.js` | primary_input | present | `07379766f5f31d05` | 5429 |
| `src/intermediate_grids.js` | primary_input | present | `167fb067afda5350` | 5531 |
| `pages/stage_view.html` | primary_input | present | `fb1f9a3c0d8b01ca` | 76179 |
| `src/specimen3512.js` | primary_input | present | `8d188691f9f8e420` | 119434 |
| `src/stage_network.js` | primary_input | present | `1557829452558f15` | 38018 |
| `src/atlas_spacing.js` | primary_input | present | `5bd8557c824b746d` | 40646 |
| `src/contact_lens.js` | primary_input | present | `7261bd8eccdeeaf8` | 17229 |
| `src/contact_locator.js` | primary_input | present | `ad57468a11fd3c97` | 3711 |
| `src/contact_replay.js` | primary_input | present | `82f2b88c6a7cdc76` | 94071 |
| `src/contact_stages.js` | primary_input | present | `171cc1cb30de6799` | 10236 |
| `src/contact_volume.js` | primary_input | present | `e294aff179c5f6d0` | 1581 |
| `src/extent_forecast.js` | primary_input | present | `d49233e8833f955d` | 7273 |
| `src/face_history.js` | primary_input | present | `4c12c646bc3d153e` | 4896 |
| `src/guided_catalog.js` | primary_input | present | `e756a898a62f625c` | 2382 |
| `src/guided_middle.js` | primary_input | present | `fb8682aca2cc9aab` | 1265 |
| `src/intermediate_sample.js` | primary_input | present | `8a004cdc1adbd42e` | 2985 |
| `src/label_surface.js` | primary_input | present | `364ea1fb038e7c72` | 11033 |
| `src/landmark.js` | primary_input | present | `36d6c63e1686fd28` | 27614 |
| `src/middle_components.js` | primary_input | present | `c96aa25a74dffa56` | 3492 |
| `src/middle_index.js` | primary_input | present | `6978dd1884c7bede` | 6620 |
| `src/palette_evidence.js` | primary_input | present | `aa38401ccc4242dc` | 7491 |
| `src/sequence_frame.js` | primary_input | present | `116435071d27a3ba` | 6225 |
| `src/sequence_mesh.js` | primary_input | present | `04431fb265142aa9` | 10486 |
| `src/sequence_surface.js` | primary_input | present | `447b94baa890cb78` | 7891 |
| `src/slice_decode.js` | primary_input | present | `5f0e0941e0028819` | 1765 |
| `src/stage_adaptive.js` | primary_input | present | `d83324ad62be5e00` | 2198 |
| `src/stage_assembly.js` | primary_input | present | `9d58e2726410e68d` | 8141 |
| `src/stage_benchmark.js` | primary_input | present | `937c4190b8ae09ef` | 2654 |
| `src/stage_blocks.js` | primary_input | present | `026e4c67274706de` | 5041 |
| `src/stage_components.js` | primary_input | present | `f44d3b82ac7daded` | 2777 |
| `src/stage_contact_forecast.js` | primary_input | present | `f4ea0257ad410ca2` | 11352 |
| `src/stage_context.js` | primary_input | present | `9d5d07cdec85add5` | 674 |
| `src/stage_cut.js` | primary_input | present | `27136d2dbb850bda` | 21775 |
| `src/stage_distance.js` | primary_input | present | `a01c6b73096c1457` | 1297 |
| `src/stage_evolution.js` | primary_input | present | `af8ee31b31fb1d81` | 4080 |
| `src/stage_exchange.js` | primary_input | present | `fde60d4b91f5002a` | 1996 |
| `src/stage_faces.js` | primary_input | present | `212db3e3a5509add` | 7156 |
| `src/stage_forecast.js` | primary_input | present | `86934258e9193cad` | 5950 |
| `src/stage_gap.js` | primary_input | present | `f2c22c80c13bdafe` | 8674 |
| `src/stage_gap_balance.js` | primary_input | present | `f215281d1938e946` | 2650 |
| `src/stage_gap_network.js` | primary_input | present | `e64165a5b456203e` | 2060 |
| `src/stage_gap_volume.js` | primary_input | present | `ed52d2b0384ee870` | 9290 |
| `src/stage_geometry.js` | primary_input | present | `7fa2331212091e0b` | 9167 |
| `src/stage_local_surface.js` | primary_input | present | `4623873ca3bfd282` | 14508 |
| `src/stage_materials.js` | primary_input | present | `23c40bbe0c6dec66` | 2977 |
| `src/stage_names.js` | primary_input | present | `20fe54ec5da5fae5` | 2643 |
| `src/stage_native.js` | primary_input | present | `8a5876cceb425cd4` | 8376 |
| `src/stage_oblique.js` | primary_input | present | `d7ac0a253f17bc13` | 12222 |
| `src/stage_pairs.js` | primary_input | present | `7a525e742be60166` | 878 |
| `src/stage_palette_audit.js` | primary_input | present | `97fc5c71da46111a` | 18886 |
| `src/stage_piece_graph.js` | primary_input | present | `e611ba821ba420b6` | 3450 |
| `src/stage_projection.js` | primary_input | present | `8294483760cc0ca9` | 9133 |
| `src/stage_proper_joint.js` | primary_input | present | `1a2203298f4851b3` | 2254 |
| `src/stage_radial.js` | primary_input | present | `e6abd59c4b2ae03b` | 3713 |
| `src/stage_rank.js` | primary_input | present | `9ec53f08370a77fd` | 1839 |
| `src/stage_refine.js` | primary_input | present | `e207e42eeb155780` | 1557 |
| `src/stage_report.js` | primary_input | present | `601046bc1a03a2ad` | 3156 |
| `src/stage_scale.js` | primary_input | present | `8100469be62d5419` | 3327 |
| `src/stage_sensitivity.js` | primary_input | present | `8c9fd774744d8997` | 866 |
| `src/stage_slabs.js` | primary_input | present | `1d0a33ad3462e6dc` | 2973 |
| `src/stage_view.js` | primary_input | present | `59fa76e03c6df0d8` | 64864 |
| `src/stage_windows.js` | primary_input | present | `ce59ef4083e6813c` | 6423 |

## 6. Declared Outputs

| Path | Role | Status | SHA-256 (prefix) | Bytes |
| :--- | :--- | :--- | :--- | :--- |
| `tissue_series_stdout.txt` | primary_output | present | `fc76b4c130e19f8b` | 3243 |

---

## 7. Dataset Provenance Linkage

_(no provenance roots declared)_

---

## 8. Reproduction

```bash
vstd reproduce <receipt-dir>
```

Highest demonstrated reproduction fidelity: `NOT YET REPRODUCED`.
Declared supported ceiling (bundled mechanism): `CONTENT_IDENTICAL`.

---

*Generated by the VSTD-1 generic-run reference runtime
(`receipt_kind = generic_computational_run`).*
