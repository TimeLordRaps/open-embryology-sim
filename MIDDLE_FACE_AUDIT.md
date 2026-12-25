# Specimen 6524 shared-face audit

> **Values not included.** ⟨n⟩ marks a number computed from sources whose redistribution licence is not cleared (the de Bakker et al. 2016 atlas files, the de Bakker thesis supplement or the CHN fetal brain atlas; [grounding_sources.md](docs/grounding_sources.md), section 15). Methods, caveats and validation labels are unchanged. A paragraph or table with ⟨n⟩ is followed by a line naming the commands that reproduce its values on your own computer, after `python -B build_local_data.py` builds the local data ([obtaining_data.md](docs/obtaining_data.md)); the values are what those commands print or what the page panel described shows. These commands were not re-run when the values were taken out (UNKNOWN whether every command prints every value). Releases up to v0.2.1 and their history contained the original text; this repository starts again at v0.3.0 without them.

The local comparison passed for ⟨n⟩ connected components of ten candidate labels, ⟨n⟩ component pairs and ⟨n⟩ ordered shared faces. It checks internal agreement between two distributions of the same atlas. Anatomical names, calibration, biological exchange and clinical validity remain unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

## Reproduction

Run from the project root with Python 3.12.8 and Node.js 24.14.0. The observed numerical environment used NumPy 2.3.5, SciPy 1.15.2, scikit-image 0.25.2 and Pillow 11.3.0.

```powershell
python -B middle_face_audit_test.py
python -B middle_face_audit.py
node middle_components_test.js
node middle_gradient_test.js
```

The first command uses a synthetic stack with disconnected regions and deliberately corrupted records. The second retrieves both fingerprinted atlas inputs into memory and checks the full index. The last two exercise graph construction and coordinate extraction on synthetic grids. No source volumes are saved.

## What passed

The production index uses Amira horizontal runs. The reference labels each image plane independently by shared edges and joins equal labels at corresponding positions in successive planes. Each production seed must map to a different reference component and together the seeds must cover all components. Candidate labels and cell counts must agree.

The reference enumerates unequal candidate neighbours once per positive coordinate direction. It sorts by component pair, depth, higher-index cell label, linear position and axis to reproduce traversal order. The comparison checks every pair, face count by axis, first address and ordered list. It does not operate a browser slider at every position.

## Evidence coordinates

Secure Hash Algorithm 256-bit (SHA-256) digests below identify exact bytes. The address digest covers concatenated little-endian 64-bit floating-point values in component-pair order. Each value is the integer three times the higher linear cell index plus the axis number, with columns numbered zero, rows one and depth two. The digest alone does not bind component boundaries or prove the comparison. Rerun when inputs, candidate selection, indexer, audit or runtime changes.

| Artifact | SHA-256 |
|---|---|
| Amira labels | `e2ffc4bfaa051815196943c0e236904c1f633c97a77b077f65c7974aef708563` |
| Paired label images | `bef8a40eeddfe7fd0cf19a19ff2eb2c30e9c4634d7514e295ee72d24c7d2b1e0` |
| Ordered face address bytes | ⟨n⟩ (a digest of values derived from the atlas files) |
| middle_face_audit.py | `09c91a499f9d004d5c1c8aafb3e28b6d9b862685ae1a1d4a1e95dee10db56c97` |
| middle_face_audit_test.py | `5e098fb726c3b71afeac820eba3dd87f2730734b6832316dcc7aa6352599ad62` |
| atlas_6524.py | `e4d600fee51cf6fd96c992fb81565a6dc8d91d167f0f69e396fcf2fc615b409e` |
| atlas_stream.py | `c475cdfbc9dc4aa1234a6b3e00bf76177c890aa3e3fbd9a00382e903e9a39b28` |
| atlas_boundary.py | `f457f17c68fa7e3243dc8af50c2acc046b53c6528ff73e06c83e68aace1ddc69` |
| middle_index.js | `b4f4070a685e8e5251319824001fd6a7aa24f2619d6cdfcf1db680e4c1c93c98` |
| middle_components.js | `c96aa25a74dffa564573ce383ddfe25b9dbfe6e04e5d8f990d616ad5ba192a46` |
| slice_decode.js | `d01e6f69b8e510e6af6c53a002c24a5be725f2737a93b0c64203bd20ec68f7b0` |
| guided_middle.js | `fb8682aca2cc9aab7e03970e6e4448ec49789e75d32ae009e20368f094f53f24` |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/middle_face_audit.py`.*

## Replaying missed low concentrations

In specimen 6524, select label ⟨n⟩ and its largest shared interface with label ⟨n⟩.
Keep the synthetic defaults of one micromole per litre initially in label ⟨n⟩,
zero elsewhere, exchange speed one micrometre per second and elapsed time five seconds.
Enter ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ or ⟨n⟩ in **Exact face number**
and leave the field. Face numbers start at one.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/middle_exception_panel.py`, `python -B src/middle_exception_check.py`, `python -B tests/middle_view_test.py`.*

