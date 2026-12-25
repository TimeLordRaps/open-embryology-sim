# Obtaining the values this repository does not redistribute

Some panels and checks use values whose redistribution licence is not cleared
([grounding_sources.md](grounding_sources.md), section 15). They are not in the
repository, in the offline teaching pack or in release downloads from v0.3.0 on.
You can make them on your own computer, for your own use, in the folder
`data/derived/` (ignored by git). Do not commit, upload or share that folder.

GitHub's checks never download the de Bakker atlas: every job sets `SIM_NO_ATLAS=1`, so the
27 files that read the atlas (all `atlas` files in `python -B build_local_data.py --list`, and
`atlas_convention.js`, `atlas_extension.js`, `atlas_boundary.js`) are built and checked only on
your own computer. `python -B build_local_data.py --no-atlas` does the same here.

| Source | Licence as found | Files in `data/derived/` |
|---|---|---|
| de Bakker et al. (2016) 3D atlas of human embryos (3datlas.3dembryo.nl) | Files CC BY-NC-ND 4.0 (no derivatives); nothing covers values derived from them | 24 files: section, path, spacing, transport, identity, crop, catalogue, palette and grid values, and reference results for the checks (for example `section_errors.js`, `guided_catalog.js`, `sequence_grids.js`, `atlas_codes.js`, `mesentery_components.js`, `stage_view_reference.js`) |
| de Bakker, PhD thesis, chapter 2.2 and its supplement (University of Amsterdam, dare.uva.nl record cfb70f9b-ebc4-4dda-b1cf-421e78cbd612) | No licence stated (the page says only "Copyright UvA") | `thesis_volumes.js` (workbook cells), `table_s1.js` (Table S1); `atlas_convention.js`, `atlas_extension.js` and `atlas_boundary.js` combine both sources |
| CHN fetal brain atlas (github.com/Thea-Eddie-Amy/CHN-fetal-brain-atlas) | No LICENSE file and no data-use terms in the repository | 14 `brain_*.js` files, `chn_ages.js` and `chn_grid.js` (the template grid size) |
| Sarris et al. 2012, *Ultrasound Obstet Gynecol* 39:266-273 | Reuse terms unknown | `sarris_limits.js` |
| Papageorghiou et al. 2014, *Ultrasound Obstet Gynecol* 44:641-8, Table 2 | CC BY-NC-ND 4.0: non-commercial, which this Apache-2.0 repository cannot promise | `crl_table2.js` (used only by `tests/crl_table2_test.js`) |
| Bellotti et al. and Acharya et al., as quoted in Table 4 of Ozawa et al. 2023 | Ozawa et al. is CC BY 4.0; the two quoted studies' terms are unknown | `gestation_flow_comparison.js` |

Every file is pinned: `src/derived_registry.js` holds the SHA-256 of its exact
bytes (and of its value, for the pages). For 31 of the 39 files that earlier
releases bundled whole (in `src/`) the pin is of those same bytes. Four others
(`atlas_spacing.js`, `atlas_transport.js`, `atlas_joint.js`, `atlas_distance.js`)
hold the same values, but they record the SHA-256 of the scripts and files they
were made from, and two of those scripts (`src/atlas_spacing.py`,
`src/atlas_6524.py`) changed in v0.3.0, so their pins changed (see below). The
last four (`brain_rotation_data.js`, `brain_shape_data.js`,
`brain_sectors_data.js`, `brain_ventricles_data.js`) are now written rounded, so
that every computer builds the same bytes, and have new pins (see below). The 8
new files (`atlas_codes.js`, `thesis_volumes.js`, `table_s1.js`,
`sarris_limits.js`, `chn_ages.js`, `chn_grid.js`, `mesentery_components.js`,
`stage_view_reference.js`) hold values that earlier releases had inside other
modules or tests, in a new layout, and so does `crl_table2.js` (the paper's
Table 2 weekly means, taken out of `tests/crl_dating_test.js` before v0.3.0 was
published). Each
page and test checks the file again when it loads it. A missing file shows a
notice in the panel that needs it ("not included in this download"), and a test
that needs it is reported as SKIP; a file that differs from its pin is not used
(the page says so) and a test that reads it FAILs.

## Build everything

Python 3.10 or later, the internet, and these packages:

```
python -m pip install numpy scipy pillow nibabel requests xlrd pymupdf
python -B build_local_data.py
```

