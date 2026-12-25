# Local reconstruction for six Carnegie stages

> **Values not included.** ⟨n⟩ marks a number computed from sources whose redistribution licence is not cleared (the de Bakker et al. 2016 atlas files, the de Bakker thesis supplement or the CHN fetal brain atlas; [grounding_sources.md](docs/grounding_sources.md), section 15). Methods, caveats and validation labels are unchanged. A paragraph or table with ⟨n⟩ is followed by a line naming the commands that reproduce its values on your own computer, after `python -B build_local_data.py` builds the local data ([obtaining_data.md](docs/obtaining_data.md)); the values are what those commands print or what the page panel described shows. These commands were not re-run when the values were taken out (UNKNOWN whether every command prints every value). Releases up to v0.2.1 and their history contained the original text; this repository starts again at v0.3.0 without them.

In stage_view.html expand **Explore six Carnegie stages in one frame**. Add original Amira label files for stages 13 (836), 15 (3512), 16 (6517), 17 (6521), 18 (6524) and 23 (9226) one at a time from the [atlas catalogue](http://3datlas.3dembryo.nl/). See [source and licensing notes](anatomy_sources.md). No label files are included. The standalone viewer uses the same specimen previously examined in the [additional specimen evaluation](STAGE_ADDITIONAL.md). It does not add an independent validation subject to that evaluation.

The browser checks length and the pinned Secure Hash Algorithm 256-bit digest before sending the source to a worker. A worker reads compressed runs as row spans, checks each code count against the image stack and accumulates exact grid coordinate sums. It selects the middle rank of each of up to 9,000 strata per occupied nonzero code in file order. Whole-grid counts and displayed sample counts have distinct meanings. The projection uses header spans divided by the number of intervals between cell centres. Its apparent density and overlap depend on sampling and drawing order. The plane slider removes samples above the chosen file index. There is no depth occlusion model or inferred physical scale.

Named candidates use material order and unique colour agreement in both directions with one channel level of tolerance. Other codes remain selectable without a name. In stage 15, code ⟨n⟩ shares palette evidence with position ⟨n⟩. Position ⟨n⟩ has no occupied cells and remains in the comparison to avoid shifting subsequent names.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_3512.py`, `python -B tests/specimen3512_test.py`.*

Run `python -B atlas_3512.py` to stream both pinned formats, compare ⟨n⟩ plane fingerprints, check occupancy and test the nine candidate identities. Run `python -B specimen3512_test.py` with Microsoft Edge and Playwright to exercise the local viewer. Both tests require catalogue access. Transport authenticity is unknown. Pin matching establishes consistency with earlier recorded bytes. These tests do not establish anatomical truth, clinical utility or alignment with the three-stage comparison.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_3512.py`.*


## Switching and alignment

The viewer holds samples from each loaded specimen until release. Stage changes retain the camera angle, restore the full depth and follow the exact candidate name where available. An unresolved selection returns to all codes. Each specimen uses its own header centre spacing. Unaligned views fit each specimen separately. Do not infer absolute size from the display.

Load stage 16 and another stage to enable rigid registration. The solver rotates and translates the moving specimen using full-grid centres of shared named candidates. When isolating a named candidate it excludes that candidate and reports the distance to its stage 16 centre if available. That gap is in uncalibrated header units. Only exact candidate names shared by every loaded specimen enter the fit. Adding another specimen can change the landmarks and requires refitting. A different candidate selection refits the transformation. The previous frozen transfer experiment remains separate and unchanged.

Run `python -B intermediate_grids.py` to check the six pinned stage 15–17 objects and compare the generated metadata with intermediate_grids.js. The generator compares the digest of each complete decoded grid with its image stack, derives code counts and screens palette matches. Run `node intermediate_sample_test.js` for decoder and registration fixtures and `python -B specimen3512_test.py` for the six-file browser flow. The older atlas_3512.py checks stage 15 only and reports nine selected candidates.


## Common framing

Stage buttons select discrete specimens. Disabled buttons denote files that have not been loaded. The gaps between stage numbers are not time intervals. No intermediate anatomy is inferred.

With registration enabled, all loaded specimens use the same projection and magnification at a fixed angle. The combined view fits the union of transformed grid corners. For a shared candidate, bounds use all displayed candidate samples across specimens before the depth cut. Each cut follows the selected file's plane order. The selected named candidate is excluded from all fits. An unassigned or nonshared selection falls back to individual framing with an explicit message. Distances use header units and cannot distinguish anatomical differences from landmark and calibration effects.

Run `python -B sequence_grids.py` to compare the six pinned stage 13, 18 and 23 objects and verify the sequence metadata. Only the label stream contributes to geometry. The stage 23 probability stream is checked for framing and excluded. Run `node sequence_frame_test.js` for common landmarks, known translation, withheld displacement, projection bounds and missing references. This six-stage viewer has its own local input and does not change the original three-stage tracer experiment.

## Measuring exposed tissue boundaries

Select a nonzero code and enable **Show sampled boundary of the selected code**. The full face count includes internal cavities, contacts with other labels and edges of the recorded field. File-edge faces are reported separately because the stack may truncate tissue. The area sums each face count times its two perpendicular header spacings. This is the area of a stair-stepped grid boundary in squared header units. It can depend strongly on grid resolution and orientation.

During decoding, adjacent runs of the same code are merged within each row. The worker compares row intervals with their neighbours along the other two axes, retaining one plane of row intervals. Each exposed face contributes to the total even after the display reservoir reaches 12,000 face midpoints per code. A deterministic reservoir sample of face midpoints supplies the depth-coloured view. Brighter points are nearer the camera. The cut hides points by the plane containing the owning cell. It does not generate a new cap or change the quantitative comparison.

With stage 16 loaded and registration enabled, the comparison excludes the selected shared tissue from the alignment. For each moving surface point, find the distance to its nearest sampled stage 16 point. Average those distances, repeat in reverse and take the arithmetic mean of the two directional means. Each direction uses up to 1,600 points per tissue, spread across the retained reservoir. A second estimate uses up to 800 of those points per tissue. Both estimates use the full depth before the cut. They weight sampled faces equally regardless of physical face area. Differences between the estimates show sampling sensitivity only. The values do not establish homologous points, biological error, or developmental change within one individual.

Run `node sequence_surface_test.js` for direct comparisons against the existing cell-by-cell boundary implementation, including cavity and crop cases, index range, sampling and asymmetric distances. Run `python -B specimen3512_test.py` for the six-stage liver comparison and browser controls.

## Shaded display mesh

Isolate a nonzero code and enable **Shaded mesh for selected code**. The viewer retains the original grid measurements and builds a separate display surface. When the retained face count equals the full exposed face count (currently up to 12,000 faces), the viewer draws two outward-facing triangles per original face, including cavity walls. This preserves isolated cells even if the reduced grid misses them. Coincident grid corners share vertex indices. The resulting stepped surface represents labelled cells, including artificial closures at file edges. Zero distance to these same labels demonstrates internal consistency only.

For larger labels the decoder also retains contiguous runs of boundary faces along the first grid axis. A packed integer stores the directed face index multiplied by 4,096 plus the row length minus one. The separate measurement reservoir is unchanged. The worker drops a label’s runs if retaining another would exceed 1,500,000 runs per label or 6,000,000 retained runs per file. At the file limit a named label may displace the largest unassigned run list. These limits bound retained entries only. Peak memory also includes temporary arrays, browser copies and the other loaded specimens. For up to 350,000 runs the viewer combines adjacent equal runs in the same plane into rectangles, checks total face coverage and shares coincident grid corners. The limit is 260,000 rectangles and 350,000 unique corners per mesh. Unequal rectangle edges can meet partway along a longer edge, so the display mesh is unsuitable for solvers requiring conforming elements.

Larger retained boundaries and those exceeding the rectangle or corner limits use a direct renderer. It projects three grid basis vectors once per frame, then emits two triangles for each packed face run into the same depth buffer. This assumes an affine projection. Clipping includes points within one billionth of a grid interval above the selected plane to tolerate roundoff. A frame still visits every run and can take longer to redraw on slower devices.

Before rendering, the direct path checks the exposed face count and verifies membership of up to 1,600 sampled face identifiers. For each axis it sums signed coordinates of perpendicular faces times their areas in grid units, using the low corner as the origin. The three sums must agree and be positive. Their common value times the cell volume is compared with the decoded label volume. This check measures stored geometry. Sample membership does not measure distance to projected pixels. The synthetic hollow-object test compares every rendered pixel with the individual-face renderer for three cuts.

If the runs are unavailable, the readout identifies a reduced display grid. Each axis is sampled at regular integer steps, centred within the file, with at most 192 samples per axis. The worker reads each sampled label directly from its original run. Missing a thin feature is possible even when its full-grid cell count is positive.

On this reduced grid the surface nets algorithm places one vertex at the average of the edge-crossing midpoints of each mixed cube. Neighbouring vertices form two triangles per label transition. A one-sample exterior border closes transitions at the edges of the display grid. Closures at cropped edges are artificial. Ambiguous configurations can join separate components or alter topology. The viewer stops at 350,000 vertices and reports unavailable if the selected label is absent from the sampled grid.

The renderer projects triangles using the same spacing, rotation and registration as the point view. A depth buffer selects the frontmost fragment. The plane control clips in original file coordinates without generating a cap. The opacity slider fades the visible surface against the background. It does not simulate transmission through tissue. Light and colour are illustrative. Shared framing uses the existing sampled bounds and may clip extremes. Area and distance measurements still use the original grid boundary pipeline.

Run `node sequence_mesh_test.js` to check closed-box edge incidence, orientation, unequal spacing, empty labels, raster clipping, opacity label sampling, reconstructed face sets, hollow volumes and run overflow. Run `python -B specimen3512_test.py` for the browser path across all six liver candidates and the stage 23 iris candidate. No test here establishes patient-specific anatomy.

### Display volume audit

For explicitly indexed meshes the viewer sums signed tetrahedral volumes over the uncut triangle mesh, using its first vertex as the common apex. The reference is the decoded label count times the product of the three source centre spacings. The readout is 100 times (mesh volume divided by reference volume minus one). A negative result indicates net loss. Nonpositive or nonfinite volumes yield UNKNOWN. Rotation, alignment, clipping and opacity leave the comparison unchanged.

This dimensionless comparison assumes a full cell around each source centre, including at the grid boundary. It includes both lattice sampling and surface reconstruction effects. Padding, ambiguous topology and cancellation between regions can mislead. A single isolated sample on an unreduced grid produces a cube with one third of each cell dimension and only 1/27 of the reference volume. Never infer local boundary accuracy, biological volume or individual growth from this comparison.

### Local display error

For explicitly indexed meshes the shaded view takes up to 1,600 evenly spaced entries from the deterministic reservoir of up to 12,000 exposed source faces per label. Each face centre is compared with the nearest point on any uncut triangle of the same displayed label, in the original specimen frame. Axis-aligned bounding boxes prune triangle groups using minimum possible distance. The viewer caches nearest-rank median, 95th percentile and largest sampled distance until the mesh changes. Distances use file header units of unknown physical calibration.

Faces receive equal weight regardless of area. Sampling can miss small components, and the largest sample distance is no upper bound on unsampled errors. This one-way check can miss extra geometry and nearby unrelated sheets. It measures display fidelity to labels only. Run node sequence_mesh_test.js for analytic distances and exhaustive comparisons and python -B specimen3512_test.py for the six-file browser check.

### Two-label tracer experiment

In the six-stage viewer select a nonzero tissue and expand **Explore exchange across a shared tissue boundary**. Choose a receiving code. Changing specimen or source clears that choice. Candidates are sorted by shared area within the current specimen. Code zero, exterior boundaries, corner touches and edge-only contacts are excluded. Unassigned neighbours retain their numeric identity.

The decoder counts every unlike, nonzero pair once per shared face along the three grid axes. Multiply each directional count by both perpendicular centre spacings to obtain area in squared header units. The volume convention includes one full cell per centre. The analytical stageExchange solver normalizes volumes by the full grid volume and area by its two-thirds power. Both slider values are divided by 100. Time and coupling are dimensionless. The source begins at concentration one, the receiver at zero. The readout reports the fraction of the initial amount in the receiver and relative mass balance error. It uses the full uncut labels independently of mesh sampling and alignment.

This sealed pair treats each label as well mixed, even across disconnected parts. Specimen contact does not establish permeability, anatomical connectivity, oxygen requirements or any rate in physical time. No treatment or individual predictions follow. Run node stage_exchange_test.js for contact enumeration, scale invariance and comparison with numerical integration. Run python -B specimen3512_test.py to exercise specimen changes and zero-time controls.

### All-label tracer network

Select a source in the six-stage viewer, expand **Explore exchange across a shared tissue boundary** and check **Include all occupied nonzero labels**. The receiver selector becomes inactive. The table orders all compartments by fraction of initial tracer mass. The source starts at unit concentration and every other label starts at zero. Time and coupling retain the two-label normalization. Setting either to zero keeps all mass at the source.

Each pair of face neighbours contributes one undirected edge with normalized shared area. Net transfer into a label equals coupling times the sum over neighbours of area times the neighbour concentration minus the local concentration, with the difference taken before multiplication. Divide by normalized label volume for the concentration derivative. Equal and opposite fluxes conserve mass. The stageNetwork solver uses a short Poisson series and repeated matrix squaring, checking column sums before normalization. Its current limit is 128 compartments. Numerical balance alone cannot establish physical correctness.

The experiment combines disconnected pieces sharing a code and includes unassigned codes. This can create indirect transport routes that do not exist biologically. Treat outputs as a sensitivity experiment on label geometry. A rendered surface is never used to infer permeability.

Run node specimen_network_test.js for indirect pathways, isolation, scaling, pair equivalence and size limits. Run python -B stage_network_test.py for independent matrix exponentials. The browser check in specimen3512_test.py rebuilds the operator from the displayed experiment's graph and compares each concentration and mass fraction with a separate matrix exponential at absolute tolerance 1e-10. This verifies solver agreement conditional on the graph. The independent grid checks in stage_exchange_test.js cover face counting on synthetic inputs.

### Regional equilibrium without cross-gap mixing

Open **Where can tracer reach without crossing gaps?** under the six-stage exchange panel. A piece contains cells with the same nonzero code connected by shared faces. A region allows a path through any nonzero code by shared faces. Contact across only a corner or an edge never joins regions. The decoder joins horizontal runs with overlapping neighbours in the previous row and previous plane. It tracks separate unions for pieces and regions and checks each label total against its source count.

All source cells start at concentration one, even if they occupy multiple regions. Every other cell starts at zero. In the positive-coupling equilibrium limit each region independently reaches the ratio of its source cell count to its total cell count. Cells have identical volume within each specimen. Each piece contributes its cell count times this ratio divided by the total source count to the displayed mass fraction. This conserves each region's initial amount. The table aggregates pieces only after this calculation. Reachable cells belong to a region with at least one source cell.

For example, place labels ⟨n⟩ and ⟨n⟩ on one side of a gap and 2 and 3 on the other. Starting from label ⟨n⟩ leaves label ⟨n⟩ empty. The label-only transient model can incorrectly transfer tracer through label ⟨n⟩. Its time controls and earlier assumptions remain separate. The regional experiment assumes all nonzero contacts transmit tracer, including unassigned codes. Grid gaps, cropping and segmentation can alter connectivity. Neither experiment establishes biological pathways.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`.*

Run node specimen_network_test.js to compare piece sizes, reachability and mass fractions with independent cell flood fills. The browser test checks regional mass totals for six specimens and component counts for code ⟨n⟩ against three reference grids.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`.*

### Finite-time exchange between connected pieces

Select a source, expand the regional equilibrium experiment and press **Simulate exchange between pieces**. The finite-time column uses the current relative time and coupling, independently of the pair receiver and label-network toggle. Changing inputs clears the finite-time column. The equilibrium column always describes the positive-coupling limit, even if the finite-time experiment uses zero coupling.

Each maximal face-connected piece of a single label is well mixed. Adjacent unlike pieces exchange across their shared faces. When two partial pieces merge during row decoding, counts for common neighbours are added in each direction. Before simulation, the sum across piece interfaces must reproduce the original label contact counts on each grid axis. Background and file boundaries are sealed.

Let L be the cube root of the grid volume in header coordinates. Each face perpendicular to axis k contributes L divided by the centre spacing along k to an interface weight. Dividing this weight by the piece cell count gives normalized area divided by normalized volume. The solver advances each edge with the analytical two-compartment solution for half a time step, then visits edges in reverse order for another half step. This symmetric splitting preserves mass per connected region in exact arithmetic. The reported balance error is the maximum of the global relative error and regional errors relative to their starting mass, with absolute cell-equivalent error for initially empty regions.

The display uses 128 steps and reports the maximum absolute label-share changes in percentage points at two refinements. Small aggregate changes can mask piece errors. The solver has no demonstrated uniform error bound on atlas specimens. Time and coupling are dimensionless. Connectivity and exchange are hypotheses about segmented grids and have no established physiological calibration.

Run python -B piece_flow_reference_test.py for independent cell labelling, face enumeration and matrix exponentials on 24 synthetic grids. Run node specimen_network_test.js for analytical checks and a gap separating repeated labels. The browser regression python -B specimen3512_test.py checks six specimens, zero time, inaccessible labels and total displayed share.

### Tracer map and time samples

After **Simulate exchange between pieces**, scrub the 17 saved time samples from zero through the requested final time. The 128-step calculation supplies every eighth step and the 64-step calculation every fourth step. Each snapshot is a copy of the concentration vector. No temporal interpolation or additional solve is involved. The finite-time table remains at the final time. Changing the source, specimen, requested time or coupling clears playback.

Each sampled cell is assigned to its final connected piece after row unions finish. This retains the distinction between disconnected pieces sharing a tissue code. Sampling uses at most 9,000 interior cells per nonzero label, so small components can be omitted and point density cannot be interpreted as volume. The map uses the unaligned specimen with header spacing and a separate viewing angle. Each sample covers a two-by-two pixel square. The largest value at each pixel wins. Transparent areas have no sample. The optional thin section includes samples within 2.5 percent of the projected depth range on either side of the selected centre, truncated at the extremes.

Relative concentration uses a fixed zero-to-one scale. The difference view computes the absolute difference between time-matched concentrations for each piece before projection. It scales to the largest visible sampled difference, using one when all differences are zero. Check the numeric legend before comparing views. Both modes use square-root colour mapping. A bright difference can be numerically tiny. These differences indicate step sensitivity and cannot bound numerical or biological uncertainty.

Run node specimen_network_test.js for late unions, isolated samples, overlap, clipping and colour tests. The six-stage browser regression in specimen3512_test.py checks time scrubbing, view changes, depth selection, restoration and invalidation. Set FLOW_PREVIEW to a local image filename for stage 23 captures.

### Shaded tracer and translucent volume

The Rendering menu in the tracer map adds two orthographic views. Both use the centred display lattice with at most 192 samples per axis. During decoding, one-based linked lists join lattice cells when pieces merge. Final indices follow the solver's ascending label and within-label piece order. Zero denotes background. This mapping uses source-cell membership, with no nearest-label interpolation. It is separate from the full-resolution single-tissue mesh.

Each ray splits at grid boundaries and, if enabled, the section limits. The section spans ⟨n⟩ of the rotated display box depth, clipped to the box. Shaded surface uses the nearest occupied interval. Translucent volume combines scalar values from front to back before colour mapping. Each occupied interval of length L has opacity ⟨n⟩ − exp(−4L/D), where D is the display box diagonal in the rotation plane. The accumulated weighted value is divided by total opacity. The factor four is an illustrative rendering choice. The reported peak uses encountered cells before blending. Lighting uses changes in front depth. Colours are qualitative and do not represent optical properties. Stair steps, banding, occlusion and missing small structures can affect both views. The solver uses the original piece network regardless of rendering mode.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`.*

Run node specimen_network_test.js for opposite views of a repeated label, an empty section, an analytic opacity comparison and sensitivity scaling. The browser test exercises both modes across six stages. With FLOW_PREVIEW set it also saves stage 23 initial-state volume and cut screenshots.

### Hypothetical uptake and tracer accounting

Under **Where can tracer reach without crossing gaps?**, enter two rates between zero and one per unit of relative time, then choose **Simulate exchange between pieces**. The first rate applies to every piece of the source label. The second applies to every other nonzero label, including unassigned codes. Both default to zero. Only the finite-time piece model uses these rates. The passive equilibrium column remains a separate reference.

With supply disabled each step consists of forward exchange half-steps, a full uptake step and reverse exchange half-steps. For rate r and step duration h the exact fraction removed from a piece during uptake is 1 − exp(−rh). The exponent is dimensionless. The solver accumulates the removed amount at the piece where it was consumed. At the final time the table gives each label’s remaining and consumed amounts as percentages of the initial total. Both quantities enter the global and regional balance checks and the comparison between successive step counts. The map displays remaining concentration.

Two additional 128-step runs multiply both uptake rates by 0.75 and 1.25, holding time, coupling, geometry and supply settings constant. This chosen sensitivity range is illustrative. It has no population confidence interpretation. Uptake is proportional to available synthetic tracer. It does not estimate physiological demand, unmet need, placental supply or a clinical dose. Replenishment defaults to zero.

Run node specimen_network_test.js to check isolated regions, zero time, zero coupling, equal-rate decay at all saved times and sensitivity endpoints. Run python -B piece_flow_reference_test.py for unequal-rate comparisons against a matrix exponential augmented with cumulative consumption on 24 independently segmented synthetic grids. Run python -B specimen3512_test.py to exercise equal-rate accounting and invalid input handling across the six atlas specimens.

### Limited replenishment of synthetic tracer

In the finite-time experiment, set **Refill rate** and **Reserve fraction** between zero and one. Each source piece starts with concentration one and its own external reserve equal to the chosen fraction of its initial amount. Reserves are never shared, including between pieces of the same label. Non-source pieces can receive tracer only by exchange. A zero refill rate leaves the entire reserve unused.

For a source concentration c and relative step duration h, a refill half-step supplies the smaller of the unused reserve per cell and (1 − c) × (1 − exp(−r h / 2)), where r is the refill rate per unit of relative time. The solver places one refill half-step immediately before uptake and another immediately after it. A depleted piece stops drawing from its reserve. Depletion can occur within a numerical step, so differences between successive refinements include the effect of approximating the depletion time.

Remaining plus consumed equals initial plus supplied, checked globally and within each connected region. All percentages use the initial amount inside the grid as denominator. A fully used ⟨n⟩ reserve therefore gives ⟨n⟩ remaining plus consumed. Unused reserve stays outside this sum. The refinement comparison includes total supplied as well as the per-label remaining and consumed fractions. These hypothetical reserves have no established relationship to placental delivery, biological demand or medical dosing.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/piece_flow_reference_test.py`, `python -B tests/specimen3512_test.py`.*

Run node specimen_network_test.js for analytical depletion, disconnected reserves, invalid controls and zero-input cases. Run python -B piece_flow_reference_test.py for an independently constructed affine matrix exponential with uptake and replenishment on 24 synthetic grids whose reserves cannot be exhausted during the test. Run python -B specimen3512_test.py for the six-stage browser experiment with a 1% reserve.

### Weighted uptake and reserve scenarios

Run **Simulate exchange between pieces**, then **Compare nine scenarios**. The browser computes the nine combinations in a local worker. Both uptake rates share a multiplier of 0.75, ⟨n⟩ or ⟨n⟩. The reserve fraction independently receives a multiplier of 0.5, 0.75 or 1. Each axis uses weights 0.25, 0.5 and 0.25 in that order. Joint weights are products. The assumed average reserve is ⟨n⟩ of the configured maximum, so this experiment is asymmetric relative to the baseline. Zero input rates or reserves stay zero. Refill rate, time, coupling, anatomy and initial conditions remain fixed.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

At each of ⟨n⟩ time samples the worker accumulates the weighted population mean and standard deviation of concentration separately for each piece. These statistics precede projection. In particular a projected maximum of piece standard deviations is different from the standard deviation of a projected maximum. The standard deviation legend adapts to the visible peak. The original tissue table continues to describe the baseline run. The scenario accounting table reports supplied, remaining and consumed tracer as percentages of the initial amount for each combination. Each combination checks regional and total balance. The reported refinement statistic is the largest absolute change across the three totals and nine cases when increasing the step count from ⟨n⟩ to ⟨n⟩.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

These weights are explicit research assumptions. The displayed variation excludes uncertainty in geometry, initial conditions, model structure and biological rates beyond the selected perturbations. It does not measure patient risk, a confidence interval or a bound on numerical error. Input changes invalidate prior results and cancel the outstanding worker.

Run node specimen_network_test.js for analytic decay moments, disconnected reserves, deterministic replay, zero spread and input rejection. Run python -B specimen3512_test.py to exercise the worker, time controls, accounting and invalidation across six specimens.

### Synthetic sequential readings

After comparing nine scenarios, expand **Update the forecast with synthetic readings**. The quarter-time and half-time selectors each accept high, low or missing. The final reading is withheld. The readout compares its prior and updated high probabilities. The scenario weight column and the scenario mean and standard deviation maps use the same updated weights. Earlier map frames are retrospective estimates given all selected readings. The original accounting summary and baseline tissue table stay unchanged. Removing both readings restores the original weights and maps.

The hypothetical sensor observes the amount remaining across all pieces divided by initial tracer. At each of the three times the threshold is the prior weighted mean of that quantity. Given a scenario, subtract the threshold from the scenario value, divide by 0.02 and apply the logistic function. Multiply by 0.98 and add 0.01 to obtain the high probability. These constants are illustrative. Readings are independent conditional on the scenario. Each nonmissing observation multiplies the prior weight by its likelihood before normalization. The final reading never enters that calculation.

The expected squared probability error (Brier score) integrates over every possible history and final binary outcome. The three columns use no readings, the quarter-time reading alone and both readings. The doubled-noise test generates outcomes with a logistic scale of 0.04. Both evaluations use the selected predictor. The absolute calibration gap averages the absolute difference between forecast and generating probabilities over histories weighted by their stressed probabilities. Matched-model calibration follows by construction. Lower squared error there can reflect greater discrimination. None of these scores establishes performance on actual measurements or individual pregnancies.

Run node specimen_network_test.js for analytical two-scenario updates, withheld-data separation, map moments and direct enumeration of all binary triples. Run python -B specimen3512_test.py for six-stage browser checks of posterior weights, map changes and exact restoration.

### Uncertain synthetic sensor quality

Choose **Sensor assumption** to use standard noise, doubled noise or equal prior probability of each. Standard remains the default. The unknown noise level is shared across the entire history. Within each model compute the probability of the observed history by summing over the original scenario weights. Multiply each model prior by that probability and normalize. These updated model weights combine the predicted final reading probabilities and the scenario weights used by the anatomical maps. No final reading enters the update.

A separate illustrative rule abstains from classifying the synthetic final reading when both earlier readings are missing. Otherwise it reports HIGH only when both component models exceed 55% probability of a high reading, LOW only when both are below 45%, and ABSTAIN for every other case including ties. This rule checks both models even when the selected predictor assumes one exclusively. The displayed range spans two assumptions only. The margins are design choices without clinical meaning. Abstention leaves the probability and maps available for inspection.

For each history length, coverage sums the probability of classified histories under the selected sensor prior. Expected error among classifications divides the probability of a wrong classification by coverage. When coverage is zero the conditional error is unavailable. The squared probability errors and calibration gaps still include every history. They are evaluated separately under each assumed generating noise level. The gap averages absolute differences conditional on each history. A mixture can improve performance for one generating model while degrading it for another.

Run node specimen_network_test.js for independent enumeration of scenario, persistent noise level and all binary triples, including missing input patterns and zero coverage. Run python -B specimen3512_test.py for browser checks of forecast changes, map restoration and abstention across six specimens.

### Planning synthetic tracer readings

Compare quarter-time, half-time and a fixed pair of attempts. A recorded half-time result closes the earlier window. Missing readings alone carry no clock information. Costs are illustrative credits. Usability is independent across attempts and independent of the hidden scenario. Even unsuccessful attempts consume credits. For each possible observation history, weight the squared change in the probability of a high final reading by its conditional probability. This equals the expected reduction in squared probability error under the selected model. Rank by total reduction within budget, breaking ties within 1e-15 by lower cost then earlier listing. Suppress gains at or below that tolerance. These calculations do not establish benefit under model mismatch or clinical utility.

Run node specimen_network_test.js for direct outcome enumeration and python -B tracer_plan_browser_test.py for an isolated browser fixture with two equally weighted scenarios. The fixture writes tracer_plan_preview.png.

### Full viewer measurement regression

Run python -B specimen3512_test.py to exercise the planner on Carnegie stages 13, 15, 16, 17, 18 and 23. The tracer balance paragraph and planning budget input must have distinct identifiers. The fast browser test now checks the whole document for duplicate identifiers before using its small synthetic fixture.

With the regression settings and standard noise, all six specimens favored both readings at three credits. Expected squared probability error was about ⟨n⟩ before observations. The combined reduction was ⟨n⟩ to ⟨n⟩. Half-time alone reduced expected error by ⟨n⟩ per credit versus ⟨n⟩ to ⟨n⟩ at quarter-time. This reverses the two-scenario fixture ranking. The small differences across these six specimens do not establish meaningful anatomical discrimination. Check spatially localized measurements before attributing differences to developmental anatomy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`.*

### Early measurement area

Select one atlas label or the whole specimen. Changing area clears the previous readings. Each early signal sums the simulated concentration times grid cell count across every piece of that label at frame ⟨n⟩ or ⟨n⟩ of ⟨n⟩ intervals. Divide by the initial whole-specimen tracer amount in grid cell equivalents. The final signal stays whole-specimen at frame ⟨n⟩. The sensor threshold follows the weighted mean of each signal. Noise retains its absolute scale in fractions of the initial tracer. Smaller signals can therefore lose predictive information independently of spatial dynamics.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Run node specimen_network_test.js for conservation, disconnected pieces and constant signals. Run python -B specimen3512_test.py for the first equilibrium table entry in each specimen, switching areas and restoring the prior map. That entry was label ⟨n⟩ in all six runs. Combined expected squared probability error reductions at stages 13, 15, 16, 17, 18 and 23 were respectively ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩. Whole-specimen reductions were ⟨n⟩ to ⟨n⟩. Label numbers alone do not establish anatomical correspondence. These synthetic differences cannot establish a developmental trend.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Fixed-share comparison

Before any readings arrive, the planner compares the selected area's best affordable schedule against two alternatives using the identical schedule, usability, sensor assumptions and final target. The fixed-share alternative multiplies each scenario's whole-specimen tracer amount by the ratio of weighted regional mean to weighted whole mean at each early time. It preserves the regional mean signal while removing variation in share between scenarios. A zero whole mean gives an unknown share and zero signal. The comparison disappears after observations because histories would have different likelihoods.

Run node specimen_network_test.js and python -B specimen3512_test.py. For label ⟨n⟩ and both early readings, regional minus fixed-share reductions in dimensionless expected squared probability error were ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ for stages 13, 15, 16, 17, 18 and 23 respectively. The control reproduced all six reductions to four significant figures. This bounds the observed contrast for these settings only. The small residuals have no established numerical or biological significance. Test unequal uptake across tissues and solver resolution before inferring a spatial effect.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Unequal uptake and time resolution

In PowerShell run `$env:UPTAKE_STUDY='1'; python -B specimen3512_test.py` in a fresh session. The optional study captures the graph used by the viewer. It deliberately fixes dimensionless time and coupling at ⟨n⟩ for every specimen, including stage 13 where the normal viewer regression starts at coupling ⟨n⟩. Refill rate is 1 per model time unit and reserve is 0.01 of initial amount before scenario scaling. Both early readings use label ⟨n⟩ and standard sensor noise. Rates below are source / all other labels per model time unit before demand scaling. They are hypothetical. Each cell is regional minus fixed-share reduction in expected squared probability error, dimensionless, for ⟨n⟩ / ⟨n⟩ / 256 time steps.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`.*

| Stage | 0.9 / 0.1 | 0.1 / 0.9 |
|---|---|---|
| 13 | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 15 | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 16 | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 17 | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 18 | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |
| 23 | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ | ⟨n⟩ / ⟨n⟩ / ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `node tests/specimen_network_test.js`.*

Equal rates of ⟨n⟩ gave absolute differences below ⟨n⟩ throughout. Reversing unequal uptake reversed the sign at all three resolutions. Magnitudes remain sensitive to resolution, especially stage 13. No convergence bound follows. The graph includes one source label and a pooled rate for the remaining labels. These results establish sensitivity to model assumptions only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `node tests/specimen_network_test.js`.*

Run node specimen_network_test.js for a separate exact two-compartment reference without refill. Maximum absolute errors in relative concentration over all ⟨n⟩ frames and nine scenarios were approximately ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ at ⟨n⟩, ⟨n⟩, ⟨n⟩ and 512 steps. The viewer retains 128 steps by default.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`.*

### Individual label rates

Open Individual label rates under hypothetical uptake. The source retains its own field. A blank field inherits the default for other labels. An explicit zero disables consumption while allowing exchange. Each override is a first-order removal rate per unit of relative time from 0 to 1 in increments of 0.01. All pieces with that label share the rate. Unassigned labels have no established tissue identity. A changed source or specimen clears the overrides. Editing a rate invalidates maps and forecasts until recomputed.

The numerical interface accepts either the original two rates or a Float64Array indexed by the specimen label, with zero at index ⟨n⟩. Demand multiplies every label rate together. Scenario variation is therefore correlated across labels. These hypothetical settings carry no measured physiological calibration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Run node specimen_network_test.js for exact replay against the two-rate interface, selective uptake and nine final maps. Run python -B specimen3512_test.py for invalid input, zero consumption in a selected neighbouring label and ensemble refresh across six specimens. LABEL_RATE_PREVIEW optionally specifies a local screenshot path.

### Independent uptake for one label

The default nine scenarios retain one shared multiplier. Select a label under Vary uptake independently for before running exchange to enumerate 27 scenarios. Its multiplier replaces the shared multiplier on all pieces of that label. The selected label and remaining labels each draw 0.75, 1 or 1.25 with respective probabilities 0.25, 0.5 and 0.25. The third independent draw controls reserve availability as before. All factors are dimensionless. Joint prior weights multiply. Observations may create posterior dependence. A zero baseline rate remains zero. The table's final column identifies the separate label factor. Changing the selection invalidates prior results. Changing the source or specimen clears the selection.

Run node specimen_network_test.js for all 27 direct replays and 17 frame means and spreads. For the synthetic line with labels [2,1,3,0,1,2], source 1, baseline rates [0.3,0.8,0.1] for labels 1 through 3, unit time, coupling and refill, reserve 0.1, equal noise prior and two high readings, the predicted probability of a high final reading was 0.695690 with shared uptake and 0.643066 with independent label 2. The comparison measures model sensitivity. It gives no evidence for which dependence assumption fits human development.

Run python -B specimen3512_test.py for six specimens, including normalization, scenario balance, posterior updates and clearing stale maps. INDEPENDENT_PREVIEW optionally supplies a screenshot path. The ensemble keeps three times as many scenario histories in independent mode. The rest of the labels still share a single multiplier.

### Balanced all-label samples

Select All labels and a seed before simulating exchange. The solver independently shuffles 32 entries for each label and reserve using a seeded 32-bit pseudorandom generator. Each column contains 8 low, 16 middle and 8 high factors. Every row has prior weight 1/32. Expand Factors in the scenario table to inspect the realized values. Changing seed clears prior results. The number of solver runs stays fixed as label count grows, while graph and factor storage still grow. The nine and 27 scenario modes remain exact for their respective discrete distributions.

The samples represent an independent model approximately. Individual frequencies are exact, but joint frequencies and conditional predictions vary with seed. On the preceding three-label fixture with all rates varying independently, enumerating all 81 combinations predicted 0.63870244 after two high readings. Signed sample errors for seeds ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ were ⟨n⟩, ⟨n⟩, ⟨n⟩ and +⟨n⟩. These are fixture observations only. They cannot bound errors for other graphs or histories. The sensor model range excludes sampling error.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Run node specimen_network_test.js for exact enumeration, repeated-seed replay, factor counts and direct final-frame checks. Run python -B specimen3512_test.py for the six-specimen viewer regression including posterior normalization and seed invalidation. SAMPLE_PREVIEW optionally names a screenshot destination.

### Adaptive all-label sampling

Choose All labels · adaptive. The starting seed defines a reproducible sequence of balanced batches of 32. Batch index starts at zero and each subsequent seed adds hexadecimal 9e3779b9 modulo 2 to the power 32. Compare even and odd batches as two disjoint pools, recomputing the sensor reference mean separately within each. Take the largest absolute difference in predicted probability of a high final reading over nine whole-specimen histories (missing, low or high at each early time) and three probabilities of doubled noise (⟨n⟩, ⟨n⟩ and ⟨n⟩). The one percentage point tolerance is an engineering choice. At 64 samples stop only if both the forecast and spatial checks are within tolerance. Otherwise include two more batches and stop at 128 regardless. The viewer reports unresolved disagreement. The current history and region also get a separate gap calculation without further sampling. Agreement cannot bound error, validate regional accuracy or establish convergence of maps or measurement planning.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Pool all accepted rows at equal prior weight and recalculate map means, standard deviations, budgets and forecasts from the pooled distribution. Four batches store four times the scenario histories of fixed sampling. Refinement of solver time steps and sampling disagreement measure different errors.

Run node specimen_network_test.js to compare with the 81-state synthetic reference above. Entries below are absolute probability errors in percentage points, averaged equally or maximized across the ⟨n⟩ history and noise settings per seed. All four adaptive runs reached ⟨n⟩ with the pool gap above target.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`.*

| Seed | Fixed mean | Adaptive mean | Fixed maximum | Adaptive maximum |
|---|---|---|---|---|
| 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 42 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 73 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 101 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

The comparison used more samples and does not establish an advantage over fixed 128-sample runs. A zero-uptake fixture stopped at 64. Run python -B specimen3512_test.py for adaptive browser coverage at Carnegie stage 13 with seed 17. The maximum pool gap fell from ⟨n⟩ to ⟨n⟩ percentage points, still above target. No exhaustive reference was computed for that specimen. ADAPTIVE_PREVIEW optionally supplies a screenshot path.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`.*

### Pair balancing at 32 samples

Select All labels · 32 samples with pair balancing to match each pair of prior factor frequencies among reserve, the source and up to seven direct neighbours. Neighbours are ranked by summed exchange edge weight to the source, breaking ties by ascending label number. This is a geometric heuristic. Other labels retain their shuffled marginal frequencies. The exact pair property applies before observations. Higher-order combinations remain approximate.

For reproducibility the 32 rows enumerate five binary coordinates. Reserve uses two low bits. Each selected uptake column uses a pair of parity masks combining distinct high bits with low-bit masks s and x times s in the eight-element binary field modulo x³ + x + 1, for distinct slopes s from 0 through 7. Any two columns have four independent masks. Each of the sixteen possible four-bit patterns occurs twice. Each column independently permutes the four assignments low, middle, middle and high using the seeded generator. The joint counts in low, middle, high order are [[2,4,2],[4,8,4],[2,4,2]].

Run node specimen_network_test.js. Tests check all 36 column pairs at capacity and equal retained frame bytes for both 32-sample methods on the three-label fixture. Total process memory was not measured. Against the exhaustive 81-state forecast, using seeds ⟨n⟩ through ⟨n⟩ and all ⟨n⟩ history and noise combinations equally, mean absolute error fell from ⟨n⟩ to ⟨n⟩ percentage points and maximum error from ⟨n⟩ to ⟨n⟩ points. Pair balancing increased error on ⟨n⟩ of ⟨n⟩ comparisons and increased mean error for ⟨n⟩ of ⟨n⟩ seeds. These are repeated comparisons on one graph. The method remains optional and the adaptive method is unchanged.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`.*

Run python -B specimen3512_test.py for the stage 13 browser check. Seed 17 selected labels ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩. PAIR_PREVIEW optionally provides a screenshot path. A truncated atlas input can be retried twice with the same verification. Fingerprint mismatch still fails immediately.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`.*

### Gap between sample pools

After an adaptive run choose Gap between sample pools under Display. Each pool separately updates its scenario weights using the selected area, readings and sensor assumptions. For every connected piece the display takes the absolute difference between pool means at the selected time. Relative concentrations are dimensionless. Differences below 1e−13 are set to zero before colour scaling and summaries to suppress floating-point noise. The colour scale changes with the visible peak.

The whole-specimen summary uses all pieces, even when a section or reduced rendering hides some. Square each gap, multiply by piece cell count, sum and divide by total included cell count before taking the square root. Grid cell volumes are constant within each specimen. Group those weighted squared gaps by label to identify the largest contribution. If the total vanishes there is no dominant label. Larger labels can contribute more solely because of volume. These quantities describe sampling disagreement, distinct from variation across scenarios or actual prediction error.

Run node specimen_network_test.js for a controlled example with identical total forecasts and a peak local gap of 0.5, plus direct conditional calculations for two and four batches. Run python -B specimen3512_test.py to exercise the stage 13 map with seed 17, a high half-time reading in label ⟨n⟩ and standard noise. At the final frame the volume-weighted root mean square gap was ⟨n⟩ and the peak was ⟨n⟩. Label ⟨n⟩ (skin) contributed ⟨n⟩ of the weighted sum of squares. The test checks restoration after scrubbing and changing the reading. POOL_PREVIEW optionally provides a screenshot path.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Spatial stopping and replay

For each whole-specimen history and noise assumption used by adaptive sampling, compute both pools' posterior mean relative concentrations for every connected piece at frames ⟨n⟩ through ⟨n⟩. The no-reading case shares its spatial weights across noise assumptions. Take the largest absolute gap, ignoring values below the map display floor of ⟨n⟩. Every piece counts regardless of size or visibility. Require a maximum of ⟨n⟩ in dimensionless relative concentration alongside the existing forecast requirement of one percentage point. These are illustrative engineering tolerances. The search excludes regional observation histories, continuous times between frames, and changes to anatomy or solver resolution.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Show largest local gap replaces the current synthetic readings, resets the measurement area to the whole specimen and restores the final check's maximizing noise assumption and frame. It selects the gap display and disables slicing. The zero-based piece index identifies a graph entry within this run. Small pieces can be absent from the rendered sample. Compare against the all-piece maximum in the caption. Earlier frames conditioned on later readings are retrospective.

The specimen_network_test.js regression includes a deliberately selected spatial-only trigger on the three-label graph with seed 15 and uptake rates scaled by 0.3. The largest forecast gap went from ⟨n⟩ to ⟨n⟩ percentage points while the largest local gap went from ⟨n⟩ to ⟨n⟩. Both local maxima occurred at frame ⟨n⟩. The history changed from two low readings to two high readings. The sample limit left the spatial criterion unmet. This example demonstrates control flow, not prevalence.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

For stage 13 with seed 17, the forecast gap remained above tolerance while the local maximum fell from ⟨n⟩ to ⟨n⟩. At ⟨n⟩ samples the maximum occurred at frame ⟨n⟩, piece index ⟨n⟩, label ⟨n⟩ (skin), with two high whole-specimen readings and standard noise. Set WORST_PREVIEW to capture the status during specimen3512_test.py.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Locating a recorded piece

Replay selects peak samples, disables the thin section and highlights the recorded piece. The ring projects its first full-resolution grid cell in file order using grid spacing and the camera transform. It is a locator, not a centroid or proof of surface visibility. Other samples are dimmed. At overlapping pixels the selected piece takes priority. The map legend and peak continue to cover all in-view samples. The projected count measures samples before overlap. If none survive, only the ring locates the first cell when in view. The selection follows the recorded piece even when the time or readings change. Disable the highlight to recover the usual peak rendering.

Run node specimen_network_test.js for rotation, spacing, omitted samples, section exclusion and overlapping cells. Run python -B specimen3512_test.py with optional LOCATOR_PREVIEW for stage 13. In the seed 17 replay, skin piece ⟨n⟩ occupied one grid cell at zero-based coordinates (⟨n⟩, ⟨n⟩, ⟨n⟩), absent from the ⟨n⟩ display samples. The full maximum was ⟨n⟩ versus a sampled peak of ⟨n⟩. Liver accounted for ⟨n⟩ of the volume-weighted squared gap at this frame. A one-cell label fragment cannot establish a biological hotspot.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Sensitivity to connected piece size

In Gap between sample pools, split the current frame by a minimum of ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ or ⟨n⟩ original grid cells per connected piece. Both groups are retained. Each group reports its fraction of all included volume and its fraction of the total volume-weighted sum of squared gaps. The root mean square uses only the group's own volume. Peak label identifies the first positive maximum in graph order. Empty groups have no peak or root mean square. All-zero frames have undefined squared gap shares. The comparison leaves all simulation inputs, stopping decisions and map pixels unchanged. Grid cell counts are specimen-specific and cannot be interpreted as biological cell counts.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

At the stage 13 replay described above, ⟨n⟩ of ⟨n⟩ pieces were single grid cells. Together they accounted for ⟨n⟩ of included volume and ⟨n⟩ of weighted squared disagreement. Skin had the single-cell peak of ⟨n⟩. Liver had the larger-piece peak of ⟨n⟩ at every tested split. At the 10000-cell split, ⟨n⟩ large pieces contributed ⟨n⟩ of the weighted squared gap. This describes one simulated frame and does not determine which fragments represent segmentation errors.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Run node specimen_network_test.js for recombination, threshold equality, invalid input and zero-gap cases. Run python -B specimen3512_test.py for stage 13 split accounting, unchanged canvas and restoration. SIZE_PREVIEW optionally captures the comparison.

### Cross-specimen tissue volumes

Open Explore six Carnegie stages in one frame. The comparison uses stored aggregate counts from intermediate_grids.js and sequence_grids.js, generated by intermediate_grids.py and sequence_grids.py. It works before original files are loaded. Select a candidate name or select a named label in the reconstruction. Stage buttons open the candidate in a loaded specimen. Release removes loaded data while preserving the aggregate comparison.

Each volume equals the full pre-cut grid cell count times the product of three spacings, each computed as the header bounding interval divided by the number of centres minus one. The resulting cubic header units have unknown physical calibration. Volume share is the fraction of all nonzero grid cells including unassigned codes. Bars share a maximum within the current candidate only. Missing or nonunique matches leave an unknown entry. Candidate correspondence uses exact names and does not establish anatomical equivalence. Separate specimens cannot establish the growth trajectory of an individual.

Run python -B tissue_series_test.py for an offline browser check against separate Python calculations on the stored metadata. SERIES_PREVIEW optionally sets the screenshot path. Across ⟨n⟩ names and six specimens, ⟨n⟩ entries had unique matches and ⟨n⟩ had none. The test does not independently validate atlas segmentation or regenerate the metadata. Run node specimen_network_test.js for ambiguous names, invalid grid inputs and denominator checks. Run python -B specimen3512_test.py for loaded stage navigation and synchronization of the liver candidate across the six grids.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/tissue_series_test.py`, `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Held-out centre correspondence across neighbouring specimens

The volume comparison now includes a positional check when both specimens in a listed pair are loaded. The five pairs follow the available order ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩. Stage gaps differ. Only unique, occupied same-name candidates enter the check. The alignment uses other shared named centres and requires at least five anchors before omission. Subtract each specimen's anchor centroid, divide by its root mean square anchor radius and fit a proper rotation. The dimensionless gap is the distance between the two withheld centres. Compare it to every other named candidate in each direction using the same fit. Require a margin greater than 1e−10 to reject numerical ties. Repeat with each anchor withheld in turn, retaining all competing candidates in the distance comparison.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Consistent means mutual nearest centres in the base fit and every refit. Sensitive means the mutual result changes. Not mutual means no fit gives a mutual result. Missing or ambiguous targets and unresolved fits remain unknown. The method assumes correspondence of other same-name landmarks. Positional disagreement can reflect development, scale, changing tissue shape, segmentation or an inadequate alignment model. Neither agreement nor disagreement proves anatomical identity.

Run node specimen_network_test.js for synthetic rigid rotation, scale, withheld target, unstable anchor, tied competitors and degeneracy checks. Run python -B specimen3512_test.py with optional MATCH_PREVIEW for the atlas sweep. Across ⟨n⟩ candidate names and five pairs, ⟨n⟩ comparisons lacked a unique candidate in both specimens, ⟨n⟩ were never mutual, ⟨n⟩ were sensitive and ⟨n⟩ were consistent. The liver candidate was consistent for stages 16 to 17, sensitive for ⟨n⟩ to ⟨n⟩ and never mutual for the three other pairs. These counts are descriptive and are not a measured accuracy against a reference standard.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Combined centre, shape and contact check

The second method uses the same paired fits, withheld candidate and competitor sets as position alone. Compute exposed grid area A from face counts times the corresponding perpendicular grid spacings, including cavity walls and file edges. Volume V is the pre-cut cell count times cell volume. The shape feature is the natural logarithm of A divided by V to the power two thirds, with the entire ratio inside the logarithm. Uniform scaling leaves it unchanged. It captures compactness only. For each retained shared landmark, divide the area touching that label by the candidate's entire exposed area. A missing contact contributes zero. The selected target and any omitted anchor are excluded from the contact vector.

The combined score is the square root of the sum of squared centre distance, squared difference in shape feature and squared differences in contact fractions. All terms are dimensionless. Equal coefficients are exploratory. The scaled gap column remains the centre distance. Omission counts show how often both directions choose the same-name target after each refit. Missing profiles leave the combined result unknown.

Run node specimen_network_test.js and python -B specimen3512_test.py. Of ⟨n⟩ evaluable comparisons across five stage pairs, the following counts were observed.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

| Position only | Combined consistent | Combined sensitive | Combined never mutual |
|---|---:|---:|---:|
| Consistent | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Sensitive | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Never mutual | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

The other ⟨n⟩ combinations lacked a unique target in both specimens. The liver comparison was consistent under both methods at stages 16 to 17. The combined method also gave consistent matches at ⟨n⟩ to ⟨n⟩, ⟨n⟩ to ⟨n⟩ and ⟨n⟩ to ⟨n⟩. Neither method gave a mutual match at ⟨n⟩ to ⟨n⟩. Contact profiles rely on named landmarks. A competing landmark has zero contact with itself, which can affect ranking. Candidate sets, cropping, grid orientation and changes in segmentation can also affect results. More consistent same-name matches do not establish more accurate registration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Separating shape and contact effects

Expand Which measurements change the match? after loading a neighbouring pair. Each method retains the same positional transform, withheld target and omission trials. The shape-only addition drops the contact term. The contact-only addition drops the shape term. In the final method compare the full score against each rival after removing that rival's contact coordinate from both distances. A rival cannot contact itself. The adjustment is specific to each comparison and leaves the alignment unchanged. It does not remove reliance on other named anchors.

Run node specimen_network_test.js for the synthetic rival-contact counterexample and direction reversal. Run python -B specimen3512_test.py for the full loaded comparison. VARIANT_PREVIEW optionally specifies a screenshot path.

| Inputs | Consistent | Sensitive | Never mutual |
|---|---:|---:|---:|
| Position | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Position and shape | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Position and contact | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| All three | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| All three excluding rival contact | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Of the ⟨n⟩ position-consistent cases that lost consistency with both additions, seven lost consistency with shape alone but retained it with contact alone. ⟨n⟩ lost consistency under either addition separately. One lost consistency with contact alone but retained it with shape alone. Excluding rival contact restored none of the 12. Across ⟨n⟩ evaluated pairs it changed five sensitive results to never mutual and preserved all other classifications. These are descriptive comparisons on the same atlas specimens used to develop the method. No independent ground truth was used.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Principal spreads from full labelled volumes

The decoder accumulates six central second moments per label over horizontal grid runs. The within-run sum of squared horizontal offsets for n centres is n times (n squared minus one) divided by twelve. Merge each run with previous cells using the outer product of the two centre differences weighted by the product of their counts divided by their combined count. Divide the resulting central moments by total count and add one twelfth to each diagonal to include the interior of each uniform unit cuboid. Scale both covariance axes by their header spacings. Diagonalize the symmetric matrix with Jacobi rotations. Sort eigenvalues in descending order, divide each by the trace and take square roots. These three dimensionless numbers describe relative principal spreads. They discard orientation, absolute size and fine surface shape. They include all disconnected pieces. A missing or unresolved spread leaves the axis comparison unknown.

The two Axes columns add Euclidean distance between spread triples to the position score in quadrature, with and without the original contact term. They replace compactness. The comparison uses the same target exclusions and candidate pools as before.

Run python -B tissue_axes_test.py for independent enumeration and numerical eigenvalue checks on 40 irregular masks with unequal spacings at two scales. The largest absolute discrepancy was ⟨n⟩. Run node specimen_network_test.js for full cuboids, cross-plane runs, rotation and invalid cases. Run python -B specimen3512_test.py for the loaded benchmark.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/tissue_axes_test.py`, `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

| Inputs with position | Consistent | Sensitive | Never mutual |
|---|---:|---:|---:|
| Compactness | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Principal spreads | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Compactness and contact | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Principal spreads and contact | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/tissue_axes_test.py`, `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Swapping compactness for spreads in the contact method gained ⟨n⟩ consistent pairs but lost ⟨n⟩. Of the ⟨n⟩ previously lost position matches, seven regained consistency and five became sensitive. Liver remained consistent for only one of five transitions using spreads and contact, compared with four using compactness and contact. Keep both methods available. These exploratory counts are not independent evidence of biological accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/tissue_axes_test.py`, `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

### Inspecting aligned surfaces

Load a neighbouring pair and choose a stage pair under Does anatomy support the selected name? The three panes show the earlier specimen in teal, the later specimen in orange and their projected overlay. Each pane uses the same relative scale and camera orientation. The slider rotates the three-dimensional coordinates around the shared vertical axis. Rings show the centres of all labelled cells. The camera is centred on the midpoint of the two transformed centres and the framing radius is fixed during rotation.

The fit uses exactly the full set of other shared named centres used in the position check, before additional omissions. Each face centre is mapped with the same normalization as its specimen's landmarks. The earlier specimen then receives the fitted proper rotation and translation. The display samples up to 12000 exposed faces per tissue, including cavity walls, with illustrative depth shading. It does not estimate intersecting tissue volume, physical size change, cell migration or longitudinal growth. Selection changes clear the comparison.

Run node specimen_network_test.js for transformed points away from the landmarks and target-independent scaling. Run python -B specimen3512_test.py for all five liver comparisons, displayed gap consistency, reversible rotation and clearing on selection. SURFACE_PAIR_PREVIEW optionally captures the stages 16 and 17 liver comparison.

### Three-dimensional boundary distances

After opening a stage pair, select Colour each surface by distance to the other specimen. A balanced spatial search tree finds the nearest sampled face centre on the opposite surface for every displayed point in each direction. Distances are Euclidean in the normalized landmark frame, before projection. The mean is the average of the two directional means with equal weight for each direction. Each directional 95th percentile uses the ceiling of 0.95 times sample count as a one-based rank. The first seven colour bands divide the range below the larger percentile equally. The eighth covers values at or above that cutoff. When the cutoff is zero, only positive gaps receive the final colour. Colours rescale for each pair. The overlay retains specimen colours.

| Liver stages | Full mean | Every other sample | Earlier to later 95th percentile | Later to earlier 95th percentile |
|---|---:|---:|---:|---:|
| 13 to 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 to 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 to 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 to 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 to 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

All values are dimensionless. The sensitivity check takes every other point on both surfaces without refitting. Full means use all displayed face samples, not continuous boundaries. Face samples have equal weight even when face areas differ. The measured gaps depend on landmark selection, tissue segmentation, orientation of grid faces and sample density. They do not identify corresponding cells or estimate deformation over time.

Run node specimen_network_test.js for exhaustive nearest-neighbour checks and python -B specimen3512_test.py for the five liver comparisons. DISTANCE_PREVIEW optionally saves the stage 16 and 17 example.

### Face area and sample density

Expand How does sampling change the mean gap? under a surface pair. For each direction compute the mean first over the full displayed samples, then over even-indexed queries with the full opposite set, then over the same queries with the opposite set also restricted to even indices. The table reports both successive differences. Removing search candidates cannot reduce the nearest distance for a retained query. Changing which queries are averaged can shift the mean either way.

For area weighting multiply each query distance by the product of the two spacings tangent to its grid face, then divide by the sum of those weights within that direction. Average the two directional means equally. Uniform scaling of either specimen cancels from its weights. The table uses dimensionless distances in the existing normalized landmark frame. The grid-face weights do not correct segmentation error or reconstruct the continuous surface.

| Liver stages | Equal faces, full | Area weighted, full | Area weighted query change | Area weighted search change |
|---|---:|---:|---:|---:|
| 13 to 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 to 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 to 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 to 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 to 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

In each pair and under both weighting schemes the search change exceeded the absolute query change. The result concerns this specific nested thinning order. No independent repeat samples or continuous-surface reference were used. Run node specimen_network_test.js for hand-calculated face weights and nested sample checks. Run python -B specimen3512_test.py for all five liver pairs. SAMPLING_PREVIEW optionally saves the stage 16 and 17 table.

## Distances to complete reconstructed grid faces

The full boundary search measures the shortest straight-line distance from each sampled query centre to any point on the opposing grid faces. Contiguous faces are represented by rectangles. A hierarchy of bounding boxes prunes regions that cannot improve the nearest distance. The comparison uses the same landmark alignment and equal query weights as the sampled search. The symmetric mean averages the two directional means. Values are dimensionless, normalized by landmark radius.

| Liver stages | Sampled targets | Full faces | Reduction |
|---|---:|---:|---:|
| 13 to 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 to 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 to 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 to 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 to 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

The reduction combines denser target coverage and permitting nearest points between face centres. Query sampling, grid resolution, segmentation and alignment still affect results. Measure against all grid faces activates the full-face distance colours. Use Distance map to switch between sampled centres and all grid faces without repeating the search. Both maps share the sampled percentile cutoff so the colours remain comparable within a pair. The third pane retains specimen colours. Selecting another pair clears the previous full-face map. These comparisons between specimens cannot establish individual growth or biological correspondence.

Run node specimen_network_test.js for analytic strip distances and an exhaustive comparison on 151 queries against 90 faces in both encodings. Run python -B specimen3512_test.py for the browser comparisons. Set FACE_PREVIEW to a local image path to capture stages 16 and 17.

## Every retained query centre

Measure against all grid faces also streams every source face centre through the opposite boundary search in each direction. The earlier full-face table uses sampled queries. The following comparison holds the target search fixed and varies the query population and weight. A direction contributes half of each mean. Within each direction the area weight is the product of the two grid spacings tangent to the face. Units remain dimensionless after landmark normalization.

| Liver stages | Source counts | Sampled equal | All equal | Sampled area | All area |
|---|---|---:|---:|---:|---:|
| 13 to 15 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 to 16 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 to 17 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 to 18 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 to 23 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Across these five pairs the absolute change from equal to area weighting on all centres exceeded the absolute change from sampled to all centres under either weighting. This is a comparison of discrete estimators. Even the area-weighted result evaluates just one point per source face. Grid orientation, segmentation and registration remain sources of uncertainty. No estimate is a clinical threshold or an individual trajectory.

Large pairs can take minutes. The worker reports progress every 100,000 centres. Selecting a different pair cancels the current search. The map continues to show at most 12,000 centres per side. The previous nearest rectangle supplies a valid upper bound at the next centre by recalculating its distance there. The search still checks all branches capable of improving the bound.

## Fixed-scale alignment sensitivity

Choose Test alignment without each landmark beneath the surface map. The inspected tissue is always withheld. Normalize once using all other shared landmarks. Then drop each of those landmarks in turn from the rotation and translation fit only. Keep both sets of displayed face centres and both normalization radii unchanged. The reported mean weights the two directions equally and uses nearest sampled centres in landmark-radius units. The first fit must reproduce the displayed baseline within 1e-10. Any unresolved fit makes the range unknown.

| Liver stages | Omissions | Baseline | Minimum | Maximum | Largest absolute change | Omitted label |
|---|---:|---:|---:|---:|---:|---|
| 13 to 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | Stomach |
| 15 to 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | Vitelline veins |
| 16 to 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | Caecum appendix |
| 17 to 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | Paramesonephric duct |
| 18 to 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | Allantois |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/specimen_network_test.js`, `python -B tests/specimen3512_test.py`.*

Stage 16 to 17 retained the smallest sampled gap throughout this check. The ranges for 13 to 15 and 17 to 18 overlap. These are sensitivity ranges for this registration method. They provide neither population confidence intervals nor evidence that an influential landmark is incorrectly labelled. Full-face distances are outside this check.

Run node specimen_network_test.js for the displaced-marker example. Set ONLY_SURFACE_FIT to 1 when running python -B specimen3512_test.py to exercise the five browser comparisons without the later full-boundary and rendering checks.

## Compare surfaces across tissues and stages

Open Compare surfaces across tissues and stages, then select Measure loaded pairs. Each row requires one occupied code with that exact candidate name in every specimen. Unloaded cells require both adjacent specimens. Unknown means no usable comparison was produced. Loading or clearing specimens invalidates the table. Select a measurement to open the corresponding pair and inspect its surface map and alignment sensitivity.

The following are equally weighted directional means of nearest sampled centre distances in landmark-radius units, using up to 12,000 exposed face centres per specimen. Each fit withholds the row tissue. The table uses the same geometry and samples as the individual viewer. It does not run the exhaustive face search.

| Candidate | 13–15 | 15–16 | 16–17 | 17–18 | 18–23 |
|---|---:|---:|---:|---:|---:|
| Allantois | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Heart lumen | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Intrahepatic vessels | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Liver | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Mesonephros | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Neural canal | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Neural tube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Notochord | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Stomach | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Surrounding mesenchyme and mesentery | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Thyroid gland | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`.*

⟨n⟩ rows have their smallest sampled distance at stages 16 and 17. Shared specimens and overlapping alignment landmarks make the rows dependent. Stage intervals differ. This descriptive pattern cannot establish growth rates, biological equivalence or longitudinal change. Set ONLY_SURFACE_FIT to 1 and run python -B specimen3512_test.py to check all 55 cells and open one pair per row.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`.*

## Shared resource scenario

Open How does tissue volume affect a shared resource? beneath the tissue selector. Each specimen starts independently with a unit pool. Let s denote its selected fraction of nonzero grid volume, r the ratio of selected to background first-order uptake coefficients, and t elapsed time multiplied by the positive background coefficient. All three inputs are dimensionless. With instantaneous mixing, no supply and fixed volumes, relative initial demand is D = sr + (1 − s). The remaining fraction is exp(−Dt). The selected and other regions split the depleted fraction in proportion to sr and 1 − s. At zero demand the full pool remains. Unknown or ambiguous label matches have no estimate.

The default r = 2 and t = 1 are illustrative. Nonzero labels can include spaces and unassigned cells. Treating all of them as consumers is an explicit abstraction. Physical concentrations, actual oxygen use, clinical requirements and longitudinal predictions are unknown. Changes to these controls have no effect on care or allocation models.

Run node stage_pool_test.js for conservation, step composition, invalid inputs and forward Euler convergence against the analytic solution. Run python -B tissue_series_test.py for browser comparisons against independent calculations from atlas counts.

### Optional replenishment

Replenishment rate divided by background rate is a dimensionless coefficient k, zero by default. The external reservoir holds the initial level fixed outside the pool. For normalized pool amount P and dimensionless time t the model solves dP/dt = k(1 − P) − DP with P(0) = 1. This assumes instantaneous mixing and unlimited external capacity. There is no anatomical transport path or measured placental coefficient.

For R = D + k greater than zero, P = (k + D exp(−Rt))/R. The cumulative inflow equals kD/R times [t − (1 − exp(−Rt))/R]. A small-argument series avoids cancellation near zero. When R is zero the initial pool stays intact. Selected and other consumption split the total use, 1 − P plus cumulative inflow, in proportion to their rates. Percentages refer to the starting amount. The no-supply comparison is excluded from the accounting identity.

With the liver selected, r = ⟨n⟩, k = ⟨n⟩ and t = ⟨n⟩, stage 23 retained ⟨n⟩ versus ⟨n⟩ without replenishment. Cumulative inflow reached ⟨n⟩ of the starting amount. These are hypothetical scenario outputs. The browser test compares all six liver rows against ⟨n⟩ explicit midpoint steps per specimen. The numerical test also checks tiny times, large cumulative use, zero demand and invalid supply inputs.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Finite external reserve

Enable Limit the external reserve to cap cumulative supply at a chosen multiple of the starting pool. The capacity is independent of the replenishment rate. Supply follows the same deficit law until cumulative inflow reaches the cap. Bisection finds that first time within the observation window. Uptake continues exponentially with zero supply for the rest of the window. A zero reserve is empty at time zero. Not reached means the cap remains unspent at the end. With the limit disabled the original unlimited scenario applies.

The sum of both cumulative uses, the remaining pool and the unused reserve equals one plus the initial reserve in starting-pool units. This is a hypothetical hard cutoff with no gradual decline in external concentration. The tracer simulation has separate settings.

For liver with relative uptake ⟨n⟩, replenishment ⟨n⟩, elapsed time ⟨n⟩ and reserve ⟨n⟩, stages 15 and 23 exhausted the reserve at ⟨n⟩ and ⟨n⟩ background time constants respectively. Stages 13, 16, 17 and 18 retained some reserve. These separate specimens illustrate sensitivity to the assigned parameters. The times have no conversion to hours. Run python -B tissue_series_test.py for the independent midpoint check and node stage_pool_test.js for threshold and conservation tests.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/tissue_series_test.py`, `node tests/stage_pool_test.js`.*

### Closed comparison using tissue contacts

Under the shared resource controls open What if mixing is limited by tissue contacts? Load the specimens and choose Compare mixing assumptions. Both scenarios start at uniform concentration one and exclude replenishment and reserves. The instantaneous model keeps concentration uniform. The network assigns one well-mixed compartment to every occupied nonzero code. This merges disconnected pieces of the same code, including unassigned structures. Contact geometry alone cannot establish permeability or transport routes.

Exchange between codes is the chosen speed times shared grid-face area times concentration difference. Normalize lengths by the cube root of grid volume, and time by the background uptake time constant. Each compartment loses resource at its own first-order rate. Two absorbing states separately accumulate selected and other consumption. Their sum plus the remaining fraction must be one within 1e-12. The solver applies a matrix exponential by uniformization and repeated squaring.

With liver selected, relative uptake ⟨n⟩, time ⟨n⟩ and exchange speed ⟨n⟩, the browser returned these percentages. The first two columns of values give amounts relative to the initial whole pool. The final column gives local concentration relative to its starting value. Under instantaneous mixing that concentration percentage equals the remaining whole-pool percentage.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/tissue_series_test.py`, `python -B tests/stage_network_test.py`.*

| Stage | Instant mixing | Contact network | Liver concentration |
|---|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/tissue_series_test.py`, `python -B tests/stage_network_test.py`.*

With exchange disabled all six selected concentrations were ⟨n⟩. This comparison explores model sensitivity only. No physical rate or individual physiological requirement was inferred.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/tissue_series_test.py`, `python -B tests/stage_network_test.py`.*

Set ONLY_POOL_GRAPH to 1 and run python -B specimen3512_test.py for the two speeds. Run python -B tissue_series_test.py for missing inputs and control changes. Run python -B stage_network_test.py for independent matrix exponentials and node stage_pool_test.js for midpoint convergence and disconnected compartments.

### Separating disconnected pieces

After Compare mixing assumptions, choose Resolve tissue pieces. This repeats the closed comparison on the full face-connected piece graph for each loaded, matched specimen. Every nonzero piece starts at concentration one. Uptake applies to all pieces. Exchange uses only interfaces shared by individual pieces. A disconnected region has its own conservation check. Selected concentration is a volume-weighted mean across the selected pieces. These pieces are connected components of the segmentation and may reflect reconstruction artifacts.

A background worker doubles the symmetric exchange and uptake splitting resolution from 64 steps to at most 16,384. The reported change is the largest absolute difference in whole remaining fraction, selected consumption fraction or selected mean concentration from the preceding resolution. Results are withheld above 0.0001 percentage points. This is an aggregate sensitivity check, not an error bound on every piece. The passive tracer still uses its original initialization and step limits.

The original aggregate stopping rule produced the liver comparison below using the same closed settings as the preceding table. Concentrations are percentages of starting concentration.

| Stage | Liver pieces | Merged | Separated | Steps | Last change in percentage points |
|---|---:|---:|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

⟨n⟩ comparisons exceeded the change threshold at 2,048 steps. All six met it by 8,192. With exchange disabled both representations gave ⟨n⟩ for all six stages. The difference when exchange is enabled quantifies sensitivity to merging within this scenario. It cannot identify an anatomically correct exchange rate.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

Run node stage_pool_test.js for the isolated piece and two-compartment reference. Set ONLY_POOL_GRAPH to 1 and run python -B specimen3512_test.py for both representations at both exchange speeds.

### Local concentration maps

After resolving tissue pieces, select the stage number in the piece table. This opens a rotatable projection of the selected tissue at the end of the closed scenario. Each sampled grid cell inherits concentration from its connected piece via the stored seed identifier. A resolved piece without samples contributes its first grid cell as a single anchor. The anchors preserve small pieces in the input to the projection. They do not encode volume. Overlapping points show the maximum concentration with a square-root colour scale from zero to the starting concentration. Rotation can alter which points overlap.

The map requires the aggregate refinement check and separately excludes any piece whose concentration changed by more than ⟨n⟩ percentage points in the last doubling. The original solver stopped at the first successful aggregate check. The following table preserves that baseline for comparison with the local refinement results below. The count and volume share describe eligible pieces before projection. Neither measures visible pixel coverage, uncertainty in segmentation or a mathematical error bound. The aggregate values still include all pieces.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

| Liver stage | Eligible pieces at speed 0.1 | Eligible volume | Added anchors |
|---|---:|---:|---:|
| 13 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

With relative uptake ⟨n⟩ and elapsed time ⟨n⟩, disabling exchange made all pieces eligible in each specimen. At speed ⟨n⟩ the omitted pieces accounted for less than ⟨n⟩ of each selected volume. Their individual estimates remain unresolved. These are numerical results for hypothetical transport.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

Run node stage_pool_test.js for owner mapping, independent concentration checks, omitted pieces and volume accounting. Set ONLY_POOL_GRAPH to 1 and run python -B specimen3512_test.py for both exchange speeds, rotation, restoration and invalidation on changing speed.


### Refinement of individual concentrations

The solver records the first aggregate pass and continues doubling until every selected piece also meets the local change criterion or the 16,384-step limit is reached. A map always uses a single resolution. At the limit, the aggregate and local checks still apply separately. The following liver results use relative uptake 2, elapsed time 1 and exchange speed 0.1. Every stage used 16,384 steps. With exchange disabled all stages stopped at 128 steps.

| Stage | First aggregate pass, eligible pieces | Final eligible pieces | Eligible volume |
|---|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ |
| 15 | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ |
| 17 | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

For nonzero exchange and unequal uptake, an additional numerical safeguard requires the coarser step duration times the maximum combined uptake and outward exchange rate to be at most one. A rate exceeding the available resolution withholds the comparison. This conservative rule addresses a synthetic example where 64 and 128 steps agreed to within 0.000001 but the local concentration differed from the independent matrix exponential by more than 0.00005. It does not guarantee a general error bound. The first aggregate pass is retained as a diagnostic even when too coarse for this safeguard.

Run node stage_pool_test.js to reproduce the fast exchange example. Set ONLY_POOL_GRAPH to 1 and run python -B specimen3512_test.py for the browser study. Counts refer to segmented pieces across different specimens. The results do not measure biological accuracy.

### Simultaneous exchange and uptake

After Compare mixing assumptions, choose Simultaneous exchange and uptake in Piece solver and select Resolve tissue pieces. Sequential contact sweeps remain available as the default comparison. Both solve the same closed model. Changing solvers clears the previous results and map.

Sparse uniformization evaluates exchange and consumption together. The peak total outward rate sets a common jump rate. The calculation advances the vector of piece concentrations by repeated sparse contact operations, accumulating loss separately at each piece and weighting successive states by Poisson probabilities. The coarse partition keeps the mean number of jumps per interval at most 16. A geometric bound on omitted Poisson probability must fall below 1e-16 within 128 terms after the initial state. This bound concerns probability truncation only. The solver withholds results requiring more than 1,024 coarse intervals. Each connected region must balance within a relative residual of 1e-9.

The finer partition doubles the interval count. Both the aggregate and individual map checks retain the 0.0001 percentage point change threshold. Interval counts cannot be compared directly with sequential sweep counts. Agreement between partitions is a numerical diagnostic and does not bound all errors.

For liver, relative uptake 2, time 1 and exchange speed 0.1, all ⟨n⟩ selected pieces met the simultaneous solver's local threshold. The prior sequential check admitted ⟨n⟩. The table gives volume-weighted concentration as a percentage of the starting value.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_network_test.py`, `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

| Stage | Pieces | Fine intervals | Concentration | Maximum regional relative residual |
|---|---:|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_network_test.py`, `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*

Run python -B stage_network_test.py for 61 small sparse networks compared with independent dense matrix exponentials in amount coordinates. The largest observed absolute difference was ⟨n⟩. Run node stage_pool_test.js for the fast-exchange counterexample and rejection tests. Set ONLY_POOL_GRAPH to 1 and run python -B specimen3512_test.py for both solver choices at zero and nonzero exchange. The atlas comparison checks aggregate agreement and map eligibility. Independent dense reference calculations covered small test networks only. Neither method validates physiological rates or segmentation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_network_test.py`, `node tests/stage_pool_test.js`, `python -B tests/specimen3512_test.py`.*


### Shared tissue transport matrix

Under the shared resource controls, expand the tissue contact comparison and select Run shared tissue comparisons. Each column uses one loaded specimen. Each row independently assigns the selected uptake ratio to the named code and the background rate to every other nonzero code. The worker reuses contact geometry within each specimen and restarts every simulation with uniform unit concentration. It uses simultaneous exchange regardless of the separate single-tissue solver selector. No replenishment or external reserve enters this comparison.

Each button reports the volume-weighted concentration of the named tissue relative to its initial concentration. Select it to inspect the corresponding piece map. The title identifies the mapped scenario while the main tissue selector retains its earlier selection. Local eligibility is checked separately from the aggregate. Missing specimens, rate limits and failed calculations yield no numeric button. Changing parameters clears the table and active map.

The following browser results used uptake ratio 2, elapsed time 1 in background time constants and speed 0.1 in box lengths per background time constant.

| Selected code label | 13 | 15 | 16 | 17 | 18 | 23 |
|---|---:|---:|---:|---:|---:|---:|
| Allantois | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Heart lumen | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Intrahepatic vessels | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Liver | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Mesonephros | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Neural canal | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Neural tube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Notochord | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Stomach | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Surrounding mesenchyme and mesentery | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Thyroid gland | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/tissue_series_test.py`.*

These are separate mathematical scenarios. A lumen or other labelled space is treated as a compartment by assumption. The table cannot establish metabolic activity, compare actual organ requirements or reconstruct a single individual's development. The six liver entries reproduce the individual solver display at the reported precision.

Set ONLY_POOL_MATRIX to 1 and run python -B specimen3512_test.py to check all 66 displayed values against the zero-exchange selected and background exponential limits and open every linked map. Run python -B tissue_series_test.py for unloaded specimens, label coverage and invalid controls. The range and navigation checks do not independently verify the value in each cell.


### Joint uptake across shared tissue labels

Enable Run all rows together in one closed pool per stage. Each loaded specimen has one contact network. All eleven named rate ratios act simultaneously. Remaining nonzero codes have ratio one. This mode uses the shared time and exchange speed, excluding external supply. Each cell reports volume-weighted concentration relative to that tissue's initial concentration and cumulative use relative to the entire initial pool. Only use percentages enter the whole-pool balance.

The browser run assigned liver ⟨n⟩, neural tube ⟨n⟩, stomach ⟨n⟩ and other labels ⟨n⟩. Elapsed time was one background time constant and exchange speed was ⟨n⟩ box lengths per background time constant. Rates are hypothetical. A zero rate prevents consumption but allows exchange.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/stage_network_test.py`.*

| Stage | Liver concentration | Liver use | Other codes outside the eleven, use | Whole pool remaining |
|---|---:|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 15 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 17 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/stage_network_test.py`.*

Set ONLY_POOL_MATRIX to 1 and run python -B specimen3512_test.py. The targeted run checked six joint balances, zero stomach consumption, the first joint map title, invalid-rate rejection and separate-mode maps. Run python -B stage_network_test.py for the independent joint reference on 60 small networks. These results do not establish physiological accuracy.

Selecting a joint cell also opens an elapsed-fraction control. A stage selector lists every loaded specimen from the run and a label selector lists all eleven shared labels in the selected specimen; switching either reuses that specimen's joint solve at the current time (solving on demand for a new specimen/time) and redraws the label's piece map on that specimen with its own concentration, cumulative use and the shared whole-pool remaining. Scrubbing re-solves the same closed joint system at the earlier time in a worker and caches all eleven rows per specimen and time, so label and stage switches at visited times need no new solve. The matrix retains its final-time values. A time-series button tabulates the selected label in the selected specimen at elapsed fractions ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩, reusing the per-specimen cache and solving missing fractions sequentially in the same worker pattern; switching stage or label refreshes it. The targeted browser run verified the zero row (⟨n⟩ concentration, ⟨n⟩ use, ⟨n⟩ remaining), monotone concentration/use/remaining rows, agreement with the scrubbed midpoint and final matrix values, and refresh on stage switch. Changing any rate hides the control and clears the map. The targeted browser run verified the final reading, the zero-time reading (⟨n⟩ concentration, ⟨n⟩ use), mid-run readings for three labels against a fresh half-duration matrix, label switching against the final-time matrix values, stage switching at final and mid times against the corresponding matrix columns, and invalidation on rate change. Label codes are per-specimen in the atlas files, so selector entries are resolved through the current specimen's rows, never by code number alone. Each stage remains a separate specimen; the control compares scenarios across specimens and does not advance one organism through developmental time. The full browser suite also passed after the joint changes, including the separate-mode mixing, piece, sparse and alignment regressions.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/stage_network_test.py`.*

Two solver equivalences are checked independently in stage_network_test.py. A joint run with exactly one non-background rate reproduces the individual solver for that code on ⟨n⟩ small networks (maximum absolute difference ⟨n⟩). Joint runs with all rates equal decay uniformly: every piece concentration and the whole-pool remaining equal exp(-rate x time) on ⟨n⟩ small networks (maximum absolute difference ⟨n⟩), with zero background use. Solver edge cases verified directly: a missing or duplicate joint target and a mismatched initial volume throw errors instead of returning numbers; the rate-limit path returns no numeric result; extreme rates (100 against 0) still satisfy the balance check; and at zero exchange speed each code decays independently at its own rate. Labels mapping to zero or several codes in a specimen are excluded from the shared comparison, so a joint target absent from a specimen cannot arise from the interface. These are numerical identities on synthetic graphs, not evidence about embryonic metabolism.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/specimen3512_test.py`, `python -B tests/stage_network_test.py`.*