The ⟨n⟩ geometric sites had a minimum lower bound of approximately ⟨n⟩
micromoles per litre at the published spacing. All six upper bounds fall below
that minimum. Face ⟨n⟩ at column ⟨n⟩, row ⟨n⟩, depth ⟨n⟩ gives ⟨n⟩ to
⟨n⟩ micromoles per litre rounded outward. The same ordering holds against
the corresponding minimum for both alternate spacings.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/middle_exception_panel.py`, `python -B src/middle_exception_check.py`, `python -B tests/middle_view_test.py`.*

Run Python with assertions enabled. The scripts fetch the pinned specimen inputs.

- Run python -B middle_exception_panel.py to compare a fresh calculation with
  middle_exception_panel.json. The scan starts at face ⟨n⟩ and takes every
  512th face, skipping geometric sites. It checked ⟨n⟩ faces. Traversal order
  can correlate with geometry, so this scan cannot estimate population prevalence.
- Run python -B middle_exception_check.py to check the six addresses against the
  paired label images and recompute bounds with a sparse matrix exponential in
  cubes 19 cells wide. This checks numerical agreement under shared assumptions.
- Run python -B middle_view_test.py to exercise exact entry and exported intervals.
  Its random holdout is a separate draw. Save the survey export to retain that
  draw before leaving the viewer.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/middle_exception_panel.py`, `python -B src/middle_exception_check.py`, `python -B tests/middle_view_test.py`.*

The earlier random exception address is unknown. None of these six is established
as that address. The experiment concerns simulated transport only. It provides
no measured physiology, patient prediction or treatment evidence.

## Targeted search outside the earlier panel

Run python -B middle_tail.py to regenerate the search in memory and compare
against middle_tail.json. Run node middle_tail_test.js for selection and
record checks, then python -B middle_exception_check.py --tail for paired
image checks of the exceptions. Keep Python assertions enabled.

The offline experiment takes 4,096 evenly spaced traversal positions before
excluding the geometric sites and entire previous systematic panel. It screens
⟨n⟩ windows seven cells wide at published spacing. It ranks the lowest ⟨n⟩
upper endpoints and highest ⟨n⟩ lower endpoints, then refines the union at all
three spacings. Screening endpoints are ranking signals only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/middle_tail.py`, `node tests/middle_tail_test.js`, `python -B src/middle_exception_check.py`.*

⟨n⟩ of the ⟨n⟩ refined sites fell entirely below the geometric envelope at
all three spacings. None extended the upper end. Replay face ⟨n⟩ with the
same viewer settings above. Its published-spacing receiving interval is
⟨n⟩ to ⟨n⟩ micromoles per litre rounded outward. The paired image
solver confirmed the 11 exceptions under the same synthetic assumptions.
Selection deliberately favors extremes. These observations cannot estimate
prevalence, establish a global minimum, or replace the random holdout.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/middle_tail.py`, `node tests/middle_tail_test.js`, `python -B src/middle_exception_check.py`.*
### Interactive replay

