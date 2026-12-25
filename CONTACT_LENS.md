# Inspecting the five-second tracer replay

> **Values not included.** ⟨n⟩ marks a number computed from sources whose redistribution licence is not cleared (the de Bakker et al. 2016 atlas files, the de Bakker thesis supplement or the CHN fetal brain atlas; [grounding_sources.md](docs/grounding_sources.md), section 15). Methods, caveats and validation labels are unchanged. A paragraph or table with ⟨n⟩ is followed by a line naming the commands that reproduce its values on your own computer, after `python -B build_local_data.py` builds the local data ([obtaining_data.md](docs/obtaining_data.md)); the values are what those commands print or what the page panel described shows. These commands were not re-run when the values were taken out (UNKNOWN whether every command prints every value). Releases up to v0.2.1 and their history contained the original text; this repository starts again at v0.3.0 without them.

Open stage_view.html and select the original three atlas label files for specimens 836, 6524 and 9226. After the fingerprints match, expand **Explore tracer exceptions in three dimensions**. Start with specimen 6524, published depth. Face ⟨n⟩ should appear at zero-based grid coordinates (⟨n⟩, ⟨n⟩, ⟨n⟩). The half step places it between planes ⟨n⟩ and ⟨n⟩.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/contact_replay.py` (the face list is `data/derived/contact_replay.js`) and `python -B tests/contact_lens_test.py`.*

Rotate with the arrow keys or drag. Select an amber point or step through overlapping points with the previous and next buttons. **Focus face** centres the selected point and restores full depth. **Shared surface** isolates contact midpoints. The depth slider cuts along the original stack, independent of rotation.

Amber is a computational exception. A synthetic receiving concentration interval fell entirely outside the sampled comparison range after five simulated seconds. A marker can be behind the foreground tissue. The same face may be flagged under several spacing assumptions. Counts across assumptions are not counts of distinct physical sites. No diagnosis, delivery route, treatment, or patient forecast follows from this replay.

## Reproduction

- Run `python contact_replay.py` to compare the local catalogue against the recorded audit and its input digests. Use ordinary Python with assertions enabled.
- Run `node contact_lens_test.js` for three orthogonal toy grids, invalid indices and corrupted positions.
- Run `python contact_lens_test.py` with the repository atlas readers, Playwright and Microsoft Edge available. The readers can require network access. Set LENS_PREVIEW to a local image path for an optional screenshot.

The worker rebuilds connected components from original label runs. It checks the source and face count, then looks up both adjacent cells in the original runs for every flagged face. Display samples are capped at 260,000 cells per label. Marker positions use the complete ordered interface. A changed face ordering could still identify another valid face of the same pair. Revalidate the mapping if the component traversal changes. Biological identity, physical calibration and predictive utility remain unknown.

## Receiver history

Select an amber marker, then **Calculate history and slices**. Move the time slider from zero to five synthetic seconds. The chart shows the concentration in the adjacent receiving cell. The anatomy and amber markers remain fixed at the recorded endpoint. Selecting another marker or spacing clears the chart. Curve heights are scaled separately for each calculation.

The model initializes the selected label at one micromole per litre and all other included labels at zero. Each shared grid face permits symmetric exchange at one micrometre per second divided by the spacing perpendicular to that face. Missing labels reflect the walk. There is no flow, consumption or growth. All occupied labels contribute even when hidden by the display controls.

For a selected face the solver reconstructs a cube of 51 cells per side around the higher-index neighbour from the original spans. Either receiver lies within one cell of the centre. A walk of at most 24 jumps cannot escape the cube. The solver calculates the probability of reaching the source label after each jump count and weights those probabilities by the Poisson distribution at each tenth of a second. The upper limit includes the omitted probability mass. Both limits include a numerical allowance of 0.00000000001 micromoles per litre except at the known initial state. Floating-point error is not certified. These intervals describe numerical truncation under fixed inputs. They do not cover biological uncertainty.

The chart is withheld when its endpoint interval is disjoint from the recorded interval. Overlap checks implementation consistency only. Both calculations share a transport model and label data.

Run `node face_history_test.js` for exact two-cell exchange in both directions on each axis and a comparison against the full-grid solver with a hole and three labels. Run `python contact_lens_test.py` for browser checks on the first marker of each interface and spacing.


## Local concentration sections

The slider also updates three perpendicular 33 by 33 sections through the receiving cell. The first named axis increases to the right and the second downwards. Sections stay aligned with the specimen file when the perspective view rotates. The colour scale stays fixed from zero to one micromole per litre across time and specimens. The white box identifies the receiver. Dark gaps carry no concentration estimate. Each grid step occupies the same screen distance even when physical spacings differ.

The forward solver initializes the selected label throughout an 83 by 83 by 83 region. The displayed half-width of 16 cells, one possible cell of receiver offset and 24 jumps require a radius of 41 cells. Each step discards the outermost layer so artificial crop boundaries cannot enter the retained terms. The colour uses the partial sum plus half the estimated upper limit on omitted probability mass. The limit sums a geometric series starting at term 25 with the mean jump count divided by 26 as the maximum subsequent ratio. The display uses rounded floating-point values. It does not bound calibration or model error.

Every frame checks the centre of each section against the reverse walk. These paths share the label reader, grid and exchange assumptions. A disagreement withholds the chart and sections. Matching intervals cannot establish biological accuracy.

Run `node contact_field_test.js` to check spatial values against cosine expansions for reflecting chains and a separable rectangular source in a three-dimensional box. The test includes overlapping sections, background masks and rejection of a damaged receiver history. Browser tests compare the rendered section pixels at zero and five seconds for the first flagged face under each spacing assumption.

## Rotating local concentration volume

**Calculate history and slices** also opens the local field in the main camera. Uncheck **Show local concentration volume** to return to the specimen view. The anatomy selector controls that wider view. The local volume includes every occupied label in the solver, regardless of the anatomy selector. The timeline changes the synthetic field while the specimen geometry remains fixed.

The volume stores all 35,937 positions per time point in a cube centred on the receiving grid cell. That centre is half a grid step from the selected interface along its normal. The local view uses the selected spacing on each axis. Drag to rotate and use **Depth retained** to expose successive file planes. The cut changes visibility only. The solver still uses the full neighbourhood. The white ring projects the selected interface, which can be behind other cells.

Only exposed walls facing the camera are drawn. Surface shades vary with orientation, so read quantitative values from the receiver history. The rectangular boundaries come from the local crop. No anatomical boundary is inferred at those edges. Outside-label cells remain empty.

Run `node contact_field_test.js` to compare every occupied cell of the rectangular test box with the separable solution over 51 times and to test the cut, wall orientation, drawing order and reversed receiver. Run `python contact_lens_test.py` to compare canvas images at the endpoints and check the depth cut, rotation and return to the specimen view.

## Locating the volume within the specimen

Two views beneath the local camera show the sampled atlas labels and the selected tissue pair. Teal and violet identify the two candidates. Blue shows other included labels. The views share the local camera rotation and the selected spacing. Each view fits its own projected bounds, so distances on screen cannot be compared directly across panels.

The white point is the receiving grid cell centre in zero-based column, row and depth coordinates. Its position differs from the interface midpoint by half a grid step along the face normal. The amber wireframe joins the eight corners at plus or minus 16.5 grid steps along each axis. Its reported lengths equal 33 times the assumed spacings in micrometres. It marks the full displayed region including any empty portions. The calculation uses a larger neighbourhood. Cutting or changing time leaves this reference box intact.

These projections overlap samples without resolving depth. Each additional label gets the same sampling budget, rounded up from a shared target of 120,000 points. Drawing also subsamples large point sets. Brightness does not measure volume, density or concentration. The atlas includes a subset of tissue labels. Empty space cannot establish anatomical absence.

Run `node contact_lens_test.js` for projected centres, axis reversals, corner spans with unequal spacing and inclusion of a third label. The browser test compares the locator at both endpoints, checks for a changed projection on rotation and verifies that leaving volume mode hides the locator.

## Moving between scales

After calculating a volume, use **Camera scale** or jump to **Atlas**, **Pair** or **Local**. The slider supports arrow keys. **Reset view** restores the local fit, default orientation and full depth. The displayed view width is in micrometres under the selected spacing assumption.

Atlas fits the projected samples from all included candidate labels plus the full local box. Pair fits the two selected labels and box. Local centres the receiving cell and fits the occupied volume. The slider interpolates projected position and scale between these three frames. Only the camera and sample opacity change. The same field, receiver, time and spacing remain selected. Intermediate positions carry no developmental time meaning.

The local volume draws over the sample clouds even when other tissue lies in front of it. This makes it possible to inspect the calculation inside the specimen. It cannot establish an unobstructed anatomical path. Depth cuts affect the local volume alone. The two overview panels retain their independent fits. The viewer reuses projected samples until the rotation or selection changes.

Run `node contact_lens_test.js` to check three reference points across all 101 slider positions. Run `python contact_lens_test.py` to exercise preset changes, keyboard zoom, receiver readouts and a local image round trip in the browser.

## Comparing Carnegie stages

With the three original files loaded, expand **Explore tracer exceptions in three dimensions**. The comparison strip uses candidate label names to find the two tissues in each specimen, regardless of their numerical codes. Teal shows the alphabetically first name, violet the second. The main viewer instead colours the source and receiver by experimental role. Check the source printed on each button before comparing experiments.

Each preview projects up to 6,000 sampled grid cell centres per label. These are reconstructions from segmented specimens. **Register to stage 18 at a shared scale** uses a common projection and magnification for the three previews. Unchecking it restores individually fitted file views. The choice persists when selecting another face. File axes can differ between specimens and screen size alone cannot establish growth. Stages are discrete observations from different specimens. No intermediate anatomy, longitudinal trajectory or prediction is implied.

Areas use the entire labelled pair, including disconnected components. For each face normal multiply its count by the two perpendicular grid spacings in micrometres. Sum the three products and divide by one million for square millimetres. The result depends on spacing, sampling resolution and grid orientation. It is a grid contact area, not a calibrated anatomical surface measurement. The tracer replay can cover a smaller connected interface.

Selecting a stage loads a separate recorded experiment. The worker reconstructs the actual pair and checks it against both names. The previous receiver history and local field are cleared. The first flagged face of the new experiment has no established correspondence to the previously selected face. A missing replay leaves the anatomical comparison available.

Run `node contact_stages_test.js` for direct adjacent-cell comparisons on twelve synthetic grids with unequal spacing, swapped labels and invalid inputs. The browser test exercises stage changes and the missing replay state.


### Registration diagnostics

Stage 18 is the middle reference. For each specimen, normalized grid coordinates are multiplied by the grid dimensions and selected spacing in micrometres. Full label centres for the eight other tissues define a rigid rotation and translation into the reference frame. No reflection, size scaling or local warping is applied. The two displayed tissues are withheld. The registered previews project onto the reference column and row axes. Their common bounds cover the sampled pair in all three specimens. Changing the pair changes the landmark set. Registration affects these previews alone.

**Centre gaps** give the three-dimensional distances between the transformed withheld centres and their reference counterparts in label order. **Maximum shift** is the largest distance from a full-fit withheld centre to its position after dropping one of the eight landmarks and refitting, over both tissues and all omissions. A failed omission gives unknown sensitivity. A failed full fit leaves only native views available. Neither metric is a confidence interval. Real differences between specimens, reconstruction errors, calibration and landmark choice can all affect these distances. A small shift can accompany a large gap.

Run `node contact_stages_test.js` for known rigid motion, a displaced withheld centre, a perturbed fitting landmark and degenerate geometry. Run `python contact_lens_test.py` to check the comparison in the browser, including restoration of the same registered preview pixels after switching to native views.

### Comparing registration methods

Open **Compare registration methods and omitted landmarks** below the stage cards. The comparison uses the same spacing assumption and stage 18 reference as the previews. It does not change the preview transform.

- **Rigid rotation** fits a translation and continuous three-dimensional rotation.
- **Axis rotations** searches the 24 handedness-preserving signed permutations of the file axes with translation.
- **Regional adjustment** starts with rigid rotation and adds a distance-weighted correction from the eight fitting landmarks. The implementation limits the correction using the displacement derivative bound in stage_geometry.js.

For each method, each non-reference specimen and each of the 45 unordered tissue pairs, fit using the eight remaining centres. Average the two withheld Euclidean centre distances, then average over pairs, in micrometres. Each tissue is withheld nine times. These overlapping comparisons are dependent. The mean is unknown if any full fit fails. The method with the smallest observed mean may have larger errors on a particular tissue pair.

Expand **All omissions** for the two displayed tissues. Each row names one excluded fitting landmark. The two numbers are the distances each withheld centre moves relative to the full fit, in the displayed tissue order. The reported largest shift is over both centres and all eight omissions. If an omission fails, the maximum remains unknown and successful rows remain available. An influential landmark may reflect real developmental differences, calibration or segmentation. This result alone cannot justify removing it.

Run `node contact_stages_test.js` to check recovery across all pairs, attribution of a known perturbation, label reversal, failed full fits and failed omissions. The browser test opens the comparison on cardiac and neural data and checks the presence of the per-landmark rows.