Run it from the open-embryology-sim folder. It downloads each pinned source
into memory (never saving the atlas or thesis files), computes the values with
the scripts in `src/` in a scratch copy under `data/`, checks each result's
SHA-256 and writes `data/derived/NAME.js`. A result that differs from its pin is
kept in `data/unpinned/` and not installed. A full build downloads several
gigabytes and can take hours; it can be stopped and run again, and files
already built are kept.

```
python -B build_local_data.py --check     # which files are here, missing or different
python -B build_local_data.py --list      # every file, its source and the command that makes it
python -B build_local_data.py --only chn_ages.js brain_weeks.js
```

Then reload the page. The offline pack in `offline/` reads the same
`data/derived/` folder next to it, so it works once the files are built.

**Re-pinned files.** When a script whose SHA-256 a built file records changes,
that file is re-pinned: its values are the same, but the digest it records, and
so its own pin, are new. In v0.3.0 this applies to `atlas_spacing.js` and
`atlas_transport.js` (they record `src/atlas_spacing.py` and `src/atlas_6524.py`)
and to `atlas_joint.js` and `atlas_distance.js` (they record those two files). If
you built `data/derived/` with an earlier copy of v0.3.0, these four files are now
reported as different (`python -B build_local_data.py --check`), the pages say so
and do not use them, and the tests that read them FAIL. Run
`python -B build_local_data.py` again: it keeps the files that still match and
rebuilds only the ones that do not (this downloads the atlas files again). Files
from v0.2.x and earlier releases match none of these four new pins either.
`table_s1.js` is now built before `atlas_spacing.js`, whose script reads it.

**Not yet checked (UNKNOWN):** the scripts could not be run where the pins were
taken, because the source hosts were not reachable from there. Whether each
script reproduces its pinned bytes exactly has not been verified. If one does
not, `build_local_data.py` says STOP for that file and installs nothing; please
report it.

**Re-pinned in v0.3.0 so that every computer builds the same bytes:**
`brain_rotation_data.js`, `brain_shape_data.js`, `brain_sectors_data.js` and
`brain_ventricles_data.js`. Built as before, their floating-point results
differed between computers in the last digits (up to about 5e-12 degrees in the
rotation angles and a few units in the last place elsewhere), because numpy's
`cbrt` and `arccos`, the BLAS matrix product and norm, and the LAPACK singular
value decomposition give slightly different results on different processors and
BLAS builds: nine processor and BLAS settings tried on one computer gave six or
seven different results for each file, none of them the bytes earlier releases
bundled.
Their scripts (`src/brain_rotation.py`, `src/brain_shape.py`,
`src/brain_sectors.py`, `src/brain_ventricles.py`) now do those steps with
operations whose results do not depend on the processor or the BLAS build
(products and sums in a fixed order, a decimal cube root, the rotation fit in
plain Python floats) and write
every floating-point result rounded to 11 decimal places (an absolute step of
1e-11; -0.0 is written as 0.0). The pages show these values to 3 or 4 decimals
and the tests recompute them to 1e-10 (1e-9 for angles), so the rounding (at
most 5e-12) changes nothing they show or check; the values move from the
earlier copies by at most about 2e-10. Built under nine processor and BLAS
settings on one Linux computer, each of the four files came out byte for byte
the same and matched its new pin, and the value written that lay closest to a
rounding boundary was 6 units in the last place away from it, so a computer
whose results differ by less than that still writes the same bytes. A copy of
these four files built before this
change, or from an earlier release, is reported as different; run
`python -B build_local_data.py` again to rebuild them (the CHN atlas maps are
downloaded again). The other eleven CHN files that are built (all but
`chn_ages.js`, which is typed) reproduced their pins on two Linux computers (one
of them a GitHub runner). Other operating systems have not been tried (UNKNOWN).

`python -B build_local_data.py --quiet` writes each script's own messages to
`data/logs/NAME.log` and prints only the file, line and kind of error of a
script that stopped.

`contact_replay.js` cannot be made from the published sources alone: its script
(`src/contact_replay.py`) reads the outputs of earlier in-browser runs on the
atlas files (`five_second_audit.json`, `envelope_large_five.json`,
`five_second_exports/`), and no script in this repository makes those.

## Type values from your own copy