In anatomy.html, complete the interface survey first. Choose **Search for
extremes after interface survey**. The search runs in a separate browser
worker. Each button shows the receiving interval for published depth,
rounded outward, and the number of spacings where the entire refined
interval lies outside the corresponding geometric range. A count of zero
can include an interval straddling a boundary. Select a button to inspect
the face. Changing the interface, source label, speed or duration clears
the result. The search is disabled when geometry covered every face by
direct sampling.

The saved tracer report keeps targeted results under tracer.targeted.
Each site's top-level low and high are the seven-cell screening estimates.
Use cases for refined intervals and resolution status. The original survey
and random draw stay under tracer.survey. Some targeted faces can also
occur in the random draw. Do not combine the counts or apply the original
confidence limit to a range expanded after the draw. Run python -B
middle_view_test.py to compare browser exports with the offline specimen
6524 search and check that the survey survives selection unchanged.

## Independent specimen runs

Run python -B atlas_tail.py to reproduce atlas_tail.json using the browser
search functions under Node. Run python -B atlas_tail_check.py with assertions
enabled to check all 96 refined addresses against the paired image stacks
and recompute 288 intervals with a sparse matrix exponential. This second
calculation uses the recorded spacings, 19 cells per side and a numerical
allowance of one billionth of a micromole per litre. It checks the refined
intervals and recounts exceptions using the stored geometric baseline.
It does not independently solve the baseline.

For each specimen take the two largest component interfaces by face count
with distinct unordered label pairs among the ten catalogued labels.
Assign the initial tracer to the smaller numeric label. All other settings
match the synthetic defaults above. The counts below use published depth.

| Specimen | Candidate source to receiver | Geometric sites | Faces screened | Below / above among 24 refined |
|---|---|---:|---:|---:|
| 836 | Neural tube to neural canal | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ |
| 836 | Heart lumen to myocardium | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ |
| 9226 | Neural tube to neural canal | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ |
| 9226 | Myocardium to heart lumen | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_tail.py`, `python -B src/atlas_tail_check.py`, `python -B tests/atlas_tail_view_test.py`.*

Both 9226 surveys exhausted the 128-site budget before meeting the
250-micrometre geometric target. Both 836 surveys met that target yet
missed concentration extremes. Numerical interval resolution and spatial
coverage are distinct. The cardiac direction reverses between specimens.
These are separate specimens, not longitudinal observations. Candidate
labels, grid spacing assumptions and transfer speeds lack biological
validation. The guided sections viewer accepts the original Amira label files
for specimens 836, 6524 and 9226. File identity selects the candidate map,
reference volumes, grid and section depth. The optional probability field is
excluded. Each export names the specimen and carries its input fingerprint.

To replay the four interfaces in anatomy.html, open guided sections, load
the corresponding file and expand the exchange panel. Use the source label
and interface from the recorded experiment. Choose the interface survey,
then the targeted search. The two 9226 results should report remaining gaps.
Run python -B atlas_tail_view_test.py for the two added specimens and
python -B middle_view_test.py for specimen 6524. These tests download
fingerprint-checked inputs and use a local headless browser.

The crop now compares sorted observed labels to sorted expected labels.
Component discovery order can reverse numerical order. The earlier source
and two specimen 6524 evidence files are preserved in pre_order_evidence.zip.

### Browser rounding check

In Edge 159.0.4402.55 versus Node 24.14.0, specimen 836 reproduced
the saved refined endpoints exactly. The maximum absolute difference
for specimen 9226 was ⟨n⟩
micromoles per litre. To isolate one source of drift, evaluate
Math.exp(-10*pitch.reduce((sum,h)=>sum+1/h,0)) using the recorded centre
spacing for 9226. Edge returned ⟨n⟩ and Node returned
⟨n⟩. This factor is dimensionless.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The browser regression allows absolute differences up to ten to the power
of minus 14 micromoles per litre for refined endpoints only. The check
still requires exact sampling order, screening endpoints, resolution
statuses and exception classifications. This tolerance measures agreement
across these runtimes and gives no certified bound on numerical error.

## Extending incomplete coverage

After the original survey reaches its sample limit, choose **Extend incomplete
survey to 250 micrometres**. The extension keeps the initial sites. For each
axis it takes the largest of the three candidate spacings. The resulting
Euclidean distance bounds all three scenario distances from above. Each
iteration adds the farthest remaining face midpoint and retires all midpoints
within 250 micrometres. The extension stops after 8,192 additions or when
no gaps remain. Remaining faces may still satisfy individual scenarios.

For specimen 9226 the original ⟨n⟩ sites on each interface gave these results.
Distances use the maximum axis spacings and are rounded up in micrometres.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/coverage_extension_test.js`, `python -B tests/atlas_tail_view_test.py`.*

