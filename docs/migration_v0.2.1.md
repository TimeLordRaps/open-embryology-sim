# Migrating v0.2.0 calibration packs to v0.2.1

v0.2.0 parameter packs can still be read, but they cannot be adopted or used
as an incumbent in v0.2.1. This page explains why and how to replace one.
`tests/calibration_pack_io_test.py` (section 9) runs every step below against
real packs made by the v0.2.0 tag's own code (`tests/legacy_v020/`).

## Why a v0.2.0 pack cannot be compared as it is

A v0.2.0 pack records a `holdout_error` and the fitted multipliers. It does not
record which age bands it was fitted on or the reference means behind its
multipliers. v0.2.1 compares a candidate and the incumbent on one independent
validation panel and rejects any panel that overlaps a fitted age band. Neither
check can be done for a pack that does not say what it was fitted on.

Filling in those fields by hand would invent provenance. v0.2.1 never does that
and never treats a v0.2.0 pack as validated. A verified v0.2.0 digest only
shows that the pack was not edited after it was sealed.

## What happens when you load one

- `pack_from_json(text)` raises `LegacyPackError` (a `ValueError`). The message
  names `load_legacy_pack`, `fit_pack(..., previous=...)` and this page.
- `ParameterPack(**json.loads(text))` raises `TypeError`, because v0.2.0 fields
  such as `holdout_error` no longer exist.
- `adopt_if_better` rejects a `LegacyPack` as either the candidate or the
  incumbent.

## Steps

The examples import from `src/` the way the tests do (`sys.path.insert(0, "src")`).

1. Read the old pack with its seal checked. This is a safe, read-only view.

   ```python
   from regional_calibration import load_legacy_pack
   legacy = load_legacy_pack(open("north_v2.json", encoding="utf-8").read())
   ```

   It raises `ValueError` if the file is not a v0.2.0 pack or if its fields were
   edited after sealing.

2. Refit from the original aggregate screening cells, linking the new pack to
   the old one so the version chain is kept.

   ```python
   from regional_calibration import fit_pack
   refit = fit_pack(legacy.region, training_cells, global_velocity, global_size,
                    version=legacy.version + 1, previous=legacy)
   ```

   `refit.previous_digest` equals `legacy.digest`. The refit now records its own
   `training_bands` and `reference_means`. If you no longer have the original
   cells, the old pack cannot be migrated; fit a new pack from the data you do
   have.

3. Compare the refit on an independent validation panel: cells whose age bands
   do not overlap the training bands and whose participants were not used in
   either fit.

   ```python
   from regional_calibration import adopt_if_better
   adopted, reason = adopt_if_better(refit, None, validation_cells=panel)
   ```

   Pass `None` as the incumbent, because the v0.2.0 pack cannot take part.
   Without `validation_cells`, `adopt_if_better` keeps the incumbent (here, no
   pack) and adopts nothing.

4. Save the adopted pack in the v0.2.1 format and reload it with its seal
   checked.

   ```python
   from regional_calibration import pack_to_json, pack_from_json
   text = pack_to_json(adopted)
   reloaded = pack_from_json(text)
   ```

   A reloaded pack can be the incumbent in a later `adopt_if_better` call. Its
   recorded bands and means are still the saver's own claims; the next panel
   must not overlap them.

## What changed in the sealed fields

v0.2.0 sealed `holdout_error`. v0.2.1 seals `fit_error` (a training-fit
summary that no longer decides adoption), `training_bands` and
`reference_means`, and the saved JSON carries
`"format": "open-embryology-sim.parameter-pack.v0.2.1"`. Digests from the two
versions are not comparable, so a v0.2.0 digest appears only as the refit's
`previous_digest`.