Four files have no openly licensed machine-readable source. Type them from
your own copy of the publication into a JSON file in `data/transcribed/`, then
run `python -B build_local_data.py`. It sorts the keys, writes whole numbers
without a decimal point and compares the result with the pinned SHA-256, so a
typing error cannot pass (the file is refused and the script says STOP).

### `data/transcribed/sarris_limits.json`

Sarris I, Ioannou C, Chamberlain P, et al. Intra- and interobserver variability
in fetal ultrasound measurements. *Ultrasound Obstet Gynecol* 2012;39:266-273
(doi:10.1002/uog.10082). From the abstract, the 95% limits of agreement in
percent, intraobserver (`same`) and interobserver (`different`):

```
{"Head Circumference": {"same": ..., "different": ...},
 "Abdominal Circumference": {"same": ..., "different": ...},
 "Femur Length": {"same": ..., "different": ...}}
```

Pinned SHA-256 of the built file `data/derived/sarris_limits.js`:
`0a1a3f0b9a51f80899809f850aa11ac42bf64dd167147834ac2b833f077f0c2c`.

### `data/transcribed/crl_table2.json`

Papageorghiou AT, Kennedy SH, Salomon LJ, et al. International standards for
early fetal size and pregnancy dating based on ultrasound measurement of
crown-rump length in the first trimester of pregnancy. *Ultrasound Obstet
Gynecol* 2014;44:641-8 (doi:10.1002/uog.13448; open at PMC4286014), Table 2:
the crown-rump length mean and SD in millimetres of all scans in each completed
week 9 to 13, as printed (two decimals):

```
{"columns": ["week", "mean_mm", "sd_mm"],
 "rows": [[9, ..., ...], [10, ..., ...], [11, ..., ...], [12, ..., ...], [13, ..., ...]],
 "source": "Papageorghiou AT et al. Ultrasound Obstet Gynecol 2014;44:641-8, Table 2",
 "units": "millimetres"}
```

Pinned SHA-256 of `data/derived/crl_table2.js`:
`f330c160b12207fea1e99fe6c829f2c69bd5d917c0476af1a4a2507bac637007`.
`tests/crl_table2_test.js` then checks the four equations against the table.

### `data/transcribed/chn_ages.json`

The paper that describes the CHN fetal brain atlas (the one its repository
cites), Supplementary table 6 at the pinned atlas revision (commit 6c5d0e34): the central age in weeks of the templates for weeks 26 to 38, in that
order (13 numbers, as printed, two decimals):

```
{"centralAgesWeeks": [..., ...]}
```

Pinned SHA-256 of `data/derived/chn_ages.js`:
`c405c07198b00eecda4d072d694298878df647f69fd8b94e99f20c36a8c6ab0f`.

### `data/transcribed/table_s1.json` (only if the chapter cannot be downloaded)

`src/table_s1.py` reads Table S1 from the chapter PDF (it needs PyMuPDF). If you
cannot download the chapter, type the rows instead: for specimens CS13-836,
CS15-3512, CS16-6517, CS17-6521, CS18-6524 and CS23-9226, the section thickness
(`thickness`, micrometres), the captured sections (`sections`) and the
calculated Z-resolution (`depth`, micrometres); for CS13-836, CS18-6524 and
CS23-9226 also the size (`size`, millimetres):

```
{"CS13-836": {"thickness": ..., "sections": ..., "depth": ..., "size": ...}, ...}
```

Pinned SHA-256 of `data/derived/table_s1.js`:
`036688028120db70dd69de4d4280292939193a2331b8c5d0d2d0fc0ccdb954f7`.

A JSON file in `data/transcribed/` named after any other file in the table
above is used in the same way, in place of its download.

## What is still in the repository

Pure SHA-256 digests of whole source files (they identify a file and carry
none of its content), regression coefficients, thresholds and single reported
estimates cited with their source (for example the crown-rump length
equations, the Kyoto stage 23 liver and whole-embryo estimates, and O'Rahilly
and Müller's specimen sizes and section thicknesses), and values whose licence
is recorded as cleared (section 15 of grounding_sources.md). Releases up to
v0.2.1 and their history contained the values listed above; this repository
starts again at v0.3.0 without them.

## INTERGROWTH-21st tables

The Oxford centile tables are handled the same way by a separate script:
`python -B fetch_sources.py` (see [grounding_sources.md](grounding_sources.md),
section 2).