| Candidate pair | Original gaps | Original radius | Added sites | Final radius | Final gaps |
|---|---:|---:|---:|---:|---:|
| Neural tube and neural canal | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Myocardium and heart lumen | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/coverage_extension_test.js`, `python -B tests/atlas_tail_view_test.py`.*

Run node coverage_extension_test.js for small dense comparisons and python
-B coverage_extension_check.py to reproduce coverage_extension.json. The
second check shares the indexed face list and independently queries nearest
neighbours for every midpoint at every spacing. Run python -B
atlas_tail_view_test.py to check browser cancellation, site order, exported
intervals, one replay per interface and preservation of the original survey.

The tracer.extension export contains the plan and receiving intervals for
added sites only. The clickable extremes refer to those additions. The
original survey and random check stay separate. At default settings all
⟨n⟩ added site and spacing combinations met the numerical width target.
The whole-grid comparison below checks these intervals independently. Midpoint coverage gives
no bound on concentrations between sampled sites, on surface paths or on
biological prediction error.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/coverage_extension_test.js`, `python -B tests/atlas_tail_view_test.py`.*

## Whole-grid comparison for specimen 9226

The paired image stack supplies ⟨n⟩ active cells across ten candidate
labels. Each in-grid active neighbour exchanges at one micrometre per second
divided by that axis spacing. Excluded cells and exterior boundaries reflect.
The two independent initial fields put one micromole per litre on label ⟨n⟩
or ⟨n⟩ and zero elsewhere. A sparse matrix exponential advances both by
five seconds. The comparison reuses the indexed face list, checks both
labels at every address against the paired images and reads the receiving
cell. Repeated receiving cells count once per face. This is a numerical
cross-check under shared assumptions, with no biological calibration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/whole_grid_test.py`, `python -B src/whole_grid_run.py`, `python -B tests/atlas_tail_view_test.py`.*

At published depth, the number of face values outside the sampled envelope
changed as follows. Each envelope spans the smallest lower endpoint to the
largest upper endpoint. The combined column includes targeted sampling.

| Source to receiver | Faces | Original | With extension | Combined |
|---|---:|---:|---:|---:|
| 99 to 100 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 61 to 62 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/whole_grid_test.py`, `python -B src/whole_grid_run.py`, `python -B tests/atlas_tail_view_test.py`.*

All ⟨n⟩ added browser intervals contained the corresponding full-grid
value without an added tolerance. The smallest margin was about ⟨n⟩
micromoles per litre. Maximum relative
inventory drift was below ⟨n⟩.
Across all three spacings, whole_grid_misses.json records 38 exceptions
on 13 distinct faces. For example, use the Exact face number that
data/derived/contact_replay.js lists on the ⟨n⟩ to ⟨n⟩ interface (built
locally with build_local_data.py; atlas-derived face numbers are not
redistributed) to inspect the published-depth minimum. These are
model-specific numerical comparisons. No certified roundoff bound applies.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/whole_grid_test.py`, `python -B src/whole_grid_run.py`, `python -B tests/atlas_tail_view_test.py`.*

Run the commands below from the repository with Python assertions enabled.
The new directory holds browser exports, computational intervals and six
receiving-value arrays. The current retained run is
grid_check_707dc7aaf2494b218b6ba6edf527e7ce. To recheck it, use that
directory name as the argument to the last two commands. A fresh run
requires several gigabytes of memory. The scripts compare against existing
reports and will flag changes including runtime-dependent numeric digests.

    $env:TEMP=(Get-Location).Path
    $env:TMP=$env:TEMP
    $env:OPENBLAS_NUM_THREADS='1'
    $env:MKL_NUM_THREADS='1'
    $folder=New-Item -ItemType Directory -Path "grid_check_$([guid]::NewGuid().ToString('N'))"
    $env:EMBRYO_GRID_CAPTURE=$folder.Name
    python -B whole_grid_test.py
    python -B whole_grid_run.py $folder.Name
    python -B atlas_tail_view_test.py
    python -B whole_grid_check.py $folder.Name
    python -B whole_grid_misses.py $folder.Name

## Adaptive scan of every receiving face

The offline scan in envelope_scan.js tests a fixed receiving concentration
range. Only the endpoints from the original survey, extension and targeted
search enter the scan, along with the indexed geometry, source and model
settings. No known exception addresses or full-grid values enter the search.
The checker opens the independent whole-grid values after the search exits.
This is retrospective recovery on specimen 9226. Both interfaces were known
to contain misses before the method was designed.

For symmetric exchange, the concentration at a receiving cell equals the
expected initial concentration reached by a walk starting there. Attempted
jumps across sealed boundaries stay in place. Jump counts have a Poisson
distribution with dimensionless mean equal to twice speed times duration
times the sum of reciprocal axis spacings. With initial concentrations zero
or one micromole per litre, the omitted probability times one micromole per
litre bounds the uncomputed contribution. Stop when the full interval lies
inside the sampled range. Otherwise use the full jump budget. Only intervals
strictly separated from the range count as definite exceptions. Retain
straddling intervals as ambiguous. The numerical padding of ten to the power
of minus 11 micromoles per litre is not a certified rounding bound.

The current implementation limits mean jump count to six and the padded
label grid to 134,217,728 cells. Run python -B envelope_scan_test.py for
small independent matrix exponential comparisons. For the retained run use

    python -B envelope_scan_check.py grid_check_707dc7aaf2494b218b6ba6edf527e7ce

The checker recomputes envelope_scan.json and fails on a changed report.
Of ⟨n⟩ face and spacing combinations, ⟨n⟩ stopped within two
jumps. All intervals contained the paired whole-grid result. All ⟨n⟩
exceptions on ⟨n⟩ distinct faces were found, with no ambiguous cases or
false positives. The sampled range itself is unchanged. This result does
not establish performance on unseen specimens or clinical accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_scan_test.py`, `python -B src/envelope_scan_check.py`.*

## Interactive exhaustive check

In anatomy.html open Guided sections, load a supported original file and
expand the exchange panel. Set speed to one micrometre per second. For
specimen 836 choose one second and source label ⟨n⟩ or ⟨n⟩. For specimen
9226 choose five seconds and source label ⟨n⟩ or ⟨n⟩. Use the largest
interface for each. Run the geometric survey and targeted search. If the
geometric survey stops at its limit, run the extension too. Choose **Check
every interface face**. Select a result number and click its face to inspect
the local crop. The saved tracer.scan contains the bounds, model settings,
step counts, outside faces and ambiguous intervals. The random check does
not determine the bounds. Changing the model or interface clears the scan.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_view_test.py`, `python -B src/envelope_836_check.py`.*

The scanner requires a positive duration and speed, a mean jump count at
most six under every spacing. Each padded label array is limited to
134,217,728 cells. The viewer splits larger volumes along depth. For
specimen 6524 use label ⟨n⟩, its largest interface with ⟨n⟩, one micrometre
per second and one second. Run the survey and targeted search before the
face check. The full grid is never required as one dense label array.
Five-second results are checked separately below.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_view_test.py`, `python -B src/envelope_836_check.py`.*

For a fresh browser capture, create an empty project directory and pass its
name to both scripts below. For independent recalculation from retained
captures run only the second command.

    python -B envelope_view_test.py NEW_DIRECTORY
    python -B envelope_836_check.py scan_836_9226_run

The paired image calculation for specimen 836 checked ⟨n⟩ face and
spacing classifications. Each spacing yielded the same ⟨n⟩ neural and one
cardiac exceptions. All reported exception intervals contained the independent
values. No ambiguous classifications occurred. This check uses the browser
range as given and the shared face index. It does not verify individual
early-stop intervals for faces classified inside. The specimen 9226 browser
scan matched the prior offline classifications and step counts. The earlier
viewer and reports are archived in pre_scan_view.zip. Updated report digests
reflect the viewer change. Numerical results were unchanged.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_view_test.py`, `python -B src/envelope_836_check.py`.*

## Specimen 6524 depth scan

The scan groups contacts by the depth of the higher cell in traversal
order. At one second each group includes up to 17 preceding and 16 following planes.
The lower neighbour can receive the tracer one plane below the indexed
cell. The one-second scan follows at most 16 jumps, so no walk can leave the retained
planes before its last evaluated step. Original face numbers are retained.
The memory limit applies to each padded label array. It excludes the
browser, worker, run index, results, other arrays and garbage collection.

For the one-second settings above, ⟨n⟩ faces were checked under each of
three spacing assumptions. The browser used three groups with ⟨n⟩ core
planes and a largest label array of ⟨n⟩ bytes. The second calculation
used eight groups with ⟨n⟩ core planes and a largest array of ⟨n⟩
bytes. Step counts and exception addresses matched. The comparison allows
absolute endpoint differences up to ten to the power of minus 14 micromoles
per litre across runtimes.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/envelope_depth_test.js`, `python -B tests/envelope_large_test.py`, `python -B src/envelope_large_check.py`.*

| Spacing | Outside sampled range | Ambiguous |
|---|---:|---:|
| Centre bounds | ⟨n⟩ | ⟨n⟩ |
| Edge bounds | ⟨n⟩ | ⟨n⟩ |
| Published depth | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/envelope_depth_test.js`, `python -B tests/envelope_large_test.py`, `python -B src/envelope_large_check.py`.*

Run node envelope_depth_test.js for split versus unsplit small grids.
Run python -B envelope_large_test.py for browser export, cancellation,
face replay and reset. Run python -B envelope_large_check.py for the second
partition and paired label image check. Keep assertions enabled. The
paired check used 19-cell-wide windows and a sparse matrix exponential.
For all ⟨n⟩ flagged combinations on ⟨n⟩ distinct faces, the independent
interval overlapped the scanner interval and lay outside the sampled range.
It shares the face index and did not independently solve the unflagged
cells. No biological inference follows from this numerical comparison.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/envelope_depth_test.js`, `python -B tests/envelope_large_test.py`, `python -B src/envelope_large_check.py`.*


## Five-second exhaustive scans

Use an exchange speed of one micrometre per second and a duration of five
seconds for the following runs. The dimensionless expected jump count is
computed separately for each spacing. If the largest mean is at most two,
the scanner retains the original 16-jump budget. For larger means up to
six, it allows 24 jumps, retaining 25 preceding and 24 following planes.
It still accounts for all omitted probability in the upper endpoint.
If a bound straddles the sampled range boundary at the budget limit,
the classification remains ambiguous. Larger means are rejected.

| Specimen | Source to receiver | Faces | Outside at centre / edge / published spacing |
|---|---|---:|---:|
| 836 | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 836 | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 6524 | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 9226 | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 9226 | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_view_test.py`, `python -B src/envelope_836_check.py`, `python -B tests/envelope_large_test.py`.*

No ambiguous classifications occurred in these runs. Each row uses its
own combined sampled range. The anatomical labels and direction of tracer
exchange vary. These counts cannot establish a developmental trend.

For a fresh capture, create an empty directory and substitute it for
NEW_DIRECTORY in both commands. The retained five_second_exports directory
can be used directly for the second command.

    python -B envelope_view_test.py NEW_DIRECTORY --five
    python -B envelope_836_check.py NEW_DIRECTORY --five
    python -B envelope_large_test.py --five
    python -B envelope_large_check.py --five
    node envelope_depth_test.js
    python -B envelope_scan_test.py

The paired whole-grid check on 836 agreed with all ⟨n⟩ face and
spacing classifications. The 9226 scan retained its original jump budget
and reproduced the previous full-grid comparison. The earlier reports
in before_long_scan preserve the original inputs and results.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_view_test.py`, `python -B src/envelope_836_check.py`, `python -B tests/envelope_large_test.py`.*

For specimen 6524 the four-section browser scan and eleven-section check
agreed on ⟨n⟩ distinct flagged faces. The peak padded label arrays were
⟨n⟩ and ⟨n⟩ bytes respectively. A separate sparse matrix
exponential on paired image windows 27 cells wide produced overlapping
intervals outside the sampled range in all ⟨n⟩ flagged face and spacing
combinations. This shares the indexed addresses and does not independently
test unflagged cells. The largest padded array is not a measurement of
total browser memory. No clinical accuracy is established.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/envelope_view_test.py`, `python -B src/envelope_836_check.py`, `python -B tests/envelope_large_test.py`.*

## Full receiving-face reference for specimen 6524 at five seconds

The earlier 27-cell windows checked flagged faces only. The subsequent
large_reference.py run checked all ⟨n⟩ receiving faces for each of
three spacing assumptions. Each paired image label was checked against
the shared indexed face addresses. The region contains 16,144,670 active
cells with at least 32 steps of padding where the stack permits.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/large_reference_test.py`, `python -B src/large_reference.py`, `python -B tests/five_second_audit_test.py`.*

The reference expands the exponential of the symmetric exchange operator
in Chebyshev polynomials through degree 32. The normalized step matrix
is symmetric and stochastic, so its spectrum lies in the interval from
minus one to one. Each matrix multiplication reaches at most one grid
neighbour. A polynomial of degree ⟨n⟩ therefore has identical receiving
values on the retained region and full grid in exact arithmetic. The
positive series for the modified Bessel coefficients gives a geometric
upper bound on the omitted terms, scaled by the square root of the full
grid cell count. This bound excludes floating-point error.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/large_reference_test.py`, `python -B src/large_reference.py`, `python -B tests/five_second_audit_test.py`.*

All ⟨n⟩ replay intervals contained the corresponding reference value.
The smallest observed endpoint margin exceeded ⟨n⟩
micromoles per litre. The saved browser classifications matched
the reference for both inside and outside faces. The browser stores explicit
intervals only for flagged faces. The remaining intervals were recomputed
with the scanner under Node. The calculation shares the face index, candidate
label mapping, assumed spacings and synthetic exchange model.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/large_reference_test.py`, `python -B src/large_reference.py`, `python -B tests/five_second_audit_test.py`.*

At published depth, the receiving minimum was about ⟨n⟩ micromoles
per litre and the maximum about ⟨n⟩, each at one face of the replay
catalogue (face numbers in data/derived/contact_replay.js, not redistributed).
These are numerical values for the specified experiment only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/large_reference_test.py`, `python -B src/large_reference.py`, `python -B tests/five_second_audit_test.py`.*

Across all five recorded interfaces the five-second audit counts ⟨n⟩
faces under three spacing assumptions, giving ⟨n⟩ classifications.
Of these, ⟨n⟩ fell inside the corresponding combined range and ⟨n⟩
outside. These are repeated scenario comparisons, not unique cells or
independent biological observations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/large_reference_test.py`, `python -B src/large_reference.py`, `python -B tests/five_second_audit_test.py`.*

Run with assertions enabled. The large calculation uses pinned remote
atlas inputs and several gigabytes of memory. The count audit uses saved
local evidence. Different numerical libraries can change exact digests.

    python -B large_reference_test.py
    python -B large_reference.py
    python -B five_second_audit_test.py
    python -B five_second_audit.py
