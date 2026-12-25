# Anatomy source registry and local inspection

> **Values not included.** ⟨n⟩ marks a number computed from sources whose redistribution licence is not cleared (the de Bakker et al. 2016 atlas files, the de Bakker thesis supplement or the CHN fetal brain atlas; [grounding_sources.md](docs/grounding_sources.md), section 15). Methods, caveats and validation labels are unchanged. A paragraph or table with ⟨n⟩ is followed by a line naming the commands that reproduce its values on your own computer, after `python -B build_local_data.py` builds the local data ([obtaining_data.md](docs/obtaining_data.md)); the values are what those commands print or what the page panel described shows. These commands were not re-run when the values were taken out (UNKNOWN whether every command prints every value). Releases up to v0.2.1 and their history contained the original text; this repository starts again at v0.3.0 without them.

## Human reference · de Bakker and colleagues, 2016

[Science publication](https://pubmed.ncbi.nlm.nih.gov/27884980/) and [atlas materials](https://www.3dembryoatlas.com/blank).
Human Carnegie Collection serial histology, first two months of development. The authors provide reconstructed labels and grayscale sections. Their stated Creative Commons Attribution-NonCommercial-NoDerivatives 4.0 International terms constrain redistribution. No atlas files are bundled. Permission for adapted redistribution is unestablished, so since v0.3.0 the values this registry derives from the atlas (counts, codes, centroids, path, spacing and error tables, crop digests) and the values copied from the de Bakker thesis supplement are not bundled either: `python -B build_local_data.py` makes them on your computer in `data/derived/` (docs/obtaining_data.md), and the pages and tests read them from there. Where this file says a script writes `src/NAME.js` or that numerical summaries are stored, read `data/derived/NAME.js`, built locally. Releases up to v0.2.1 and their history contained them; this repository starts again at v0.3.0 without them. Read compatibility was exercised for one stage 13 volume below. Segmentation fidelity, physical calibration and registration to the procedural model are UNKNOWN. No published results reproduced here.

## Local workflow

Use only trusted synthetic or authorized non-patient materials. Keep the source and output outside the repository. The output contains the full label volume. Do not share it without appropriate rights.

With Python, NumPy and tifffile installed, run
    python label_stack.py input.tif local.oes

The input must be a single unsigned 8 or 16 bit grayscale Tagged Image File Format series. The importer interprets pages as depth, rows as height and columns as width. Confirm that pages represent spatial sections, not time or channels. Limits are 256 mebibytes of input, 2 through 4096 samples per axis, 33,554,432 total samples and 2048 distinct values in the viewer.

Open Anatomy studio → Label sections and select local.oes. The Open Embryology Sim version 1 binary layout begins with OES1, then width, height and depth as little-endian unsigned 32-bit integers. The following 32 bytes record the source Secure Hash Algorithm 256-bit digest. The viewer displays this assertion without authenticating the payload. Remaining bytes are unsigned little-endian 16-bit labels with horizontal position varying fastest.

Every voxel is one array sample. Raw counts carry no physical volume units. No label dictionary, physical spacing, anatomical orientation or stage is inferred. Numeric labels may differ across specimens.

Run python -B label_stack_test.py with Playwright and Microsoft Edge for a synthetic round trip, browser interaction and malformed-file rejection.

## Selected surface

Each selected sample occupies one rectangular cell. The preview fits the selected bounding box independently for each label. Display size cannot be used for comparison across labels. Above 120,000 exposed faces the viewer omits the preview and retains measurements.

Physical quantities remain UNKNOWN until all three uniform edge lengths (0.000001 through 1000000 micrometres each) and a nonblank spacing source are provided. These local inputs are unverified and reset on file change. Use only orthogonal grids with known uniform spacing. Volume equals count times the product of edge lengths. Surface area sums exposed rectangles, including internal cavity walls and faces against the stack boundary. A cropped object can have artificial end caps. Stair steps bias area estimates relative to smooth surfaces.

Run node label_surface_test.js for cavity, cropping, invalid spacing and preview-limit checks. The browser test also checks the 20 by 16 by 6 sample box at synthetic edge lengths of 2, 3 and 5 micrometres respectively.

## Anatomy Studio measurement records

Choose Local reconstruction in Anatomy Studio to load a packed stack. Switching to Illustration preserves the imported stack in page memory. Choosing another file clears the previous reconstruction and spacing. The synthetic shape slider has no effect on imported data.

Save measurement record writes a local JavaScript Object Notation file with the selected label, voxel and face counts, dimensions, spacing evidence and computed quantities. The X, Y and Z face counts group both signs of each face normal. Missing calibration yields null physical values. The spacing source text is included verbatim after trimming. Keep sensitive data out of that field.

The browser computes the Secure Hash Algorithm 256-bit fingerprint over all packed bytes. The separate original-source fingerprint is a header assertion. Neither establishes anatomical identity or authenticates the calibration. The record contains no voxel array. Retain the exact packed file to reproduce the calculation.

## Comparing labels in one stack

Choose Context label to show a second label in amber. Both surfaces use the same center, scale, rotation and spacing. The translucent amber layer is drawn last regardless of depth. Use the three sections to inspect actual positions. Changing the primary label clears the comparison.

The measurement record includes comparison.sharedFacesXYZ, counting the common rectangles once from the primary side, grouped by face normal. Stack edges and diagonal neighbors contribute nothing. With supplied spacing the area weights these counts by the perpendicular cell dimensions. Calibration remains unverified. Without it the physical contact area is null. Adjacency in a segmented grid alone establishes no biological interaction. The combined preview limit is 120,000 faces counting both surfaces separately.

## Volume assembly

Enable Assemble all nonzero labels to render the first occupied cell along each orthographic viewing line. The camera frames the whole grid and keeps its scale as depth slices are removed from the high end of the third axis. Zero always represents transparent space in this view. Confirm this convention against your label dictionary. Click a visible cell to select its numeric label. Colors may repeat.

The preview adapts pixel resolution to the grid dimensions. Very thin regions may be missed by sampling. Full-grid measurements and sections remain unchanged by clipping. The record includes the retained slice count and orbit angle. This view uses direct grid traversal, so the separate boundary-face preview limit does not apply.

Run node label_assembly_test.js to compare traversal with exhaustive cell intersection on a seeded synthetic grid.

## Direct Amira import · Carnegie stage 13, specimen 836

The [atlas download catalog](http://3datlas.3dembryo.nl/) lists the human reconstruction as 3DAtlas_CS13-836-labels-v2016-01.am and a corresponding .tif file. The secure host certificate failed verification. These observations used the authors' plain transport link. Fingerprints in atlas_836_check.py identify the exact observed bytes, with source authenticity UNKNOWN. No specimens bundled.

Select an authorized .am file directly in Local reconstruction. Enable assembly for the entire grid. This reader supports a narrow AmiraMesh 2.1 little-endian, uniform byte label lattice with HxByteRLE (byte run-length encoding), zero terminator and final line feed. Limits include ⟨n⟩ decoded cells and a one-mebibyte header. If any nonzero sample value lacks a declared identifier or duplicate identifiers occur, Local reconstruction suppresses all names and automatic exterior masking. Missing names remain numeric. Declared Exterior labels are hidden by default in assembly only. The checkbox restores them. The input fingerprint covers the original file. Declared names and physical calibration remain unverified.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_836_check.py`.*

Run python -B atlas_836_check.py path/to/labels.am path/to/labels.tif with NumPy, Pillow and Node.js. On the observed files, all ⟨n⟩ decoded labels matched the separate palette-index image stack in stored order (⟨n⟩ by ⟨n⟩ by ⟨n⟩). This checks decoding against a second representation of the same reconstruction. It does not establish biological correctness, anatomical orientation, physical units or developmental prediction.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_836_check.py`.*

## Paired specimen views · Carnegie stages 13 and 23

In Anatomy Studio choose Compare specimens and supply two authorized .am files locally. The catalog also lists human Carnegie stage 23 specimen 9226, 3DAtlas_CS23-9226-labels-v2016-01.am and its .tif counterpart. The same atlas terms and source authentication limitations apply. The comparison uses exact fingerprints to identify observed files regardless of filename. The files remain outside this project.

Run the same atlas_836_check.py command with the matching stage 23 pair. All ⟨n⟩ palette indices matched at ⟨n⟩ by ⟨n⟩ by ⟨n⟩. This file has a second Probability channel. Only its framing is checked. The channel is ignored for visualization, measurements and uncertainty.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The paired view uses bounding box spans divided by sample count minus one per axis for relative proportions, assuming sample-center endpoints. Unusable bounds fall back to equal sample edges. This is separate from manual physical calibration in Local reconstruction. Each camera fits independently. The common-name list requires a unique explicit name on each side with occupied samples. The explicit identifier hypothesis yielded ⟨n⟩ shared names. Both observed specimens now default to numeric inspection. A highlight may be occluded, clipped or missed at preview resolution. Counts cover the entire grid. Counts and apparent sizes cannot establish growth. These specimens are distinct individuals. Default views use independent framing.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

## Experimental three-center camera alignment

Choose three unique shared label names. Each center is the arithmetic mean of occupied sample centers across the full grid with the relative spacing above. The first center is the origin. The second fixes a direction and unit length. The third fixes the positive side of the plane using its component perpendicular to that direction. The cross product completes a right-handed frame. Nearly collinear inputs fall back to independent views. Depth clipping remains in original array coordinates.

For each unused shared label the viewer computes Euclidean separation between normalized centers. The root mean square across labels weights each label equally. This descriptive discrepancy mixes anatomical variation, segmentation, frame choice and label correspondence. It cannot measure growth or establish valid registration.

Under the explicit identifier hypothesis with the catalog fingerprints above for stages 13 and 23, using Rectum as origin and Oral_cavity_and_pharynx as axis, Heart_lumen as plane gave ⟨n⟩ normalized units across ⟨n⟩ unused centers. Liver instead gave ⟨n⟩ across a different set of ⟨n⟩. Both exceed twice the anchor distance. No alignment is endorsed. The synthetic browser test compares silhouettes before and after a quarter turn and doubled sampling resolution. Run node landmark_test.js and python -B label_stack_test.py.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/landmark_test.js`, `python -B tests/label_stack_test.py`.*

## Material dictionary conflict and sensitivity

The [Amira manual, section 9.6.5](https://www.cs.cmu.edu/~vmr/internal/software_doc/amira/amira_31_user_manual.pdf#page=461) describes material identifiers as the correspondence to stored values. In specimen 836, all integers from ⟨n⟩ through ⟨n⟩ occur but identifiers ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ are absent. In specimen 9226, all integers from ⟨n⟩ through ⟨n⟩ occur but identifiers ⟨n⟩ and ⟨n⟩ are absent. The respective lists contain ⟨n⟩ and ⟨n⟩ materials. Agreement between image files verifies numeric decoding only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Compare specimens permits opt-in sensitivity analysis using declared identifiers or zero-based list positions when the occupied range exactly matches all positions. The latter is a hypothesis about these files. Both the anchors and comparison centers change under this choice. With the same three names above using Heart_lumen, the position hypothesis yielded ⟨n⟩ across ⟨n⟩ unused names. On the ⟨n⟩ names common to both residual lists, root mean square separation was ⟨n⟩ using identifiers and ⟨n⟩ using positions. These values use each interpretation's own anchor distance. They cannot decide tissue identity. A specimen-specific independent dictionary remains necessary. Changing files resets the hypothesis.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

## Same-source palette evidence

The two published representations also encode display colors. Run atlas_836_check.py with each exact file pair above. It checks the palette on every page, compares every decoded label, and checks the derived index lists and corresponding image fingerprints in palette_evidence.js. For each material with a color, multiply its red, green and blue components by 255. An occupied palette index matches if every channel differs by at most one level. Retain only matches with exactly one candidate in each direction. The uncolored exterior entry is excluded. Run python -B palette_test.py for collision and disagreement tests.

| Specimen | Colored entries | File position matches | Identifier matches | Unique matches |
|---|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/palette_test.py`.*

The color evidence favors positional correspondence independently of the camera alignment score. Both representations may share export errors. These are candidate display names only. Independent anatomical identity, calibration and source authentication remain unknown.

In Anatomy Studio, Local reconstruction offers Show unique palette matches for the two recognized Amira fingerprints. Export records the corresponding image fingerprint and candidate or null. Compare specimens offers Unique palette matches when both files qualify. The observed pair shared ⟨n⟩ unique candidate names. Numeric inspection remains the default for conflicting dictionaries.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/palette_test.py`.*

## Experimental multi-center camera fit

In Compare specimens, choose Unique palette matches for the two catalog files and expand Experimental alignment. Select Fit all shared centers. The displayed cameras use all common centers. A separate leave-one-out evaluation removes each common center in turn before calculating each specimen's mean position and root mean square radius. The solver normalizes by that radius and fits a proper rotation with equal weights using the leading eigenvector of a symmetric quaternion matrix. The comparison omits rotation while keeping the same training-only translation and scaling. A missing or ambiguous fit in any fold disables the result. Camera alignment does not resample labels.

For the ⟨n⟩ shared candidates in specimens 836 and 9226, root mean square withheld separation was ⟨n⟩ training radii with rotation and ⟨n⟩ without. Rotation reduced separation for only ⟨n⟩ centers. This comparison uses different normalization from the three-anchor method. The errors describe the same two specimens repeatedly, with no patient-level predictive interpretation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/landmark_test.js`, `python -B tests/landmark_reference_test.py`.*

Run node landmark_test.js and python -B landmark_reference_test.py for synthetic geometry and an independent singular value decomposition solution of the rotation problem. Python -B label_stack_test.py checks matching silhouettes after a known rotation and resolution change. The independent solver agreed to within 3.4 times 10 to the power minus 15 on the observed catalog center coordinates. This check shares the decoded labels, candidate dictionary and centroid extraction. Anatomical correctness remains unknown.

## Sensitivity to one additional training label

Enable the multi-center fit for 5 through 40 shared names. Expand the training-label table. For each omitted candidate, all four columns score the same remaining targets. Each target is withheld from its own fit. Original training includes the candidate. Refit training excludes it. Every distance is expressed in the original target fold's specimen B training radius. This is directional. Swapping files can change the scores. A degenerate reduced fit leaves that row UNKNOWN. Selecting a label highlights it and never removes it from the cameras.

For 836 as A and 9226 as B using unique palette matches, the rotated refit had higher error than the corresponding unrotated refit in ⟨n⟩ of ⟨n⟩ rows. The Rectum candidate was the exception (⟨n⟩ versus ⟨n⟩). Its rotated original score on those same targets was ⟨n⟩. Omitting Neural_tube produced the largest decrease in rotated error (⟨n⟩ to ⟨n⟩), while Mesonephros produced the largest increase (⟨n⟩ to ⟨n⟩). These are descriptive sensitivity results on the same two volumes. They do not establish an erroneous label or justify removing one.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/influence_test.py`, `node tests/landmark_test.js`.*

Run python -B influence_test.py for independent synthetic singular value decomposition comparisons and node landmark_test.js for degenerate omissions. The independent calculation also agreed on all ⟨n⟩ ordered candidate and target combinations for the observed pair within relative and absolute tolerances of 1e-10. Both methods shared candidate centers.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/influence_test.py`, `node tests/landmark_test.js`.*

## Full-grid boundary comparison

Choose Compare specimens, select Unique palette matches for the catalog pair and press Compare shared boundaries. Each positive-axis face between distinct nonzero labels counts once. Each pair with at least one shared face in either volume can be isolated. Teal and amber follow candidate names even when the underlying numbers differ. Clipping, camera fits and isolation leave the counts unchanged. Changing the source or dictionary clears the comparison.

For specimen 836 first and 9226 second, ⟨n⟩ shared candidates yield ⟨n⟩ unordered pairs. ⟨n⟩ had a face in both grids, ⟨n⟩ only in 836, ⟨n⟩ only in 9226 and ⟨n⟩ in neither. A single face suffices. Resolution, segmentation, cropping and candidate identity can all change these observations. They cannot establish tissue interaction or developmental acquisition of a boundary. Raw face counts have no physical area units.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/adjacency_test.js`, `python -B tests/label_stack_test.py`, `python -B tests/adjacency_reference_test.py`.*

Run node adjacency_test.js and python -B label_stack_test.py for grid and viewer tests. Run python -B adjacency_reference_test.py first.am first.tif second.am second.tif with the two catalog file pairs. The independent image-stack calculation agreed along each axis for ⟨n⟩ and ⟨n⟩ candidate pairs respectively. The mapping evidence is shared between calculations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/adjacency_test.js`, `python -B tests/label_stack_test.py`, `python -B tests/adjacency_reference_test.py`.*

## Sampling and smoothing sensitivity

After Compare shared boundaries choose Test sampling and smoothing. Eight grids retain every second sample on each axis, one for each starting parity. Two retained cells can touch across an omitted intervening label. Independently, one synchronous smoothing pass replaces each interior sample with a label present in at least four of six face neighbors, including zero. Stack boundaries remain fixed. The two perturbations operate separately on each original numeric grid. The viewer continues to render the original geometry. The offset fraction is a count of sampling choices, not a probability or confidence interval.

With the unique palette candidates for 836 and 9226, ⟨n⟩ of ⟨n⟩ original contacting pairs retained the same presence or absence in both specimens under all tests. ⟨n⟩ of seven contacts seen only in 9226 retained that pattern. The Allantois and Surrounding_mesenchyme_and_mesentery candidate pair in 9226 touched in ⟨n⟩ of eight sampled grids and after smoothing. ⟨n⟩ other pairs had contact only under perturbation. These descriptive results do not establish biological adjacency or developmental change.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/boundary_stress_test.py`.*

Run python -B boundary_stress_test.py for synthetic checks. Append the two local palette image paths to compare against literal subsampling and sorted neighborhood votes. With the fingerprinted image stacks, all ⟨n⟩ and ⟨n⟩ numeric label pairs agreed with the optimized calculation. Smoothing changed ⟨n⟩ and ⟨n⟩ samples respectively. This validates the stated transformations only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/boundary_stress_test.py`.*

## Spatial sensitivity overlays

In Local reconstruction enable assembly, or open Compare specimens. Surface sensitivity replaces label colors at the first visible sample on each viewing ray. Sampling disagreement counts how many of the eight offsets would yield a different label if the retained sample were copied throughout its two-by-two-by-two block starting on even indices. Incomplete blocks are untested. Smoothing checks the original six face neighbors, including zero, for a strict majority that would replace the label. Grid boundaries are untested for smoothing. Gray indicates untested samples. Neither method changes geometry. Both use the full original grid even when clipping or hiding labels.

Ray counts depend on camera, occlusion, aspect and preview resolution. They are neither unique voxel counts nor biological uncertainty estimates. At the default 32 degree view and full depth with unique palette matches, sampling disagreed at least once for ⟨n⟩ of ⟨n⟩ tested rays for specimen 836 and ⟨n⟩ of ⟨n⟩ for 9226. Smoothing changed ⟨n⟩ of ⟨n⟩ and ⟨n⟩ of ⟨n⟩ tested rays respectively. These are rendering checks only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/label_assembly_test.js`, `python -B tests/label_stack_test.py`.*

Click a local assembly surface to place all three section cursors. The exported cursor stores zero-based horizontal, vertical and depth indices, the original label, disagreement count and a smoothing change indicator (one for change, zero for unchanged). Null marks untested scores. Reproduce synthetic checks with node label_assembly_test.js and python -B label_stack_test.py.

## Synthetic two-region oxygen balance

In Local reconstruction select a nonzero label and a nonzero context label, enter all three spacing values and their source, then open Experimental oxygen balance. Known exterior labels are excluded. Unresolved numeric labels can be used as anonymous geometric regions. Closing the experiment omits the trial from the next measurement record. Source changes reset the panel. The separate plots have independent vertical scales. No rate, range or default is a measured biological value.

Assume two closed, well-mixed compartments. Initial amount in attomoles (one attomole is 10 to the power minus 18 moles) is concentration in micromoles per litre times cubic micrometres times 0.001. Consumption rate is a first-order coefficient per second times current amount. Transfer into the selection is exchange speed in micrometres per second times shared face area in square micrometres times the difference between context and selection amount densities in attomoles per cubic micrometre. A disconnected pair has zero transfer. No external supply, circulation, binding, feedback or developmental mechanism is included. These outputs cannot estimate human oxygen requirements.

Each step applies exact first-order consumption for half a step, exact closed exchange for a full step and consumption for another half step. The signed net transfer cancels in the combined inventory. Global and per-region balance residuals must stay within 1e-10 times initial total at the endpoint. The 64 and 128 step comparison uses the largest absolute difference among final inventories and cumulative consumptions. WITHIN_TOLERANCE means this difference is at most 0.0001 times initial total. It is a numerical diagnostic without a guaranteed accuracy bound. UNRESOLVED flags larger differences. The export includes both endpoints and all 129 fine trajectory samples.

Run python -B oxygen_reference_test.py for an independent matrix exponential with NumPy and SciPy. The 66 cases include zero duration, zero inventory, disconnected geometry, pure exchange, a rapid exchange stress case and 60 seeded synthetic cases. For the browser fixture the maximum endpoint error divided by initial total was approximately 3.04e-7, 7.61e-8 and 1.19e-9 at 64, 128 and 1024 steps. Rapid exchange at 128 steps gave approximately 4.84e-4 and was flagged UNRESOLVED. Run python -B label_stack_test.py for browser geometry binding, trajectory conservation, controls, export and missing-input checks.

## Experimental oxygen network

In Local reconstruction select a nonzero interior label, enter spacing and its source under Selected surface, then open Experimental oxygen network. This synthetic network treats each face-connected piece of a nonzero numeric label as one well-mixed region. It supports 2 to 65,535 regions and up to 262,144 distinct region interfaces. Larger graphs are rejected. Recognized exterior labels are excluded. Conflicting dictionaries can leave exterior samples among the anonymous labels. Disconnected pieces share settings but retain separate inventories. Edge and corner touches do not connect regions. The separate two-region experiment still pools whole labels. Face contact alone supplies no biological evidence for exchange.

Concentrations, rates and units follow the two-region experiment. Settings apply to the selection and collectively to all other included labels. Each shared face contributes its area once. At each time step, half consumption precedes pairwise half exchanges in ascending region-pair order and reverse order, followed by half consumption. Positive net transfer on a link is toward the first region. The solver checks each region and the total against 1e-10 times initial inventory. Version 3 compares the selected step count with half that many steps. The largest endpoint amount or cumulative consumption difference must stay within 0.0001 times initial total. Each region also needs localChange at most 0.0001. This dimensionless quantity divides the larger of its two absolute differences by region volume times the maximum initial concentration present, expressed in matching units. Zero difference gives zero even for an empty inventory. The table displays percentages. A warning marks individual exceedances. This check measures sensitivity to time steps. It cannot guarantee accuracy, particularly near zero concentration. The violet-to-gold display shows final concentration with a fixed range of 0 through 10 micromoles per litre. Camera cuts only change visibility. Save measurement record with the panel open to include the network and camera settings.

Run python -B oxygen_network_test.py for an independent matrix exponential comparison on 35 synthetic networks, including one isolated compartment. The three-region browser fixture gave maximum endpoint error divided by initial total of 8.28e-7 at 128 steps and 1.29e-8 at 1024. The rapid exchange case was UNRESOLVED at 128 steps. Run python -B label_stack_test.py for three-color cutaway rendering, area checks, export and missing calibration. No human requirement estimates are validated.

### Network record version 2

From synthetic-closed-network-2 onward, first and second on each link reference one-based component numbers. The original numeric labels are firstLabel and secondLabel. Version 1 referenced labels directly. Each node records component, label and seedXYZ, the zero-based horizontal, vertical and depth coordinates of its first sample in storage order. Component numbering is local to the volume and exclusion settings. Click a visible region to locate its row. The table displays 100 rows per page and the export retains all regions. Above 1,000 regions slider changes recalculate on release.

Run node component_test.js for a repeated-label isolation check and python -B component_reference_test.py to check the partition and all interface orientations against independent labeling of 13 synthetic volumes. Run python -B label_stack_test.py for a 1,331-region checkerboard export and pagination. On the fingerprinted numeric label volumes, excluding ⟨n⟩ only, 836 yielded ⟨n⟩ connected regions and ⟨n⟩ interfaces. Specimen 9226 yielded ⟨n⟩ and ⟨n⟩ respectively. These are graph construction observations only. Segmentation fragments may account for many regions.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/component_test.js`, `python -B tests/component_reference_test.py`, `python -B tests/label_stack_test.py`.*

### Whole-volume numerical stress test

Run node network_benchmark.js followed by an authorized local atlas file path. The benchmark checks the recorded file fingerprint before decoding. It includes every nonzero label, assigns label ⟨n⟩ the selected settings and invents one micrometre spacing along each axis. See the script for fixed synthetic inputs. No material identification or human oxygen requirement follows from these runs.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/network_benchmark.js`.*

| Specimen | Regions | Single voxel | Isolated | Regions exceeding local tolerance at 128 steps | At 256 | At 512 |
|---|---:|---:|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | skipped |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/network_benchmark.js`.*

Both passed the global check at 128 steps under Node.js 24.14.0. Single voxels accounted for ⟨n⟩ and ⟨n⟩ of included volume respectively. Isolated means no shared face with another modeled region. Retain all pieces because segmentation validity is unknown. Stop refinement at the first tested pair meeting both criteria or after 512 steps.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/network_benchmark.js`.*

### Spatial oxygen experiment

Open the spatial oxygen panel after choosing a nonzero interior label and documenting grid spacing. Each included voxel (a rectangular volume sample) has its own concentration. The selected label starts at 1 micromole per litre, other included labels at 3. Diffusion crosses every included shared face. Missing neighbours, zero and declared exterior reflect flux. The depth and orbit controls affect rendering alone. The measurement record stores inputs and aggregate results. Replay also requires the original local volume.

The synthetic-voxel-2 solver sums neighbour concentration differences multiplied by shared face diffusivity divided by squared centre spacing in each direction. Version 1 stored one scalar diffusivity. Version 2 records selected and others in square micrometres per second. Setting both to the same value reproduces the uniform model.

Each face uses the harmonic mean of its two diffusivities because equal half-cell distances contribute resistances in series. Zero on either side seals the face. The model assumes continuous concentration across permeable interfaces with no additional membrane resistance. The time step uses the largest included diffusivity.

The selected inventory difference in attomoles compares the computed endpoint with the same selection sealed throughout, starting at one micromole per litre and undergoing the selected consumption rate. Consumption affects incoming material as well. This endpoint difference cannot measure cumulative transfer or biological need. The display suppresses differences within one trillionth of initial total for roundoff. Export retains the signed value.

The two-layer reference in voxel_reference_test.py joins layers of lengths one and two micrometres with diffusivities one and four square micrometres per second. The cosine profiles have equal concentration and matching flux at the interface and zero flux at the outer ends. At 0.05 seconds, maximum absolute errors decreased from 0.000109742 to 0.000001889 micromoles per litre as resolution increased from 8 to 64 cells per micrometre. This tests an aligned, flat boundary. The spatial accuracy of irregular reconstructed boundaries remains unknown.

Forward Euler time steps keep the sum of outgoing weights at most 2/2.1. Uniform first-order consumption commutes with diffusion, so the solver applies its exact exponential once at the endpoint. One cubic micrometre at one micromole per litre contains 0.001 attomole. The closed-system residual adds remaining and consumed amounts and subtracts the initial total. With exchange enabled, add the returned amount and subtract the supplied amount. Computation declines grids above one million cells or thirty million cell steps. There is no automatic cropping or coarsening.

Run python -B voxel_reference_test.py for a reflecting box with side lengths 1, 1.5 and 2 micrometres. A product of three cosine modes decays at the sum of their squared wave numbers times diffusivity plus the consumption rate. Maximum absolute concentration errors at 8, 16 and 32 cells per axis were 0.0063182, 0.0018305 and 0.0004698 micromoles per litre rounded upward. This measures combined time and space refinement on a smooth field. A separate masked grid checks a single step against a matrix exponential. Neither establishes accuracy at anatomical discontinuities or validates human physiology. Model inputs are invented and independent of the well-mixed network experiment.

### Time integration over irregular interfaces

Version 3 (synthetic-voxel-3) records method and refine. The viewer defaults to Heun, which averages the starting field and the result of two consecutive forward Euler advances of one step each. The exported step count counts these pairs. Choose Euler with base count to reproduce version 2. Doubling or quadrupling steps leaves elapsed time unchanged. The thirty million cell-step limit counts full steps, so each Heun step evaluates diffusion twice.

Run python -B interface_reference_test.py with optional local atlas paths. Without paths it tests a perforated sphere. For each recognized file it selects a ⟨n⟩ by ⟨n⟩ by ⟨n⟩ patch near the most cross-label contacts in the central slice on a four-cell search lattice. The most common nonzero label is selected. Crop faces reflect, spacing is invented, and label identity has no physiological interpretation. An independent sparse matrix exponential computes time evolution on the same grid. Maximum absolute errors in micromoles per litre follow. The first two numerical columns use equal numbers of diffusion evaluations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/interface_reference_test.py`.*

| Geometry | Double Euler | Base Heun | Double Heun |
|---|---:|---:|---:|
| Perforated sphere | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 836 patch | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 patch | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/interface_reference_test.py`, `python -B tests/voxel_reference_test.py`.*

The fixed-grid reference isolates time integration. The earlier smooth and two-layer results use Euler. Run python -B voxel_reference_test.py --heun for the two-stage alternative. At 64 cells per micrometre the two-layer combined error increased from ⟨n⟩ to ⟨n⟩ micromoles per litre. Both methods converged under refinement. The preferred method for fixed-grid time evolution can have larger total error relative to a continuous solution.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/voxel_reference_test.py`.*

### Spatial sensitivity and curved boundaries

Choose Compare with twice the spatial resolution in the spatial experiment. The comparison divides each input cell into eight equal children with inherited labels and coefficients. It reruns both grids using the fine grid time step count, then compares the mean of each group of eight with its parent. The original display retains the original time settings. The measurement record adds gridComparison with the matched step count, root mean square and maximum concentration differences across included cells, and the zero-based horizontal, vertical and depth indices of a maximum when nonzero. Changing simulation settings clears that comparison. Exceeding 125000 original cells or the solver work limit produces UNKNOWN for the comparison. The main trial remains available.

This measures sensitivity to transport discretization within the original stepped shape. Subdivision cannot recover unseen anatomy. For a separate test that resamples a known continuous shape, run python -B sphere_reference_test.py. It samples a reflecting sphere of radius one micrometre at two grid offsets. The initial concentration in micromoles per litre is two plus sin(k r)/(k r), with r the radius fraction and k the first positive nonzero root of k cos(k) = sin(k). The radial derivative vanishes on the sphere. With unit diffusivity in square micrometres per second and zero loss the mode amplitude at 0.01 seconds is exp(-0.01 k²).

| Cells per radius | Centred root mean square error | Shifted root mean square error |
|---|---:|---:|
| 5 | 0.006298 | 0.005426 |
| 10 | 0.002121 | 0.002069 |
| 20 | 0.000588 | 0.000540 |

Errors are in micromoles per litre. The shifted centre offsets are 0.33, -0.19 and 0.42 cell widths. At 20 cells per radius the maximum errors were 0.003906 and 0.005164 in the outermost layer. Halving time steps changed concentrations by less than 0.000002 in both cases. These tests cover one smooth radial mode and two placements.

### Inspecting spatial differences

A successful comparison switches the volume to absolute differences, scaled from zero to that run's maximum in micromoles per litre. Check the scale before comparing colours across runs. The depth and orbit controls expose interior cells. Inspect maximum isolates the depth slice containing the first largest difference in storage order and rings its projected position if visible. When all changes are zero the maximum button is disabled. Moving either camera control exits the isolated slice.

Clicking a visible cell reports its numeric label, zero-based horizontal, vertical and depth indices, matched-step parent concentration, mean of the eight child concentrations and absolute difference. The probe always describes the matched comparison. The concentration view shows the original trial, which can have a different step count. The measurement record includes the view and current probe. Dense arrays stay in browser memory. The map measures numerical sensitivity alone.

### Sensitivity to a shifted diffusivity boundary

In the spatial oxygen panel choose unequal diffusivities, then Compare contracted and expanded diffusivity boundaries. The synthetic one-face-diffusivity-1 comparison reassigns the selected coefficient in two separate trials. Contraction removes every selected cell that shares a face with another included label. Expansion adds every other included cell that shares a face with the original selection. Both use the original neighbourhood, ignore diagonals and leave excluded cells sealed. The shift is one grid cell, so physical distances depend on axis spacing. Thin features may disappear or merge. Absence of a crossing face returns UNKNOWN.

Initial concentrations, geometry, total volume, consumption, method and time steps are fixed. The displayed inventories integrate both endpoints over the original selection. The map shows absolute endpoint concentration differences. The probe reports both concentrations in micromoles per litre. The measurement record retains the latest active comparison, either boundaryComparison or gridComparison. Changing settings clears the comparison. These are synthetic perturbations without calibrated probabilities or confidence bounds.

Run python -B boundary_reference_test.py for independent face-neighbour checks and one-step inventory accounting. The nested 40 by 40 by 40 browser fixture at unit micrometre spacing, selected label 3, diffusivities 1 and 0.25 square micrometres per second, duration 5 seconds and loss 0.05 per second gives 2744 and 5632 assigned cells around the original 4096. With 32 Heun steps the paired inventories are 4.559145 and 5.382132 attomoles in that original region.

### Comparing two local annotations

Load the first volume, select an interior label, document spacing, and open Spatial oxygen experiment. Choose different diffusivities for the selected and other included labels. In Second annotation load an authorized non-patient .oes file made with label_stack.py. Confirm the same specimen, coordinate origin, orientation, spacing, grid alignment and numeric label meanings before comparing. Dimensions and the included mask must match exactly. The second annotation uses the first volume's excluded label codes. Empty selections and changes to the exterior are rejected. The files carry no independently verified registration. A matching shape alone cannot detect a flip, translation or wrong specimen.

The paired-label-1 experiment keeps the initial field defined by the first annotation and changes only which included cells receive the selected diffusivity. Both runs use the same time steps. This comparison is intentionally directional. The reported oxygen inventories integrate over the first selection in both cases. Equal coefficients can yield identical fields even where annotations disagree. Dice overlap is twice the shared selected cell count divided by the sum of the two selection counts. It is dimensionless and ranges from zero for disjoint selections to one for identical selections. It does not establish which annotation is correct.

The latest comparison replaces any previous grid or boundary comparison. The map shows absolute concentration differences. Inspect maximum or click a visible cell for both numeric labels and concentrations. The saved measurement includes the original input fingerprint and the second file's Secure Hash Algorithm 256-bit fingerprint in annotationComparison.secondFileSHA256. Fingerprints identify bytes only. Registration remains UNKNOWN. This experiment provides no calibrated measurement error or clinical probability.

### Annotation placement checks

The stack packer reads orientation tag 274 on each Tagged Image File Format page. Missing tags preserve storage order. Explicit top-left orientation (1) is accepted. Other explicit orientations are rejected before creating output because packed labels cannot encode them. Existing packed volumes cannot recover discarded metadata. Page orientation does not establish anatomical laterality or slice order.

For paired transport, the screen counts unequal numeric labels across the entire grid, including exterior codes. It evaluates every axis permutation preserving dimensions and supplied spacing, all axis reversals, and six separate single-cell translations. Translations score both zero-extended volumes, including displaced nonzero cells outside the original grid. The screen does not combine shifts with rotations or search general registration transforms.

REVIEW means an alternative has fewer mismatches. AMBIGUOUS means at least one alternative ties the original minimum. NO_BETTER_MATCH means the original is the unique minimum among tested placements. The screen exports counts and a representative alternative when applicable. Axis indices 0, 1 and 2 mean horizontal, vertical and depth. Each entry maps a first-volume axis to a second-volume axis, reversed when flagged. A positive shift samples the second volume one cell ahead.

No placement is automatically applied. Symmetry, genuine annotation disagreement and code changes may affect scores. Registration remains UNKNOWN. Where included masks differ the comparison remains unavailable even if a shift explains the mismatch. Run python -B alignment_reference_test.py to reproduce independent score and metadata checks.

### Paired landmark check before alignment declaration

Open Check paired landmarks in the second annotation panel after documenting spacing and loading both volumes. Supply 4 to 256 rows of corresponding point coordinates. The first three numbers are the horizontal, vertical and depth indices in the first volume. The last three are the corresponding indices in the second. Cell centres start at index zero. Use non-patient coordinates only. A synthetic example follows.

    fit 2 2 2 3 2 2
    fit 5 2 2 6 2 2
    fit 2 5 2 3 5 2
    check 2 2 5 3 2 5

At unit micrometre spacing the held-out point is one micrometre away before fitting and coincident after translation. The calculation multiplies each coordinate by the documented axis spacing. At least three noncollinear fit pairs determine a proper rotation and translation from first to second, without reflection or scaling. Each check pair is excluded from fitting. Repeated coordinates on either side, points outside the volume and underdetermined fits are rejected.

The measurement record of an open, valid spatial trial includes landmarkCheck after calculation. It stores the numeric pairs, second file fingerprint, row-major rotation matrix, translation in micrometres and separate fit and held-out distance summaries. Multiply the matrix by the first point as a column vector and add translation. Editing coordinates invalidates the fit and clears the alignment declaration. Changing the second file clears coordinates. The landmark check leaves both volumes and the original transport trial unchanged. The separate omission experiment below uses temporary resampling.

A low residual describes the submitted correspondences only. Held-out points may be spatially clustered or incorrectly matched. They do not establish independent biological identity, alignment throughout the volume or clinical accuracy. Run python -B rigid_pairs_test.py for the independent matrix decomposition comparison.

### Where the landmark pairs sample the volume

After a rigid check, the distance map isolates the selected numeric label. The initial map uses held-out points in the first annotation. Switch annotation or use fitting points to compare sampling patterns. Each map uses its own physical bounding box and zero-to-maximum colour scale. Read distances before comparing colours. Cutting depth or rotating the view does not change the summary.

Each selected cell centre is compared with every point in the chosen group in the same volume using Euclidean distance in micrometres and the declared axis spacing. The point can lie outside the selected label. No alignment transform enters this calculation. A click reports the nearest pair number in input order, starting at one. Equal distances select the earliest pair. The active summary and probe are saved in landmarkCheck.coverage. An absent label gives UNKNOWN. Changing label, spacing, coordinates or the second file clears the old result.

A small held-out residual can coexist with large unsampled distances. In the synthetic translated cube test, the single held-out pair aligns to numerical precision while the most distant selected cell is over 41 micrometres away. These distances describe sampling geometry and provide no quantitative bound on registration error.

### Sensitivity to individual landmark pairs

After checking paired landmarks, choose Map the largest displacement after omitting each fit pair. This requires at least four fit pairs plus a separate check pair. Only the fit pairs enter the calculation. Each omission estimates a new rotation and translation. For each selected cell centre the map shows the largest Euclidean distance between the full and reduced predictions, in micrometres. Switching to the second annotation fits the reverse direction. Neither grid is moved.

Click a cell to identify which omitted pair produced that displacement. Equal positive maxima select the earliest pair. A zero displacement identifies no pair. The mean averages the per-cell maxima. The colour scale extends to at least one millionth of the smallest grid spacing to avoid magnifying tiny numerical differences. This display choice leaves numerical values unchanged. If any reduced fit is underdetermined the result is UNKNOWN. The interactive limit is 32 million grid cells times omitted pairs.

Run python -B rigid_pairs_test.py to compare both directions with independent matrix decompositions. The browser fixture in label_stack_test.py checks a pure translation, a displaced fitting point and insufficient pairs. Even zero sensitivity can occur with consistently incorrect landmarks. This is a test of dependence on the supplied fit pairs, without a statistical confidence interpretation.

### Oxygen sensitivity to landmark omission

After checking at least four fit pairs and a separate check pair, choose Simulate oxygen after each landmark omission. Use two annotations with corresponding label codes and the same grid spacing. The experiment computes the full rigid fit and each single omission. For each first-volume cell centre it samples the nearest second-volume label in physical coordinates under each fit. Half-index ties round toward the higher index. Only first-volume interior cells mapping to included cells in every trial are retained. This intersection is sealed along all newly exposed faces. Inspect coverage before interpreting results. Large losses can change the physical question, and nearest sampling can duplicate or skip labels.

Every trial starts with the first annotation's concentration field restricted to that common domain. Only the second annotation's mapped diffusivity assignment varies. The concentration view for this comparison shows the full fit on the common domain. The original grid inventory shown below the controls remains separate. The difference map takes the largest absolute change from the full fit at each cell. Different cells may have different maximizing omissions. The map cannot represent a single conserved oxygen inventory.

The registrationComparison export lists coverage, method-dependent step count, per-trial assigned cell count, inventory within the retained first selection, residual and maximum difference. A null omitted pair identifies the full fit. The landmarkCheck record retains the input pairs and second file fingerprint. Degenerate omissions, missing selected labels and work above 30 million total cell steps return UNKNOWN. Registration accuracy and human physiology remain unknown.

Run python -B registration_transport_test.py to reproduce an independent matrix decomposition, resampling and one-step face balance on unequal grid spacings. The synthetic fixture retains 774 of 960 cells and gives a maximum change of 0.012 micromoles per litre.

### Spatial oxygen playback

Open Spatial oxygen experiment with an interior label and documented spacing. The time slider and Play trajectory button replay the original trial on fixed anatomy. The yellow marker shows the displayed time. The curve shows the amount in the selection in attomoles. The selected concentration range is in micromoles per litre. The vertical axis runs from zero to the largest sampled amount. Camera controls leave the sample unchanged. A zero-duration trial has one frame. A comparison always returns to the final time and hides playback until cleared.

Each frame samples a completed numerical step, including the common consumption factor at that elapsed time. The display uses 256 concentration colours. The exported trajectory stores unquantized selected amounts, concentration extrema, elapsed seconds and step numbers, plus frameIndex for the active sample. Dense colour fields remain local. The curve connects samples and can miss extrema between them. Playback uses a fixed delay per sample for inspection. It has no relation to gestational age, growth, or real-time elapsed seconds.

At most 33 frames and eight million colour samples are retained per trial. Positive-duration trials include the start and endpoint. Run node voxel_trajectory_test.js for the two-cell discrete diffusion mode, uniform loss, observer isolation and the zero-duration case. Run python -B label_stack_test.py for browser controls, endpoint image replay and export.

### Regional oxygen consumption

Version 4 (synthetic-voxel-4) stores consumptionPerSecond as selected and others, both in inverse seconds. Older records used a scalar. Set both controls to the old value to replay uniform loss. Each sample now includes remaining and cumulative consumed attomoles across the entire included domain. The displayed selected amount is a subset of remaining inventory.

For unequal rates the solver applies exact local exponential loss for half a step before and after each diffusion advance. Consumption accumulates from both half steps. The sealed selection comparison uses the selected rate. All diffusivity comparisons keep consumption attached to the original labels. Grid subdivision inherits each parent's rate, while landmark comparisons restrict the original rates to the shared domain. This isolates changes to diffusivity. No tissue identities, measured metabolic pathways or human rate estimates are implied.

With both diffusion and heterogeneous loss, the default uses four times the diffusion stability step count or enough steps to keep the highest rate times step duration at most 0.25, whichever is greater. Refinement multiplies this count. This empirical choice increases computational cost and can reach the existing work limit sooner. It does not guarantee accuracy.

Run python -B voxel_consumption_test.py for independent matrix exponential and balance checks. On the 24-cell synthetic fixture at two seconds, the original 12-step trial had maximum endpoint error 0.023695 micromoles per litre. At 48, 96, 192 and 384 steps the errors were approximately 0.000955, 0.000226, 0.000055 and 0.000014. These figures apply to this fixture and Heun integration.

### Optional external oxygen reservoir

Version 5 (synthetic-voxel-5) adds reversible exchange with a constant external concentration. The default exchange rate is zero and retains closed-system behaviour. Choose a single nonselected included label or all other included labels. Every cell of the chosen region exchanges throughout its volume. The selected label can receive this oxygen only by diffusion. This artificial source has no finite stock, vessels, maternal physiology or blood flow.

For local concentration C, reservoir concentration R, exchange rate e and consumption rate k, the local derivative is e R − (e + k) C. Both rates are inverse seconds and concentrations are micromoles per litre. Each reaction half step uses the exponential solution approaching e R / (e + k). With both rates zero the concentration is unchanged. Integrating the three terms separately records supply, return and consumption. Their totals in attomoles satisfy initial + supplied = remaining + consumed + returned up to numerical residual. Net transfer can be negative. The selected trajectory refers to the original selection while consumption and exchange totals span the whole included domain.

The contact assignment stays on the original labels when diffusivity changes. Subdivision inherits contact from the parent. The omission experiment restricts contact to shared coverage. The original trial exports the eligible cell count, contact label (null for all other included labels), reservoir concentration, exchange rate, endpoint and playback balances.

Run python -B reservoir_reference_test.py for a two-cell independent affine matrix exponential, steady state, filling from zero, invalid parameters and subdivision. The largest sampled absolute discrepancies in concentrations and integrated terms per unit volume were 0.000113, 0.0000281 and 0.0000070 micromoles per litre at successive refinements. These are fixture results only.

### Finite oxygen inventory

Version 6 (synthetic-voxel-6) accepts a positive reservoir volume in cubic micrometres. The concentration control supplies the initial condition. A zero volume in the viewer selects the older constant-concentration model, recorded as null volume. Exchange rate zero isolates the reservoir. In that case a positive volume keeps its initial amount and the original tissue trajectory. Version 6 assumes zero external throughflow.

All contact cells share one well-mixed reservoir and a common exchange coefficient. During exchange, the difference between reservoir concentration and mean contact concentration decays at the exchange coefficient multiplied by one plus the ratio of contact volume to reservoir volume. Each contact's deviation from its group mean decays at the exchange coefficient. The solver integrates both modes and the two gross transfer amounts analytically during each half exchange. Consumption and exchange half steps surround the diffusion step in symmetric order. Time integration of the complete coupled system remains approximate.

Playback records reservoirAttomoles for each sample. The trial records reservoirInitial, reservoirRemaining and combinedResidual in attomoles. The combined balance subtracts initial tissue and reservoir amounts from remaining tissue, remaining reservoir and total consumption. An independent tissue balance accounts for supplied and returned amounts. Shared contact can couple disconnected pieces of tissue through the same reservoir. This assumption supplies no vascular anatomy or clinical calibration.

Run python -B finite_reservoir_test.py to compare the three-cell system with an independent matrix exponential for tissue, reservoir, cumulative consumption and gross transfers. The largest sampled errors after normalizing amounts by volume were approximately 0.000153, 0.0000380 and 0.00000947 micromoles per litre over successive refinements. The browser fixture uses contact label 2, initial concentration 3 micromoles per litre and volume 10000 cubic micrometres. After five simulated seconds it retains approximately 25.181 of 30 initial reservoir attomoles.

### Flow through the finite reservoir

Version 7 (synthetic-voxel-7) adds equal volumetric inlet and outlet flow to a finite reservoir. Set a positive reservoir volume, choose throughflow in cubic micrometres per second and set the inlet concentration in micromoles per litre. Zero flow preserves the version 6 model. Zero tissue exchange still allows the reservoir to fill or wash out independently. The inlet is prescribed, and outflow leaves the system. There is no vascular network, placental geometry, feedback or recirculation.

During a flow-only interval the difference between reservoir and inlet concentration decays exponentially at flow divided by volume, in inverse seconds. The solver integrates the changing outlet concentration over each interval. Two half intervals bracket the existing reaction, exchange and diffusion steps. When exchange couples tissue to flowing fluid, the time step limit includes reservoir turnover.

The trial exports flowCubicMicrometresPerSecond and inletMicromolesPerLitre. Cumulative external amounts flowIn and flowOut are in attomoles. Each playback point reports flowInAttomoles and flowOutAttomoles. The combined balance adds outlet oxygen to remaining tissue, remaining reservoir and consumption, then subtracts the initial combined inventory and inlet oxygen. Tissue-reservoir transfers are internal to this balance.

In the finite fixture above, throughflow of 5000 cubic micrometres per second and inlet concentration 3 micromoles per litre give 75.000 attomoles entering, about 71.236 leaving and 27.137 remaining in the reservoir after five seconds. The selected region holds about 6.36139 attomoles. All inputs are synthetic.

Run python -B finite_reservoir_test.py for the independent coupled matrix exponential, isolated reservoir washout, zero-flow regression, parameter rejection and grid subdivision. Maximum sampled concentration-equivalent errors across three refinements were 0.000154, 0.0000382 and 0.00000952 micromoles per litre. No accuracy bound follows for other inputs.

### Directed two-stage flow

Version 8 (synthetic-voxel-8) can split a finite reservoir into two equal well-mixed stages. In the spatial experiment choose one explicit Reservoir contact and one different Downstream contact. Neither can be the selected label. Enter a positive total volume. Both stages start at the reservoir concentration. Inlet fluid reaches the first stage, passes into the second and exits. Each stage exchanges only with its assigned cells. Swapping labels reverses the route. With zero flow the stages remain separate. Choose Single reservoir to restore version 7 dynamics.

The flow update integrates the equal-volume cascade over each half step, including the time-varying first-stage concentration driving the second. Each stage then participates in symmetric exchange and diffusion splitting. Playback and endpoint stageAttomoles contain upstream and downstream inventories and cumulative transferred oxygen. Interstage transfer is internal to the combined balance. The original label map defines contacts even for diffusivity comparisons. Disconnected pieces of a given label share a stage. A contact can lose all cells under a restricted comparison mask, leaving a stage with flow only. This is an imposed route without inferred vessels or placental anatomy.

Run python -B serial_flow_test.py to check both directions against an independent matrix exponential and test filling from zero. In the nested cube browser fixture use selection 3, five seconds, both diffusivities 1 square micrometre per second, both consumption rates 0.05 per second, exchange 0.4 per second, volume 10000 cubic micrometres, throughflow 5000 cubic micrometres per second, and inlet and initial reservoir concentrations 3 micromoles per litre.

| Contact order | Selected attomoles at 128 steps | Selected attomoles at 256 steps |
|---|---:|---:|
| 2 then 1 | 6.332784 | 6.332980 |
| 1 then 2 | 6.264476 | 6.264621 |

The direction effect persisted under one time refinement on this synthetic grid. Its magnitude has no established physiological interpretation.

### Two parallel contact regions

Version 9 (synthetic-voxel-9) offers a second route for two distinct contact labels. Choose a positive total volume, a first and second contact outside the selection, and Split inlet flow between two parallel contacts. The slider sets the first contact's percentage. The second receives the remainder. Each branch has half the reservoir volume, the same prescribed inlet concentration and its own outlet. There is no interstage transfer in this mode. At zero percent a branch receives no inlet fluid and has no outlet flow, but its existing oxygen can still exchange with the tissue.

During playback the coloured bar displays the prescribed volumetric fractions. Each branch shows instantaneous inventory and cumulative net transfer to tissue and outlet loss. Exported stageAttomoles.branches follows contactLabel then secondContactLabel. For each branch, remaining + exited + toTissue − entered − fromTissue − initial equals its residual in attomoles. Branch share is dimensionless. The initial amount is half the total reservoir inventory at time zero. The solver checks each branch as well as the combined system. The same split is inherited by spatial comparisons.

Run python -B parallel_flow_test.py for independent matrix exponential comparisons at first-branch fractions 0, 0.25, 0.5, 0.75 and 1. Swapping contact assignments while complementing the fraction reproduced the same tissue field. At the finest of three tested step counts the largest sampled concentration-equivalent error was below 0.000013 micromoles per litre across those five fixtures. The split is a user-specified scenario. It cannot be interpreted as a measurement of blood flow.

### Pressure-driven parallel branches

Version 10 (synthetic-voxel-10) adds Derive total flow and split from pressure under parallel contacts. Choose two distinct contact labels and a positive reservoir volume. Pressure mode overrides the manual throughflow and split controls. Turning it off restores their previous values. The diagram shows computed rates in cubic micrometres per second. Stroke widths encode relative flow with a minimum width for visibility.

The calculation uses [Poiseuille’s law for steady laminar flow](https://dbauer.physics.ucla.edu/5b/13-viscosity/) with a constant viscosity and straight rigid circular tubes. Each conductance equals pi times radius to the fourth power divided by eight times dynamic viscosity times length. Enter dimensions in micrometres, pressure in pascals and dynamic viscosity in millipascal seconds. The solver converts viscosity to pascal seconds. Both outlets share a reference pressure. The junction pressure above that reference equals the inlet pressure difference multiplied by feeder conductance divided by the sum of all three conductances. Branch flow equals branch conductance times junction pressure. At zero pressure the flow vanishes and shares describe relative conductances.

The exported hydraulics field contains the dimensions, conductances, pressure drops, branch rates, total and first-branch fraction. This is a one-way coupling to oxygen exchange. The ideal tubes set hydraulic resistance only. The two mixing volumes are prescribed separately. The solver assumes the flow regime, ignores feeder transit time, pulsatility, wall motion and junction losses, and makes no claim that the invented dimensions describe real anatomy.

Run python -B pressure_reference_test.py to compare against an independent four-equation pressure and continuity solve in metres, pascals and seconds. The 102 cases include zero pressure and 100 randomized networks. In the default synthetic example, 10 pascals across the network produces 5061.97 cubic micrometres per second total, with 1470.90 and 3591.07 in the two branches.

### Optional depth-derived branch geometry

Select two distinct contact labels and enable parallel pressure-driven flow, then opt into the section estimate. Each label must occupy at least two consecutive depth slices with overlap across each interface. Each section must avoid transverse borders and have contiguous rows and columns with overlapping adjacent rows. These conservative checks can reject valid curved anatomy. Passing them cannot identify a vessel or establish a straight centreline. The stack ends are assumed to be the channel endpoints.

For each slice multiply cell count by both transverse spacings to obtain area in square micrometres. Use a circle of that area and one depth spacing of length. Add slice resistances in series. The equivalent radius to the fourth power equals total length divided by the sum of slice thickness divided by local radius to the fourth power. Exported indices start at zero. Displayed slice numbers start at one. The feeder stays manual and the two mixing volumes remain prescribed. Bends, shape-dependent drag and local losses at abrupt constrictions are omitted.

Run python -B section_tube_test.py for independent series comparisons and malformed profiles. Run python -B label_stack_test.py for the browser round trip. The tapered synthetic example halves the first area from 16 to 8 square micrometres halfway along its length. The second area stays at 36. Under these assumptions the first branch receives about 7.32 percent of total flow.

### How much does a one-cell boundary change matter?

Open Boundary sensitivity in the depth-derived pressure controls. The four rows each perturb one branch, leaving the other branch and feeder unchanged. Contraction retains cells with all four transverse side neighbours inside the original label. Expansion includes those side neighbours without adding diagonal corners. A step follows the recorded grid spacing, so physical distances can differ across axes. An erased slice, overlap with the other branch, transverse clipping or failed section check leaves that row UNKNOWN. The original hydraulic result stays available. The algorithm ignores all other tissue constraints.

The exported hydraulics.boundarySensitivity.rows record the effective radius in micrometres, first branch conductance fraction (dimensionless) and total flow in cubic micrometres per second, or the reason a scenario failed. Conductance fraction remains defined at zero pressure even though neither branch carries flow. The main trajectory always uses the original flow. Optional paired replays isolate the effect of changing flow. These are deterministic sensitivity cases without statistical coverage or evidence of anatomical plausibility.

For the tapered example above, shrinking the second branch from six by six to four by four cells raises the first conductance share from 7.32 to 28.57 percent. Shrinking the first branch erases the narrow section. The reference test in section_tube_test.py compares all four changes on 24 synthetic stacks using rectangle counts and independent series and parallel resistance calculations.

### Matched oxygen replay

Enable Replay oxygen transport under Boundary sensitivity. Each eligible scenario changes total flow and its division between branches. Exchange sites, tissue labels, diffusivities, initial concentrations and reservoir volumes stay fixed. This isolates one possible consequence of changing the hydraulic boundary. The result excludes effects from moving the exchange surface.

The solver uses the largest required step count among the original and eligible variants, then repeats each run with twice as many steps. The signed result is final inventory in the selected region minus the matched original at the finer resolution. One attomole is ten to the power minus eighteen moles. Step sensitivity is the absolute difference between coarse and fine signed results. It provides no guaranteed error bound. The main trajectory can use a different step count. Inspect each exported row's transport object for paired inventories, combined balance residuals and step counts. A missing section, failed calculation or exceeded work budget yields UNKNOWN. The paired workload is capped at sixty million cell steps, with thirty million per individual solve.

Run python -B parallel_flow_test.py for a separate matrix exponential comparison on three tissue cells and two reservoirs. Run python -B label_stack_test.py to exercise the tapered stack. At five seconds the second branch contraction changed selected inventory by approximately minus 0.006420 attomoles at 256 steps, with 0.000004063 attomoles of step sensitivity relative to 128 steps. This is a synthetic numerical example.

### Signed replay maps

Each successful replay offers a Map button. The final-time map subtracts the matched original concentration from the changed concentration at the finer time resolution. Blue indicates a decrease and orange an increase. Each scenario uses its own symmetric scale across all included cells. Do not compare colour intensity between scenarios. Use the probe for unrounded field calculations. The coloured display has 257 levels and small changes can appear neutral. Inspect maximum isolates the depth slice with the largest absolute change anywhere in the included volume. This can be outside the selected region whose inventory is reported in attomoles. A zero map has no peak.

The probe records zero-based cell coordinates, label, both concentrations, signed difference and local step sensitivity in micromoles per litre. Local sensitivity is the absolute difference between fine and coarse signed changes. The replay export includes spatial extrema and the active probe. The full fields stay in browser memory. The three-cell matrix exponential check in parallel_flow_test.py compares all signed changes at four flow settings with an absolute tolerance of 0.000002 micromoles per litre. In the tapered synthetic browser fixture, contracting the second branch produced a peak of approximately −0.020044 micromoles per litre at cell (23, 15, 18). This identifies a numerical maximum within that fixture only.

### Fixed windows on large reconstructions

Use Spatial oxygen domain in the local viewer. Position the crosshairs, choose an edge of 16, 32 or 48 cells and capture. The origin is the cursor minus half the width on each axis, shifted inward at the image edges. Axes shorter than the requested edge retain their full length. There is no resampling. Capturing or restoring resets the spatial experiment. Moving the cursor alone leaves the window fixed. The measurement and network panels still refer to the full grid. Second annotation comparison is unavailable in a window. Depth-derived branch lengths are rejected at artificial depth cuts.

The spatial trial records the captured source cursor, local dimensions, source dimensions and origin under window. Local coordinates plus origin give zero-based source coordinates. The active probe and comparison peak also export source coordinates. Cut faces reflect. Omitting the surrounding tissue can change results even far from the cut. Demonstrate convergence with larger windows before interpreting local patterns.

Run python -B window_browser_test.py for a synthetic case or append a local authorized Amira file path for either fingerprint in interface_reference_test.py. A dash reads bytes from standard input. The browser test uses the central-slice search and invented settings described in Time integration over irregular interfaces. It verifies the browser inventory against the direct solver within 0.0000000001 attomoles, then checks the selected mean against a sparse matrix exponential within 0.01 micromoles per litre. It also checks the mapped diffusivity-boundary peak against the source patch.

| Specimen | Window origin | Numeric label | Selected cells | Browser inventory in attomoles | Sparse reference in attomoles |
|---|---|---:|---:|---:|---:|
| 836 | ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/window_browser_test.py`.*

These are independent numerical cases on different reconstructed grids. The inputs matched the recorded fingerprints over unauthenticated transport. No source volumes are included. Neither label equivalence nor physiological calibration is established. These two inventories cannot establish a developmental trend.

### Measuring artificial boundary sensitivity

In a fixed window choose Compare with up to eight extra cells on each side. The larger solve uses the surrounding source labels wherever available. Both simulations use the larger grid's step count and the same settings. This comparison requires zero exchange and zero reservoir volume so that adding cells does not change reservoir coupling. The view maps absolute final concentration changes on the original grid. The probe shows both values. Selected inventory always covers the same original cells. The interior excludes the four outermost layers at every artificial cut, retaining natural source edges. This is a diagnostic subset in index space, irrespective of physical spacing. Empty interiors report a null maximum.

Run window_browser_test.py as above. Each 16-cell-edge case was compared to a 32-cell-edge case at 1.5 seconds with the previous invented settings. All entries below are maximum absolute differences in micromoles per litre. The reference uses sparse matrix exponentiation of each discrete system. It shares the reconstruction and boundary assumptions.

| Source | Browser whole window | Browser interior | Reference whole window | Reference interior |
|---|---:|---:|---:|---:|
| Synthetic plane | 0.332078 | 0.000474 | 0.334175 | 0.000502 |
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Each interior contained ⟨n⟩ included cells. The browser checks independently indexed subarrays, peak source coordinates and original-region inventory. The synthetic test also covers a clamped corner, zero diffusivity and unavailable reservoir comparison. One expansion cannot establish convergence or a universal exclusion distance. Reassess after changing duration, spacing, tissue properties or source geometry.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Adaptive interior check

Capture a window, set exchange and reservoir volume to zero and choose Test successive expansions. The default tolerance of 0.001 micromoles per litre is a numerical example. For each expansion add eight more layers wherever the source permits. The original interior and its four-layer exclusion stay fixed. Compare the maximum absolute final concentration change to the preceding window. WITHIN_TOLERANCE requires two consecutive expansions to satisfy three checks each. The maximum absolute change from the previous window must meet tolerance on both time grids, and the maximum absolute difference between the two time grids on the expanded window must also meet tolerance. The map shows the original versus last fully paired window on the finer time grid, including the edges. Original inventory stays in the main trial. The windowComparison.adaptive.history entries give the inventories of the original selected cells under each larger solve, both spatial change metrics, the maximum time-step change and its zero-based source coordinates, source origins and dimensions. A zero temporal maximum has no peak location.

If two consecutive expansions agree spatially on both grids but temporal drift prevents acceptance, the solver can double the fine step count up to eight times. Each retry uses the previous fine fields as the new coarse fields and checks the same windows from the beginning. The two-window streak resets on every retry. The cumulative work limit spans all attempts. An unpaired solve cannot supply a map or acceptance evidence. The levels array records the attempted step counts, per-window evidence and cumulative cell steps. The top-level history and displayed map correspond to the last fully paired comparison, even when a later solve is unaffordable.

In adaptive_window_test.py the alternating line at 0.3 seconds reached the 0.00001 tolerance after eight retries. Against the matrix exponential for the final domain, maximum interior absolute error decreased from ⟨n⟩ at 128 steps to ⟨n⟩ at 32,768 steps, in micromoles per litre. The 0.0000001 tolerance stayed UNKNOWN. The two-expansion source-edge case uses a looser 0.0001 tolerance because the first spatial expansion alone exceeds 0.00001. The synthetic browser fixture at 0.0001 verifies a successful 64 to 128 step refinement on a source-edge window and a budget-limited UNKNOWN on the central window.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_window_test.py`.*

The paired-window-time-2 model uses a common coarse time grid based on the larger of the two diffusivities and repeats each solve with twice as many steps. For positive diffusion and duration the minimum is 32 two-stage Heun or 64 forward Euler steps before refinement. This permits 64 neighbour updates to reduce spurious agreement from a short propagation range. It does not certify time accuracy. Very small changes can round to zero. A heuristic screen rejects tolerances below three times machine epsilon times the fine step count. UNKNOWN can also arise from an empty interior, exhausted source, three expansions without agreement or computational limits of thirty million cell steps per solve and sixty million total. When available the last map is retained with that status.

| Source | First coarse interior change | Second | Third | Last edge in cells |
|---|---:|---:|---:|---:|
| Synthetic plane | 0.000502101 | 8.88 × 10⁻¹⁶ | stopped | 48 |
| 836 | ⟨n⟩ | ⟨n⟩ × ⟨n⟩⁻¹⁰ | rounded to zero | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ × ⟨n⟩⁻¹² | rounded to zero | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_window_test.py`.*

All changes are in micromoles per litre for the previous 1.5-second examples. With ⟨n⟩ and 64 steps the maximum time refinement changes at the final expansion were ⟨n⟩ for the plane, ⟨n⟩ for 836 and ⟨n⟩ for 9226. Each atlas case used ⟨n⟩ cell steps across both grids. The first fine spatial changes were ⟨n⟩ and ⟨n⟩ respectively. Both original atlas windows differ from the final expanded solve by more than the tolerance. The stopping criterion concerns successive expansions only. No inference about untested geometry, physiology or long-duration convergence follows.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_window_test.py`.*

Run python -B adaptive_window_test.py for a reflecting line at 30 seconds checked against an independent matrix exponential across all three expansions, including unresolved tolerance, missing interior and exhausted source tests. The same test checks temporal maxima and peak coordinates against independently constructed matrix powers. In an alternating-label line with forward Euler, both final spatial changes were zero, but the time-step change was ⟨n⟩ against a tolerance of 0.00001, yielding UNKNOWN before automatic refinement. This is a sensitivity screen, with no guaranteed numerical error bound. Run the window browser tests above to check the first adaptive change against the sparse reference and exercise the history export.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_window_test.py`.*

### Specimen-scale evidence and competing endpoint assumptions

In Anatomy Studio open Local reconstruction and load an authorized Amira label file. Under Optional spacing the two previously fingerprinted files expose a specimen panel. No assumption is selected on load. The controls replace all three spacing values together and restore the previous manual fields on request. The exported atlasScale object records bounds in file units, the endpoint candidates, published depth option, historical observations, the active choice and UNKNOWN physical calibration. The measurement field records HYPOTHETICAL_FILE_UNITS when a candidate is in use.

[Developmental Stages in Human Embryos, 1987, Appendix 1](https://embryology.med.unsw.edu.au/embryology/index.php?title=1987_Developmental_Stages_In_Human_Embryos_-_Appendix_1) lists human Carnegie specimen sizes and transverse section thicknesses. The stage assignments here follow the [⟨n⟩ reconstruction catalogue](http://3datlas.3dembryo.nl/). The paired label files had identical bounding boxes between Amira and Tagged Image File Format versions for each specimen. The latter files lacked resolution tags in the inspected first pages. Neither cross-format agreement nor the unauthenticated downloads establish physical units. No specimen images or volumes are bundled.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/window_browser_test.py`.*

| Specimen | Recorded size in millimetres | Section thickness in micrometres | File spans in array order | Candidate centre intervals in micrometres |
|---|---:|---:|---|---|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ × ⟨n⟩ × ⟨n⟩ | ⟨n⟩ × ⟨n⟩ × ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ × ⟨n⟩ × ⟨n⟩ | ⟨n⟩ × ⟨n⟩ × ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/window_browser_test.py`.*

Both hypotheses assume one micrometre per file unit. Divide each span by the sample count minus one for sample-centre endpoints, or by the sample count for outer faces. Centre-based voxel volume is ⟨n⟩ percent higher for 836 and ⟨n⟩ percent higher for 9226. This comparison isolates only the endpoint choice. Recorded size is not a specific grid axis. Depth interval divided by section thickness is about ⟨n⟩ and ⟨n⟩ respectively. Do not infer an acquisition stride from these ratios. Establish units, selection of sections, digitization scale, tissue shrinkage and later resampling independently before biological interpretation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/window_browser_test.py`.*

Run python -B window_browser_test.py with either authorized Amira input as above. It checks selected volume, initial inventory using the candidate spacing, exported provenance, all three choices and restoration of manual spacing. The synthetic case checks that an unrelated stack has no scale panel. Subsequent adaptive tests use the restored invented spacing. Human tissue properties and physiological validity remain UNKNOWN.

### Published reconstruction depth and the export discrepancy

The [University of Amsterdam thesis record](https://dare.uva.nl/id/cfb70f9b-ebc4-4dda-b1cf-421e78cbd612) links to de Bakker's [chapter 2.2, supplementary Table S1, printed page 82](https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=41). The [methods on printed page 61](https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=20) describe systematic sampling for some embryos and a photograph-based depth estimate intended to account for shrinkage differences. The method does not specify a transformation from these calculated spacings to the bounding boxes in the tested label exports. No additional shrinkage correction is applied.

The Table S1 values for specimens 836 and 9226 (captured sections, section thickness, calculated depth interval) and the file-centre hypothesis and voxel volume change derived from them are not reproduced here: they are derived from the de Bakker atlas or its thesis supplement, whose licence for such values is not cleared. Build them on your own computer with `python -B build_local_data.py` (docs/obtaining_data.md); the values are then in `data/derived/table_s1.js`, and the label stack page shows the comparison for a loaded file.

Test published depth with estimated plane retains both lateral centre-based estimates and substitutes the table depth. The volume percentage is calculated relative to the centre-based hypothesis for fixed label counts. Equal section counts do not prove one-to-one registration. The ratio of calculated depth to physical section thickness does not establish an exact sampling stride. Physical unit, export mapping and overall calibration remain UNKNOWN. In the synthetic transport windows above, selected inventory changed from ⟨n⟩ to ⟨n⟩ attomoles for 836 and from ⟨n⟩ to ⟨n⟩ for 9226. Those changes include altered physical cell volume and transport geometry. They cannot establish biological oxygen demand.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B build_local_data.py`, `python -B tests/atlas_scale_reference_test.py`.*

Run python -B atlas_scale_reference_test.py --fetch or supply the downloaded chapter path instead of --fetch. The test checks the Secure Hash Algorithm 256-bit digest, the two rotated table rows and the recorded values in label_stack.js. The browser checks the numerical effect on selected volume and initial oxygen inventory, with provenance exported in atlasScale.publication. The chapter and source volumes are not included.

### Conditional organ volume cross-check

The [University of Amsterdam thesis record](https://dare.uva.nl/id/cfb70f9b-ebc4-4dda-b1cf-421e78cbd612) links [chapter 2.2 supplementary data](https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip). Supplementary Excel 1, Absolute volumes, rows ⟨n⟩ and ⟨n⟩ give observations for human specimens 836 and 9226. The chapter identifies these measurements as inputs to Figure 4. Interpreting the sheet as cubic micrometres is an assumption. For context, converting the specimen 9226 total that way yields ⟨n⟩ cubic millimetres, consistent with the rounded ⟨n⟩ in [the chapter](https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=8).
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`.*

Use Show unique palette matches in Anatomy Studio with a recognized Amira label file. Open the optional spacing section. ⟨n⟩ paired candidates were chosen by name correspondence and availability in both uniquely matched palettes. Oesophagus and stomach workbook values include the lumen. The neural tube value excludes it. Segmentation boundaries and name equivalence remain unresolved. This purposive sample cannot support a population accuracy estimate.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`.*

For each label the viewer divides the workbook value by occupied cell count and by the hypothetical centre-based depth, then takes the square root. This gives a conditional square pixel width in micrometres. The signed percentage is 100 times the ratio of calculated label volume to workbook value minus ⟨n⟩. This comparison neither selects nor modifies any spacing. A volume constrains only a product of dimensions. Agreement from the same atlas cannot independently validate any individual axis.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`.*

| Specimen | Stomach implied width in micrometres | Centre volume within 0.001 percent | Largest absolute centre discrepancy |
|---|---:|---:|---|
| 836 | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | Mesonephros candidate ⟨n⟩ percent |
| 9226 | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | Myocardium candidate +⟨n⟩ percent |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`.*

The discrepancy threshold summarizes numerical closeness only. Check label scope, alternate representations and acquisition provenance before inferring a scale correction. The exported volumeAudit includes workbook coordinates, raw counts, assumed units and all three differences only while the palette hypothesis is enabled.

Run python -B atlas_volume_reference_test.py --fetch with xlrd 2.0.2 and requests, or pass the local supplementary archive path. The test pins both archive and workbook, checks the two specimen rows and all ⟨n⟩ values, and exercises missing and ambiguous candidates. Run window_browser_test.py as above for live volume calculations and opt-in export behavior. No supplementary workbook or atlas geometry is bundled.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`.*

### Testing label scope without choosing a physical scale

Enable unique palette matches and open Organ volume cross-check under Optional spacing. Inspect a candidate to calculate its face-connected regions. Locate moves the crosshairs to a member of one of the three largest regions and selects its label. The cursor movement does not recapture an existing transport window. Turning off palette matches suppresses the volume audit in the export.

The stomach is a common reference candidate in both specimens. For each other candidate multiply its workbook volume divided by the stomach workbook volume by the stomach grid count. This target count cancels any common voxel volume, including anisotropic spacing uniform across labels. The test assumes comparable label definitions including the stomach lumen. It cannot identify which candidate causes a discrepancy. Erosion removes cells with any nonmatching face neighbour. Dilation adds all distinct in-grid face neighbours, ignoring competing labels. The latter is intentionally permissive. A bracketed count does not demonstrate an anatomically plausible correction. Volume data stay unchanged.

The table of regions, cell counts, one-layer changes and ratio differences for the 836 and 9226 mesonephros and myocardium candidates is not reproduced here: they are derived from the de Bakker atlas or its thesis supplement, whose licence for such values is not cleared. Build them on your own computer with `python -B build_local_data.py` (docs/obtaining_data.md), then run `python -B label_shape_test.py --atlas`.

The 836 mesonephros target exceeds even the one-layer expansion. The 9226 myocardium discrepancy persists when only the largest region is retained. Neither finding establishes missing tissue. Small components may represent real structures or sampling effects.

Run python -B label_shape_test.py for synthetic comparisons to SciPy connected components and mathematical morphology. Add --atlas to reproduce these four reference counts using the pinned downloads and the shared Amira decoder. The window browser tests check the JavaScript results against those counts, navigate to the largest regions and verify exported cursor labels and positions.

### Adjacent compartments and workbook scope

The [de Bakker supplementary archive](https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip) lists the mesonephros and the mesonephric duct including its lumen separately in columns AA and AC of Absolute volumes. The combined renal test is exploratory. The reported heart total in AV equals the myocardium in AW plus the lumen in AZ and either cardiac jelly in AX for 836 or cushion tissue in AY for 9226. The other cell is blank in each row. No unreported measurement is inferred.

Show unique palette matches to inspect these sums. Each component difference compares its occupied grid count with the workbook ratio to stomach multiplied by the stomach count. Only unique occupied palette candidates are eligible. Inspect regions to see face neighbours. Selecting a neighbour sets the context label and moves the crosshairs to a candidate cell sharing a face with that neighbour. The saved record includes an example cell on each side and counts by array axis. A contact is a discrete grid observation. It establishes neither tissue identity nor interaction.

| Specimen | Comparison | Difference against stomach ratio | Shared grid faces |
|---|---|---:|---:|
| 836 | Mesonephros plus duct | ⟨n⟩ | ⟨n⟩ between labels ⟨n⟩ and ⟨n⟩ |
| 9226 | Mesonephros plus duct | UNKNOWN | ⟨n⟩ between labels ⟨n⟩ and ⟨n⟩, with no unique palette assignment for ⟨n⟩ |
| 836 | Heart including lumen | within 0.001% | ⟨n⟩ between myocardium and cardiac jelly candidates |
| 9226 | Heart including lumen | +⟨n⟩ | ⟨n⟩ between myocardium and cushion candidates |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

For 9226 the myocardial excess of about ⟨n⟩ cells is partly offset by the cushion deficit of about ⟨n⟩ cells. The aggregate still differs. For 836 cardiac component differences almost cancel. Neither result identifies a misplaced boundary. The 836 renal difference persists when the duct is included on both sides. The [renal reconstruction study](https://pmc.ncbi.nlm.nih.gov/articles/PMC11616628/) provides a separate anatomical review lead for specimen 836.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The workbook test checks ⟨n⟩ numeric entries and two blanks. The label shape test with --atlas checks the four contact totals independently by adjacent array slices. The browser test compares navigated faces against surface measurements and verifies crosshair coordinates.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Grayscale renal boundary inspection for specimen 836

[The Pronephros, a Fresh Perspective](https://pmc.ncbi.nlm.nih.gov/articles/PMC11616628/) describes specimen 836 in Figure 5 panels E and H. The authors describe developing glomerular and capsular structures and lumen formation in the duct. The figure does not supply an established mapping to an array slice in this viewer. The palette candidates do not separately identify those microscopic structures. This comparison cannot decide the cause of the renal volume discrepancy.

After opening the authorized 836 Amira labels in Anatomy Studio, use the local grayscale companion picker for 3DAtlas_CS13-836-grey-v2016-01.am from the [atlas catalogue](http://3datlas.3dembryo.nl/). The browser checks the exact ⟨n⟩-byte file fingerprint, dimensions and bounds before decoding the compressed image. Both inputs share a ⟨n⟩ × ⟨n⟩ × ⟨n⟩ grid. Source transport was unauthenticated. Registration remains UNKNOWN. Specimen 9226 is excluded because its grayscale header contains slice alignment transforms whose application is unresolved. No grayscale images are bundled.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Select label ⟨n⟩ with context 3 or use the palette candidate's neighbour button. Switch between label display, raw intensities and grayscale with contours. Teal and amber indicate in-plane boundary pixels of the selection and context. The raw mode leaves pixel intensities unmarked. Export records only the companion fingerprint, mode, cursor position, uncalibrated byte value and unknown registration and study mapping. Unloading or replacing the file clears this evidence.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Run python -B grey_browser_test.py --atlas or supply local label and grayscale paths. This compares rendered raw samples to a separate decompressor on all three planes at two positions, checks the two outlines against array differences and rejects a one-byte alteration. The contact diagnostic compares absolute intensity differences across each 3-to-4 face with the same pair shifted by one cell either way along its normal. Each mean uses uncalibrated levels on a ⟨n⟩ to ⟨n⟩ scale.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

| Array axis | Faces | Shift −1 | At face | Shift +1 |
|---|---:|---:|---:|---:|
| First | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Second | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Depth | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Only the first axis had higher average contrast than both shifts. Depth accounted for ⟨n⟩ of ⟨n⟩ faces. Inter-section intensity variation, anisotropic sampling and tissue appearance can all affect the statistic. It is neither a registration test nor a justification for changing the labels.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Contact navigation in specimen 836

With the matched grayscale companion loaded, choose two distinct nonzero labels. Previous and next visit only depth slices with side-sharing samples within the plane, skipping gaps. The cursor lands on the first qualifying selected sample in row order. A corner touch or a contact across depth does not qualify. The image review export records the ordered pair, zero-based depth, in-plane face count and matching slice count. These are label-grid counts with no physical area calibration.

For labels ⟨n⟩ and ⟨n⟩ the independent array comparison found ⟨n⟩ in-plane faces in ⟨n⟩ of ⟨n⟩ slices, from index ⟨n⟩ through ⟨n⟩ with gaps. The other ⟨n⟩ contacts cross depth planes. Running python -B grey_browser_test.py --atlas traversed all ⟨n⟩ in both directions in Edge, checked every landing point and exported count, and checked both stopping boundaries. This narrows manual review of in-plane contacts only. Published section identity, tissue identity and alignment remain UNKNOWN.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Inspecting contacts across depth

With specimen 836 and its grayscale companion loaded, select two distinct nonzero labels. Enter a face number starting at 1, choose Inspect face, then Show opposite side. Faces are ordered by increasing lower-slice flat index (column fastest, then row, then depth). The depthReview export records both label values and uncalibrated intensities for a selected face at the cursor. Side 0 is lower depth and side 1 higher. Moving away clears the selected face evidence.

For labels ⟨n⟩ and ⟨n⟩ the ⟨n⟩ adjacent-depth matches became ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ when independently sampling the higher slice one column left, one column right, one row up and one row down respectively. Out-of-bounds pairs are excluded without wrapping. These are hypothetical pairwise perturbations, with no physical distance calibration or probability model. Counts alone cannot identify the correct registration or quantify physiological effects.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

The browser test (python -B grey_browser_test.py --atlas) compared counts with independent array slices and checked both sides and return navigation at face numbers ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩, including exported coordinates and intensities. Individual navigation was sampled. No labels were modified.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Fixed-volume oxygen sensitivity to depth contacts

In the specimen 836 grayscale review choose label ⟨n⟩ with context ⟨n⟩, enable the centre spacing assumption and open Experimental oxygen balance. This assumes one file unit equals one micrometre. Each measured label becomes one well-mixed compartment including all disconnected parts. Only contact area changes. For column, row and depth spacings x, y, z in micrometres, area in square micrometres is 119 yz + 82 xz + N xy where N is the depth match count. This isolates exchange sensitivity without transforming the volume or establishing physical alignment.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

With default synthetic parameters and five seconds elapsed, changes in net oxygen entering label ⟨n⟩ relative to ⟨n⟩ matches were +⟨n⟩ left, +⟨n⟩ right, +⟨n⟩ up and ⟨n⟩ down in attomoles (one attomole equals ten to the negative eighteenth power moles). These are simulated amounts, with human requirements UNKNOWN. The depthSensitivity export includes direction, count, area, inventory and change from 64 to 128 steps. The numerical screen requires both inventory refinements within tolerance and an absolute signal above ten times the change under refinement and above one ten-billionth of initial inventory. This heuristic provides no rigorous error bound.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Reproduction with python -B grey_browser_test.py --atlas compared the four changes to a matrix exponential integrating both inventories and cumulative transfer independently. Maximum absolute discrepancy was below ⟨n⟩ attomoles. Each inventory residual was within one ten-billionth of initial inventory. Disabling exchange produced zero changes. Invalidating the grayscale file removed the sensitivity report. This does not test biological coefficients, spatial gradients, clinical utility or true registration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Local diffusion around a depth face

With specimen 836 labels ⟨n⟩ and ⟨n⟩, the grayscale companion, centre spacing assumption and Experimental oxygen balance open, inspect face ⟨n⟩. The spatialPatch export uses the lower cell as a fixed probe even when viewing the higher side. An 11 by 11 by 10 cell window spans five slices on each side. A one-cell sampling offset applies to all five upper slices together. Each scenario initializes selected and context cells to ⟨n⟩ and ⟨n⟩ micromoles per litre respectively. All other cells and cut boundaries reflect. Diffusivity is 10 square micrometres per second over one second without consumption. These invented parameters are independent of the two-compartment controls. Inventory and connectivity can both vary. The five scenarios cannot isolate either effect.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

For base, left, right, up and down the window had ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ cross-label contacts at the seam. Changes from baseline at the probe were approximately ⟨n⟩, +⟨n⟩, ⟨n⟩, +⟨n⟩ and ⟨n⟩ micromoles per litre. The display flags changes at most ten times their time-step refinement difference. This heuristic does not bound spatial error.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Running python -B grey_browser_test.py --atlas compared the browser probe against an independently assembled sparse diffusion matrix exponential. Maximum absolute discrepancy was below ⟨n⟩ micromoles per litre in this case. Inventory residuals were within one billionth of initial inventory. Side switching preserved the report and leaving the face removed it. Physical spacing, anatomical registration, truncation error from reflecting cuts and human physiology remain UNKNOWN.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Nested windows and common starting field (depth-patch-2)

Use the same face ⟨n⟩ setup above. Compare ⟨n⟩ by ⟨n⟩ by ⟨n⟩, 11 by 11 by 10 and 15 by 15 by 14 cells. The largest result is absent near an array edge. Each control starts with unshifted concentrations on the intersection of the five active domains and zero elsewhere, including initially empty conducting cells. This holds inventory and its spatial distribution fixed within each window. It changes the reference state. The exported startingFieldContrast subtracts the controlled response from the label-initialized response and includes interactions between geometry and initial conditions.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

At the middle size, changes for left, right, up and down in the control were ⟨n⟩, +⟨n⟩, ⟨n⟩ and +⟨n⟩ micromoles per litre. All four signs reversed relative to label initialization at both larger sizes. Maximum absolute probe differences across the five configurations fell from ⟨n⟩ to ⟨n⟩ for label initialization and from ⟨n⟩ to ⟨n⟩ for the control across successive enlargements. These comparisons are conditional on the same time discretization. They do not bound error against an infinite domain.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Running python -B grey_browser_test.py --atlas checked ⟨n⟩ concentrations against independent sparse matrix exponentials within 0.000001 micromoles per litre and verified inventory balance. For both larger sizes each of ⟨n⟩ nonbaseline responses matched the independent sign and differed by less than ⟨n⟩ micromoles per litre. One probe, one duration and one assumed scale cannot establish a general window size or a physiological effect.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Duration and location screen (depth-patch-3)

The local diffusion duration selector controls only the face experiment. The default remains one second. At ⟨n⟩ and 1 second the minimum step counts are ⟨n⟩ and ⟨n⟩ for coarse and fine integration. At 4 seconds they are 128 and 256. For each starting field, the effect must agree in sign between widths 11 and 15. The smaller absolute effect must exceed all of the following in micromoles per litre: 0.0000000001, ten times each time refinement difference and twice the absolute effect difference across widths. Otherwise directionScreen returns UNKNOWN, including when the larger window is unavailable. This is a numerical heuristic, without a clinical threshold or rigorous error bound.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

Running python -B grey_browser_test.py --atlas in Edge used specimen 836, labels ⟨n⟩ and ⟨n⟩, centre spacing assumption and face numbers ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ in array order. ⟨n⟩ directions per location gave ⟨n⟩ comparisons per duration. At both 0.25 and 1 second, ⟨n⟩ reversed sign between starting fields and ⟨n⟩ retained sign. At 4 seconds, ⟨n⟩ reversed, ⟨n⟩ retained sign and ⟨n⟩ was unresolved (face ⟨n⟩, left). Face ⟨n⟩ upward switched from reversed to same sign. Face ⟨n⟩ retained all four signs throughout. The test compared 240 nonbaseline effects across both larger widths and both initializations against independent sparse matrix exponentials. For all ⟨n⟩ resolved comparisons both widths agreed with reference signs. The repeated samples share a single specimen. They cannot estimate biological prevalence or establish oxygen requirements.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Sampled sensitivity map

For specimen 836 load the matching grayscale companion, select two interior labels with depth contacts and set spacing in the surface panel. Choose the local duration in Experimental oxygen balance with a face selected, then use Map five contact samples. The orthographic view is centred on the sample bounds and can crop peripheral tissue. Numbered markers project lower-cell centres through occluding tissue. They can overlap. Rotate in 30-degree increments or use the numbered text controls to inspect individual locations. The sampleMap export in imageReview.depthReview records spacing, duration, ordered labels, face numbers, probe coordinates and per-direction screens.

The first and last contacts plus rounded quarters of the array-ordered count are sampled, with duplicate indices removed. Gold takes priority for unavailable or unresolved directions. Otherwise pink indicates at least one reversal and blue indicates all matching signs. No interpolation, inferred significance or disease classification applies. Duration, label pair, spacing or grayscale changes invalidate the map.

Running python -B grey_browser_test.py --atlas in Edge compared five mapped sites with individual experiments at four seconds for labels ⟨n⟩ and ⟨n⟩ under centre spacing. All five coordinates matched the decoded array. Marker colours matched independently projected pixel positions before and after a 30-degree rotation. Selecting site ⟨n⟩ returned to the face ⟨n⟩ probe. Changing duration hid and removed the old map from export. Other pairs and stages remain unverified.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/grey_browser_test.py`.*

### Label-only sensitivity maps across two specimens

Stage 23 specimen 9226 now opens contact review using reconstructed labels alone. Its grayscale alignment remains unresolved. Stage 13 specimen 836 offers Use labels without grayscale or the existing paired file workflow. In label-only mode the export includes labelReview, imageEvidence NONE, registration UNKNOWN and null face intensities. No imageReview is issued.

Run python -B contact_stage_test.py --atlas to replay both specimens in one Edge tab. For the nominated selection the test picks the most frequent different depth neighbour excluding numeric labels ⟨n⟩ and ⟨n⟩. It independently indexes the decoded arrays to check depth contact totals and all five map coordinates per pair, exercises both face sides and invalidates the map on a spacing change. Under the hypothetical centre spacing at one simulated second the observed screens were:
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

| Carnegie stage | Specimen | Ordered labels | Depth contacts | Reversed | Same sign | Unknown |
|---|---|---|---:|---:|---:|---:|
| 23 | 9226 | ⟨n⟩ and ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | 9226 | ⟨n⟩ and ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 | 836 | ⟨n⟩ and ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

Each row covers four offsets at five sampled faces. These counts describe software output for distinct label pairs. They do not establish comparable tissues, a developmental trend, or independently verified stage 23 diffusion estimates. The separate grey_browser_test.py replay checks stage 13 against numerical reference solutions.

### Stage 23 numerical reference and abstention reasons (depth-patch-4)

The direction screen now records separate original and fixed reason lists. Signal floor means at least one of the two larger windows had absolute response at or below ⟨n⟩ micromoles per litre. The remaining checks cover missing windows, sign disagreement, time refinement and window sensitivity. Each scenario records changedCells, the count of grid cells whose conducting status differs from the unshifted window. If both larger windows have ⟨n⟩ changed cells, the fixed experiment has identical starting values, diffusion coefficients and conducting cells. Its response is structurally zero in this model. The direction remains UNKNOWN. An unchanged mask does not imply identical tissue labels.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

For the one-second replay above, all ⟨n⟩ unresolved comparisons for labels ⟨n⟩ and ⟨n⟩ reached the fixed-field signal floor. ⟨n⟩ had identical conducting masks in both windows. ⟨n⟩ had changes in at least one mask but insufficient response at the probe. One of the 14 also hit the original-field floor. For labels ⟨n⟩ and ⟨n⟩ all three unresolved cases hit the original-field floor, two also the fixed-field floor. These are numerical decision reasons. A subthreshold response cannot by itself distinguish weak coupling, spatial separation or a zero effect.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

Run python -B contact_stage_test.py --atlas. For specimen 9226 the test independently reconstructs both conducting masks and starting fields from decoded arrays, assembles sparse diffusion operators and evaluates their matrix exponentials. It checks 200 probe concentrations across ten samples, two window sizes, five geometries and two initializations. Maximum absolute differences were ⟨n⟩ micromoles per litre or less for labels ⟨n⟩ and ⟨n⟩ and ⟨n⟩ or less for labels ⟨n⟩ and ⟨n⟩. All resolved response signs matched the reference. The concentration error bound used in the test is larger than the signal floor. Passing it cannot validate subthreshold signs. The array decoder, assumed spacing and physical model are shared dependencies. Stage 23 biological calibration and image registration remain UNKNOWN.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

### Probe connectivity and duration (depth-patch-5)

For each window the export reports reachableChanges and nearestSteps. Each changed cell is tested in the conducting grid where it exists, using only shared faces. Distances count face crossings, not micrometres or simulated time. A null distance means no reachable changed cell. Compare changedCells to distinguish no changes from changes confined to other components. The two grids are never joined to create a path. A connected path alone cannot establish a measurable effect.

For stage 23 specimen 9226, labels ⟨n⟩ and ⟨n⟩, centre spacing assumption, replaying the six weak fixed-field comparisons at ⟨n⟩, ⟨n⟩ and 4 seconds found the following.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/probe_paths_test.js`, `python -B tests/contact_stage_test.py`.*

* Face ⟨n⟩ had no mask changes in the 11-cell-wide window. At width ⟨n⟩ the nearest changes were ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ face crossings away for left, right, up and down. Both widths returned zero computed fixed-field differences at these durations. Finite precision can hide small responses. The smaller window alone prevents a resolved direction.
* Face ⟨n⟩ had changes five crossings away in both windows for right and down. At four seconds the central fixed-field changes were approximately ⟨n⟩ and ⟨n⟩ micromoles per litre respectively. Right cleared the existing floor with matching signs. Down remained UNKNOWN. At the two shorter durations both were UNKNOWN. These are threshold-sensitive numerical classifications.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/probe_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Run node probe_paths_test.js for synthetic disconnected and reconnected regions, missing probes and row boundaries. Run python -B contact_stage_test.py --atlas for independent unweighted graph distances on positive off-diagonal diffusion links and sparse matrix exponential comparisons. The numerical tolerance is too loose to certify the precise threshold crossing. No biological interpretation or calibration is established.

### Rational reference for weak fixed-field responses (depth-patch-6)

The browser displays a signed margin in micromoles per litre. It subtracts the signal floor from the smaller absolute response across the two larger windows. A positive margin clears only the floor test. The exported floorMargin includes both initializations. These are browser estimates. The following offline reference separately checks the floor decision.

Run python -B diffusion_enclosure_test.py for analytic two-cell comparisons, then python -B contact_stage_test.py --atlas for the six weak offsets above at three durations and two widths. In diffusion_enclosure.py the reference treats the received binary spacing values as exact rational numbers. For each axis the scaled rate is ten times seconds divided by squared spacing in micrometres, using synthetic diffusivity of ten square micrometres per second. The maximum absolute row sum of the scaled diffusion matrix is bounded by four times the sum of those rates, since each axis has at most two neighbours and the diagonal balances outgoing flux. Call this dimensionless bound B. For integer initial concentrations of maximum M the tail after degree n-1 is bounded by M times B to power n divided by n factorial and by (⟨n⟩ minus B divided by n+1), when B is smaller than n+1. This follows by bounding successive terms by a geometric series. Integer matrix products and rational sums avoid subtracting rounded probe concentrations. Subtracting interval endpoints bounds each response to a width of at most four times ten to the negative twenty-second micromoles per litre. The reference rejects B above two.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/diffusion_enclosure_test.py`, `python -B tests/contact_stage_test.py`.*

All ⟨n⟩ fixed-field comparisons agreed with the browser on which side of the floor they fell. Face ⟨n⟩ at four seconds gave rightward changes near ⟨n⟩ and ⟨n⟩ micromoles per litre for widths ⟨n⟩ and ⟨n⟩ respectively. Downward changes were near ⟨n⟩ and ⟨n⟩ in the same scale. Only the two rightward cases exceeded the absolute floor. The downward direction stays UNKNOWN. These bounds cover time integration for the specified discrete equations only. They exclude differences in the decoded source, assumed spacing, model form, window truncation, tissue identity and biological calibration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/diffusion_enclosure_test.py`, `python -B tests/contact_stage_test.py`.*

### Unshifted spatial diffusion with local consumption

The spatialPatch reaction field adds a separate simulation on each unshifted window. It uses the selection and context consumption coefficients (inverse seconds) from Experimental oxygen balance, with defaults 0.2 and 0.05. All other inputs follow the existing local diffusion experiment, including the local duration selector, sealed edges, uniform diffusivity and fixed initial concentrations. The map and displacement comparison remain diffusion-only. The browser reports concentration in micromoles per litre and consumed, remaining and initial inventories in attomoles. No oxygen supply is modeled in this experiment.

The rational reference adds the negative local coefficient times duration to each active diagonal. The norm bound increases by the largest scaled loss. Summing the series across active cells and multiplying by cell volume divided by 1000 gives remaining attomoles. The inventory interval radius is the concentration tail bound times active count times that conversion. The browser is approximate. The test accepts discrepancies up to the observed coarse-to-fine change plus one ten-billionth of the larger of one and the absolute browser result in the reported units.

Run python -B diffusion_enclosure_test.py for analytic uniform loss and invalid inputs. Run python -B contact_stage_test.py --atlas for stages 23 and 13. The stage 23 reaction comparison covers ten sites at one second plus two sites at ⟨n⟩ and 4 seconds, each at widths ⟨n⟩ and ⟨n⟩, with the centre spacing assumption. At specimen 9226, labels ⟨n⟩ and ⟨n⟩, face ⟨n⟩, width ⟨n⟩ and four seconds, the browser returned ⟨n⟩ micromoles per litre and ⟨n⟩ attomoles remaining. The rational reference gave approximately ⟨n⟩ and ⟨n⟩ respectively. Numerical agreement does not establish the assumed coefficients, tissue identity, physical scale or human oxygen demand.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/diffusion_enclosure_test.py`, `python -B tests/contact_stage_test.py`.*

### Fixed reservoir in the local consumption experiment

The unshifted reaction.exchange record (fixed-context-reservoir-1) compares the closed simulation to one where all context cells exchange with an unlimited reservoir. The chosen fixed concentrations are 0, 1 or 3 micromoles per litre. Disconnected removes this comparison. Exchange adds 0.05 per second times the difference between reservoir and local concentration. This is an invented distributed source with no inferred vessels. Gross supplied and returned terms are separately integrated. Initial plus supplied minus returned equals remaining plus consumed up to the reported balance residual, all in attomoles. The displacement map remains diffusion-only.

The independent reference augments the linear system with one constant reservoir coordinate. Only the first matrix product receives a contribution from this coordinate. The maximum row sum bound for the scaled matrix uses the previous diffusion bound plus elapsed time times the largest local sum of loss and twice exchange. The initial norm includes the reservoir. Remaining tissue inventory excludes this extra coordinate.

Run python -B diffusion_enclosure_test.py for analytic one-cell exchange and invalid grids, python -B contact_stage_test.py --atlas for stage 23 probe and inventory comparisons to rational intervals, and python -B grey_browser_test.py --atlas for stage 13 switching. With centre spacing, stage 23 specimen 9226, labels ⟨n⟩ and ⟨n⟩, face ⟨n⟩, four seconds and default coefficients, the central probe was approximately ⟨n⟩ micromoles per litre closed and ⟨n⟩ with reservoir concentration ⟨n⟩. Net supply was approximately ⟨n⟩ attomoles, compared with ⟨n⟩ consumed. These numbers test synthetic bookkeeping only. They cannot establish biological sufficiency or a patient requirement.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/diffusion_enclosure_test.py`, `python -B tests/contact_stage_test.py`, `python -B tests/grey_browser_test.py`.*

### Finite supply and turnover in local windows

The reaction.finitePools comparison uses two separate well-mixed pools. Each volume equals one quarter of the context cell volume summed within that window, so absolute capacity changes across window sizes. The reservoir selector supplies the initial and inlet concentration. Context exchange remains 0.05 per second. One pool has no external flow. The other receives 0.25 pool volumes per second with equal outflow at the changing pool concentration. These are hypothetical controls. No vessels or patient requirements are inferred. Disconnection removes both comparisons. Amounts are attomoles, concentrations micromoles per litre and flow cubic micrometres per second.

For stage 23 specimen 9226, labels ⟨n⟩ and ⟨n⟩, centre assumption, face ⟨n⟩ and four seconds at initial concentration ⟨n⟩, the 11-cell-wide window gave final pool concentrations of ⟨n⟩ without turnover and ⟨n⟩ with turnover. Net transfers to tissue were approximately ⟨n⟩ and ⟨n⟩ attomoles. With turnover the net external input was about ⟨n⟩ attomoles. The balance includes the change of the pool inventory.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`, `python -B tests/grey_browser_test.py`.*

Run python -B contact_stage_test.py --atlas for stage 23 comparisons with a sparse matrix exponential including coupled tissue, pool and constant inlet coordinates. Both turnover settings at widths ⟨n⟩ and ⟨n⟩ were checked at ten sites at one second and two sites at ⟨n⟩ and four seconds. The test compares lower-cell concentration, pool concentration and remaining tissue amount to within the observed step refinement change plus a relative allowance of one billionth with unit minimum scale. Tissue and pool inventory residuals are checked separately. This is floating-point numerical evidence. The rational fixed-reservoir reference does not bound these finite pools. Run python -B grey_browser_test.py --atlas for the stage 13 zero-inlet, replenishment and disconnection checks.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`, `python -B tests/grey_browser_test.py`.*

### Geometry of a sealed contact pool

In Experimental oxygen balance, reaction.contactPool uses the context component reachable from the inspected face by shared cell faces within the window. Its volume is the component cell count times the assumed cell volume. The selection alone diffuses and consumes oxygen. Each selection cell sharing at least one face with the pool exchanges once at 0.05 per second, independent of face area or multiplicity. The probe is on the selection side. The reservoir selector supplies the initial pool concentration. Disconnection removes this experiment. No external flow, maternal circulation, vessel continuity beyond the crop or tissue identity is inferred.

Local inspection of the two pinned material orders and palette evidence identified candidate myocardial tissue and heart lumen pairs ⟨n⟩ and ⟨n⟩ for specimen 836 and ⟨n⟩ and ⟨n⟩ for specimen 9226. These are tentative assignments. The depth contact counts were ⟨n⟩ and ⟨n⟩ respectively. This is not a cross-stage registration. Window truncation may split a real connected region and changes pool capacity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`, `node tests/probe_paths_test.js`.*

Run python -B contact_stage_test.py --atlas for five sites each on those two pairs and stage 23 labels ⟨n⟩ and ⟨n⟩, at widths 11 and 15. Independent connected component labeling and face counts matched. Probe and pool concentrations matched a separately assembled sparse matrix exponential within the measured refinement change plus ⟨n⟩ micromoles per litre. Combined balance checks passed. Run node probe_paths_test.js for disconnected fragments, bridge insertion and multiple shared faces. The numerical reference checks the synthetic equations only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`, `node tests/probe_paths_test.js`.*

### Candidate vascular contacts across whole reconstructions

Use Candidate vascular contacts in contact review. The restricted-grid-paths-1 search starts at every cell of one source label. It visits face neighbours within a specified set, counting one step per face regardless of spacing. The first reached cell of each target gives one shortest path. Paths are stored under vascularReview as zero-based flat indices with column varying fastest. Each transition button moves to the receiving cell and selects the preceding label as context. Missing endpoint labels give UNKNOWN. A failed search with present endpoints gives NO_PATH only within that label set. The search rejects more than eight million eligible cells.

The human reconstruction study [The fate of the vitelline and umbilical veins during the development of the human liver](https://onlinelibrary.wiley.com/doi/full/10.1111/joa.12671) motivates checking stage-specific venous topology. Its human observations are contextual evidence. No paper images, animal data or physiological rates were imported. It does not validate these material assignments. Candidate names come from the locally opened file. Palette matches are partial and do not prove identity.

For stage 13 specimen 836 the candidate source ⟨n⟩ reached ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ in ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ crossings respectively using just those five labels. For stage 23 specimen 9226 source ⟨n⟩ reached ⟨n⟩, ⟨n⟩ and ⟨n⟩ directly. Target ⟨n⟩ had no path through that five-label set. Source ⟨n⟩ lacks a unique palette match. The two sets differ. No paired developmental trajectory, vessel patency, flow, maternal connection or obstruction follows. No result changes the reservoir model.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Run node contact_paths_test.js for missing labels, excluded intermediates, disconnected fragments and row boundaries. Run python -B contact_stage_test.py --atlas to compare all eight distances with independent sparse graph searches and check the viewer transitions on the pinned grids.

### Stage 23 candidate intermediary sensitivity

The original five-label search remains available. In specimen 9226, adding numeric label ⟨n⟩ to that set changes the result from NO_PATH to an ⟨n⟩-face path with label runs ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩. The local material order suggests inferior vena cava for ⟨n⟩, but ⟨n⟩, ⟨n⟩ and ⟨n⟩ lack unique palette matches. The [review of hepatic vascular shunts](https://pmc.ncbi.nlm.nih.gov/articles/PMC3473823/) gives anatomical context for the ductus venosus hypothesis. Its antenatal schematic cannot validate these assignments or the stage 23 reconstruction.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

The ordered test permits movement within a label or into the immediately following label. A missing required label yields UNKNOWN. With order ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ the shortest route crossed ⟨n⟩ faces. With order ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ it crossed ⟨n⟩. These are minimum grid counts from any source cell to any target cell. Endpoints can differ. No weighting by physical spacing, vessel calibre, pressure or flow is applied. A contact could arise from segmentation or apposition. Neither route supplies physiological parameters. The vascularReview alternatives export records the allowed labels, order constraint and flat cell indices.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Run node contact_paths_test.js for regressions against label skips, backwards transitions and missing intermediates. Run python -B contact_stage_test.py --atlas to compare distances against independent directed sparse graphs, verify every returned path step and exercise transition buttons in the browser.

### Fixed path geometry and section sensitivity

Trace candidate contacts to see fixed-grid-route-1 results. Each route remains the original shortest path in face crossings. The three length estimates sum column, row and depth steps multiplied by the corresponding hypothetical spacing. They do not optimize distance under anisotropic spacing. Endpoints differ between hypotheses. Physical calibration remains UNKNOWN.

For each contiguous run of one label, the earlier middle path cell selects a depth slice. Flooding side neighbours isolates the same-label component in that plane. The reported areas in square micrometres multiply cell counts by the product of the first two spacing values. Erosion keeps cells with all four neighbours present. Dilation includes each side neighbour once, clipped to the grid. The cropped flag records original components touching an image edge. These perturbations measure boundary sensitivity and do not modify labels. The plane is not necessarily perpendicular to a vessel. Neither area nor length is suitable for flow estimation.

For specimen 9226 the ordered route through ⟨n⟩ had ⟨n⟩ column, ⟨n⟩ row and ⟨n⟩ depth steps, giving ⟨n⟩, ⟨n⟩ and ⟨n⟩ micrometres for centre, outer-face and published-depth assumptions. Through ⟨n⟩ the counts were ⟨n⟩, ⟨n⟩ and ⟨n⟩, giving ⟨n⟩, ⟨n⟩ and ⟨n⟩ micrometres. At the midpoint of the label ⟨n⟩ run, the eroded, original and expanded plane contained ⟨n⟩, ⟨n⟩ and ⟨n⟩ cells.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `node tests/adjacency_test.js`, `python -B tests/contact_stage_test.py`.*

Run node contact_paths_test.js and node adjacency_test.js for grid tests. Run python -B contact_stage_test.py --atlas for independent path-axis counts, connected component labeling and binary morphology on both specimens. The reference uses the same spacing inputs. The browser test checked all three assumptions for each connected route and absence of geometry for the missing route.

### Perpendicular section sampling (fixed-grid-route-2)

Runs of five or more cells now have three stations at the quarter, half and three-quarter indices rounded down. The local chord uses equal numbers of grid steps on each side, up to four within the run. Under the centre spacing assumption its normalized physical vector defines the plane normal. At each station the solver samples the nearest label at pitches of one and one third of the smallest cell dimension. It counts the side-connected region containing the station. A connected region reaching the sampling frame or a detected array boundary yields no area or centroid for that resolution. The frame half-width is ⟨n⟩ minimum cell dimensions. The reported percentage is the signed area change from coarse to fine sampling. Refinement does not address orientation bias or uncertain physical scale.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

For specimen 9226 the ordered route through ⟨n⟩ gave fine areas of approximately ⟨n⟩, ⟨n⟩ and ⟨n⟩ square micrometres along label ⟨n⟩. The ordered route through ⟨n⟩ gave ⟨n⟩, ⟨n⟩ and ⟨n⟩ along label ⟨n⟩. These are section areas of reconstructed labels. Branches, the grid path and chord direction may change the result. A centroid can fall outside a concave region. The stations do not establish a continuous centreline, vessel calibre or flow.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Run node contact_paths_test.js for an off-centre sample in an anisotropic rectangular tube with known area, a degenerate chord and a clipped plane. Run python -B contact_stage_test.py --atlas for plane normal and orthogonality checks and independent coordinate resampling, component area, clipping and centroid comparisons in both specimens. The independent resampling uses the exported in-plane basis and the same spacing hypotheses.

### Candidate centroid traces (fixed-grid-route-3)

For runs of 5 through 512 cells, sample a section at each step using a chord extending up to four steps in each direction, shortened independently at the ends. Reject missing or out-of-label centroids. Test consecutive centroids at grid crossings and between them using nearest-cell membership. A missing link counts as a gap and suppresses total length. At the three interior stations compare fine areas using symmetric chord limits of eight versus four steps per side. Zero change can mean both chords used the same endpoints.

In Carnegie stage 23 specimen 9226, the ordered run in label ⟨n⟩ had ⟨n⟩ nodes and no gaps. The centroid polyline measured ⟨n⟩ micrometres under the centre spacing assumption. The middle station area changed by ⟨n⟩ percent. Label ⟨n⟩ had ⟨n⟩ nodes and ⟨n⟩ missing links, with area changes of +⟨n⟩, ⟨n⟩ and +⟨n⟩ percent. Missing links can reflect sampling limits or label shape. They do not establish an anatomical interruption. A continuous polyline may double back or follow a branch. Anatomical centreline accuracy remains UNKNOWN.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Reproduce with the commands above. The tube test checks a 30 micrometre trace and the barrier test checks short excursions in both directions. The browser test samples accepted links at 501 points each and recalculates total lengths when continuous. These checks share the reconstructed grids and cannot validate calibration or biological function.

### Trace gap attribution and bounded retry (fixed-grid-route-4)

Each node records whether its frame expanded, why its centroid was rejected, and whether the incoming segment between valid centroids left the label. Counts for stations and links use different denominators. One rejected station can affect two links. Only a fine section clipped by the sampling frame alone gets one retry with half-width ⟨n⟩ instead of ⟨n⟩ minimum cell dimensions. Pitch and orientation stay fixed. The three separate orientation probes retain the original frame for comparison. No interpolation bridges rejected links.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Carnegie stage 23 specimen 9226, ordered label ⟨n⟩ run of ⟨n⟩ stations, ⟨n⟩ links
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

| Measure | Original frame | With retry |
|---|---:|---:|
| Frame-clipped stations | ⟨n⟩ | ⟨n⟩ |
| Centroids outside the label | ⟨n⟩ | ⟨n⟩ |
| Links touching rejected stations | ⟨n⟩ | ⟨n⟩ |
| Links leaving the label between accepted centroids | ⟨n⟩ | ⟨n⟩ |
| Total unavailable links | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

⟨n⟩ of the ⟨n⟩ retried stations produced in-label centroids. ⟨n⟩ newly exposed centroids fell outside the label. ⟨n⟩ more links passed the membership check overall, but total trace length remains unknown. The ordered label ⟨n⟩ run required no expansion. No inference about vessel patency or anatomical accuracy follows from improved numerical coverage.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The synthetic tests above include a wide rectangular column, an open concave section, and separate grid and frame truncation cases. The browser run prints retry counts, rejection categories and crossings. Its consistency checks use exported node records and do not independently reconstruct all rejected planes.

### Local connectivity across trace gaps (fixed-grid-route-5)

For consecutive accepted centroids separated by unavailable links, round each endpoint to its nearest grid cell. Search within the enclosing axis-aligned box, then repeat with two and six cells of padding per side, clipped to the grid. Only face-sharing cells of the same label can connect. Padding is in cells and therefore varies in physical extent by axis. Searches exceeding 250000 cells return budget, distinct from absence within the box. End gaps without two anchors are counted separately.

For the ordered label ⟨n⟩ run in Carnegie stage 23 specimen 9226, ⟨n⟩ of the ⟨n⟩ unavailable links lay in ⟨n⟩ bounded spans. The remaining link lacked two anchors. Thirteen spans connected without padding. The other five connected with two cells of padding. All 18 connected with six. These counts refer to paths through a reconstructed label. A path could follow a different branch. No original link was filled and the length remains unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Run node contact_paths_test.js for bent paths, corner-only contacts, absent endpoints and the search cap. Run python -B contact_stage_test.py --atlas to compare the browser search with independent connected-component labeling in the same boxes. This checks implementation agreement conditional on the same centroid coordinates and segmentation.

### Surface patches near trace gaps (fixed-grid-route-6)

At each rounded endpoint, isolate its face-connected label component inside a cube with radius 6, 12 or 18 grid cells. Count face-connected patches of that component on the outermost shell. A clipped cube returns unknown. A span is testable when both endpoints have results. The viewer counts spans with at least three patches at either endpoint. This exploratory threshold can respond to curvature, segmentation irregularities, nearby branches and scale. Grid cells may have unequal physical dimensions across axes.

For comparison, in trace order assign each span the nearest available accepted link by midpoint in step coordinates, with ties going to the earlier link. Exclude all gap endpoints and previously assigned control stations. The comparison is descriptive. Neighbourhoods overlap and accepted links have no independently established branch identity. Neither patch counts nor controls change trace membership or length.

The synthetic suite checks a straight column, an isolated surface fragment, a three-arm junction, a surface connection that merges two patches at only one radius, missing coverage and control selection. The atlas test recomputes component labels in each cube and on its surface with SciPy using the same rounded coordinates.

In Carnegie stage 23 specimen 9226, ordered label ⟨n⟩, the threshold flagged ⟨n⟩, ⟨n⟩ and ⟨n⟩ of the ⟨n⟩ bounded gaps at increasing radii. It also flagged ⟨n⟩, ⟨n⟩ and ⟨n⟩ of the ⟨n⟩ assigned control links. These raw counts provide little separation. Do not use this threshold to repair gaps or identify branch changes. All 28 missing links remain unresolved.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Separate clearance and direction experiment (fixed-grid-route-7)

For a simple face-connected grid walk of 5 through 512 cells, keep both endpoints fixed and propose single-axis moves of one cell. Six alternating sweeps at most. Require distinct stations, membership of both adjacent segments in the label and displacement within three minimum pitches of each original station. Only a strict score decrease greater than one billionth is accepted. This local search depends on seed, move order, grid and scale.

One pitch here means the smallest assumed cell spacing. Clearance is distance to the nearest differently labelled cell centre or out-of-grid cell centre, capped at three pitches. It is neither wall distance nor vessel radius. Turn penalty sums one minus the cosine of each direction change in physical coordinates. The dimensionless score adds path length in pitches, turn penalty and one quarter of total displacement in pitches, then subtracts twice the sum of capped clearances in pitches. Weights and search bounds are exploratory choices.

Carnegie stage 23 specimen 9226, ordered routes under centre spacing

| Label | Mean capped clearance in micrometres, seed to candidate | Turn penalty, seed to candidate | Grid polyline length in micrometres, seed to candidate |
|---|---|---|---|
| ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Both paths lengthened. The turn penalty increased on label ⟨n⟩. The aggregate score cannot establish anatomical improvement. Seed and candidate are separate from the section centroid trace, whose missing links and unknown length on label ⟨n⟩ remain unchanged. Branch identity and self-intersection between nonadjacent segments are unverified.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/contact_paths_test.js`, `python -B tests/contact_stage_test.py`.*

Run node contact_paths_test.js for an off-axis rectangular column and repeated-cell rejection. Run python -B contact_stage_test.py --atlas to recompute scores using local Euclidean distance transforms, check endpoint and displacement constraints and sample 101 points per segment. Sampling is a partial check of segment membership.

### Directional checks and coordinated moves (fixed-grid-route-8)

The original weight-one candidate remains available for comparison. Three additional searches multiply the turn term by 2, 4 or 8 and allow adjacent groups of 2, 4 or 6 stations to translate one cell together after each single-station sweep. Each changed segment must remain inside the label. These three searches also limit peak turning during moves. Peak turning is the maximum of one minus the cosine of the local angle between successive physical displacement vectors. Total and peak penalties are dimensionless. The initial weight-only experiment stalled on the curved fixture. The final comparison changes both move options and weights, so the difference cannot be attributed to weights alone.

Reject a trial if either penalty exceeds the seed by more than one billionth, or if mean capped clearance fails to improve by more than one billionth of a micrometre. Select the highest mean clearance among eligible candidates, breaking exact ties by lower weight. With no eligible trial the display retains the seed. The candidate field still records the original experiment. The comparison field records all trials, reasons and selected weight. A null selected weight means fallback.

On synthetic sinusoidal tubes, mean lateral distance to the known main axis at each station's axial coordinate fell from ⟨n⟩ cell to ⟨n⟩ cells without a side branch and ⟨n⟩ with one. Both chose weight 2. Weight 4 yielded 0.571 cells on the unbranched fixture, so clearance selection can miss the lowest reference error. These development fixtures do not establish generalization.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Carnegie stage 23 specimen 9226, ordered runs under centre spacing

| Label | Weight | Mean capped clearance in micrometres, seed to selected | Total turn penalty, seed to selected | Peak penalty, seed to selected |
|---|---:|---|---|---|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The label ⟨n⟩ segment after ⟨n⟩ retained its seed because every trial increased total turning. The segment after 68 selected weight 2. Both main selected grid walks lengthened, to ⟨n⟩ and ⟨n⟩ micrometres respectively. Length, branch identity and anatomical accuracy were not selection criteria. All original centroid gaps remain. The previous reproduction commands now exercise the synthetic curve, side branch, straight fallback and independent recalculation of trial metrics and selection.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Three-dimensional route inspection

In Anatomy Studio, load a supported local reconstruction, choose centre spacing, open Candidate vascular contacts and trace contacts. Expand Inspect in 3D for a run with a comparison. Change the station or rotation, add another label from that route, or focus on the station. Inspect station in slices moves the grid cursor to the selected trial cell or the original walk when the comparison retained it.

The teal and amber surfaces use the existing first-hit grid renderer. The white dashed walk, pink trial and station ring use the same cell-centre coordinates, spacing, frame and orthographic projection. The original through-surface view is available by disabling path fading. The default depth treatment is described below. The view shows no interpolated centroid repairs. The station index refers to the original path, while the displayed cell belongs to the active walk. Apparent contact or crossings require checking slice coordinates. The frame is local and other labels are filtered out.

Run node label_assembly_test.js for grid intersection checks and python -B contact_stage_test.py --atlas for route interaction in Anatomy Studio. On specimen 9226 the browser test opens ordered labels ⟨n⟩ and ⟨n⟩, changes rotation, context and focus, compares rendered views and checks each midpoint jump against the selected trial in the receipt. Manual inspection showed overlapping projections in the label ⟨n⟩ network. Neither this inspection nor the cursor test validates branch identity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/label_assembly_test.js`, `python -B tests/contact_stage_test.py`.*

### Station cutaway and surface opacity

Open a route inspector and enable Cut tissue at current station. A plane perpendicular to the viewing direction passes through the active cell centre. Moving the station or rotating the view changes the plane. The renderer starts each orthographic ray at the later of grid entry and the plane. Only selected and context labels participate. Both walks remain intact even where tissue was removed, so a bright path over empty space can be an effect of the cut. The ring is always drawn on top.

Surface opacity defaults to 75 percent. It controls the first visible surface only. With path fading enabled, each segment is split at the cut plane if crossed. A separate ray through each piece midpoint tests whether a retained surface precedes it. Hidden strokes use one minus the surface opacity, so at full opacity they disappear. This is an approximate visibility cue with a single sample per piece. It does not integrate absorption, resolve every stroke pixel or establish anatomical contact.

Run node label_assembly_test.js for 1000 independent cell intersection comparisons with and without clipping, plus exact plane, reverse-ray and filtered-label cases. Run python -B contact_stage_test.py --atlas for browser control changes and station-to-slice checks. The inspected cutaways for labels ⟨n⟩ and ⟨n⟩ used context label ⟨n⟩ and ⟨n⟩ percent opacity. Both showed distinct exposed and faded sections. Projection alone cannot validate branch identity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/label_assembly_test.js`, `python -B tests/contact_stage_test.py`.*

### Synthetic oxygen on route stations

Enable Synthetic oxygen at route stations in a route inspector. The ring selects the centre of two local trials. The larger window supplies the coloured dots. Version two replaces the original local normalization with fixed scales for comparison across stations and time. Outside-window entries are null and receive no dot. Fading and cutaways affect visibility only.

The trial uses the displayed grid walk, including fallback when no trial was selected. It shares source indices with the reconstructed labels. There is no measured oxygen input, independent biological registration, blood flow, replenishment or patient calibration. The fixed synthetic settings are separate from the adjustable spatial transport panel. Starting concentration is 1 micromole per litre in included cells, diffusivity 10 square micrometres per second, first-order loss 0.1 per second in the selected label and zero elsewhere. Background and declared exterior labels are excluded. Windows of 16 and 32 cells per side have reflecting boundaries. The one-second trial uses centre spacing under hypothetical calibration, exact exponential loss half steps around each Heun diffusion step, and at least 16 matched steps. The absolute difference between windows tests boundary sensitivity only.

The downloaded receipt stores the input digest, geometry comparison and trace.oxygen when enabled, including both window origins, selected station, settings, samples, mass balance residuals and absolute differences. Index samples by position within the run. Switching off removes that trial. The original model identifier was synthetic-route-oxygen-1. Version two retains the final baseline samples and final window differences for comparison.

In specimen 9226 the larger windows at the ordered run midpoints covered ⟨n⟩ of ⟨n⟩ stations for label ⟨n⟩ and ⟨n⟩ of ⟨n⟩ for label ⟨n⟩. Both midpoint differences were zero at machine precision. This cannot establish biological accuracy. Run node voxel_trajectory_test.js and python -B contact_stage_test.py --atlas. The latter independently recomputes all sampled values in both windows with array operations using the same model, checks nulls and verifies removal from the receipt. A preliminary combined loss and diffusion calculation differed by about ⟨n⟩ micromoles per litre. The reference now matches the split integration scheme.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/voxel_trajectory_test.js`, `python -B tests/contact_stage_test.py`.*

### Time and loss sensitivity on reconstructed routes

The synthetic-route-oxygen-2 receipt adds three scenarios per window. Each records loss per second, solver steps, final inventory residual in attomoles and frames with elapsed seconds and station concentrations in micromoles per litre. The display entry records the active frame and colour mode. Both the window difference shown at the ring and the scenario range on the chart follow the time slider. The separate differences array still describes the one-second baseline.

The baseline uses a loss rate of 0.10 per second. Two hypothetical alternatives use 0.05 and 0.15 per second. These choices explore sensitivity and carry no probability, fitted uncertainty or biological calibration. The chart spans 0.85 to 1 micromole per litre. Violet to yellow represents the same fixed range in baseline mode or 0 to 0.10 micromoles per litre in difference mode. The latter shows the lower-loss concentration minus the higher-loss concentration. A uniform colour can reflect similar model values across stations.

The ordered label ⟨n⟩ midpoint at half a second yielded ⟨n⟩, ⟨n⟩ and ⟨n⟩ micromoles per litre in increasing loss order. Label ⟨n⟩ yielded ⟨n⟩, ⟨n⟩ and ⟨n⟩. These differences between labels are much smaller than the spread introduced by varying the synthetic loss rate. They cannot discriminate physiological tissue properties.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

Run python -B contact_stage_test.py --atlas to exercise the time slider and colour switch, compare all 17 sampled frames for each scenario in both windows at the two ordered midpoints, and verify receipt cleanup. The reference reproduces the same split numerical method using independent array operations. The comparison tolerance is one trillionth of a micromole per litre for included stations. Coverage outside those windows remains unknown.

### Controlled loss, diffusion and spacing comparisons

With synthetic oxygen enabled, open Separate loss, diffusion and depth effects. The synthetic-route-oxygen-3 receipt adds contrasts to the larger window. Each frame uses the same ring cell, label mask, initial field, reflecting faces and time grid in eight runs. The factors are selected-label loss of 0.10 or 0.15 per second, diffusivity of 10 or 20 square micrometres per second, and centre-derived or published depth spacing. The last comparison preserves in-plane spacing and cell indices. The physical extent of the box changes. Neither calibration nor label boundaries are validated.

The first setting of each pair defines the reference. Each single change subtracts that baseline. Each pair interaction subtracts the baseline and both single changes from the corresponding joint result. The three-way interaction is the remainder after subtracting the baseline, three single changes and three pair interactions from the all-changed result. All terms are signed concentrations in micromoles per litre. The trials array varies loss fastest, then diffusivity, then depth. These finite differences depend on chosen increments and cannot rank intrinsic biological importance.

Ordered route midpoints in specimen 9226 after one simulated second, changing assumed depth from the file-centre spacing to Table S1's calculated depth (data/derived/table_s1.js, not redistributed)

| Label | Loss change | Diffusivity change | Depth change | Diffusivity and depth interaction |
|---|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | +⟨n⟩ | +⟨n⟩ | +⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | +⟨n⟩ | +⟨n⟩ | +⟨n⟩ |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

The interaction at label ⟨n⟩ was nearly the same magnitude as the depth change alone. The follow-up below tests time-step sensitivity at these two midpoints. Run python -B contact_stage_test.py --atlas to recompute all eight trajectories at both midpoints and recover the seven changes independently by solving a linear system at each of 17 frames. The test uses the same integration rule. It also checks the zero-time display and slider changes.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

### Time refinement at the selected station

Enable Compare finer time steps in the effects panel. The synthetic-route-oxygen-4 receipt records the refine switch. When enabled, the larger window's contrasts.refinements contains two additional sets of eight trials with twice and four times the original step count. The baseline spatial overlay stays at its original resolution. Only the ring comparison is refined. Each column uses the same displayed times, geometry, loss and diffusivity settings. Extra intermediate samples are skipped. Mismatched sample times or incomplete sequences fail closed.

Run python -B contact_stage_test.py --atlas. For the two ordered route midpoints of specimen 9226 the test constructs a separate sparse linear operator using active face pairs, diffusion divided by squared directional pitch and diagonal loss. Applying its matrix exponential to the initial field gives an independent numerical reference at one second without alternating diffusion and loss. A linear system recovers all seven effects from the eight reference values. At every stored time the test also checks the browser's effect arithmetic from its exported trajectories.

Largest absolute difference among the seven effects from the one-second reference, in micromoles per litre

| Label | 16 steps | 32 steps | 64 steps |
|---|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ × ⟨n⟩⁻⁹ | ⟨n⟩ × ⟨n⟩⁻¹⁰ | ⟨n⟩ × ⟨n⟩⁻¹¹ |
| ⟨n⟩ | ⟨n⟩ × ⟨n⟩⁻⁹ | ⟨n⟩ × ⟨n⟩⁻¹⁰ | ⟨n⟩ × ⟨n⟩⁻¹¹ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

All fourteen signed effects agreed in sign with the reference at 64 steps. Errors at these endpoints decreased by about a factor of four per doubling. The label ⟨n⟩ diffusion and depth interaction in the reference was ⟨n⟩ versus depth alone at ⟨n⟩. The interaction persisted under time refinement. The reference shares the same discrete geometry, assumed rates and reflecting boundaries. This comparison cannot establish spatial convergence, anatomical registration or physiological validity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

### Spatial refinement over the original ring volume

Enable Compare finer spatial grids in the effects panel. In synthetic-route-oxygen-5, the spatial switch adds gridStudy to the smaller window. Each source cell is retained, split into eight, or split into 64 equal cells, replicating the source mask and loss assignment. Dividing the three pitches by 1, 2 or 4 preserves the physical extent and active volume. All three runs use the baseline loss and diffusivity, reflecting faces and the original 16 time steps. Each displayed ring concentration averages all descendants of the original station cell. At one second every refined cell is averaged back into its source cell before comparing successive levels across active source cells. The separate time refinement control continues to operate on the larger window.

Specimen 9226, ordered route midpoints, ⟨n⟩ active source cells per window. Concentrations and root mean square changes are in micromoles per litre at one second.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

| Label | Ring at 16 cells per side | Ring at 32 | Ring at 64 | Window change 16 to 32 | Window change 32 to 64 |
|---|---:|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

Successive window differences grew by about ⟨n⟩ percent at both sites. The direction of the ring change also reversed at label ⟨n⟩. These differences do not estimate continuum error. Spatial convergence remains unestablished. The time study does not bound temporal error on these refined grids. Replication tests discretization of a fixed segmentation and supplies no finer anatomical evidence.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

Run python -B contact_stage_test.py --atlas for independent array replication, physical inventory checks, balance residuals, ring averages at all 17 frames, and final maximum and root mean square differences. The independent implementation shares the same time integration rule and reflecting boundary assumption.

### Separating time resolution and loss interfaces

The synthetic-route-oxygen-6 spatial study adds a timeCheck at each level. It doubles the number of time steps with the grid fixed, then repeats the spatial comparison using these finer time steps. All reported changes compare averages over the same active source cells at one second. A cell belongs to the interface group if it shares a face with another active source cell assigned a different loss rate. Both sides count once per cell. Exterior and missing faces do not count. This classification refers to the model assignment. Anatomical boundaries are unverified. An empty group has no group mean, and a zero total squared change has no defined fractional attribution.

Specimen 9226, midpoint windows, 32 time steps. Concentration changes are root mean squares in micromoles per litre.

| Label | Interface cells of 4096 | Change from 32 to 64 cells per side | Change from 16 to 32 time steps at 64 cells per side | Interface share of squared spatial change |
|---|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

Run python -B contact_stage_test.py --atlas. The test reconstructs both groups by binary dilation and compares group statistics against independent array calculations. It also evaluates the joint discrete diffusion and loss operator by uniformization. The frequency is an upper bound on the sum of outgoing diffusion rates plus local loss. A Poisson-weighted sum of repeated updates at one second uses a remaining tail probability below one ten-trillionth. This tail bound excludes floating-point and spatial errors.

The joint reference changes from ⟨n⟩ to ⟨n⟩ and from ⟨n⟩ to 64 cells per side were ⟨n⟩ and ⟨n⟩ for label ⟨n⟩, and ⟨n⟩ and ⟨n⟩ for label ⟨n⟩. The increase persisted without splitting diffusion and loss. The root mean square differences between the 32-step solution and joint reference on the finest grid were ⟨n⟩ and ⟨n⟩ respectively. These results localize sensitivity in two fixed synthetic masks. They do not establish the cause of every local difference, a continuum limit or biological oxygen demand.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`.*

### Known planar boundaries and a continuum reference

Run python -B planar_loss_test.py. The planarLossGrid helper in voxel_transport.js assigns a loss rate to each cell from a known axis-aligned plane. The fractional mode uses the exact fraction of cell volume on the low-coordinate side to average the two rates. The centre mode assigns the entire cell by its centre, with ties on the high side. This model assumes a single concentration per cell. No fractional assignments are inferred for atlas labels.

The benchmark uses reflecting ends, diffusivity 10 square micrometres per second, and loss of 0.1 per second on the left and zero on the right. Its analytic initial condition is a decaying eigenmode with unit concentration at the interface, in micromoles per litre. The left profile is a hyperbolic cosine measured from the left end and the right profile is a cosine measured from the right end. Both are normalized at the interface. Matching derivatives selects the lowest decay rate. Exact cell averages follow from integration on each side. The same spatial averages multiplied by exponential decay give the one-second target.

The 120 solves cover two lengths, three cuts, five grids, two assignments and two time resolutions. At 60 micrometres length with a cut at 20 micrometres and 256 cells, root mean square error fell from 0.000306793 to 0.000004760 micromoles per litre with fractional assignment. At 480 micrometres length, a cut at 40 micrometres and 16 cells, the error rose from 0.004303 to 0.008398. This counterexample rules out unconditional replacement. Face-aligned assignments agreed. The 2048 to 4096 step change in fractional error was under one percent of that error for each case.

A second experiment starts uniformly at 1 micromole per litre with the plane exactly halfway along the slab. Seven grids from 16 to 1024 cells use 512 time steps. An independent tridiagonal matrix exponential checks each final field within 0.00001 micromoles per litre. After averaging back to the original 16 cells, successive root mean square changes for the 480 micrometre slab were 0.0001782, 0.0003066, 0.0003697, 0.0002099, 0.0000631 and 0.0000163 micromoles per litre. For the 2400 micrometre slab the peak occurred later, at the 256 to 512 comparison. Initial growth therefore occurs even with a flat, exactly aligned boundary. This is consistent with under-resolved gradients. It does not establish convergence of the reconstructed atlas windows.

### Adaptive loss-interface comparison

In the spatial comparison, synthetic-route-oxygen-7 adds gridStudy.adaptive for the 16-cell-per-side window. Mark both active cells sharing a face across different synthetic loss rates. Each marked cell gets four children per axis. All other active cells retain their original volumes. The mesh stays fixed for the one-second run. No anatomical detail is inferred inside a source cell.

At each shared face, the diffusive transfer is proportional to diffusivity, shared area and concentration difference, divided by the normal separation of cell centres. At a transition the coarse face is tiled by 16 subfaces. Each transfer enters the two volume balances with opposite signs. The update uses two diffusion stages and exact exponential loss half steps. It rejects unstable outgoing weights and checks total inventory including loss. Transverse offsets at coarse-to-fine transitions are ignored. This approximation can bias tangential gradients.

Ordered midpoints of specimen 9226 at one second, 32 time steps, ⟨n⟩ active cells in each uniform comparison. Differences are in micromoles per litre after volume averaging to the same source cells.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_station_test.py`, `python -B tests/contact_stage_test.py`.*

| Label | Adaptive cells | Root mean square difference | Largest absolute difference |
|---|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_station_test.py`, `python -B tests/contact_stage_test.py`.*

These are differences from a finite grid. Continuum error remains unknown. The viewer runs both methods and no timing or memory savings have been established.

Run python -B adaptive_station_test.py for seven synthetic comparisons including anisotropic spacing, holes, three transition orientations, alternating cells, all-fine and all-coarse grids. The independent implementation merges a fine lattice into a sparse graph and checks every source average within one trillionth of a micromole per litre. It shares the normal-distance flux approximation. Run python -B contact_stage_test.py --atlas to check the browser receipt, counts, inventory residuals and uniform reference ring at both sites.

### Isolated adaptive transport benchmark

Run python -B adaptive_station_benchmark.py --atlas --reference for the ordered midpoint windows in specimen 9226. Omit --atlas for synthetic planar cases. The atlas path uses the same hypothetical centre spacing and selected walks as the viewer. Input geometry remains in memory. The benchmark selects a new child process per solve and alternates method order over three repeats. Each trial covers one simulated second in 32 steps. Timing includes mesh or grid preparation, solving and averaging. It excludes process startup, file loading, route selection, rendering and output serialization. Peak resident memory is the child process high-water mark through the solve including runtime overhead. A mebibyte is 1048576 bytes.

Observed medians on Node.js 24.14.0 with solver digest 4508ebd5e2dafb34fc605d1528e5e0a4cf829983d76f42b5bd8812d4c655d96c. The final column is the root mean square difference over active source cells in micromoles per litre.

| Label | Source cells per side | Adaptive milliseconds | Uniform milliseconds | Adaptive peak mebibytes | Uniform peak mebibytes | Difference |
|---|---:|---:|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | — | ⟨n⟩ | — | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | — | ⟨n⟩ | — | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/adaptive_station_benchmark.py`.*

The separate array implementation agreed with the uniform solver within one trillionth at every source cell for widths ⟨n⟩ and ⟨n⟩. At width 32 the uniform grid would require 2097152 cells, so only the separate array implementation supplied the comparison. The largest local difference at width ⟨n⟩ was ⟨n⟩ for label ⟨n⟩. A smaller window-wide average can coexist with a larger local discrepancy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/adaptive_station_benchmark.py`.*

The adaptive solver now counts faces before allocating fixed typed arrays. Up to 32768 source cells are allowed, subject to one million active cells and 30 million cell updates. Dense cases can still exceed those limits. These measurements supersede the previous absence of isolated timing evidence. Wall time varies with host load. The browser comparison still runs both methods on its original window. No browser speedup, continuum accuracy or physiological validation follows.

### Adaptive-only viewer and browser timing

In a route inspector, choose Adaptive only under Oxygen solver and enable Synthetic oxygen at route stations. Choose 16 or 32 source cells per side. Scenario comparison remains the default. Adaptive-only mode runs the fixed baseline for one second at 32 steps, records the initial state and every second step, and samples volume averages at in-window route cells. Changing time reuses the 17 snapshots. Changing station or width replaces them. Outside-window entries remain null. The receipt model is adaptive-route-oxygen-1. Scenario controls and the uniform reference are unavailable in this mode.

The inspector retains its most recent surface while open. Rotation, frame, cut plane and context label determine reuse. Opacity is applied during composition. The path, markers and depth cues are drawn separately. Closing the inspector releases the surface. The original synchronous measurements below predate the worker implementation described next.

Run python -B contact_stage_test.py --atlas. With both ordered midpoint views focused and cut at the ring, the test alternates widths three times each. It measures from dispatch of the selector change through two animation frame callbacks in the test browser. This includes solving, overlay updates and browser scheduling, with the atlas and route already loaded. It excludes file loading, route extraction and physical display latency. Values below are medians in milliseconds from separate replays on the same workstation. Host load was uncontrolled.

| Label | Source cells per side | Retracing surface | Reusing surface |
|---|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/contact_stage_test.py`, `node tests/voxel_trajectory_test.js`, `python -B tests/adaptive_station_test.py`.*

These compare two versions of adaptive-only mode. They do not measure a speed ratio against the scenario solver. The original cached replay counted one main-thread adaptive call, zero uniform calls and zero surface traversals per timed switch. It checks rotation and reversal by screenshot, station coverage, the 16-cell window endpoint against the adaptive result from comparison mode, and restoration of the comparison view. Run node voxel_trajectory_test.js for snapshot isolation and masks, and python -B adaptive_station_test.py for independent lattice checks.

### Offline adaptive worker

Adaptive-only mode in Anatomy Studio and the standalone label viewer now launches a dedicated browser worker per new station or width. The two pages allow local blob workers under their content security policy. The worker program comes from the bundled solver and message handler. Its inputs are a window of labels, mask, refinement flags, dimensions, pitch, selected label and local sample indices. The full source volume stays on the page. Scenario comparison still runs synchronously.

The panel removes the previous oxygen result before dispatch. Pending work shows a computing message. Changing the requested station, width or mode, disabling the overlay or closing the inspector cancels pending work. A result can populate the receipt only while its own job is current, the panel remains attached and open, and the station, width and overlay still match. Failure leaves the oxygen trial absent. Completed adaptive receipts include execution set to worker. Time changes reuse the 17 samples.

Run python -B adaptive_worker_test.py for an offline uniform-loss solve on each page and controlled out-of-order, failure and close tests. Run python -B contact_stage_test.py --atlas for actual worker solves, rapid width changes, snapshot and receipt checks. The timing harness counts main-thread adaptive and uniform calls and surface redraws during the width switches. All three counts were zero. The browser continued scheduling animation callbacks while the result was pending.

Median milliseconds across three switches per width in a headless Edge replay at the two ordered midpoints of specimen 9226

| Label | Window width | Main-thread change handler | Result and two animation frames |
|---|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/contact_stage_test.py`.*

Individual handler times ranged from ⟨n⟩ to 18.7 milliseconds. End-to-end medians increased relative to the earlier cached synchronous run. Workload and scheduling were uncontrolled, and these measurements include worker startup. They establish that the event loop advanced during the tested solves. They do not measure physical display latency or guarantee responsiveness during surface reconstruction.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/contact_stage_test.py`.*

### Worker lifetime experiment

Fresh workers remain the default. The browser test can enable reuse of one idle worker for up to 30 seconds. Concurrent jobs have separate workers. Cancellation and failure discard the affected worker. Ticket checks protect later jobs from stale replies.

First offline browser replay, Carnegie stage 23 specimen 9226, ordered route midpoint. Values are elapsed milliseconds including two final animation frames. Each median covers three switches per condition. Width counts grid cells along one edge.

| Atlas label | Width | Fresh median | Reused median |
|---|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/contact_stage_test.py`.*

All twelve reuse switches avoided worker creation. No median improved in this replay. The fixed order always pairs a reused solve with a worker that just processed the other width. Scheduling, memory pressure and previous workload could affect the result. A causal slowdown is unestablished. Before promotion, compare randomized matched sequences with independent measurements of worker startup, computation and result transfer.

Run python -B adaptive_worker_test.py for lifecycle checks and python -B contact_stage_test.py --atlas with locally available atlas inputs for the viewer replay. These checks exercise synthetic transport only.

Second replay with the fresh default restored and reuse enabled only during the comparison, same units and sample counts.

| Atlas label | Width | Fresh median | Reused median |
|---|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/contact_stage_test.py`.*

Again no median improved. Individual fresh runs on label ⟨n⟩ at width ⟨n⟩ ranged from ⟨n⟩ to 2241.8 milliseconds in this replay. Do not use these timings as a performance guarantee.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/contact_stage_test.py`.*

### Adaptive time stepping and storage

Run `node station_profile.js` from the project directory. An optional argument names a trusted prior local solver module to execute alongside the current one. Each of six rounds per width launches fresh Node.js workers with alternating implementation order. Synthetic cubes contain two planar regions, with one refined layer on either side of the interface. The test compares ⟨n⟩ midpoint samples, returned statistics and a digest of the final array of parent averages. The digest is computed after the timed reply.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/station_profile.js`.*

Node.js 24.14.0, two runs. Secure Hash Algorithm 256-bit file digests identify the exact modules compared.

- Baseline 141447B95930A9344C3D10744D64BA3552CDADAEF4FA710DB3F1B77D54FB5A47
- Candidate 7266824BC938CE51AC83FB8F82FAB551C92F4F21EB62F605FFA30AF91181C73A

| Cells per edge | Baseline buffer bytes | Candidate buffer bytes | Baseline elapsed medians in milliseconds | Candidate elapsed medians in milliseconds |
|---|---:|---:|---|---|
| 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩, ⟨n⟩ | ⟨n⟩, ⟨n⟩ |
| 32 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩, ⟨n⟩ | ⟨n⟩, ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/station_profile.js`.*

Buffer growth is measured from receipt to the first observation. Peak process memory was not measured. Elapsed time starts at dispatch after worker startup. For width ⟨n⟩ in the second candidate run, median startup took 27.78 milliseconds, setup through first observation ⟨n⟩, advancement through last observation ⟨n⟩, finalization ⟨n⟩ and remaining messaging and scheduling ⟨n⟩. Medians need not sum. No general browser speedup is established.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/station_profile.js`.*

The stability accumulator becomes flux scratch after validation, saving eight bytes per active cell. Every flux call clears it before use. Applying the second decay inside the correction loop preserves removal summation order. Both synthetic comparisons agreed exactly. A separate comparison used adaptive_station_benchmark.py extraction and adaptive solves for Carnegie stage 23 specimen 9226, labels ⟨n⟩ and ⟨n⟩, widths ⟨n⟩, ⟨n⟩ and ⟨n⟩. All six returned identical serialized parent means, active cell counts and mass residuals across versions. This checks implementation agreement under synthetic transport assumptions. Biological validity remains unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node src/station_profile.js`.*

### One extra layer around the loss interface

In the route inspector, enable synthetic oxygen and choose either extra layer option under Oxygen solver. Both sides of a loss transition are refined first. The extra layer also refines each included cell sharing a face with those original marks. This leaves diagonal neighbors and excluded cells alone. The receipt records extraLayer as a boolean. The default scenario comparison and existing interface-only choices remain available. Work limits still apply and a rejected solve supplies no estimate.

For Carnegie stage 23 specimen 9226, the ordered route midpoint was compared at one second with an independent array implementation using four subdivisions per axis everywhere and 32 time steps. Errors are absolute differences in parent volume averages, in micromoles per litre, maximized over cells. Active cells count computational cells after refinement.

| Label | Width | Interface cells | With layer | Interface maximum | With layer maximum |
|---|---:|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_layer_test.py`, `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

Root mean square discrepancy also decreased in all six cases. Width 24 is benchmark-only. Windows overlap within one specimen. No general error bound, continuum convergence, biological calibration or improvement in patient outcomes follows.

Reproduce with python -B station_layer_test.py for a planar interface and add --atlas for the six anatomical comparisons. Run node station_layer_test.js for masked face adjacency and python -B adaptive_worker_test.py for both offline viewers. The viewer tests use an eight-cell cube per side so both requested window sizes clip to the available domain.

### Uniform check across two developmental stages

Choose 16 cells · extra layer + uniform check in the Oxygen solver menu. This optional worker run retains the adaptive display and compares each of 17 frames with a second solve using four subdivisions along each axis in every active source cell. Both runs share the domain, grid spacing, reflecting boundary, loss assumptions, solver and 32 time steps. The receipt stores uniform samples at route stations and window maximum and root mean square absolute discrepancies over active parent cells. The ring value shown is the absolute difference at the selected station. All discrepancies are in micromoles per litre. This comparison cannot detect shared model or time integration errors. Larger windows have no uniform check because a fully active 32-cell cube would exceed the solver cell budget.

Run python -B station_stage_test.py with the pinned atlas stream and Microsoft Edge. For each numeric label, choose the upper median in source-array order among its cells touching another included label across a face. Center a 16-cell cube there, shifting at source edges. Use the viewer exclusion rule and sample-center bounding box spacing interpreted hypothetically in micrometres. Conflicting metadata leaves tissue names unknown. These windows are independent of route selection and are not homologous landmarks.

Maximum differences at one second against the separate uniform array solver, in micromoles per litre, rounded to four significant figures.

| Carnegie stage | Specimen | Numeric label | Interface only | One extra layer |
|---|---|---|---:|---:|
| 13 | 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 | 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 | 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 | 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 | 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_stage_test.py`.*

Both maximum and root mean square discrepancies decreased in all ten windows. The browser worker's final extra-layer discrepancy statistics agreed with the separate calculation to within 1e-12 micromoles per litre in every case. Intermediate frames were not independently compared. One specimen per stage, different assumed spacing and unresolved anatomical mappings prevent attributing these differences to age. No atlas files are bundled.

### Selective refinement experiment

In the route inspector choose 16 cells · refine by discrepancy. The run starts with the extra layer and a uniformly refined comparison. It flags each active parent whose absolute concentration discrepancy exceeds 0.00001 micromoles per litre in any of the 17 snapshots. This exploratory threshold was chosen after seeing the two-stage comparison. It has no clinical meaning. A single additional solve is attempted if the flagged parents and their active face neighbors add any new refined cells. This diagnostic needs the uniform solve and is more work than using that solve alone.

The candidate replaces the initial result only when the worst maximum across all snapshots decreases strictly and neither the window maximum nor the root mean square increases at any snapshot. Individual stations can still get worse. The method cannot guarantee a tolerance, detect shared modeling errors, or bound discrepancies between snapshots. The worker receipt records the decision, counts, threshold and per-frame discrepancy metrics under stats.refinement. The displayed cell count describes the selected grid only.

Run python -B station_stage_test.py to replay the ten windows above through the offline worker. The following four windows accepted an extra solve. The peak is the largest candidate discrepancy in micromoles per litre over all ⟨n⟩ frames.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_stage_test.py`.*

| Stage 13 specimen 836 numeric label | Flagged parents | Starting active cells | Selected active cells | Candidate peak |
|---|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_stage_test.py`, `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

Label ⟨n⟩ and all five stage 23 windows were already below the trigger. All ten selected grids stayed below the trigger on the sampled frames. The independent array comparison covers the initial extra-layer discrepancy at one second. Candidate metrics use the in-worker uniform solution. The same ten development windows informed the threshold, so these are regression observations. Generalization to held-out windows remains unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_stage_test.py`, `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

Run node station_layer_test.js to exercise the decision rule with earlier-frame regressions and invalid metrics. Run python -B adaptive_worker_test.py for both offline pages, including switching between selective and uniform comparison on a below-threshold synthetic grid.

### Spacing-based layers without a reference solve

Select 16 cells · spacing-based layers. The fixed synthetic trial uses diffusivity 10 square micrometres per second for one second. The heuristic takes four times the square root of twice diffusivity times duration (about ⟨n⟩ micrometres), divides by the shortest assumed source pitch in micrometres and rounds up. It expands the loss interface by this many active face layers in every direction. The multiplier four is an experimental design choice. More than eight requested layers are unsupported. The reachLayers receipt reports requested depth. Exclusions and domain boundaries may truncate it. The viewer runs one solve and does not estimate its error.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_reach_test.py`, `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

Run python -B station_reach_test.py. Within each specimen reserve all five median-interface cubes from station_stage_test.py. For each label in the same order, start a cyclic search at the first quartile of interface indices. Take the first 16-cell cube disjoint from all reserved cubes and reserve it too. This excludes overlap with the ten median development windows and between new windows within each specimen. Other historical experiments were not screened for overlap. The same two specimens and pitches recur, so this tests location changes only.

The test chooses marks before running the uniform solver. Peak discrepancy covers all included parent averages at all 17 snapshots in micromoles per litre. The comparison uses the same numerical kernel on a uniformly subdivided grid. Work counts sum active cells over five windows at each stage, with 32 steps each.

| Carnegie stage and specimen | Requested layers | Worst one-layer peak | Worst spacing-rule peak | Spacing-rule cells | Uniform cells |
|---|---:|---:|---:|---:|---:|
| 13, 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23, 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_reach_test.py`, `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

Across ten windows the rule used ⟨n⟩ active cells versus ⟨n⟩ uniform and ⟨n⟩ with one extra layer. Both peak and pooled root mean square discrepancies improved on all five stage 13 windows and matched on all five stage 23 windows. Cell counts are a workload proxy. Runtime, accuracy for other pitches and biological fidelity remain unknown. A small domain can become fully refined. Run node station_layer_test.js and python -B adaptive_worker_test.py for layer limits, masked barriers, both spacing regimes and offline mode changes.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

### Synthetic diffusivity sweep and spacing transitions

The spacing-based group in Oxygen solver now offers 5, 10 and 20 square micrometres per second in a window up to 16 source cells per side. This extends the original fixed value of 10 for this group alone. The other adaptive modes retain 10. Each selection updates both the four-diffusion-length layer calculation and the face flux weights. The original fixed-step comparison used 32 steps for one second. Results record the selected diffusivity and requested layers. These illustrative values have no tissue calibration.

Run python -B station_spacing_test.py. Each synthetic cube has ten source cells per side. Three shapes exercise an oblique interface, a masked cavity and a narrow bridge. For each diffusivity and shape, six anisotropic pitches straddle the one, two and three layer transitions by 0.1 percent on either side. Axis pitches are in proportion 1 to 1.2 to 3. A seventh grid uses four micrometres on all axes.

Of 63 trials, 57 returned results. The largest absolute parent-average discrepancy at one second against the separate uniformly subdivided array solver was 1.080e-6 micromoles per litre (rounded), on the oblique interface at diffusivity 20 and shortest pitch 25.32352 micrometres. The six isotropic trials at diffusivity 10 or 20 rejected the unstable time step. A rejected trial has no concentration estimate. These fixed-step results precede the automatic recovery described below. The test does not establish an error bound between saved times or for other inputs.

Run python -B adaptive_worker_test.py for coefficient changes, recovery and work-limit rejection on both offline pages. The test checks the selected value, layer depth, and concentration ordering at an interface in a synthetic planar example. This ordering is specific to the test geometry and observation location.

### Automatic time-grid selection for spacing-based trials

Only spacing-based mode enables automatic step selection. After assembly, the solver checks the largest sum of outgoing diffusion fractions over active cells at 32 steps per second. While this exceeds one, double the step count and halve the fractions. Rescale flux weights and recompute the half-step decay factor before the first observation. This chooses a single uniform time grid for each one-second trial. The solver still rejects nonfinite fractions and work exceeding 1,024 steps or 30 million active cell updates. Fixed-step callers retain their stability check. Snapshot times remain zero through one second at intervals of one sixteenth of a second. Receipts expose stats.requestedSteps, stats.steps and each frame's actual step and seconds.

Run python -B station_spacing_test.py. All 57 previously stable trials kept 32 steps. The three previously unstable four-micrometre trials at diffusivity 10 square micrometres per second used 64 steps. The three at 20 used 128. All ⟨n⟩ matched a direct fixed-step replay at the selected resolution exactly for every saved parent average and the final mass balance residual. The worst final parent-average discrepancy against the separate uniform spatial calculation at matching time resolution was ⟨n⟩ micromoles per litre overall and ⟨n⟩ among the six recovered trials. Matching step counts do not establish time convergence or biological accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_spacing_test.py`.*

Run python -B adaptive_worker_test.py for both offline pages. A recovered eight-cell-per-side case used 128 steps and retained 17 observation times. A fully refined 16-cell-per-side case would require ⟨n⟩ active cell updates at 128 steps and returned a work-budget error without a result.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`.*

### Time-step sensitivity at fixed spatial resolution

In the spacing-based solver group, Check half time step repeats the one-second solve with twice the selected number of steps on the same cells. The original trajectory remains displayed. The readout gives the absolute change at the ring, the largest change across active source cells at the selected time, and the largest change across all ⟨n⟩ observations. All three are in micromoles per litre. This optional second solve adds work. If the finer solve would exceed the per-solve work or step limit, sensitivity is UNKNOWN and the original trajectory remains available. Unchecked and unavailable are distinct states. The receipt stores the comparison in stats.timeCheck and the finer route samples in each frame's timeCheck when available.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_time_test.py`, `python -B tests/adaptive_worker_test.py`, `python -B tests/adaptive_station_test.py`.*

Run python -B station_time_test.py. A separate sparse matrix assembled from subdivided cells combines diffusion and linear loss in one generator. Its numerical matrix exponential supplies a reference without the production solver's time splitting. Tests use a masked ⟨n⟩ by ⟨n⟩ by ⟨n⟩ source grid with an oblique loss interface, once with partial and once with full spatial refinement. Each entry below is the larger peak absolute reference discrepancy of those two grids across all 17 observation times and all parent averages, in micromoles per litre. Pitch is in micrometres and diffusivity in square micrometres per second.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_time_test.py`.*

| Pitch | Diffusivity | Initial steps | Initial error | Twice the steps | Four times the steps |
|---|---:|---:|---:|---:|---:|
| 24, 24, 144 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6, 9, 14 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 4, 4, 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 4, 4, 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_time_test.py`, `python -B tests/adaptive_worker_test.py`, `python -B tests/adaptive_station_test.py`.*

Both halvings reduced the peak discrepancy by more than threefold in each case. The observed difference between adjacent resolutions can underestimate the original error. In the fully refined second case, the first halving changed the field by up to 1.077e-4 while the original reference discrepancy reached 1.327e-4. The viewer comparison is a sensitivity measure. It supplies no bound on time error, spatial error or biological uncertainty.

Run python -B adaptive_worker_test.py to exercise toggling on both offline pages, discarding stale comparisons and retaining a 64-step baseline when a fully refined 128-step check exceeds the work limit. Run python -B adaptive_station_test.py to repeat the seven lattice regressions after extracting the shared independent matrix builder.

### Paired spatial and temporal sensitivity

In a spacing-based trial, select Check uniform grid and Check half time step independently or together. These optional solves share the displayed baseline. The spatial comparison uses uniform subdivision at the baseline time step and diffusivity. The temporal comparison holds spatial marks fixed and doubles the number of steps. Each comparison samples the same 17 times from zero through one second. The original single-solve mode remains available with both checks off.

The trajectory record stores stats.sensitivity version 1 with baseline steps and active cells, frame count, units and separate spatial and temporal results. COMPARED gives the peak absolute change across included parent cells and saved times and the earliest time of that peak in seconds. UNCHECKED means the comparison was not requested. UNKNOWN includes a reason and has no numeric peak. A fully refined baseline has no distinct uniform comparison. A work limit or an unstable uniform solve at the required step size can also leave a comparison unavailable. Each available frame stores route samples and the window maximum under uniformComparison or timeCheck. The two peaks can occur at different times and places. Adding them would not establish a joint error bound.

Run python -B station_joint_test.py from the project directory. This compares browser worker output to a separately assembled sparse lattice on a masked ⟨n⟩ by ⟨n⟩ by ⟨n⟩ grid with an oblique interface. All baseline and comparison samples at the selected station and both window maxima agreed within 1e-12 micromoles per litre at each of 17 times. The calculation reproduces the same integration scheme and cannot exclude errors common to that scheme.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_joint_test.py`.*

| Source pitches in micrometres | Diffusivity in square micrometres per second | Baseline steps | Spatial peak in micromoles per litre | Temporal peak in micromoles per litre |
|---|---:|---:|---:|---:|
| 9, 10, 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 4, 4, 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_joint_test.py`, `python -B tests/adaptive_worker_test.py`.*

Run python -B adaptive_worker_test.py to check both offline pages, baseline preservation, stale comparison removal, first peak selection, and unavailable comparisons. The observed relative magnitudes are specific to these synthetic cases. Clinical uncertainty is unknown.

### Boundary and loss scenarios on a common grid

In a spacing-based trial, choose Compare boundary and loss. At each saved time the readout compares the selected station with three hypothetical alternatives. The loss-only branch raises the selected region's first-order loss from 0.10 to 0.15 per second. The boundary-only branch expands the region where loss applies by one source-cell face layer inside the active mask. The joint branch applies both changes. Neither the atlas nor the displayed baseline geometry changes. Expansion is a sensitivity probe of loss membership. It does not estimate the true segmentation or model tissue movement.

All branches share the baseline refinement marks, active mask, diffusivity, spacing, initial field, one-second duration and time grid. This controls grid changes between branches. The baseline grid may underresolve the displaced boundary. The original branch implementation checked only the baseline. Version 2 extends requested checks to all available branches as described below. Branch differences have no associated probabilities or clinical interpretation.

For each of 17 frames, samples contains the baseline and branches.loss, branches.boundary and branches.joint store alternate concentrations in route order in micromoles per litre. The display subtracts the baseline from each alternative. The interaction is the effect of raising loss after expansion minus the effect of raising loss on the original region. This term measures nonadditivity. Outside-window entries remain null. The stats.branches record gives added source cells, loss rates, common grid size, steps and mass residuals. If expansion cannot add an active cell, LOSS_ONLY omits both boundary-dependent arrays and the display reports the boundary effect as unknown.

Run python -B station_joint_test.py. On the masked oblique example the independent face dilation added 19 cells. At the tested station all three branch trajectories agreed with the separately assembled lattice to within 1e-12 micromoles per litre across ⟨n⟩ frames in each of two configurations. The final interaction was approximately ⟨n⟩ at pitches ⟨n⟩, ⟨n⟩, ⟨n⟩ micrometres and diffusivity ⟨n⟩ square micrometres per second, and ⟨n⟩ at pitches ⟨n⟩, ⟨n⟩, ⟨n⟩ micrometres and diffusivity ⟨n⟩ square micrometres per second. These distinct configurations cannot isolate the effect of changing time resolution. Run python -B adaptive_worker_test.py for both offline pages, baseline preservation, branch switching and a uniform-region exponential loss check.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_joint_test.py`, `python -B tests/adaptive_worker_test.py`.*

### Paired branch refinement checks

Select Compare boundary and loss in a spacing-based trial. Check uniform grid and Check half time step now independently repeat every available alternative on the corresponding baseline comparison grid. The full combination requires up to twelve solves. The original, uniformly subdivided and half-step calculations each use their own matched baseline. The selected ring, route order, membership perturbation, loss rates, physical time and diffusivity stay fixed across refinements.

The stats.branches version 2 receipt identifies the selected station and records comparison mass residuals in checkResidualsAttomoles. Each available uniformComparison or timeCheck stores the corresponding alternative samples under branches. Each frame's effects contains signed loss, boundary, joint and interaction contrasts at the selected ring when available. Its value, spatial and temporal entries use micromoles per litre. The largestChange entry is the maximum absolute shift from the original contrast under the available checks. Missing checks are null. No check means no numeric largestChange. The spatial and temporal availability reasons remain in stats.sensitivity.

The screen applies these rules in order. A baseline magnitude within 64 times double-precision machine epsilon times the largest of one and the available absolute contrasts is flagged near zero. This is a roundoff heuristic in the displayed units. A sign reversal or refined result near zero leaves direction unresolved. A refinement change at least as large as the original contrast is flagged even when the sign persists. Otherwise a missing check leaves the screen incomplete. Same direction in both checks is a descriptive observation only. Agreement cannot rule out shared bias, establish a minimum biologically meaningful effect, or bound error.

Run node station_layer_test.js for adversarial screen cases, python -B adaptive_worker_test.py for both offline viewers and missing-comparison behavior, and python -B station_joint_test.py for the independent sparse lattice reconstruction. On the two masked examples above, the selected station's three alternatives and four signed contrasts matched across all 17 times at original, spatially refined and temporally refined resolutions within 1e-12 micromoles per litre. This checks implementation agreement on synthetic cases only.

### Transport depth and branch robustness on atlas windows

In a spacing-based route trial with atlas scale evidence, Use published depth for transport only switches the third spacing component. The in-plane spacing, source coordinates, rendered sample-centre geometry and atlas data remain fixed. The record stores depthAssumption and spacingMicrometres. Sample-centre spacing remains the default. The alternative uses Table S1's calculated depth for specimens 836 and 9226 from the atlas scale evidence (data/derived/table_s1.js, built locally; not redistributed). The mapping between published depth and stored slices is unverified. This control changes the transport calculation only.

Run python -B adaptive_worker_test.py to check switching, cancellation and restoration on both offline pages. Run python -B station_joint_test.py for agreement with the sparse lattice reconstruction, including the alternate depth path. These use synthetic inputs. The atlas benchmark below supplied each spacing directly to the worker before the switch was added. It tests the numerical response separately from the control.

Run python -B station_atlas_branch_test.py with the two pinned reconstructions. The test reuses the five disjoint 16-cell cubes per specimen from the spacing-rule evaluation. At each location the two spacing assumptions use the same active cell count, face count and time-step count. Diffusivity is 10 square micrometres per second. One site is the selected cell nearest the window centre that touches another included label across a face. A second site is the nearest surviving cell after repeated six-neighbor erosion to the last nonempty layer, with the crop exterior treated as outside. It is a relative interior proxy. The two sites are probes, not a connected anatomical path.

Each effect has 160 paired observations per site type across ten windows and sixteen nonzero times. A pair is flagged when either depth fails the same-direction screen for spatial and temporal refinements. For the remaining pairs the benchmark compares signs across depth assumptions. Counts describe correlated observations within two specimens. They cannot estimate population frequencies or physiological probabilities. The maximum absolute shift across depths includes flagged pairs and is in micromoles per litre.

| Site | Effect | Negative at both depths after screening | Flagged | Peak depth shift |
|---|---|---:|---:|---:|
| Interface | Boundary | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interface | Interaction | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interface | Joint | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interface | Loss | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interior proxy | Boundary | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interior proxy | Interaction | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interior proxy | Joint | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Interior proxy | Loss | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/station_joint_test.py`, `python -B tests/station_atlas_branch_test.py`.*

No surviving pair was positive or reversed direction across depths. The ⟨n⟩ flagged pairs are unresolved by this screen. The aggregate does not separate near-zero changes, direction disagreements, missing comparisons or changes comparable with the effect. Treating every interior boundary or interaction contrast as resolved would overstate the evidence.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/station_joint_test.py`, `python -B tests/station_atlas_branch_test.py`.*

### Replaying unresolved branch effects with one more face layer

Run python -B station_branch_replay.py to repeat the two depth assumptions on the ten disjoint windows. Use the spacing-based rule first, then expand its marks by one more included face layer. Both use 32 steps and compare against the uniform spatial grid and 64-step temporal run. The default rule is unchanged. In a spacing-based route trial, Refine one more face layer enables this experiment up to the existing eight-layer limit. Source labels, branch definitions and screen thresholds stay fixed.

The replay reproduced ⟨n⟩ negative pairs passing the screen and ⟨n⟩ flagged pairs out of ⟨n⟩. These are paired effects at the same site and time under two depth assumptions. The following categories use the ordered pair of screening reasons. A near-zero flag may reflect rounding or a genuinely tiny simulated difference. It does not establish an exact zero.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/station_branch_replay.py`, `python -B tests/adaptive_worker_test.py`, `python -B tests/station_joint_test.py`.*

| Original screen across depths | Count | Passed after extra layer | Still flagged |
|---|---:|---:|---:|
| Near zero at both depths | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Refinement change at least as large as effect at both | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Direction unresolved at both | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Direction unresolved at centre spacing only, other depth passed | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Near zero at centre spacing and direction unresolved at published depth | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/station_branch_replay.py`, `python -B tests/adaptive_worker_test.py`, `python -B tests/station_joint_test.py`.*

The ⟨n⟩ newly passing pairs were all at the interior proxy of stage 23 label ⟨n⟩. All ⟨n⟩ newly flagged pairs came from the interior proxy of stage 23 label ⟨n⟩. ⟨n⟩ had a refinement change at least as large as the effect at both depths, one was near zero at both and one mixed these reasons. Of the ⟨n⟩ pairs, ⟨n⟩ passed both layer settings, ⟨n⟩ failed both screens, and ⟨n⟩ changed classification. No passing pair reversed direction across depth hypotheses. The additional layer raised the sum of active cells across ten baseline grids from ⟨n⟩ to ⟨n⟩ per depth assumption. The larger passing count alone does not establish improved accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/station_branch_replay.py`, `python -B tests/adaptive_worker_test.py`, `python -B tests/station_joint_test.py`.*

Each branch receipt includes stats.branches.postStartCounts for the selected ring. It counts screen outcomes separately per contrast for the 16 nonzero times at the current depth and grid. These are single-run counts, distinct from the paired benchmark above. The viewer reruns comparisons when the layer choice changes. The atlas replay exercised the new grid option directly before the summary field was added. Run python -B adaptive_worker_test.py for switching, cancellation, summary recomputation and restoration on both offline pages. Run python -B station_joint_test.py for comparison with a separate lattice including the extra layer on the masked synthetic example.

### Automatic comparison across two layer settings

In a spacing-based route trial, enable Check branches on both grids. This optional mode runs up to 24 solves sequentially in one cancellable worker. The original trajectory stays on display. The second grid adds one face layer. Both grids use the selected depth, identical loss scenarios and the same source station. Each grid checks branch contrasts against uniform subdivision and a halved time step. Switching the option off restores the individual controls.

The record marks pairGrids and stores stats.gridPair. A layer limit, identical grids, different time grids, missing sensitivity checks or insufficient additional work budget leave the comparison UNKNOWN. When available, each frame stores the extra grid's signed effects and paired status in gridPair. The summary counts the 16 observations after the initial state separately for each effect.

- AGREES requires both screens to pass with matching nonzero direction. It does not require matching magnitudes.
- GRID_DEPENDENT means only one screen passed or the two passing directions differ.
- UNRESOLVED means neither screen passed.
- UNKNOWN means evidence was unavailable. No unsupported numeric comparison is substituted.

Run node station_layer_test.js for direction reversal, near-zero, one-sided pass and missing evidence. Run python -B adaptive_worker_test.py for rapid switching, identical-grid abstention, restoration and framewise equality with the separate calculations on both offline pages. The test polling allowance was raised from ⟨n⟩ to ⟨n⟩ nominal seconds for the additional solves.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`.*

Run python -B station_pair_test.py for the two stage 23 interior proxy sites where the previous two-depth replay changed classifications. Across four effects and ⟨n⟩ nonzero times per site, the paired worker reproduced ⟨n⟩ newly passing pairs at numeric label ⟨n⟩ and ⟨n⟩ newly flagged pairs at label ⟨n⟩. Each transition produced a grid-dependent flag at one or both depths. Each site also had ⟨n⟩ pairs passing on both grids at both depths. The viewer reports one depth at a time. These sites were selected from prior results. This is a regression check, not independent biological validation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_pair_test.py`.*

### Four-way assessment at one source station

For a spacing-based trial with atlas scale evidence, select Check branches on both grids and then Include both depth assumptions. This opt-in comparison performs up to 48 sequential solves inside a cancellable worker. The original display keeps the chosen transport depth. The same source cells, spacing-based marks and expanded marks are reused at the alternate depth. Both depths require the same layer plan and number of time steps. Only the third pitch may vary. No averaging over hypotheses is performed.

The sensitivity record stores stats.sensitivity.depthPair with alternate spacing, comparison availability, alternate statistics when computed, and counts after the initial frame. If paired evidence is unavailable, the displayed calculation remains usable and the joint assessment is UNKNOWN. Reasons include identical depths, mismatched layer plans or time grids and unavailable refinement checks. For each available contrast the frame's depthPair stores both alternate-depth effects, the maximum absolute change across depths on either grid in micromoles per litre, and a screen outcome.

- AGREES requires consistent sign and passing spatial and temporal checks in all four configurations.
- GRID_DEPENDENT and DEPTH_DEPENDENT indicate a change of pass status or a reversal between passing signs along the named axis. BOTH_DEPENDENT indicates changes on both axes.
- UNRESOLVED covers combinations where no configuration passes and all checks are present. UNKNOWN preserves missing evidence.

A consistent sign says nothing about agreement in magnitude. Neither the physical mapping nor a clinical probability follows from these comparisons. The numerical sensitivity record remains separate from the observation forecasting models.

Run node station_layer_test.js for sign, missing evidence and symmetry cases. Run python -B adaptive_worker_test.py for both offline pages, rapid mode changes, depth-order invariance, histogram verification and abstention on missing, identical or incompatible depth plans. Run python -B station_pair_test.py for the two previously selected stage 23 windows. The single combined job per window reproduced all ⟨n⟩ newly passing effects at label ⟨n⟩ and all ⟨n⟩ newly flagged effects at label ⟨n⟩. All 47 transitions carried a grid or combined dependence flag. Each window also retained 32 consistently negative pairs. The benchmark is a targeted regression on previously selected interior probes, not a fresh ten-window evaluation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/station_layer_test.js`, `python -B tests/adaptive_worker_test.py`, `python -B tests/station_pair_test.py`.*

### Route-by-time sensitivity map

Enable a spacing-based solver, Check branches on both grids and Include both depth assumptions. Once both depths and grids have comparable results, Route colours can display concentration or screen the loss, boundary, joint or interaction effect. The selected effect colors the route markers and a time-by-position chart. Columns follow route order at equal visual spacing. They are not physical distances. Rows cover the 17 observations from zero to one second. White outlines locate the current ring and time. The legend counts positions at the displayed time. Dark gaps are positions outside the fixed window.

The four-way worker reuses existing branch samples at every included route position. It makes no additional transport solves for the map. The receipt stores frame.routeScreen arrays in route order with null for out-of-window locations and stats.sensitivity.depthPair.routeCoverage for total positions, in-window positions and distinct in-window cells. A repeated position contributes another column and does not add an independent cell. A missing boundary branch disables its associated choices. If the four-way comparison is unavailable there is no map. The screen assesses numerical direction only. The chart's time coordinate is simulated transport time, not developmental age.

Changing the effect or time uses saved results. Changing the ring can recenter the window and change reflecting boundaries. A column in the original view and a new calculation centered on that column need not match. Branch status and the selected ring are checked for exact agreement within each window.

Run python -B adaptive_worker_test.py for both offline pages, time and effect changes, reversed depth order, and a clipped four-position probe with three in-window positions but two distinct cells. Run python -B station_pair_test.py for numeric labels ⟨n⟩ and ⟨n⟩ in stage 23 specimen 9226. At both separated interface probes all four effects agreed across grids and depths at all ⟨n⟩ nonzero times. The interior probes reproduced the earlier 32 gains and 15 losses in two-grid screening. These selected probes are not connected paths or independent biological observations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_worker_test.py`, `python -B tests/station_pair_test.py`.*

### Overlapping reflecting windows along a route

Choose 16 cells · compare overlapping windows in the route inspector. The selected position sets the first crop. Among axes longer than the crop, the solver chooses the largest route span in source indices, breaking ties in axis order. It shifts the cursor four source cells in either direction, clips the resulting windows to the volume and discards repeated origins. It does not search for additional origins. All distinct crops include the selected station. With no distinct alternative the comparison is UNKNOWN.

Each crop uses four subdivisions on every axis of each included source cell, a one-second synthetic trial, diffusivity 10 square micrometres per second, loss 0.10 per second in the selected region, and the sample-centre spacing hypothesis. The worker checks matching step counts and 17 observation times. At a route position shared by two or three crops, spread means maximum minus minimum concentration at the same source cell and time in micromoles per litre. Positions without two results have null spread. The route colors use the maximum spread over the trajectory as the upper limit. This range measures sensitivity to crop placement. A small range cannot exclude common bias from missing exterior tissue.

The route-window-comparison-1 record lists windowScopes in calculation order. Frames keep primary samples, neighborSamples and windowSpread in route order. stats.overlap includes per-position coverage, window work and mass residuals, and the first peak with zero-based position. The interface numbers positions starting at one. The spread uses the separate crops without averaging.

Run python -B station_overlap_test.py for both offline viewers. Three crops along a masked 24 by 4 by 4 synthetic domain matched separately assembled sparse calculations at all 17 times to absolute tolerance 1e-12 micromoles per litre. The peak spread was ⟨n⟩ micromoles per litre at one second at zero-based position ⟨n⟩. The largest absolute change from the full synthetic domain was also 0.01040642 at this precision. Equality in that example does not establish a bound. The test also distinguishes a single crop with unknown spread from three agreeing uniform fields and checks switching back to the spacing-based solver.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_test.py`.*

Run python -B station_overlap_atlas_test.py for the stage 23 specimen 9226 ordered route midpoints. The probes use existing 32-cell extracts, with route positions restricted to each extract. Numeric label ⟨n⟩ had ⟨n⟩ shared positions out of ⟨n⟩ and peak spread ⟨n⟩ micromoles per litre. Label ⟨n⟩ had ⟨n⟩ of ⟨n⟩ and peak spread ⟨n⟩. Both peaks occurred at one second. The test independently reconstructs coverage and ranges from returned samples. It does not provide full-specimen ground truth.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_atlas_test.py`.*

### Joined transport across overlapping windows

The Window view selector exposes a fresh solve on the rectangular union. Each shared source cell contributes once. Internal crop edges allow transport while the new outer boundary reflects. The original crops remain available. A joined calculation above the work limit returns UNKNOWN and leaves individual results intact. Differences require matching step counts. A null difference means unavailable.

For each saved time, frame.union.samples follows route order and maxCropChange gives the largest absolute difference from any covering crop in micromoles per litre. amountAttomoles is the amount remaining in the joined grid. One attomole equals ten to the power minus eighteen moles. The final signed balance residual uses the same unit.

Run node station_union_test.js for alignment and rejection tests. Run python -B station_overlap_test.py for the independent synthetic comparison across both viewers. All ⟨n⟩ joined snapshots matched the full synthetic calculation within 1e-12 micromoles per litre for route samples and ⟨n⟩ attomoles for total amount. The budget example uses three windows on a ⟨n⟩ by ⟨n⟩ by ⟨n⟩ grid.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/station_union_test.js`, `python -B tests/station_overlap_test.py`.*

Run python -B station_overlap_atlas_test.py for the two atlas extracts above. Each joined grid had ⟨n⟩ active subcells. Peak changes from the separate crops were ⟨n⟩ and ⟨n⟩ micromoles per litre for labels ⟨n⟩ and ⟨n⟩ respectively. Absolute final balance residuals were below one billionth of the initial amount. These results test boundary sensitivity with synthetic inputs. They establish neither convergence on the whole specimen nor biological accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_atlas_test.py`.*

### Sensitivity to adding surrounding tissue

The overlapping windows mode expands the joined domain by two source cells on every face where the input permits. This choice is a numerical experiment. It has no calibrated biological length. The expanded solve uses the original labels, exclusions, spacing, uniform subdivision and reflecting boundary rule. It can introduce new loss regions as well as moving the boundary. The difference combines both effects.

Select Expanded concentration or Change after expansion. For matching time steps, frame.expanded.change is the absolute difference from the joined field in micromoles per litre. Positions without a baseline have null change. stats.overlap.expanded records the actual box, covered and added route positions, peak and work parameters. The per-solve work limit can leave expansion UNKNOWN while the joined result remains available.

Run python -B station_overlap_test.py for both viewers. The ⟨n⟩ by ⟨n⟩ by ⟨n⟩ synthetic expansion added four positions. Against independent sparse solutions on both domains, expanded samples and absolute changes matched within 1e-12 micromoles per litre across 17 times. Peak change reached ⟨n⟩ micromoles per litre at one second. A separate ⟨n⟩ by ⟨n⟩ by ⟨n⟩ example checks refusal under the work limit.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_test.py`.*

Run python -B station_overlap_atlas_test.py for the stage 23 extracts. Both expanded grids measured 20 by ⟨n⟩ by ⟨n⟩ cells with ⟨n⟩ active subcells over 32 steps. Label ⟨n⟩ coverage rose from ⟨n⟩ to ⟨n⟩ of ⟨n⟩ positions and label ⟨n⟩ from ⟨n⟩ to ⟨n⟩ of ⟨n⟩. Peak absolute changes were ⟨n⟩ and ⟨n⟩ micromoles per litre respectively. The atlas check reconstructs coverage and differences from returned fields. A single expansion cannot bound truncation error or demonstrate physiological validity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_atlas_test.py`.*

### Successive domain changes

Select Second expansion step in Window view. The calculation uses the joined box, then one and two additional source cells on each available face, clipped at input boundaries. It requires three distinct boxes and equal step counts. Only positions in the joined domain enter the comparison. The map shows the absolute change between the last two solves at the selected time. The counts compare each position's maximum absolute changes over ⟨n⟩ snapshots for the first and second expansions. These maxima can occur at different times.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

The sensitivity record uses null outside common coverage. It calls a peak difference unresolved within 128 times the distance from one to the next larger double precision number, scaled by the initial one micromole per litre. This heuristic screens tiny numerical differences. It provides no bound on accumulated numerical error. Missing comparisons remain UNKNOWN. The extra solve runs only when the outer solve can be compared to the joined domain.

Run python -B station_overlap_test.py to reproduce independent sparse comparisons for all three domains, an outer-layer-only change that increases sensitivity, and a clipped duplicate box that must remain unknown. Run python -B station_overlap_atlas_test.py to recompute the trends from atlas samples. Stage 23 label ⟨n⟩ yielded ⟨n⟩ smaller and ⟨n⟩ unresolved changes. Label ⟨n⟩ yielded ⟨n⟩ smaller, ⟨n⟩ larger and ⟨n⟩ unresolved. At zero-based position ⟨n⟩ for label ⟨n⟩, successive peaks rose from ⟨n⟩ to ⟨n⟩ micromoles per litre. This counterexample precludes claiming uniformly shrinking changes. It does not establish numerical divergence or a biological effect.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

### Time integration check for the larger second change

Run python -B station_domain_reference_test.py and python -B station_overlap_atlas_test.py. The latter now requires SciPy and computes a separate reference in memory for all three boxes on both extracts. All comparisons use 17 observation times over one second. Concentrations and absolute differences below are in micromoles per litre.

The reference uses uniformization of the fixed spatial operator. With generator A (diffusion and linear loss per second) and rate r at least the largest outgoing rate, the update I + A/r retains missing neighbour probability at reflecting faces. Loss removes probability. Weight repeated updates by Poisson probabilities with mean r times elapsed seconds. Starting at unit concentration, omitted series terms contribute at most the omitted probability in exact arithmetic, targeted below 1e-16. This excludes floating point error. The implementation accepts fully occupied boxes with two tissue codes only. ⟨n⟩ axis-aligned two-tissue examples agreed with direct matrix exponentials to within 7e-16.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

The browser used 32 split steps. A separate array implementation used 64 split steps. Across all originally covered route positions, boxes and times, the maximum absolute discrepancy against uniformization fell from ⟨n⟩ to ⟨n⟩ for label ⟨n⟩ and from ⟨n⟩ to ⟨n⟩ for label ⟨n⟩.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

At label ⟨n⟩, zero-based position ⟨n⟩, the first and second peak changes were respectively ⟨n⟩ and ⟨n⟩ in the browser, ⟨n⟩ and ⟨n⟩ at 64 steps, and ⟨n⟩ and ⟨n⟩ under uniformization. The ordering survives this time integration check. Absolute sample errors elsewhere exceed these differences, so this conclusion relies on direct paired comparisons. The reference shares the spatial lattice, input labels and hypothetical rates. Spatial convergence, the source of the change and biological relevance remain unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

### Spatial refinement at fixed tissue labels

Run python -B station_domain_reference_test.py, python -B station_overlap_atlas_test.py and python -B station_overlap_test.py. The first compares three directions and three subdivision counts against reflecting chain matrix exponentials (maximum observed difference ⟨n⟩). The second uses uniformization at fixed observation times and source-cell volumes. The third checks the viewer disclosure. All concentration differences here use micromoles per litre.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`, `python -B tests/station_overlap_test.py`.*

At stage 23 label ⟨n⟩, zero-based position ⟨n⟩, the following are maxima over ⟨n⟩ observations. Each column compares two boxes at the same resolution.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`, `python -B tests/station_overlap_test.py`.*

| Subdivisions per source axis | First expansion | Second expansion |
|---|---:|---:|
| 2 | ⟨n⟩ | ⟨n⟩ |
| 4 | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ |
| 20 | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`, `python -B tests/station_overlap_test.py`.*

Each retained walk crosses at most one subcell face per jump. The local calculation includes the maximum retained jump count in every direction, rounded outward to whole source cells and clipped at the actual reflecting boundaries. It matched all three full boxes at eight subdivisions for this position within 2e-15. Only this position was evaluated at ⟨n⟩ and ⟨n⟩. The attempt at 32 exceeded the reference rate limit of 32 inverse seconds. The series tail criterion excludes floating point error, which matters for differences this small.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`, `python -B tests/station_overlap_test.py`.*

The second change remained larger, but its magnitude fell about ⟨n⟩-fold from four to twenty subdivisions. Across the entire shared route the maximum absolute concentration difference between grids grew from ⟨n⟩ to ⟨n⟩ for label ⟨n⟩ and from ⟨n⟩ to ⟨n⟩ for label ⟨n⟩ when comparing two versus four and then four versus eight subdivisions. These are distinct measurements. Neither uniform spatial convergence nor a continuum effect follows. Subdividing labels adds no anatomical observations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_atlas_test.py`, `python -B tests/station_overlap_test.py`.*

### Interactive spatial resolution comparison

In the overlapping windows solver, select Spatial resolution change under Window view. The worker repeats the joined calculation with two subdivisions per axis instead of four, holding source geometry, tissue labels, mask, reflecting faces, duration and time steps fixed. The extra solve uses one eighth as many active subcells. The ring readout lists both parent means and their absolute difference in micromoles per litre. The color range uses one maximum over all ⟨n⟩ frames. Uncovered positions remain null. This is a numerical sensitivity display. It cannot bound the error or establish physiological accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_station_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

The joined frame records coarseSamples and gridChange in route order. The spatial record under stats.overlap.union includes the matched step count, subdivisions, coarse active count, balance residual in attomoles and peak with zero-based position. For the stage 23 extracts at 32 steps, browser peaks at one second were ⟨n⟩ micromoles per litre for label ⟨n⟩ at displayed position ⟨n⟩ and ⟨n⟩ for label ⟨n⟩ at displayed position ⟨n⟩. These finite-step results differ slightly from uniformization above.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/adaptive_station_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

Run python -B adaptive_station_test.py for mixed grid checks, python -B station_overlap_test.py for the masked synthetic comparison and both viewers, and python -B station_overlap_atlas_test.py for the two extracts. The latter compares joined coarse samples to the independent array implementation at matched time steps within 1e-12 micromoles per litre.

### Finer reference at the selected ring

Spatial resolution change also displays the selected parent mean at two, four and eight subdivisions per axis for the current frame. In this view the route colors use the matched-step two-grid comparison. The Fine grid change view below displays the finer comparison at all sampled positions. The reference uses continuous-time uniformization on the joined domain with the same source mask, hypothetical loss and spacing. A truncated Poisson sum approximates each mean at 17 times from zero to one second. Each retained jump crosses at most one face. The worker includes that many subcells around the parent in each direction, clipping at the joined boundary. Missing neighbors reflect.

The geometric upper estimate for the omitted weight at one second targets ⟨n⟩ and excludes floating point error. The worker skips the reference above a rate of 32 per second, a local box of one million subcells or a combined 30 million subcell visits across all terms and levels. The probe under stats.overlap.union.spatial records UNKNOWN and a reason when unavailable. Otherwise values are ordered by level and then time, point uses zero-based joined coordinates, and plans records the retained jump counts and local boxes.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_probe_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

Run python -B station_probe_test.py for masked full matrix exponential comparisons and limits, python -B station_overlap_test.py for both viewer states, and python -B station_overlap_atlas_test.py for full-box comparisons. Both stage 23 midpoint examples agreed with full uniformization within 2e-14 micromoles per litre across all three resolutions and ⟨n⟩ frames. At one second, label ⟨n⟩ gave approximately ⟨n⟩, ⟨n⟩ and ⟨n⟩ micromoles per litre. The second difference exceeds the first. No convergence or physiological accuracy follows.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_probe_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*


### Shared fine-grid route calculation

Select Fine grid change under Window view to see the absolute difference between four and eight subdivisions per axis. Colors use a single maximum over sampled positions and all 17 times. The denominator in the viewer counts the entire route. The sampled subset may omit positions outside the joined box and positions that exceed the work limit. A missing sample has no fine-grid color.

The worker starts with the selected ring and considers positions in increasing route-index distance, earlier index first on ties. It adds a position if the bounding box including the required walk halo at each resolution fits the existing limits. A skipped position does not prevent later additions. Repeated source cells share computation. This greedy selection does not maximize coverage. The probe record maps each route index through slots to a unique cell or null. Read byLevel in level, cell, then time order. The original values field retains the selected ring series.

Run python -B station_probe_test.py for masked matrix exponentials, repeated positions and budget exclusions. Run python -B station_overlap_test.py for both offline viewers, including a 24-position synthetic route. Run python -B station_overlap_atlas_test.py for full-box checks. With the original rectangular calculation, in the stage 23 midpoint examples label ⟨n⟩ covered ⟨n⟩ of ⟨n⟩ joined positions (⟨n⟩ total), and label ⟨n⟩ covered ⟨n⟩ of ⟨n⟩ (⟨n⟩ total). All sampled values matched full uniformization within 2e-14 micromoles per litre. The sampled peak differences were ⟨n⟩ and ⟨n⟩ micromoles per litre respectively. An unsampled position may have a larger difference. These comparisons use synthetic transport parameters.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_probe_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*


### Shrinking the fine-grid calculation to reachable cells

Each jump moves through at most one face. For each spatial resolution the worker starts with the bounding box of selected subcells and retains surrounding subcells within the maximum jump count, measured by the sum of the three axis distances to that box. Physical boundaries clip this region. The worker stores contiguous row segments and drops one outer distance layer per update. Neighbors needed by an update therefore remain available from the preceding layer. The distance ignores internal obstacles, which can only reduce reachability.

For each level, cells counts the initial packed storage and visits counts initialization plus subsequent subcell updates including masked slots. The worker checks both against the planned counts. The work field sums visits across levels. These counts exclude planning, sampling and display overhead and do not measure elapsed time. Each batch allows one million subcells per level and thirty million combined visits.

Run python -B station_probe_test.py for independent distance counts, masked matrix exponentials and budget checks. Run python -B station_overlap_test.py for the offline viewers and python -B station_overlap_atlas_test.py for the stage 23 midpoint extracts. Label ⟨n⟩ covered ⟨n⟩ of ⟨n⟩ joined positions with ⟨n⟩ visits. Label ⟨n⟩ covered ⟨n⟩ of ⟨n⟩ with ⟨n⟩ visits. The previous rectangular calculation covered ⟨n⟩ and ⟨n⟩ respectively. All new sampled series agreed with the full-box reference within 2e-14 micromoles per litre. Both sampled peaks were about ⟨n⟩ micromoles per litre. The larger sampled peak for label ⟨n⟩ illustrates why limited coverage can miss the largest grid differences.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_probe_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*


### Fine-grid coverage across batches

The worker now starts at the selected ring and then starts each additional batch at the first unsampled position inside the joined domain. Each batch reads the same original mask and labels. A shared parent is computed once even if multiple positions refer to it. The worker retains the original ring series and combines the sampled series by route index. Outer positions outside the joined grid remain unavailable.

The four-batch ceiling is an engineering choice. The existing per-batch limit permits up to 120 million subcell visits in total. More batches can increase latency. The probe record stores work summed across batches, per-batch anchors, offsets, unique parent counts and visits, and the originating batch on each plan. The coverageStatus field describes positions inside the joined grid only. COMPLETE means every eligible position was sampled. PARTIAL preserves a reason and null slots. A failed initial probe remains UNKNOWN.

Run python -B station_probe_test.py for dispersed positions, a batch-limit case and duplicate handling. Run python -B station_overlap_test.py for the coverage readout. Run python -B station_overlap_atlas_test.py to check every sampled series against independent full-volume calculations at all 17 times and three resolutions. Label ⟨n⟩ required three batches and ⟨n⟩ visits for ⟨n⟩ of ⟨n⟩ joined positions (⟨n⟩ in the extract). Label ⟨n⟩ required two batches and ⟨n⟩ visits for ⟨n⟩ of ⟨n⟩ (⟨n⟩ in the extract). The peak change between four and eight subdivisions for label ⟨n⟩ increased from ⟨n⟩ to ⟨n⟩ micromoles per litre when the remaining positions were included. These results concern synthetic transport within two extracts.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_probe_test.py`, `python -B tests/station_overlap_test.py`, `python -B tests/station_overlap_atlas_test.py`.*

### Source route beyond the joined window

Select Source route · fine grid under Oxygen solver. This separate calculation uses the input volume and its exclusions. Colors show concentration at the finest available resolution. The ring reports the three actual subdivision counts. See the stage 13 fallback below. Each frame uses the original route order, with null outside sampled coverage. The source-route-probe-1 result stores source coordinates, the copied box origin and dimensions, assumed spacing, the selected position and probe series. The source volume can itself be a cropped extract. Its outer faces reflect. Values near those faces may differ from results on a larger specimen.

The viewer copies a box enclosing the route with up to 48 extra source cells on each available face. Each retained walk must fit inside that margin or the worker rejects the result. Positions nearer the physical input edge use the actual edge. Work is bounded by eight sequential batches of at most 30 million subcell visits each and one million packed subcells per resolution per batch. Copies above eight million source cells are refused. These are engineering limits. A partial result reports its coverage and reason. This mode uses the same synthetic parameters as the joined calculation. The boundary location changes, so the series are kept separate.

Run python -B station_source_route_test.py for the two stage 23 specimen 9226 extracts. Label ⟨n⟩ covered ⟨n⟩ of ⟨n⟩ positions in four batches with ⟨n⟩ visits. Label ⟨n⟩ covered ⟨n⟩ of ⟨n⟩ in three batches with ⟨n⟩ visits. All ⟨n⟩ positions at 17 times and three resolutions matched the separate array implementation within 2e-14 micromoles per litre. Both implementations use uniformization and share the input assumptions. These are numerical checks on two 32-cell-per-axis extracts. They do not establish whole-specimen coverage, spatial convergence or clinical accuracy. Run python -B station_overlap_test.py for both viewers and switching between modes.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_source_route_test.py`, `python -B tests/station_overlap_test.py`.*

### Extended source route on the original specimen

Choose Extended source route under Oxygen solver for up to 24 sequential batches. The standard source mode retains eight. The extended ceiling permits 720 million subcell visits in total, with the same per-batch and source-copy limits. Coverage can still be partial. The batch limit appears in the trial metadata. Both options keep the same underlying transport parameters and boundaries.

Run python -B station_specimen_test.py from the project root. This check reads the pinned stage 23 specimen 9226 into memory, takes the selected comparison path in each of two contact sections, and passes the original ⟨n⟩ by ⟨n⟩ by ⟨n⟩ volume to the browser solver. The worker uses bounded context around the routes. It does not evolve every specimen cell.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_specimen_test.py`.*

| Numeric label | Standard coverage | Extended coverage | Extended batches | Extended visits | Standard / extended seconds |
|---|---:|---:|---:|---:|---:|
| ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ |
| ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ / ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_specimen_test.py`, `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_test.py`.*

Times are individual headless browser observations from solver invocation through worker response. They exclude fetching, decoding, route construction and drawing. The standard run preceded the extended run. Timing can vary with hardware, worker reuse and load.

All overlapping standard and extended series agreed exactly in this run. A separate array calculation with masked reflecting faces checked ⟨n⟩ and ⟨n⟩ positions respectively, including batch anchors, section endpoints and a largest crop discrepancy. At those positions all three grids and ⟨n⟩ frames agreed within 2e-14 micromoles per litre. The check shares input geometry and the uniformization method. Run python -B station_domain_reference_test.py for an isolation check with a masked barrier. Run python -B station_overlap_test.py for switching solver modes in both viewers.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_domain_reference_test.py`, `python -B tests/station_overlap_test.py`.*

At eight subdivisions per axis, comparing the 32-cell midpoint extracts to the source calculation over matched positions and times gave maximum absolute changes of 4.8671e-7 micromoles per litre for label 114 and 1.9995e-13 for label 68. These observations apply to two sections and synthetic transport. They do not establish anatomical connectivity beyond the selected paths, biological accuracy or clinical validity.


### Source transport on Carnegie stage 13 specimen 836

Source route and Extended source route request two, four and eight subdivisions per axis. If the initial probe cannot fit the rate or work limit, the worker retries the entire route with one, two and four. It never combines different resolution sets across batches. Partial coverage at eight stays partial. If four also fails, no field is returned. Overlapping-window comparisons still require their stated levels.

Read stats.probe.levels before interpreting byLevel or the frame samples. Samples use the last level. On fallback stats.probe.fallback records the requested finest count and the reason. Neither set establishes convergence. A source cell has different physical dimensions in the two reconstructions, so equal subdivision counts do not imply equal spacing.

Run python -B station_specimen_test.py --stage13 to check the pinned ⟨n⟩ by ⟨n⟩ by ⟨n⟩ source volume. The test uses the contact path from numeric label ⟨n⟩ to ⟨n⟩ restricted to labels ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩. It evaluates the selected experimental paths inside sections 41 and 42. The assumed centre spacings are approximately ⟨n⟩, ⟨n⟩ and ⟨n⟩ micrometres. The eight-subdivision reference exceeds the rate limit of 32 inverse seconds. At the reduced levels both standard and extended modes returned ⟨n⟩ of ⟨n⟩ positions for label ⟨n⟩ in three batches and ⟨n⟩ of ⟨n⟩ for label ⟨n⟩ in one batch. The separate masked array calculation matched five and three selected positions respectively at all 17 times and all three levels within 2e-14 micromoles per litre. This is a numerical comparison on reconstructed labels with synthetic parameters. The two stages represent different specimens. No matched vessel identity, transport trajectory across development or physiological rate has been established.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/station_specimen_test.py`.*

Run python -B station_overlap_test.py to check fallback disclosure and refusal when both grids exceed the limit in both viewers. Run python -B station_specimen_test.py without arguments for the stage 23 regression.

### Shared-name evidence across specimens

In Compare specimens, load the two authorized label volumes, choose Unique palette matches and select a shared name. The evidence panel lists the local label number, occupied cell count, mapping policy and palette support separately for each file. Compare shared boundaries counts contacts with other unambiguous shared names. A neighbor button keeps the selected candidate in teal and shows the neighbor in amber. Restore full volumes returns to the original selection. Switching to numeric-only mapping on the conflicting dictionaries clears the candidate panel.

Run python -B correspondence_test.py to reproduce the stage 13 specimen 836 and stage 23 specimen 9226 comparison. The check uses the same decoder and palette hypotheses as the viewer and separately counts adjacent unequal labels along each grid axis. All displayed original face counts matched across ⟨n⟩ shared-name candidates and ⟨n⟩ pairs touching in at least one grid. These are cell faces, not physical areas. Different resolutions and segmentation conventions limit interpretation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/correspondence_test.py`.*

The viewer's sampling and smoothing checks preserved the original contact pattern in 16 of those 17 pairs. The allantois and surrounding mesenchyme and mesentery candidate pair was sensitive. ⟨n⟩ pairs appeared only under perturbation, involving heart lumen and liver, heart lumen and oesophagus, and neural canal and notochord. Sampling can skip intervening tissue. These observations concern reconstructed label grids only. They do not identify biological connections or establish cross-stage equivalence. Run python -B label_stack_test.py for the synthetic viewer regression.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/label_stack_test.py`.*

### Whole-label shape in Compare specimens

Select a shared name to display the three principal spreads for each specimen. The calculation treats every occupied cell of that label as a uniformly filled rectangular solid. It uses the relative spacing inferred from the bounding box with endpoints assumed to be sample centers. Without valid spacing the measurement stays unknown even when the renderer uses equal edges.

For each label, compute the population covariance of cell centers. Add one twelfth of each squared cell edge to the corresponding diagonal to include the interior of the cell. Take square roots of the three eigenvalues, order them from longest to shortest and divide each by the longest. The resulting ratios have no units. A cube yields three ones. A thin sheet has a small third ratio. This measurement includes disconnected fragments and is sensitive to segmentation and relative spacing. It does not estimate physical lengths, growth, tissue identity or anatomical orientation. Different shapes can share these ratios.

Run python -B candidate_shape_test.py for 61 comparisons including axis permutations, reflection, global scaling, single cells and an analytic rectangular solid, plus a missing-spacing viewer check. Run python -B correspondence_test.py to compare the displayed ratios for both pinned volumes with separately accumulated raw moments and a symmetric eigenvalue solver. All ⟨n⟩ triples agreed to absolute tolerance 1e-9. Run python -B label_stack_test.py for the synthetic viewer regression.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/candidate_shape_test.py`, `python -B tests/correspondence_test.py`, `python -B tests/label_stack_test.py`.*

Under the unique palette hypothesis, the liver candidate gave ratios of ⟨n⟩, ⟨n⟩, ⟨n⟩ in specimen 836 and ⟨n⟩, ⟨n⟩, ⟨n⟩ in specimen 9226. The myocardium candidate gave ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩, ⟨n⟩, ⟨n⟩ respectively. The specimens are separate individuals.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/candidate_shape_test.py`, `python -B tests/correspondence_test.py`, `python -B tests/label_stack_test.py`.*

### Sensitivity of principal spreads to sampling and segmentation

In Compare specimens, choose a shared name, compare boundaries and run Test sampling and smoothing. The panel reports the middle and shortest principal spreads relative to the longest. For each ratio the range spans the original shape, all eight parity offsets retaining every second cell in three directions, and one separate smoothing pass on the original grid. Each coarse sample represents a solid cell with doubled spacing on each axis. The coarse boxes can extend past the original edges. Smoothing replaces an interior label only when at least four of its six face neighbors agree. Background can win. The original data remain unchanged.

The comparison says A lower or B lower only when that specimen's entire tested range falls below the other by more than ⟨n⟩ in unitless ratio. Smaller separations count as overlap or tie. This numerical tolerance is a display convention. Missing spacing, a missing label in any offset or smoothing pass, or a failed shape calculation leaves ordering unknown. These ranges are sensitivity checks on two finite grids. They have no statistical confidence level.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/correspondence_test.py`, `python -B tests/candidate_shape_test.py`.*

With specimen 836 in A and 9226 in B under the unique palette hypothesis, ⟨n⟩ ratios were lower in A, ⟨n⟩ lower in B and ⟨n⟩ overlapped or tied. These 28 comparisons cover 14 candidate names. For the liver candidate the shortest ratio ranged from ⟨n⟩ to ⟨n⟩ in A and ⟨n⟩ to ⟨n⟩ in B. For the myocardium candidate the corresponding ranges were ⟨n⟩ to ⟨n⟩ and ⟨n⟩ to ⟨n⟩. Persistent separation under these particular perturbations cannot establish tissue equivalence, developmental growth or population differences.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/correspondence_test.py`, `python -B tests/candidate_shape_test.py`.*

Run python -B correspondence_test.py to independently reconstruct the ranges from the two pinned volumes with array slicing, sorted neighbor votes, raw moments and a symmetric eigenvalue solver. All displayed range endpoints agreed within 1e-9 in unitless ratio. Run python -B candidate_shape_test.py for disappearing labels, ties, reversal and synthetic shapes.

### Mapping occupied cell centers while withholding the selected label

In Compare specimens select a shared name and choose Test alignment without the selected label. One scan computes both directions for each candidate, cached until the input or mapping changes. Each candidate gets a separate similarity transform using all other shared centers with equal weight. Each training set is centered and scaled by its root mean square radius before fitting a proper rotation. The baseline retains centering and uniform scaling but omits rotation. Both calculations use relative spacing. They are independent of camera controls and the displayed alignment.

For each occupied cell of the withheld label, map its center to the destination grid and count a hit when it lands inside the same named candidate there. Cells include their lower faces and exclude their upper faces. All source cells are in the denominator, including those mapped outside the grid. Multiple centers may land in one destination cell. These directional fractions measure center coverage. They cannot establish biological identity, equivalent tissue volume or a developmental trajectory. Missing spacing, fewer than three training centers or an ambiguous rotation leaves the comparison unknown.

Run node heldout_coverage_test.js for known rotations, displaced targets, exclusion of the target center, degeneracy and grid exits. Run python -B correspondence_test.py to recompute all 28 directions with separately accumulated centers, singular value decomposition and array indexing. With specimen 836 as A and 9226 as B under the unique palette hypothesis, all hit and outside counts matched. Relative to the baseline, rotation increased hits in ⟨n⟩ directions, decreased hits in ⟨n⟩ and tied in ⟨n⟩.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/heldout_coverage_test.js`, `python -B tests/correspondence_test.py`.*

For the liver candidate A to B, ⟨n⟩ of ⟨n⟩ centers landed in the label, versus ⟨n⟩ without rotation. B to A gave ⟨n⟩ of ⟨n⟩, versus ⟨n⟩ without rotation. Fitting other centers can reduce coverage of the withheld structure. The test shares the decoder, source grids and candidate mapping with the viewer.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/heldout_coverage_test.js`, `python -B tests/correspondence_test.py`.*

### Affine comparison on withheld label geometry

The alignment test also fits a three-dimensional affine map with directional scaling and shear to the same training centers. The selected candidate is excluded from both fits. Direction A to B and direction B to A use separate least-squares fits. The maps need not be inverses. The calculation uses the same half-open grid cells, relative spacing, target membership and denominator as the uniform-scale rotation test. The displayed difference is affine coverage minus rotated uniform-scale coverage in percentage points. Neither alignment is automatically preferred or applied to the displayed anatomy.

The affine fit uses centered, radius-normalized training coordinates and twice-orthogonalized columns followed by back substitution. At least four training labels are needed. A column residual at or below 1e-8 times the square root of the training count leaves the fit unknown. A nonfinite determinant or determinant at or below 1e-8 times the larger of one and the cubed Frobenius norm of the normalized linear map also leaves it unknown. These numerical guards reject reflection and near collapse. They do not guarantee biologically plausible deformation.

Run node heldout_coverage_test.js for known shear and stretch, missing dimensions, mirrored targets, grid exits and repeated input objects. Run python -B correspondence_test.py to compare normalized matrices against independent least squares and recompute contact with the destination labels. For the two pinned specimens under the unique palette mapping, all ⟨n⟩ matrices agreed within 1e-10 per entry and all hit and outside counts matched. Relative to the rotated uniform-scale fit, affine coverage increased in ⟨n⟩ directions, decreased in ⟨n⟩ and tied in ⟨n⟩. For the liver candidate from specimen 836 to specimen 9226 the affine fit put ⟨n⟩ of ⟨n⟩ centers inside the target and ⟨n⟩ outside the destination grid. The rotated uniform-scale fit placed ⟨n⟩ inside the target and none outside the grid. These differences describe the two volumes and the tested mappings only.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/heldout_coverage_test.js`, `python -B tests/correspondence_test.py`.*

### Local correction of withheld geometry

The alignment test also evaluates a spatially varying correction to the rotation and uniform scale. It uses the same training labels as the other methods and excludes the selected label. Coordinates are normalized by each training set's root mean square radius. Each training center contributes its residual vector after rotation, multiplied by a common gain and a distance weight. At normalized source distance r below one the weight is (1 − r²)². Elsewhere it is zero. The weight radius of one and the slope target of 0.75 are experimental choices. No parameters were selected from the withheld label.

The weight has maximum absolute radial derivative ⟨n⟩ divided by (3 times the square root of ⟨n⟩). Multiply this by the sum of the residual lengths to obtain an upper bound on the unscaled displacement slope. The common gain is one when the bound is at most 0.75 and otherwise 0.75 divided by that bound. In exact arithmetic, for any pair of normalized points at distance d, rotation preserves d and the correction can reduce it by at most 0.75d. Their mapped distance is therefore at least 0.25d before conversion to destination grid units. This argument applies to the continuous map. Rounding to cells can still put several centers in one cell. Forward and reverse fits need not be inverses.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/heldout_coverage_test.js`, `python -B tests/correspondence_test.py`.*

Run node heldout_coverage_test.js for compact support, opposing displacements, slope checks and rigid controls. Run python -B correspondence_test.py for a separate computation using pairwise squared distances and a singular value decomposition. All local hit and outside counts matched in ⟨n⟩ directions. On the liver candidate from specimen 836 to 9226 the local correction placed ⟨n⟩ of ⟨n⟩ centers inside the target compared with ⟨n⟩ after uniform scaling and rotation. In reverse the counts were ⟨n⟩ and ⟨n⟩ of ⟨n⟩. These are occupied-center comparisons under candidate name mappings. Neither the numerical slope constraint nor a higher coverage fraction establishes tissue identity or a physical model of development.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/heldout_coverage_test.js`, `python -B tests/correspondence_test.py`.*

### Local correction radius sensitivity

The withheld alignment test keeps the original unit radius and also evaluates half and double that radius. Distances are expressed in units of the source training centers’ root mean square distance from their mean. For each radius divide distance by radius before evaluating the weight and divide the slope estimate by radius before selecting the gain. Thus the neighborhood and the allowed gain change together. The same 0.75 displacement slope target applies to all three settings. The test reports all results without selecting a winner.

A reversal requires strictly more hits than the rotated uniform-scale baseline at one setting and strictly fewer at another. Equal counts alone do not qualify. In the two pinned specimens with the unique palette mapping, forward reversals included the allantois, heart lumen, neural canal and surrounding mesenchyme and mesentery candidates. In particular the heart lumen candidate lost coverage at half and unit radius and gained at double radius.

| Radius multiplier | Increased hits | Reduced hits | Unchanged |
|---|---:|---:|---:|
| 0.5 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 1 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 2 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/heldout_coverage_test.js`, `python -B tests/correspondence_test.py`.*

Run node heldout_coverage_test.js for synthetic support boundaries, slope checks and invalid settings. Run python -B correspondence_test.py to reproduce the 84 directional comparisons, including hit counts and grid exits, with independent distance and rotation calculations. These results share the source geometry and candidate mappings. The counts weight each direction equally and ignore change magnitude. They cannot validate a radius on unseen specimens.

### Matched sampling offsets and alignment

Run python -B phase_alignment.py with Node.js available to retrieve both pinned
Amira files in memory. Run node phase_alignment_test.js for offline controls.
Take every second sample along each axis with matching offsets in both grids.
Offset number equals horizontal parity plus twice vertical parity plus four
times depth parity. Recompute centers and refit with the evaluated label
excluded. Missing required labels leave effects unknown. Effects count local
correction hits minus rotation and scale hits at the default radius. Compare
signs across offsets because sample counts change.

Observed on stage 13 specimen 836 to stage 23 specimen 9226 and back with
⟨n⟩ shared palette candidates. The correction improved ⟨n⟩ to ⟨n⟩ of ⟨n⟩ directed
comparisons per offset, worsened ⟨n⟩ to ⟨n⟩ and tied ⟨n⟩ to ⟨n⟩. ⟨n⟩ changed sign,
including candidate myocardium in both directions. Reverse differences were
⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ samples. No direction was missing.
This covers ⟨n⟩ of ⟨n⟩ offset pairs on the same specimens. Anatomical identity
and generalization remain unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/phase_alignment.py`, `node tests/phase_alignment_test.js`.*

Stage 18 specimen 6524 has a ⟨n⟩ × ⟨n⟩ × ⟨n⟩ lattice above the decoder limit.
Its label image and material table also failed the contiguous occupied label
check in atlas_836_check.py. Resolve both before using it as a third specimen.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/phase_alignment.py`, `node tests/phase_alignment_test.js`.*

### Stage 18 specimen 6524 follow-up

Run python -B atlas_6524.py for an opt-in network audit and node slice_decode_test.js
for offline checks. The two version 2016-01 label files use the catalog and
transport limitations described in ATLAS_STREAM.md. Compressed inputs are
buffered in memory. The Amira decoder reuses one plane-sized byte buffer.
Each plane is compared by Secure Hash Algorithm 256-bit digest with the
corresponding Tagged Image File Format page. All ⟨n⟩ digests agreed twice
across ⟨n⟩ samples per run. Both formats derive from one specimen.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_6524.py`, `node tests/slice_decode_test.js`.*

The earlier contiguous occupancy check failed because index ⟨n⟩ is unoccupied.
Both representations retain the surrounding indices. The separate palette test
compares all ⟨n⟩ table positions including the empty slot before restricting
candidate indices to observed samples. Of ⟨n⟩ colored materials, ⟨n⟩ matched
table order and ⟨n⟩ matched declared identifiers within one intensity level
per color channel. Only ⟨n⟩ occupied indices had unique two-way color matches.
These are correspondence hypotheses. Tissue identity, spatial orientation
and predictive accuracy remain unverified. The browser decoder and its
allocation limit are unchanged.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_6524.py`, `node tests/slice_decode_test.js`.*

### Third-specimen alignment experiment

Run python -B intermediate.py to fetch the three pinned Amira label files in
memory. Run node intermediate_test.js for offline controls. The stage 18
candidate indices in intermediate.js come from atlas_6524.py. Each stage 18
grid takes every fourth sample on all three axes starting at the same offset
on each axis, testing four diagonal offsets of ⟨n⟩ possible combinations.
Endpoint grids remain full resolution. Steps come from the bounding box and
sample intervals, with relative scale fitted separately. Each fit excludes
the evaluated label and uses the remaining shared candidate centers.
Forward maps the endpoint to stage 18. Reverse maps stage 18 to the endpoint.
Each output triple counts source samples, rotation and scale hits, then hits
with the existing default local correction. Null means unavailable.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/intermediate.py`, `node tests/intermediate_test.js`.*

| Endpoint | Shared candidates | Directed comparisons | Strict gain all four | Strict loss all four | Gain and loss | Both methods zero throughout |
|---|---:|---:|---:|---:|---:|---:|
| Stage 13 specimen 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Stage 23 specimen 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/intermediate.py`, `node tests/intermediate_test.js`.*

The other four stage 23 directions include ties. Every direction was measurable.
For offsets zero through three the counts of losses, ties and gains were
(⟨n⟩,⟨n⟩,⟨n⟩), (⟨n⟩,⟨n⟩,⟨n⟩), (⟨n⟩,⟨n⟩,⟨n⟩), (⟨n⟩,⟨n⟩,⟨n⟩) for stage 13 and
(⟨n⟩,⟨n⟩,⟨n⟩), (⟨n⟩,⟨n⟩,⟨n⟩), (⟨n⟩,⟨n⟩,⟨n⟩), (⟨n⟩,⟨n⟩,⟨n⟩) for stage 23.
A zero-hit tie provides no positive evidence of alignment. The two comparisons
have different training sets and share a specimen. These are dependent
geometric checks across individuals. They cannot establish developmental
trajectories, tissue identity or superiority of either method. A follow-up
should separate out-of-grid projections from in-grid misses before adjusting
the fit. No browser import limits or alignment settings changed.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/intermediate.py`, `node tests/intermediate_test.js`.*

### Where zero-overlap projections landed

Run python -B intermediate.py. Each miss row gives four offsets, each containing
rotation with uniform scale followed by the default local correction. Triples
count samples outside the target grid, at numeric label zero and at a different
nonzero label. Counts plus hits must equal the source count. The same categories
appear in the browser comparison after testing coverage. Numeric zero does not
establish a biological boundary.

| Endpoint | Method | Zero-hit directions | Any outside | Entirely outside | Entirely other nonzero | Outside samples | Label zero samples | Other nonzero samples |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 13 | Rotation | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 | Local | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | Rotation | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | Local | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/intermediate.py`.*

The denominator includes only directions with no hits under either method
across all four offsets. Entirely outside is a subset of any outside.
Sample counts pool repeated projections across offsets and both directions.
Only one of ⟨n⟩ directions was wholly outside for each method. Grid clipping
alone cannot account for the remaining zero overlaps. In-grid misses still
permit orientation errors, label disagreement, displacement and sampling loss.
The next discriminating measurement is the distance from each projected point
to the nearest target label sample in relative grid units.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/intermediate.py`.*

### Distance to the nearest candidate sample

In the anatomy comparison, test coverage and choose Measure nearest label
distances. Interactive measurement is limited to 100,000 samples per selected
label per grid to bound the additional point arrays and search tree. This
limit is an engineering choice. The offline audit uses all samples in the
zero-overlap directions. Run python -B intermediate.py to reproduce it.
Each distance line gives the offset, name, direction and two summaries
(rotation, then default local correction). Each summary gives the source
count, count at most one diagonal away, median and 95th percentile using
the first sorted value reaching each cumulative fraction.

The query uses continuous projected centers, including those outside the
grid, and exact Euclidean distance to the closest matching target center.
The distance is divided by the square root of the sum of squared target
axis steps. One unit is a target cell diagonal. Ratios are dimensionless
and resolution dependent. This is a directed sample distance, with no
surface reconstruction or physical length inferred. A one-diagonal
threshold describes the grid and has no clinical meaning.

| Endpoint | Method | Direction and offset combinations | Samples pooled | Within one diagonal | Range of medians in diagonals |
|---|---|---:|---:|---:|---:|
| 13 | Rotation | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| 13 | Local | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| 23 | Rotation | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| 23 | Local | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/intermediate.py`, `node tests/intermediate_test.js`, `python -B tests/correspondence_test.py`.*

Only the 46 directions with zero hits throughout the four offsets under
both methods are included. Repeated samples and directions are dependent.
The large median distances warrant checking coordinate orientation and
label correspondence before modifying the fit. These counts cannot
distinguish true anatomical differences from registration error.

Run node intermediate_test.js for exhaustive nearest-point comparisons
and anisotropic grid controls. Run python -B correspondence_test.py to
compare both directions and both methods in the stage 13 and 23 browser
view against an independent SciPy calculation for the Allantois candidate.

### Coordinate handedness and label exchange controls

Run python -B handedness.py for the pinned three-specimen comparison.
Run python -B handedness_test.py for offline controls. The all-center
browser fit reports the reflected error alongside the existing rotation
error. Reflection stays out of the displayed transform. Each trial removes
one named center, centers and scales each remaining cloud by its root
mean square distance from its own mean, then fits a rotation with or
without first negating the first source coordinate. A fixed reflection
followed by arbitrary rotation spans the orientation-reversing orthogonal
transforms. Held-out errors are dimensionless distances in training radii.
A separate singular value decomposition reproduced each error and aggregate
root mean square score to absolute tolerance 0.000000001 on the same centers.

| Stages | Centers | Rotation error | Reflection and rotation error | Exchanges lowering error |
|---|---:|---:|---:|---:|
| 13 to 18 | ⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩ of ⟨n⟩ |
| 23 to 18 | ⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩ of ⟨n⟩ |
| 13 to 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/handedness.py`, `python -B tests/handedness_test.py`.*

Stage 18 ranges cover the same four diagonal sampling offsets. Each
exchange test withholds both centers, fits a proper rotation on the rest
and compares summed squared errors under both assignments. Count only
improvements above 0.000000001 in every tested offset. The neural tube
and thyroid gland exchange improved this score in both comparisons
involving stage 13. This exploratory screen tests many dependent pairs.
It provides no anatomical authority to rename tissues. Neither the
aggregate preference for rotation nor a planar tie establishes anatomical
laterality. Independent anatomical landmarks and source annotations remain
necessary before changing the mapping. No mapping or fit was changed.

### Three-stage center interpolation

Run python -B stage_bridge.py for the pinned catalog experiment and
python -B stage_bridge_test.py for offline controls. Restrict all three
specimens to the same ⟨n⟩ shared candidates. Withhold one candidate from
both fits. Align stages 13 and 23 separately to the other ⟨n⟩ centers of
stage 18 using translation, uniform scale and rotation. Compare the two
mapped endpoint centers and their equal-weight mean with the withheld
stage 18 center. Each error is a Euclidean distance divided by the root
mean square radius of the ⟨n⟩ stage 18 training centers. No physical
duration or growth rate is assigned to the stage numbers.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_bridge.py`, `python -B tests/stage_bridge_test.py`.*

| Stage 18 sampling offset | Stage 13 alone | Equal-weight mean | Stage 23 alone |
|---|---:|---:|---:|
| 0 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 1 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 2 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 3 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_bridge.py`, `python -B tests/stage_bridge_test.py`.*

Entries are root mean square errors across candidates. The mean beat
both endpoints at every offset for three candidates (liver, neural tube
and notochord). Stage 23 alone had the smallest aggregate error throughout.
Its error differs from the earlier handedness study because that comparison
used 38 centers. The equal-weight rule is retained only as a benchmark.

This reconstruction uses a later specimen and intermediate landmarks.
It cannot forecast an individual pregnancy. The offsets reuse specimens
and the same candidate labels. Changing the withheld intermediate center
in the synthetic test changed the score target while preserving estimates.
The browser orientation controls in label_stack_test.py also exercise an
ambiguous reflected fit and an asymmetric fit without changing the mapping.

### Forward relative shape benchmark

Run python -B stage_forward.py for the pinned catalog and python -B
stage_forward_test.py for offline controls. The loader computes candidate
centers for stages 13 and 18, fixes the shared names from those two stages,
and serializes both predicted shapes for each offset to immutable bytes.
It prints the Secure Hash Algorithm 256-bit digest before fetching stage 23.
The digest identifies these particular prediction bytes, with no claim of
portability across numerical libraries. A missing target candidate stops
scoring. No future label is used to shrink the comparison set.

Each cloud is centered and divided by its root mean square radius.
A proper rotation aligns stage 13 to stage 18 using the ⟨n⟩ observed candidates.
Persistence keeps stage 18 unchanged. Linear extrapolation adds the observed
displacement once to stage 18, then centers and normalizes again. This choice
assumes an equal step in stage index only. Neither model estimates growth,
elapsed days or absolute position. The stage 23 centers are independently
normalized for scoring. No transform is fitted to stage 23 predictions.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_forward.py`, `python -B tests/stage_forward_test.py`.*

| Stage 18 offset | Persistence error | Linear error | Pair distances improved by linear |
|---|---:|---:|---:|
| 0 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ |
| 1 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ |
| 2 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ |
| 3 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ of ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_forward.py`, `python -B tests/stage_forward_test.py`.*

Error is the root mean square difference over all unordered center distances
in dimensionless radius units. A pair improves if absolute error drops by
more than 0.000000001. Pair distances are insensitive to global reflection.
They share landmarks, and offsets reuse specimens. These are dependent
measurements. Linear extrapolation lost on aggregate in every comparison.
Retain persistence as a benchmark. Neither method is validated for care.

This is a retrospective test on three individuals. The stage 23 specimen
was examined in earlier experiments. The loader isolates the scoring data
within this run, but the specimen is not a previously unseen external test.

### Nonlinear forecast and directional control

Run python -B stage_nonlinear.py for the four frozen forecasts and
python -B stage_direction.py for an independent rerun with a derivative
check. Run python -B stage_nonlinear_test.py for offline controls.
These runs use the same 13 candidates and 78 pair distances per offset
as the forward benchmark. Stage 23 was previously examined. All four
predictions are serialized before fetching it in each run.

For a stage 18 center let L be half the distance to its nearest other
observed center and d its displacement from the aligned stage 13 center.
The local step is d times L divided by the square root of L squared plus
the squared length of d. The step length approaches L for large movements.
This geometric bound applies before recentering and normalization. It
does not constrain tissue shapes. The uniform control scales every
displacement by the same factor to match the local model's total squared
movement before normalization. No parameter is fitted on stage 23.

| Offset | Persistence | Linear | Uniform damping | Local saturation |
|---|---:|---:|---:|---:|
| 0 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 1 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 2 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 3 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_nonlinear.py`, `python -B src/stage_direction.py`, `python -B tests/stage_nonlinear_test.py`.*

Both runs reproduced the same dimensionless root mean square errors
and Secure Hash Algorithm 256-bit digest of the frozen prediction bytes
bc1202e4b337f9b4d7a1034a3d8c0af97c4609a8a9ecbde49ea626c2ee542413.

For each direction multiply its step by a dimensionless scalar, normalize
the cloud and compute mean squared pair error. The derivative at ⟨n⟩
was positive at every offset, ranging from ⟨n⟩ to ⟨n⟩ for linear,
⟨n⟩ to ⟨n⟩ for uniform and ⟨n⟩ to ⟨n⟩ for local. All
12 analytic derivatives agreed with centered differences at step 0.00001
within relative tolerance 0.0000001 plus absolute tolerance 0.000000001.
This post-score diagnostic implies that sufficiently small positive steps
also increase error locally. It does not establish global optimality or
justify reversing the trajectory. Persistence remains the reference.
The specimens are different individuals and offsets are dependent.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_nonlinear.py`, `python -B src/stage_direction.py`, `python -B tests/stage_nonlinear_test.py`.*

### Structure-specific forecast audit

Run python -B stage_influence.py and python -B stage_motion.py for the
pinned atlas. Run python -B stage_influence_test.py for offline controls.
The first audit freezes the full benchmark and every single and paired
omission before loading stage 23. Each omission recomputes normalization,
alignment and prediction on the retained candidates. Scoring also uses
the reduced geometry, so compare methods within each trial.

| Omitted candidates | Subsets | Smallest linear gap | Smallest uniform gap | Smallest local gap |
|---|---:|---:|---:|---:|
| None | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| One | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Two | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_influence.py`, `python -B src/stage_motion.py`, `python -B tests/stage_influence_test.py`.*

Gaps are root mean square pair distance error minus persistence error,
in normalized radius units. Minima include all four offsets. Persistence
had lower error throughout. Splitting each full-set squared pair error
equally between its endpoints assigned ⟨n⟩–⟨n⟩ percent of persistence
error to the allantois candidate and ⟨n⟩–⟨n⟩ percent to mesonephros.
This accounting rule is descriptive and does not identify a causal source.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_influence.py`, `python -B src/stage_motion.py`, `python -B tests/stage_influence_test.py`.*

The second audit applies each linear displacement in isolation before
renormalizing the full cloud. It prints ranges over four offsets for
the initial mean squared error derivative and the full-step change
relative to persistence. ⟨n⟩ of ⟨n⟩ initial slopes were negative at
every offset. Only three full isolated steps reduced error throughout.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_influence.py`, `python -B src/stage_motion.py`, `python -B tests/stage_influence_test.py`.*

| Candidate | Change in dimensionless mean squared error |
|---|---:|
| Liver | ⟨n⟩ to ⟨n⟩ |
| Neural tube | ⟨n⟩ to ⟨n⟩ |
| Stomach | ⟨n⟩ to ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_influence.py`, `python -B src/stage_motion.py`, `python -B tests/stage_influence_test.py`.*

All ⟨n⟩ individual slopes agreed with numerical differences and summed
to the joint slope within 0.000000000001 at each offset. Finite changes
need not add because normalization and pair distances are nonlinear.
These are exploratory tests on the previously examined target. Do not
select a moving subset using these results and claim independent accuracy.
Only one individual represents each stage, so developmental change and
individual variation remain confounded. Replicate specimens within stages
are needed to estimate between-individual variability.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_influence.py`, `python -B src/stage_motion.py`, `python -B tests/stage_influence_test.py`.*

### Within-stage replication for external lengths

Source: Santos, Marshall, Murray and colleagues,
[Spinal neural tube formation and tail development in human embryos](https://elifesciences.org/articles/88584),
[Supplementary file 2, version 1](https://cdn.elifesciences.org/articles/88584/elife-88584-supp2-v1.docx).
The [publisher record](https://api.elifesciences.org/articles/88584) lists
Creative Commons Attribution 4.0 for the article. This analysis computes
new aggregate statistics and retains no source document or individual
records. The supplement identifies each row as a distinct embryo.
Run python -B stage_replicates.py and python -B stage_replicates_test.py
with python-docx and NumPy installed. Both fetch the pinned document
into memory. Its 37 rows cover Carnegie stages 13 through 18. The two
stage 12 specimens in article Table 2 are outside this file.

| Carnegie stage | Embryos | Crown–rump measured | Mean ± sample standard deviation in millimetres | Total tail measured | Mean ± sample standard deviation in millimetres |
|---|---:|---:|---:|---:|---:|
| 13 | 7 | 6 | 6.435 ± 1.256 | 7 | 1.057 ± 0.439 |
| 14 | 5 | 3 | 8.360 ± 2.210 | 3 | 0.993 ± 0.214 |
| 15 | 7 | 5 | 8.906 ± 0.752 | 6 | 1.180 ± 0.550 |
| 16 | 8 | 5 | 11.674 ± 1.192 | 8 | 1.293 ± 0.477 |
| 17 | 4 | 3 | 12.210 ± 1.211 | 4 | 1.185 ± 0.201 |
| 18 | 6 | 4 | 15.378 ± 2.180 | 5 | 1.144 ± 0.476 |

Blank stage cells inherit the preceding stage. Missing lengths are
excluded separately without imputation. All 24 means and sample standard
deviations agree with Table 2 within half its last displayed unit.

For each target stage from 15 through 18, compare the previous stage mean
with a least-squares line through all earlier stage means, equally weighted.
The predictor receives only earlier stages. Stage index is ordinal and
the linear spacing assumption does not encode elapsed days. Compute mean
absolute error against measured individuals within each target stage,
then average the four errors equally. All errors below are millimetres.

| Measurement | Previous mean | Linear trend | Trend minus previous mean after deleting one embryo |
|---|---:|---:|---:|
| Crown–rump | 1.94271 | 1.39852 | −0.83127 to +0.02503 |
| Total tail | 0.31733 | 0.33058 | +0.00466 to +0.03808 |

Refitting after each of 37 single deletions favored the trend 36 times
for crown–rump length and zero times for total tail length. Deleting a
row missing the outcome leaves its analysis unchanged. These dependent
sensitivity checks are not confidence intervals. Within-stage spread
includes measurement variability and differences in developmental age.
No repeated individual trajectory, organ-center correspondence, normal
reference range or clinical performance is established.

### Replicated kidney volume fractions

Ishiyama and colleagues, 2018, [Branching morphogenesis of the urinary
collecting system in the human embryonic metanephros](https://doi.org/10.1371/journal.pone.0203623),
Methods and Tables 1 and 2, Creative Commons Attribution 4.0. Run
python -B kidney_reference.py and python -B kidney_reference_test.py.
The reader checks the pinned article bytes before parsing the tables.
Derived scores use the published mean and sample standard deviation of
the urinary collecting system volume as a percentage of the total developing
kidney volume. The measured collecting system covers branching generations
zero through five. The source reports 50 embryos across Carnegie stages
14 through 23 and 100 organ observations. Do not count paired organs as
independent embryos. Individual measurements and paired covariance are
unavailable here.

Absolute volumes remain excluded. Table 2 gives 1533.2 cubic millimetres
for the expanded subgroup whole kidney mean while the prose gives 1532.2.
The printed scale also warrants checking against the reported length
of 1.93 millimetres. No replacement scale is assumed. Pooling the two
stage 23 subgroup fractions by their counts of six and four gives 7.336
percent with sample standard deviation 3.730 percentage points, consistent
with Table 1 at its displayed precision. This checks arithmetic only.

For stages 16 through 23 use earlier stage means only. An exploratory
straight line in percentage space gave negative predictions at stages
20 through 23. After observing this failure the implemented comparison
uses a line through log odds of the earlier percentages and transforms
the result back to percent. This choice is retrospective. At each stage,
mean squared error equals squared deviation from the stage mean plus
sample variance multiplied by (organ count minus one) divided by organ
count. Average equally across stages before taking the square root.

Persistence scored 3.228 percentage points and the log odds trend 3.574.
Both underestimated the stage 23 mean of 7.3 percent, predicting 3.2 and
1.6 percent respectively. Results depend on rounded published summaries.
This benchmark supplies cross-sectional organ proportions. It cannot
validate individual kidney trajectories, absolute volume or spatial alignment.

### Kidney branching replay

Open kidney.html from the anatomy studio. Regenerate kidney_data.js with
python -B kidney_branch.py --export. Run python -B kidney_branch_test.py
and python -B kidney_reference_test.py for source and browser checks.
The replay uses Table 1 of the Ishiyama study cited above. It compares
summary-level forecasting rules. It does not simulate branch formation.

For target stage k from 18 through 23, pair each stage from 14 through
k minus two with the next stage's mean collecting-system volume fraction.
Use at least three transitions. Regress the log odds of that fraction on
either the earlier stage index or the natural logarithm of its mean count
of terminal branches per kidney. Evaluate at the predictor from stage
k minus one and convert back to percent. Both trends use the same outcome
stages, starting at 15. The earlier benchmark used a different window.
The persistence control carries the last observed mean forward. No target
branch count or subgroup information enters prediction. All observations
are present locally, so reveal is a display control only.

| Target stages | Persistence | Stage trend | Branching trend |
|---|---:|---:|---:|
| 18 through 23 | 2.288 | 2.988 | 2.945 |
| 18 through 22 | 0.676 | 1.376 | 1.451 |

Entries are root mean square errors in percentage points with equal
stage weights and the grouped variance formula above. The trend ranking
reverses without stage 23. Branching predicted 1.90 percent there against
7.30 percent observed. This exploratory analysis was designed after
examining that transition. No individual or causal inference follows.

### Stage 23 subgroup sensitivity

Select stage 23 in kidney.html and reveal its observed mean. The slider
reweights the two published Table 2 means from Ishiyama and colleagues.
It is a retrospective calculation. The export obtains subgroup statistics
after computing the forecasts. No forecast includes expansion status.
Regenerate and check using the kidney branching replay commands above.

For n expanded kidneys among ten the hypothetical mean percentage is
4.86 + (11.05 − 4.86) × n / 10. Four expanded observations reconstruct
7.336 percent, consistent with Table 1 after rounding. Relative to the
stage 22 mean of 3.20 percent, 1.66 percentage points separate stage 22
from the stage 23 pre-expanded subgroup. The published mixture adds
another 2.476 percentage points. No mixture of those two fixed means
can reproduce the lower stage 22 value. The stage 22 distribution of
expansion states is not inferred.

The between-group sum of squares divided by the sum of within-group and
between-group sums of squares is 0.73435 using the rounded subgroup means
and sample standard deviations. This describes stage 23 dispersion only.
It is neither a fraction of developmental change caused by expansion nor
a prediction of expansion probability. The ten kidneys came from five
embryos. No individual transition or independence assumption is warranted.
Browser checks cover all eleven mixtures, reset, stage switching, visibility,
score invariance and layout at 375 and 1200 pixels.

### Stage 23 timing and shared specimens

Run python -B kidney_overlap.py to check collection names, article
fingerprints and same-stage specimen identifiers. The script compares
[Ishiyama and colleagues' supplementary video captions](https://doi.org/10.1371/journal.pone.0203623)
with [Saizonou and colleagues' Table 1](https://doi.org/10.1371/journal.pone.0301778).
Both are published under Creative Commons Attribution 4.0. Repeated
caption examples are counted once. All seven distinct examples from
stages 18 through 23 appear in the later 30-embryo roster, one each
at stages 18–22 and two at stage 23. This lower bound assumes stable
Kyoto identifiers. The caption list is incomplete, so the remaining
23 roster entries cannot be classified as independent.

[Lindström and colleagues](https://pmc.ncbi.nlm.nih.gov/articles/PMC5827606/)
report separately sourced human specimens, describe pelvic remodeling
at stage 23 and further expansion at week 11. Their Figure 6 provides
qualitative temporal context. It does not establish identical expansion
criteria, the same sampling frame or an independently reproduced rate.

The kidney replay now enumerates feasible embryo counts from aggregate
kidney counts. Under the two-observations-per-embryo assumption, four
expanded kidneys among five embryos permit three patterns of counts
(neither, one, both): (1,4,0), (2,2,1), (3,0,2). This is a logical
bound using counts alone. It gives neither a probability distribution
nor a population interval. The browser test compares every slider setting
against exhaustive enumeration of all 243 per-embryo count assignments.

### Interactive collecting tree

In kidney.html the tree uses the preceding stage's mean terminal branch
count until the observation is revealed. Reveal switches to the selected
stage. The source is the end-branch total mean in Table 1 of Ishiyama and
colleagues, cited above. The observedTips export field is added after
prediction. It is never passed as a target-stage feature to the fit.
Counts round to the nearest whole tip with halves upward. These are
rounded cohort means, not individual organ observations.

kidney_tree.js distributes that many endpoints on a synthetic ellipsoid
using a golden angle. Each fork partitions points along the axis with
greatest variance at either half or approximately 36 percent of the
ordered group. Both layouts preserve the same terminal count. Dragging
rotates the three-dimensional coordinates before orthographic projection.
Segment depth sorting is approximate and tips may overlap. The readout
counts modeled tips even when occluded. Centerlines, widths, angles,
topology and extent have no anatomical calibration. Stage switches rebuild
the tree and carry no claim about the lineage of a specific branch.

Run node kidney_tree_test.js for topology and count checks and python -B
kidney_branch_test.py for the published-data export, reveal, pointer,
keyboard, view reset, branching alternatives and score checks.

### Generation-constrained collecting tree

The default kidney replay uses Table 1 of Ishiyama and colleagues for
the mean terminal count, average terminal generation and average maximum
terminal generation. The latter two are exported as priorDepth and
observedDepth. Only the preceding stage is displayed before reveal.
The viewer counts bifurcations from a generation-zero root. Published
summary statistics describe groups and need not coexist in any one kidney.

The fitted binary tree starts with a path reaching the rounded maximum.
At each fork a terminal at depth d becomes two at d + 1. The depth sum
therefore increases by d + 2. The greedy search favors deep forks that
leave a shallowest feasible completion within the target depth sum.
When that is impossible it minimizes the excess for that step. This is
a heuristic with no claim of global optimality. The resulting depth list
is assigned to spatially partitioned endpoints using binary prefix weights.
The two fitted layouts change spatial assignment while retaining depths.
Uncheck the fit option to restore the original split rules.

| Carnegie stage | Drawn tips | Published mean depth | Drawn mean depth | Published average maximum | Drawn maximum |
|---|---:|---:|---:|---:|---:|
| 17 | 3 | 1.6 | 1.667 | 1.9 | 2 |
| 18 | 8 | 3.1 | 3.125 | 4.2 | 4 |
| 19 | 20 | 4.6 | 4.600 | 6.5 | 7 |
| 20 | 42 | 5.5 | 5.548 | 7.5 | 8 |
| 21 | 74 | 6.3 | 6.311 | 8.8 | 9 |
| 22 | 125 | 7.5 | 7.496 | 9.9 | 10 |
| 23 | 211 | 8.7 | 8.697 | 10.9 | 11 |

These are in-sample checks only. The greedy shape can concentrate deep
branches in one region. There is no evidence for the resulting spatial
placement, individual branch lineage or physical dimensions. Run the
tree and browser tests above to check both fitted and original modes.

### Regional depth comparison

Open Compare regional branch depths in kidney.html. The reader now
extracts Table 3 polar and interpolar medians for stages 18 through 23
from the same pinned Ishiyama article. Run python -B kidney_branch.py
--export to refresh the derived file. Regional values were excluded
from tree construction. They are from the same cohort as the fit.
The article groups lobes by second-generation branches. Its methods
list repeats lower interpolar, so the comparison uses the explicitly
named aggregate table rows without inferring individual lobe labels.

The viewer groups each terminal by its generation-two ancestor and
orders the four subtrees by mean endpoint height in unrotated model
coordinates. The outer two are the default polar hypothesis. Violet
marks these assignments. Teal marks the other two subtrees. Each model
median pools the terminal depths of the assigned pair. The reported
statistic may weight observations differently. This is a geometric
sensitivity check, with no individual anatomical correspondence assumed.

| Stage | Published polar minus interpolar median | Default layout A | Default layout B | All possible fitted gaps |
|---|---:|---:|---:|---|
| 18 | 2 | −0.5 | 0 | −0.5, 0, 0.5 |
| 19 | 2 | 0 | 0 | 0 |
| 20 | 2 | 1 | 1 | −1, 1 |
| 21 | 1.5 | 0 | 0 | 0 |
| 22 | 3 | 0 | 0 | −1, 0, 1 |
| 23 | 1.5 | 4 | 4 | −4, 4 |

Gaps count branching generations. None of the 72 assignments reproduced
the published gap exactly. Changing labels alone cannot close this gap
under the stated pooling rule. Run python -B kidney_region_test.py to
recompute memberships by tracing each terminal back through its parents.
Run python -B kidney_branch_test.py for visibility, highlighting, reset
and forecast isolation. Stage 17 has no Table 3 comparison.

### Optional regional topology fit

In kidney.html enable Also fit polar and interpolar medians. The original
whole-tree comparison remains the default. The following fit uses Table 3
as training input. Agreement is no longer a withheld test. The forecast
and subgroup calculations are unchanged.

Run python -B kidney_plan.py --export to regenerate kidney_plans.js using
SciPy mixed integer linear programming (tested with 1.15.2). The optimizer
selects integer counts of terminal depths separately for the polar and
interpolar pairs. A terminal at depth d consumes 2 raised to minus d of
the full binary tree. Each pair must consume one half with depths from
two through the rounded maximum, which must be attained. The total tip
count equals the rounded reported mean. Whole-tree mean depth must
stay within 0.07 generations of the report. This tolerance preserves
the earlier tree test, not a biological error bound.

Selectors encode the two central order statistics, allowing distinct
central depths for even populations. First minimize the sum of absolute
regional median errors, then absolute whole-tree depth sum error. The
solver first tries exact medians and the nearest integer depth sum.
Only proven infeasibility triggers the wider search. A timeout stops
export. Sorted depths split into equal prefix weights for each subtree.
The two polar subtrees occupy the outer vertical bands by construction.

| Stage | Fitted polar / interpolar | Published polar / interpolar | Tips by vertical band |
|---|---|---|---|
| 18 | 3.5 / 3 | 4 / 2 | 1, 2, 2, 3 |
| 19 | 5 / 4 | 5 / 3 | 3, 4, 5, 8 |
| 20 | 6 / 5 | 6 / 4 | 8, 8, 12, 14 |
| 21 | 6.5 / 6 | 6.5 / 5 | 16, 14, 16, 28 |
| 22 | 8 / 5 | 8 / 5 | 33, 8, 17, 67 |
| 23 | 8 / 6.5 | 8 / 6.5 | 64, 1, 21, 125 |

Subtree sizes are not identified by the evidence. The extreme stage 23
imbalance illustrates why matching medians is insufficient. Different
solver versions may choose different ties. No inferred spatial anatomy,
individual developmental sequence or clinical use follows.

Run python -B kidney_plan_test.py to reproduce all six exports and compare
the first two stages against exhaustive enumeration. Run python -B
kidney_region_test.py for independent parent-chain checks across 144
assignments, node kidney_tree_test.js for baseline geometry and python -B
kidney_branch_test.py for the browser controls and forecast isolation.

### Subtree balance sensitivity

In kidney.html enable the regional fit and then minimize the difference
between the largest and smallest subtree. This alternative is optional.
It is a sensitivity experiment with no measured target for subtree size.

Run python -B kidney_balance.py --export after generating kidney_plans.js.
The input is the previous fitted plan, including any residual discrepancy
from the published medians. For each of four generation-two subtrees,
integer leaf counts at each depth must have binary prefix weight one
quarter. Total leaf count, depth sum, attained maximum and both pooled
regional medians are fixed exactly. Central order statistic selectors
cover both odd and even sample counts. Minimizing the maximum pairwise
count difference minimizes the largest count minus the smallest. Within
a region the smaller subtree comes first to remove interchangeable
solutions. No inference about left or right anatomy follows.

| Carnegie stage | Original gap in tips | Alternative gap in tips | Alternative counts by band |
|---|---:|---:|---|
| 18 | 2 | 2 | 1, 2, 2, 3 |
| 19 | 5 | 2 | 6, 4, 4, 6 |
| 20 | 6 | 2 | 11, 9, 11, 11 |
| 21 | 14 | 7 | 22, 15, 15, 22 |
| 22 | 59 | 36 | 49, 13, 14, 49 |
| 23 | 124 | 46 | 75, 30, 30, 76 |

All six objectives reproduced using the mixed integer solver. Run
python -B kidney_balance_test.py to check the saved solutions and compare
the first two objectives against independent enumeration. Larger cases
rely on solver optimality status and numerical tolerances. Tied solutions
may differ. The four counts are synthetic. A smaller gap does not establish
more accurate anatomy or a developmental mechanism.

The regional test now checks 216 assignments across the original
whole-tree, regional and balanced plans. Browser tests cover the optional
control, unchanged forecast scores and reset when depth fitting is disabled.

### Adjacent-stage fork replay

After revealing an observation in kidney.html, expand Can the earlier
tree grow into this one? The diagram compares the synthetic trees one
stage apart under the current fit settings. Regional modes fall back to
the whole-tree fit for stage 17, where regional summaries are absent.

Each edit merges two sibling tips or splits one tip into two. A preserved
fork requires its entire ancestral path to survive. For each pair of
forks, retain the root and the larger of the two possible sums of
child matches. A terminal on either side contributes zero retained
forks. Fixing child order suppresses the swapped match. Removing
unmatched earlier forks deepest first and adding unmatched later forks
shallowest first realizes the lower bound of one edit per unmatched
fork. Equal matches prefer original order. The diagram uses a fixed
layout across edits. Branch lengths, coordinates and lobe identities
are excluded from matching. Child order is a drawing convention.

| Stages | Whole-tree removals | Regional removals | Balanced regional removals |
|---|---:|---:|---:|
| 17 to 18 | 0 | 0 | 0 |
| 18 to 19 | 0 | 0 | 0 |
| 19 to 20 | 0 | 0 | 0 |
| 20 to 21 | 0 | 0 | 0 |
| 21 to 22 | 0 | 12 | 13 |
| 22 to 23 | 0 | 11 | 14 |

These minima allow child exchanges. For the balanced final transition
110 forks survive, 14 disappear and 100 are added. Fixing child order
requires 15 removals and 101 additions. This is evidence of discontinuity
in independently constructed models. It does not establish biological
pruning, developmental timing or an observed lineage. Other fitted
topologies could have different costs.

Run node kidney_forks_test.js for exhaustive orientation comparisons
on 529 small tree pairs and structural checks on 3000 replay frames.
Run python -B kidney_branch_test.py for browser controls, target reveal,
reset and forecast isolation. The next question is whether fitting
successive stages jointly can reduce removals while retaining the
reported depth constraints.

### Retrospective joint fit

After revealing a stage from 19 through 23, enable regional fitting, balancing and joint fitting. For comparison select fixed sibling order. All six stage summaries influence this reconstruction. Never score it as a forecast.

Each subtree starts at depth two. At each depth, subtract leaves from available nodes to count forks. Twice that many nodes are available at the next depth. Sorted leaf depths put forks at the right end of each level in a common binary address space. Thus each positive drop in fork count counts lost addresses under fixed order. The integer program minimizes their sum while retaining all four balanced counts per stage, total tip depth, maximum depth and both regional medians.

Run `python -B kidney_joint.py --export` to regenerate and `node kidney_joint_test.js` to compare both layouts. For transitions ending at stages 19 through 23, independent trees lose 0, 1, 2, 14, 15 forks and this joint export loses 0, 1, 2, 12, 0. Tied solutions may allocate losses differently. The total fell from 32 to 15. Free sibling swaps define a different comparison. Different specimens contributed to stage summaries. No fork loss or persistence in any individual has been established.

Next question — how much of the residual loss is forced by holding each subtree count fixed versus retaining only the same count range?

### Sensitivity to subtree balance

Run `python -B kidney_joint.py --same-range` to free individual subtree counts while keeping each balanced range as an upper bound. The fitted cost remained 15 ordered fork losses. Run `python -B kidney_joint.py --flexible --export` to minimize losses first and total range second. One loss costs more than all stage tip counts combined, which bounds any possible total range. The resulting ranges in tips were 2, 2, 3, 7, 42 and 46. Compared with the balanced fit this adds one at stage 20 and six at stage 22. All nine losses occur from stage 21 to 22 in this export.

Use `node kidney_joint_test.js` for the rendered tree construction in both layouts and `python -B kidney_branch_test.py` for the browser switch and reveal boundary. The option appears under joint fitting. Figures describe this export and can change under tied solutions. The solver keeps the smaller subtree first within each region at every stage. This ordering may constrain correspondence across stages. Test that assumption before attributing the residual to measured summaries. These are synthetic address changes across different specimens, with no individual lineage or clinical interpretation.

### Stage 22 sensitivity to the interpolar median

Run `python -B kidney_sensitivity.py --export`, `node kidney_joint_test.js` and `python -B kidney_branch_test.py`. Reveal stage 22, enable regional, balanced, joint and flexible fits, then fix sibling order in the fork panel. Depth is measured in branch generations.

For the isolated stage pair, removing the within-region size sorting constraint preserved the minimum of nine ordered losses. Keeping only the interpolar median among the two regional constraints also gave nine. Keeping only the polar median or neither gave zero. These are solver results within the four-subtree model, without an independent optimality certificate.

Holding the flexible stage 21 tree fixed and restoring size sorting, stage 22 interpolar medians 5 and 5.5 gave nine losses each. Values 6, 6.5 and 7 each allowed zero. Only 5 is the reference target. All five trees retain 125 tips, maximum generation 10, tip depth sum 938 and polar median 8. No uncertainty interval has been inferred. Do not carry these alternatives into stage 23. The next evidence needed is how the original specimen-level regional summaries were pooled and whether the synthetic weighting matches that procedure.

### Table 3 weighting audit

The pinned article groups second-generation subtrees by position. Its methods repeat the lower interpolar label in the four-lobe list. The subsequent grouping description and Table 3 distinguish upper and lower lobes in each region. The 13 supplementary entries listed in the article are videos. The exact weighting of tips, kidneys and embryos in the table remains unknown.

Regenerate the six rows for each stage with `python -B kidney_regions.py`. Each triple contains the median, minimum and maximum in generations. The regional viewer compares a pooled tip median with an equal-lobe weighted median. Each tip receives the opposite subtree's tip count as integer weight. An exact half-mass tie uses the midpoint between adjacent occupied generations. This sensitivity check leaves geometry and fitting unchanged. Test with `python -B kidney_region_test.py` and `python -B kidney_branch_test.py`.

For the flexible fit, both weighting choices give interpolar medians 6 then 5 at stages 21 and 22. Table 3 gives 5 then 5. The synthetic drop therefore cannot be presented as a measured developmental decline. With the other fitted summaries fixed and size sorting removed, `python -B kidney_sensitivity.py` reports infeasibility for stage 21 interpolar targets 5 and 5.5 and nine ordered losses for 6. This is a solver result for rounded aggregate targets mapped to a single binary tree, without an independent infeasibility certificate. Test sensitivity to representing multiple kidneys before interpreting fork loss.

### Stage 21 synthetic cohorts

After revealing stage 21, choose a cohort below the tree and select an individual. Regenerate with `python -B kidney_cohort.py --export`. Check with `python -B kidney_cohort_test.py` and `python -B kidney_branch_test.py`. The comparison uses Tables 1 and 3 from the pinned article. Neither fit enters forecasts.

Ten constructed counts (52, 56, 62, 66, 72, 76, 82, 86, 92, 97 tips) and maximum generations (8 twice, then 9 eight times) reproduce the reported means and sample standard deviations at one decimal. The positive association between these quantities is assumed. The earlier trial counts were adjusted to match the reported tip spread. No embryo pairing, individual data, sampling probabilities or independence are inferred.

Minimize the unweighted mean of kidney mean tip depths. Each kidney has four binary subtrees. The pooled fit fixes central polar tips at generations 6 and 7 and requires a strict middle majority crossing at generation 5 between the poles. The kidney fit fixes polar medians at 6 for the first five and 7 for the rest, and interpolar medians at 5 for the first six. Integer medians are enforced by requiring fewer than half of tips strictly on either side. These constructions are sufficient and restrictive. They do not exhaust all ways to achieve the regional medians.

The pooled and kidney fits give mean depths 6.493 and 6.359 generations with sample standard deviations 0.455 and 0.300, respectively. Both miss the reported 6.3 and 1.2. The cohorts change constraints as well as aggregation, so the difference cannot be attributed solely to weighting. Compare both statistics on the same trees in the viewer. Neither construction determines the original weighting. Next test whether the reported depth dispersion is attainable under the assumed counts and caps even without regional constraints.

Follow-up bound from `python -B kidney_dispersion.py` — dynamic programming finds the minimum and maximum mean depth for each fixed count and maximum generation without regional constraints. Across the resulting box the largest sample standard deviation is 1.373234 generations. Restricting the cohort mean to at most 6.35 drops the upper bound to 0.426663 generations (rounded up). Sample variance is convex, so checking box corners and intersections of edges with the mean plane suffices. This continuous relaxation allows unrealizable intermediate depths. Even this upper bound falls below 1.15, the lower rounding threshold for 1.2. The contradiction applies to the constructed counts and caps and an interpretation of the spread as between-kidney sample standard deviation. It does not refute the study. Check alternative count distributions and the unit of aggregation.

### All compatible stage 21 counts

Reproduce with `python -B kidney_certificate.py`, `python -B kidney_certificate_test.py` and `python -B kidney_branch_test.py`. Reveal stage 21, choose a cohort and open the spread check. The control changes only the bound. Neither displayed cohort achieves the published mean to one decimal.

Assume ten equally weighted kidneys and complete binary branching from generation zero. Read all Table 1 branching spreads as between-kidney standard deviations under one convention. Use closed rounding intervals of half a tenth. The only possible totals are 741 tips and 88 for the sum of maximum generations. Squared deviations of maximum generations from 9 sum to at most 10 × 0.45² + 10 × 0.2² < 3. Their integer deviations sum to −2, forcing two eights and eight nines. Each tip count lies within 25 through 123 by the total squared deviation budget.

For one kidney let n count tips, y be their mean generation, x = n − 74 and z = y − 6.35. All quantities are dimensionless counts or generation indices. Each leaf at depth d contributes 2 raised to −d to a sum of one. Averaging the integer-depth inequality d ≥ k + 2 − 2 raised to (k + 1 − d) yields y ≥ k + 2 − 2 raised to (k + 1) divided by n. Take the strongest floor for integer k from 0 through 7. An independent recursive split calculation checks the floor.

A linear optimization suggested the coefficients below. Exact rational arithmetic checks the rounded inequality at that floor and at 9 for every count. Concavity of the right side minus the left in z covers intermediate depths.

    z² ≤ 0.255 − 0.07448 x + 0.00146 x² + 2.91344 z

Across kidneys the sum of x is 1 and the sum of x² is at most the variance divisor times 15.25² plus 0.1. At a cohort mean limit of 6.35 the sum of z is nonpositive. Centering at the actual mean can only decrease the squared residual sum. Dividing by 9 for sample spread or 10 for population spread gives respective standard deviation upper bounds of 0.784 and 0.767 generations, rounded up. The first inconclusive limits on the hundredth-generation grid are 6.57 and 6.61 respectively. An inconclusive bound supplies no example of feasibility.

This excludes a joint fit under the stated assumptions even without regional constraints. It cannot establish how Table 1 was aggregated, whether all branch points were binary, or whether observed specimens obey this model. A separate comparison should evaluate within-kidney and pooled tip dispersion.

### Equal weight per tip at stage 21

Run `python -B kidney_tip_bound.py` and `python -B kidney_branch_test.py`. After revealing stage 21, choose a cohort and open the spread check. The variance bar partitions the centered sum of squares into deviations from each kidney mean and deviations of those means from the pooled mean weighted by tip counts. It describes the displayed synthetic cohort. The bound applies separately to cohorts satisfying the chosen mean ceiling.

Assume the published mean and spread both refer to all tips pooled, retaining the previous count and maximum-generation assumptions. For each integer generation d from zero through nine, direct substitution verifies

    5 d² ≤ −402 + 89 d + 6 × 2^(9−d).

Equality holds at 6, 7 and 9. The inequality fails at 10. In a full binary tree rooted at zero the last power sums to 512 across its leaves. Across ten trees it sums to 5120. Sum this inequality across 741 tips, center at 6.35 and use the upper mean limit because the remaining mean coefficient is positive. Centering at the true mean can only reduce the result. At 6.35 this yields a sample variance ceiling of 177543/296000 squared generations, or a standard deviation below 0.775 generations. An independent exact enumeration of vertices of the relaxed histogram problem checks the ceiling, allowing fractional counts. This relaxation cannot establish that an actual cohort attains it.

Neither the equal-kidney nor the pooled-tip interpretation reconciles both reported moments under these assumptions. Mixed weighting, incomplete or nonbinary trees and differences in how generations were counted remain open. The study's actual processing cannot be inferred from these synthetic comparisons.

### Stage 21 hypothetical three-child forks

Run `python -B kidney_ternary.py --export`, `node kidney_ternary_test.js` and `python -B kidney_branch_test.py`. Reveal stage 21 and choose Three-child forks. Amber markers identify the relevant junctions. This is an alternative reconstruction, excluded from forecasts and binary edit replay.

Simply omitting binary tips without changing the retained generations cannot lift the pooled ceiling. A prefix-free subset of binary leaves has mass at most one per tree. In the pooled inequality the mass coefficient is positive, so the upper bound still applies to 741 retained tips across ten trees of observed maximum generation at most nine. This argument does not cover collapsing an unobserved fork and renumbering descendants.

For a sensitivity test, permit a third child only at generation two. Each such split adds one eighth to the binary leaf mass. The integer solver minimizes the number of these splits with the same constructed counts and caps, polar central generations 6 and 7 and interpolar median 5. The sum of pooled depths is constrained to 4632 through 4705. The sum of squared deviations around 6.3 multiplied by 100 lies between 97865 and 115810 as a necessary relaxation of rounding the sample standard deviation to 1.2. Recompute all actual moments before export. Tied solver outputs may differ.

The stored example has 13 three-child splits among 40 second-generation nodes. Its pooled mean is 6.349528 and sample standard deviation is 1.155757 generations. Both are close to rounding boundaries. Across kidney means the sample standard deviation is only 0.283. This establishes compatibility of selected summaries under one alternative model. It does not identify the underlying anatomy, estimate the frequency of three-child splits, match every table row or demonstrate a unique or universally minimal explanation.

### Resolving apparent three-child junctions

[Lindström and colleagues](https://pmc.ncbi.nlm.nih.gov/articles/PMC5827606/) discuss a possible three-way initial division of the human ureteric bud and an alternative in which another branch followed an initial division closely. This is motivation for a topology sensitivity test. It supplies no measured generation-two frequency or spatial resolution threshold.

Reveal stage 21, select Three-child forks and change the junction interpretation. Each apparent junction admits three choices of which daughter remains directly attached. The other two share a new parent. Leaving the largest daughter subtree directly attached minimizes the added depth sum, while leaving the smallest maximizes it. The 13 affected subtrees are disjoint, so the extrema apply across all 1,594,323 labeled choices. The pink connector ends 30 percent of the way toward the paired daughters’ midpoint in arbitrary drawing coordinates. This is a display choice without physical calibration.

In both layouts 137 to 154 of the 741 tips gain one generation. The pooled mean rises from 6.349528 to between 6.534413 and 6.557355. Collapsing the pink connectors recovers the original graph. The fitted values describe the collapsed observation only. This is an existence example of ambiguous parentage with identical tip positions. No scanner or segmentation response is modeled.

Run `node kidney_ternary_test.js` for child counts, tip positions, recovered parentage and depth extrema and `python -B kidney_branch_test.py` for controls, displayed results, marker pixels and reset behavior.

### Sparse parallel section experiment

Open section_view.html from Anatomy. Use `python -B section_errors.py --export` to recompute the aggregate error table in memory from the two pinned de Bakker Amira label files. Use `python -B section_errors_test.py` to verify with their separately fingerprinted image stacks, and `python -B section_view_test.py` for offline browser checks. See ATLAS_STREAM.md for transport limits. Only new numerical summaries are stored. Atlas files and section profiles are not bundled. The original source and redistribution caveats above apply.

For each candidate label, grid axis and stride from ⟨n⟩ through ⟨n⟩ in powers of two, sum occupied cells on planes sharing one residue modulo the stride. Multiply by the stride. Across all residues the average is exactly the full count because the residue classes partition the grid. Report mean and maximum absolute percentage errors against that nonzero full count and the number of zero estimates. The independent stack check bins occupied coordinates by residue directly. This checks representation consistency within the same atlas. It does not validate segmentation or label identity independently.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_errors.py`, `python -B tests/section_errors_test.py`, `python -B tests/section_view_test.py`.*

At stride ⟨n⟩ the mesonephros candidate in specimen 9226 has a far larger mean absolute error along the third file axis than along the other two (the values are in `data/derived/section_errors.js` once built; not redistributed). At stride ⟨n⟩ the thyroid gland candidate in specimen 836 is missed by ⟨n⟩ of ⟨n⟩ offsets along the third axis. Each result is specific to this label grid. Neither specimen is a stage 21 branching observation. Index intervals are not calibrated physical scan distances.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_errors.py`, `python -B tests/section_errors_test.py`, `python -B tests/section_view_test.py`.*

### Comparing sections under spacing assumptions

The section viewer now compares grid intervals or five target spacings from 120 through 1,920 micrometres. The numerical comparison is conditional. File units are unknown. In the centre and edge scenarios assume one file unit per micrometre and divide span by dimension minus one or dimension respectively. The published depth scenario retains centre spacing in the first two directions and substitutes calculated section spacing in the third. Select the closest positive integer stride, rounding half steps upward. The viewer shows achieved distances. Results concern the grid label only.

For specimen 9226 and the mesonephros candidate at a target of ⟨n⟩ micrometres, the strides, distances and mean absolute errors under centre spacing and under published depth are shown by the section viewer once `data/derived/` is built; they are derived from the atlas and not reproduced here. At 1,920 micrometres the third-axis errors of the two conventions differ more than at 480. Changing the interval changes the sampling experiment. This does not establish scanner accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_scale_reference_test.py`, `python -B src/section_errors.py`, `python -B tests/section_errors_test.py`.*

Recheck [Supplementary Table 1](https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=41) with `python -B atlas_scale_reference_test.py --fetch`. The newly observed chapter fingerprint b018547ed4155cb95fb48b19eafba57cd3297022df4e8ef6765b767650d37568 differs from the original ed3ac3a378014cd2a13d5ff8cb1b2506b19ce04258320c837d9f374e31719d2d. Both remain explicitly recognized. The selected table fields match. Whole-document equivalence is unknown. Run `python -B section_errors.py --export`, `python -B section_errors_test.py` and `python -B section_view_test.py` for regeneration, paired-stack comparison and browser validation.

### Fixed plane budgets across specimens

Select a specimen and structure in section_view.html. The budget table chooses an axis using only the selected grid’s mean absolute percentage errors and reports that same axis on the other grid. The last column uses the second grid to choose its own best axis retrospectively. No file-axis registration, acquisition cost equivalence or independence of the two comparisons is assumed.

For a grid with N planes and budget K, sample floor((j N + r) / K) for j from zero through K minus one. Enumerate every integer phase r from zero through N minus one, with equal weight. Each plan contains exactly K distinct sections. Each plane occurs K times across phases, so the sampled count scaled by N/K has the full-grid count as its phase average. A miss means zero label cells across the entire plan. Plane area and physical distance are unconstrained.

Across ten candidate labels and six budgets the best axis transferred in ⟨n⟩ of ⟨n⟩ comparisons in either direction. With ⟨n⟩ planes for the mesonephros candidate, specimen 9226 selected X, giving ⟨n⟩ error on 836 versus ⟨n⟩ with hindsight on Y. Reversing the comparison gave ⟨n⟩ on 9226 versus ⟨n⟩ on X. This measures sensitivity to two already examined grids. It cannot estimate generalization to a population.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_errors.py`, `python -B tests/section_budget_test.py`, `python -B tests/section_errors_test.py`.*

Regenerate with `python -B section_errors.py --export`. Run `python -B section_budget_test.py` for exhaustive small binary profiles, `python -B section_errors_test.py` for independent image-stack phase histograms and `python -B section_view_test.py` for both directions and screen widths.

### Third-grid plane budget comparison

Run `python -B section_middle.py --export` to stream the two pinned stage 18 files described above. The script checks candidate labels using the full palette, including unused index ⟨n⟩. It retains ten common names with unique matches. For every selected label it compares full per-plane occupied counts along each axis from the image stack and the streaming Amira decoder before exporting aggregate results. Matching formats check representation consistency only. No raw planes are stored.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_middle.py`.*

The direction rule minimizes the larger mean absolute percentage error from specimens 836 and 9226 separately for each structure and plane budget. It breaks ties in file-axis order. Specimen 6524 is excluded from that selection. This is a retrospective test on an existing atlas specimen used elsewhere in this project. The file axes have no established anatomical registration.

The chosen axis matched the lowest error on 6524 in ⟨n⟩ of ⟨n⟩ combinations. Giving each structure and budget equal weight, the rule averaged ⟨n⟩ error. Fixed X, Y and Z averaged ⟨n⟩, ⟨n⟩ and ⟨n⟩ respectively. Selecting the best direction after observing 6524 would give ⟨n⟩. The rule loses to fixed X on this grid. Choosing X because of that observation and scoring it on the same grid would reuse evaluation evidence. The ⟨n⟩ combinations are dependent, with only one evaluation specimen.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_middle.py`, `python -B tests/section_view_test.py`, `python -B tests/section_budget_test.py`.*

Use `python -B section_view_test.py` to exercise the comparison and check that perturbing third-grid outcomes leaves the selection unchanged. Use `python -B section_budget_test.py` for independent small-case checks of the systematic section estimator.

### Shared section plans for ten labels

The shared comparison in section_view.html uses the same systematic planes and phase for every label. Its histogram counts how many labels are absent together. A label with any sampled cell is present, regardless of volume error. At every phase separately take the largest absolute percentage error across labels, then average those maxima. This differs from taking the largest of ten means.

Leave one grid out at a time. For each budget, use only the two remaining grids to minimize the larger fraction of starting positions with any missed label. Break ties by the larger of the two mean errors averaged across labels and phases (rounded to six decimals), then by file axis order. Evaluate on the excluded grid. All three grids were previously inspected, so this is retrospective. Each grid represents a different individual. Plane count is a proxy for effort and axes are unregistered.

At eight planes the fraction missing any label was ⟨n⟩ for specimen 836 and zero for 6524 and 9226. At 32 all three selected plans captured every label for every start. For 6524 the change from ⟨n⟩ to ⟨n⟩ planes switched from X to Y and raised mean error from ⟨n⟩ to ⟨n⟩. Keeping X at ⟨n⟩ planes would have given ⟨n⟩. This isolates the effect of changing axes from the effect of adding planes.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_errors.py`, `python -B src/section_middle.py`, `python -B tests/section_shared_test.py`.*

Regenerate with `python -B section_errors.py --export` followed by `python -B section_middle.py --export`. Run `python -B section_shared_test.py` for cyclic enumeration of paired synthetic profiles and consistency of all 54 histograms with individual label totals. Run `python -B section_shared_browser_test.py` for axis selection and displayed values across all three rotations and six budgets at two widths. Clinical detection, scan protocols and patient utility remain unknown.

### Adaptive section reuse and stopping bias

In section_view.html choose the shared experiment, a test specimen and a maximum plane count. The axis is fixed using the other grids at the chosen ceiling. For each possible cyclic starting position on an axis with N planes, use indices (start + floor(j N / K)) modulo N for j from 0 through K minus one. At each doubling of K, earlier positions are the even-indexed ones. Add only odd-indexed planes. Across starting positions the fixed-budget inclusion counts are equal. The first stop is when all ten labels appear on the required number of distinct sampled planes. A single cell qualifies a plane for that label. This is a deliberately permissive research definition. Unmet starts consume the full budget.

At each stop estimate each volume by the sampled cell count multiplied by N/K, using the actual K. Report equal-weight mean absolute percentage error over labels and starting positions. For each label, signed bias is the average percentage difference from the full grid across starting positions, including those that never meet the requirement. The stopping decision uses only already sampled cells. The full volume enters only scoring. The stored label order determines the order of biases.

At a ceiling of ⟨n⟩ planes, specimen 836 on X uses ⟨n⟩ planes on average for one sighting per label. Mean absolute error is ⟨n⟩ versus ⟨n⟩ at fixed cost. The thyroid label averages ⟨n⟩ above the full-grid volume. With two sightings, ⟨n⟩ of ⟨n⟩ starts exhaust the same budget without meeting the requirement. For specimen 9226 on Y, two sightings cost ⟨n⟩ planes on average with zero unmet starts and ⟨n⟩ error versus ⟨n⟩ at fixed cost. These are observations about retrospective labels and uniform cyclic starts. Physical scan cost and clinical detection are unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_errors.py`, `python -B src/section_middle.py`, `python -B tests/section_adaptive_test.py`.*

Generate with `python -B section_errors.py --export` then `python -B section_middle.py --export`. Run `python -B section_adaptive_test.py` for independent synthetic reconstruction and atlas invariants, `python -B section_shared_test.py` for fixed-count consistency and `python -B section_shared_browser_test.py` for the interactive comparison.

### Random follow-up after early stopping

Under the adaptive controls choose one completion probability. After stopping at b of K planes, take one random decision shared by all labels. A completion acquires the remaining K minus b planes. Denote the early and full estimates by E and F and completion probability by p. Retain E without completion. With completion use E + (F − E)/p. Averaging the two outcomes conditional on the starting position yields F. Averaging over uniformly distributed starts therefore removes signed bias for each label. This assumes completion is randomized as specified, all selected follow-ups succeed and measurements are unchanged. The simulator enumerates the two decisions analytically. Full-grid truth is used only for scoring.

Fixed p can yield negative estimates. For the nonnegative rule choose p = (K − b)/K when b < K. Then the corrected estimate is exactly the mean labeled cell count on the added planes alone times the grid plane count. The alternative is the early block estimate. Their weights equal their fractions of the total budget. When b = K use F directly. No clipping is applied. Convexity of absolute error bounds expected absolute error from below by that of F. Cancellation of signed errors does not ensure precision.

For specimen 836 along X, ceiling ⟨n⟩ and one sighting per label, the nonnegative rule averages ⟨n⟩ planes and ⟨n⟩ absolute error. Early stopping alone uses ⟨n⟩ planes and gives ⟨n⟩ error. Fixed sampling gives ⟨n⟩. Completing half of early stops yields at least one negative label estimate in ⟨n⟩ of all starting-position and completion outcomes. The greater-error fraction in the viewer instead uses individual label estimates as its denominator.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_completion_test.py`, `python -B tests/section_adaptive_test.py`, `python -B tests/section_shared_browser_test.py`.*

Regenerate both section exports as above. Run `python -B section_completion_test.py` for exact rational synthetic checks and atlas invariants, `python -B section_adaptive_test.py` for the uncorrected baseline, and `python -B section_shared_browser_test.py` for the interactive controls. The correction is a retrospective volume-estimation experiment with no established patient use.

### Partial follow-up with retained pilot planes

The shared viewer compares two nonnegative estimators independently of the completion selector. For an early stop at b planes with ceiling K, split every subsequent doubling's new planes alternately between blocks A and B. Reuse all pilot planes. Choose A alone with probability b/K, B alone with probability b/K and both otherwise. These are nonnegative probabilities because b is at most half of K. At the ceiling simply keep the full sample. The same draw applies to all labels.

Count the pilot cells once. Count each newly sampled cell twice when a single block is chosen and once when both blocks are taken. Scale by the grid plane count divided by K. Each remaining plane has expected weight one conditional on the starting position. The expected number of acquired planes is K − b(K − b)/K, equal to that of the nonnegative either-block estimator. This matches expected effort, not the effort on each realization. Neither scheme requires knowing the full-grid label count to select planes.

With specimen 836 on X, one sighting and a ceiling of ⟨n⟩, retaining pilot planes lowered mean absolute error from ⟨n⟩ to ⟨n⟩ at ⟨n⟩ expected planes. With three sightings and a ceiling of ⟨n⟩ it increased error from ⟨n⟩ to ⟨n⟩. Across the ⟨n⟩ displayed choices it improved ⟨n⟩, worsened ⟨n⟩ and tied ⟨n⟩ at stored precision. Across all ⟨n⟩ axis-specific settings the counts were ⟨n⟩, ⟨n⟩ and ⟨n⟩. Repeated settings share specimens and provide no population-level comparison. Neither method is uniformly preferable.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_partial_test.py`, `python -B tests/section_completion_test.py`, `python -B tests/section_adaptive_test.py`.*

Regenerate with the section export commands above. Run `python -B section_partial_test.py` for exact enumeration from acquired indices and matched effort checks, `python -B section_completion_test.py` and `python -B section_adaptive_test.py` for prior estimators, and `python -B section_shared_browser_test.py` for the comparison table on both screen widths.

### Sparse planes on a local reconstruction

Open anatomy.html, choose Local reconstruction, import an authorized non-patient stack and expand Estimate this label from sparse sections. This uses the selected numeric label in the full input grid. It ignores surface clipping, grouped labels, contextual overlays and any physical scale. Cursor changes move the white marker. Visit next sampled plane cycles through the sampled indices in increasing order with wraparound. The profile shows full-grid evidence for retrospective inspection. It is not a prospective acquisition planner.

For N planes and budget K, select indices (start + floor(j N / K)) modulo N for j from zero through K minus one. Scale the number of sampled label cells by N/K. Signed error compares that estimate with the full count. Across all cyclic starts, compute mean absolute percentage error and the number of starts with no sampled label cells. For efficiency the calculation uses a rolling sum over residue buckets. Index i contributes to K consecutive phases beginning at (i K) modulo N. The systematic phase distribution equals the cyclic-start distribution because reordering the K planes leaves counts unchanged and each distinct phase class repeats equally often.

While expanded, Save measurement record includes a sectionTrial field bound to the existing input fingerprint and grid dimensions. It records the numeric label, axis, budget, starting index, plane indices, sampled and full cell counts, estimated cell count, signed percentage error, number of starts, misses and mean absolute percentage error. No physical volume or clinical performance is inferred. Closing the panel omits the field. Loading another file closes the panel.

Run `node local_sampling_test.js` for direct enumeration and `python -B label_stack_test.py` for the reconstruction and downloaded records. Run `python -B anatomy_browser_test.py` for the separate procedural illustration.

### From sparse-section volume to synthetic oxygen inventory

In Anatomy Studio open Local reconstruction, select one nonzero label and a distinct context in surface mode, and enter spacing with its source. Open both the sparse-section panel and Experimental oxygen balance. The saved measurement now includes a sectionTrial.oxygen comparison alongside oxygenTrial when the sampling panel is open. Missing context, unprovided spacing, a closed oxygen model, mismatched labels, unresolved refinement or zero sampled label cells return UNKNOWN. A missing selection does not establish zero consumption.

The comparison multiplies the full selection volume by the ratio of estimated to full label cells. It reuses full-grid contact area, context volume and the existing synthetic solver settings. Initial concentrations stay fixed, so changing volume changes initial amount. This intentionally isolates one source of error. It does not reconstruct missing contact geometry or simulate a physically consistent new organ. Alongside the chosen starting plane it evaluates the smallest and largest nonzero volume estimates over cyclic starts. Those two examples do not bound the oxygen response. The amount unit is the attomole, one quintillionth of a mole. The reported change subtracts full-grid consumption from sampled consumption.

Run `python -B section_oxygen_test.py` for direct reconstruction and a separate matrix exponential on a synthetic 13-plane profile. Across ⟨n⟩ plans, ⟨n⟩ missed the label and ⟨n⟩ selected or endpoint solutions were checked. Maximum absolute state error divided by initial total amount was below 0.00000062 for this fixture. Run `python -B oxygen_reference_test.py` for the underlying solver, `node local_sampling_test.js` for cyclic plans and `python -B label_stack_test.py` for browser and record checks. Numerical agreement does not establish human physiology.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_oxygen_test.py`, `python -B tests/oxygen_reference_test.py`, `node tests/local_sampling_test.js`.*

### Joint sparse volume and contact experiment

In Local reconstruction open the sparse-section and oxygen panels, select two distinct nonzero labels and enter spacing with a source. Enable recalculation from sampled cells and shared faces. The optional next-plane control adds each sampled plane’s successor modulo the grid length and deduplicates the union. These extra observations are charged in the reported plane count. The original chart, navigation and volume-only comparison retain the initial selection.

For N planes and M selected planes, scale both cell counts and face counts within sampled planes by N/M. For contacts crossing planes let C be the number of consecutive selected pairs on the cyclic sampling pattern. With a uniform cyclic start, every real neighbouring pair is included on C of N starts. Scale observed crossing faces by N/C. Only the inclusion calculation wraps. The last plane never physically touches the first. A singleton axis has no crossing faces. Each face area is cell volume divided by the spacing normal to that face. Geometry assumes orthogonal uniform cells and uses the supplied spacing without verifying biological scale.

Return UNKNOWN for a missing region, missing real adjacent pairs on a multi-plane axis, sparse zero observed contacts, unavailable oxygen inputs or unresolved numerical refinement. Full coverage permits a confirmed zero contact count. These abstentions mean a mean over successful cases need not be unbiased. Geometry estimates are inputs to the synthetic closed two-region solver, with no claim that the estimated counts form a realizable organ. The saved sectionTrial.contact includes observed counts and sampled planes when available. Solved cases include geometry, oxygen amounts and differences versus full-grid consumption and net exchange.

Run `python -B section_contact_test.py` for independent masked-array counts, enumeration of pair inclusion and matrix exponential comparison. Across ⟨n⟩ synthetic plans, ⟨n⟩ returned numerical values and ⟨n⟩ returned UNKNOWN. Run `python -B label_stack_test.py` for browser controls and downloaded records. In its synthetic fixture two adjacent planes yielded an estimated 35,200 square micrometres of contact versus 9,120 on the complete grid. All ⟨n⟩ planes recovered the full-grid result. This discrepancy illustrates sampling error, not human oxygen requirements.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_contact_test.py`, `python -B tests/label_stack_test.py`.*

### Spatial tracer between sampled planes

In Anatomy Studio select a nonzero label with supplied spacing, open the sparse section panel and choose Compare one second of diffusion. The experiment uses two consecutive base-plan planes bracketing the cursor, preferring the preceding interval at an interior sampled position. No wraparound adjacency or added neighbour planes enter this comparison. The transverse window extends up to five grid cells on either side. Gaps above ⟨n⟩ intervals, absent endpoints, missing spacing and solver failures yield UNKNOWN. Other invalidations include changing plane controls or moving the cursor. Run the comparison again after changing inputs.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_path_test.py`, `python -B tests/label_stack_test.py`.*

Within that window compare the complete selected-label mask with two nearest-plane reconstructions. Exact midpoint ties use the lower or upper observed plane respectively. Face-connected reachability is checked independently of transport. Apply initial tracer at one micromole per litre to selected cells on the lower plane, zero elsewhere. Run closed diffusion for one second at ten square micrometres per second with no consumption and reflecting boundaries. Report the fraction of initial tracer on the upper plane. The window can exclude a real connection outside it. Arbitrary tracer settings and copied sections do not establish physiological flow.

The record sectionTrial.path stores the window and solver results. Heun integration starts with at least 32 steps plus a doubled run. If upper-plane fractions differ by more than 0.00001, double again up to four times within the solver work limit. Show UNRESOLVED when this test fails. Time refinement cannot validate geometry or spatial convergence.

Run `python -B section_path_test.py` for 99 synthetic comparisons against independent connected components and matrix exponentials. Both a false bridge across a missing middle section and a lost bend were reproduced. The maximum absolute fraction error after adaptive refinement was below ⟨n⟩ on these tests. Run `python -B label_stack_test.py` for the browser controls, saved record and invalidation tests.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_path_test.py`, `python -B tests/label_stack_test.py`.*

### Retrospective section paths

Run python -B atlas_path.py from this directory to regenerate atlas_paths.js using the three fingerprinted image stacks above. The script reads source images in memory. Run python -B atlas_path_test.py for synthetic counterexamples and offline viewer checks.

Use every complete 11 by 11 window on a zero-based lattice with transverse stride 22 and depth stride 16. Test gaps of 2, 4 and 8 index intervals for ten candidate labels. Require both end planes to contain that label. Count a reference connection when a face-connected component touches both planes. Copying the nearer end plane introduces one transition, so the reconstruction connects exactly when the two footprints overlap. Tie choice can change tracer fractions even when connectivity agrees.

| Specimen | Window, label and gap combinations | Eligible | Invented | Lost |
|---|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_path.py`, `python -B tests/atlas_path_test.py`.*

The first eligible example per specimen, label, gap and outcome in depth, row, column order gives ⟨n⟩ examples. For each, compare the viewer solver on all three masks against the exponential of a sparse diffusion operator. Each shared face contributes 2.5 per second at the invented spacing. The largest absolute difference in upper-plane fraction across ⟨n⟩ comparisons was below ⟨n⟩. This checks numerical agreement under shared assumptions. The examples deliberately sample different outcomes and cannot estimate average transport. Reused windows, clipped paths, label uncertainty and different grid scales rule out interpreting counts as independent patient events or clinical risks.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_path.py`, `python -B tests/atlas_path_test.py`.*

### Signed distance comparison

The fourth local tracer mask in section-tracer-2 uses only the two observed faces. For each face use Euclidean distance in grid units to the closest opposite binary class, positive inside and negative outside. Treat the one-cell exterior border as background. Linearly interpolate the two signed fields along the sampled axis and include zero. Physical anisotropy is ignored in reconstruction. The transport calculation still uses the supplied spacing.

Both methods retain any overlapping endpoint column. Consequently the signed distance rule cannot remove an invented nearest-plane bridge. It can connect disjoint footprints, which either recovers a missed path or invents another bridge. Compare the two methods on exactly the same eligible windows. Misclassified cell counts exclude both observed faces and use lower ties for nearest plane.

| Specimen | Recovered paths | Additional invented paths | Nearest cell errors | Signed distance cell errors | Hidden cells |
|---|---:|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_path_test.py`.*

The existing atlas tracer examples retain their three original masks. The interactive local viewer computes all four. Run python -B section_path_test.py for the independent distance transform, graph and diffusion comparison across all three axes. The test uses synthetic masks. No specimen here establishes clinical accuracy.

### Connectivity from partial observations

Section tracer version 3 reports connectivity for end planes alone and for each single additional interior plane, replayed independently from the complete grid. A path uses shared faces within the crop. Adding labeled cells cannot destroy a path. The minimum completion fills all hidden cells with background and the maximum fills them with the candidate label. If the minimum connects, every completion connects. If the maximum fails, every completion fails. Otherwise both answers are possible and the result is UNKNOWN. This argument does not bound tracer concentration.

The atlas replay compares one section adjacent to either end and one at the midpoint. With two intervals, revealing the middle gives the actual grid. With four or eight intervals, an unobserved plane always remains, so connectivity cannot be guaranteed. In the maximum completion, an adjacent observed pair must overlap, while an isolated middle plane only needs one labeled cell because the hidden planes on both sides can be full. The counts below pool overlapping windows and labels across specimens. Each column starts from the original end planes.

| Intervals | Invented nearest-plane paths | Ruled out near lower end | Ruled out at midpoint | Ruled out near upper end |
|---|---:|---:|---:|---:|
| 2 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/path_bounds_test.py`.*

Run python -B path_bounds_test.py for exhaustive two-column stacks through four intervals and the pooled table. The observed best offset changes with gap. These retrospective counts do not establish an acquisition policy for medical imaging.

### Budgeted replay of section observations

Section tracer version 4 records cumulative adaptive decisions, observed face counts and exact bounds. Each window starts with two observed ends. Read the next plane inward from the side with fewer labeled cells on its current exposed face, using the lower index on ties. Stop when the bounds agree. For comparison the atlas viewer also alternates ends starting at the lower index and bisects gaps in breadth-first order with lower indices first at each level. All policies have the same per-window cap. Each stored bin counts windows first resolved at that observation number. A connected grid requires every intervening plane, so early resolutions are all disconnections. The offline scorer uses this fact after selecting the order. The interactive solver checks both completions at each step.

| Gap | Eligible | Disconnected in complete grid | Smaller face first by two reads | Alternating by two reads | Midpoints by two reads |
|---|---:|---:|---:|---:|---:|
| 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/path_bounds_test.py`, `python -B tests/atlas_path_test.py`, `python -B src/atlas_path.py`.*

At gap four in specimen 6524, alternating ends resolved ⟨n⟩ by two reads versus ⟨n⟩ for smaller face first. At gap eight across all specimens, reading until resolution cost ⟨n⟩ window-plane observations for smaller face first, ⟨n⟩ for alternating ends and ⟨n⟩ for midpoints. Most windows still require full observation. These costs reuse neither overlapping windows nor shared physical planes. The rule was developed after seeing single-plane results on these same specimens. Performance on independent specimens is unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/path_bounds_test.py`, `python -B tests/atlas_path_test.py`, `python -B src/atlas_path.py`.*

Run python -B path_bounds_test.py for exhaustive small-grid decisions and hidden-face perturbations. Run python -B atlas_path_test.py for browser checks at every stored budget. Run python -B atlas_path.py to reproduce the data with existing-field comparison.

### Shared sections across candidate structures

Run python -B shared_paths.py to regenerate aggregate schedules and first-resolution counts from the same pinned stacks. This groups all eligible label windows by specimen, gap and lower depth. Each additional section exposes every window in that group. Groups at a fixed gap start 16 indices apart and cannot overlap. Different gaps are separate experiments. Starting faces are free. The budget is a cap per group. Acquisition stops once all its windows resolve.

Each eligible window votes for the side with fewer labeled cells on the two currently exposed fronts. Equal areas abstain, a tied vote advances from the lower side, and all windows continue voting even after individual resolution. Large structures can therefore dominate. The schedule uses only revealed face counts. The scorer uses the complete stack after scheduling and shortcuts fully labeled columns because a connection requires all intervening planes to be observed.

| Gap | Groups | Distinct additional sections at cap two | Voting resolved | Alternating resolved | Midpoints resolved |
|---|---:|---:|---:|---:|---:|
| 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/shared_paths.py`, `python -B tests/shared_paths_test.py`, `python -B tests/atlas_path_test.py`.*

Voting lost to alternating ends in both pooled comparisons. At gap eight in specimen 836, voting resolved ⟨n⟩ versus ⟨n⟩ for alternating ends. In specimen 9226 midpoints resolved ⟨n⟩ versus ⟨n⟩ for voting. The independent per-window adaptive count of ⟨n⟩ at gap eight allows conflicting section choices, so it cannot be assigned the same 172-section cost. All results are retrospective grid evidence.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/shared_paths.py`, `python -B tests/shared_paths_test.py`, `python -B tests/atlas_path_test.py`.*

Run python -B shared_paths_test.py to check fixed schedules against the previous aggregate data and independently flood both extreme completions on synthetic groups. Run python -B atlas_path_test.py for shared cost, selected label and resolution counts in the browser.

### Cross-specimen selection experiment

For each gap and budget, estimate each schedule's resolved fraction by candidate label on each of the other two specimens. Average available specimen rates equally. Missing evidence contributes zero to every score. Choose one schedule per group by maximizing the sum of rates times visible eligible window counts. The balanced version divides each label contribution by its total eligible count across the target specimen. Exact ties prefer alternating ends, then midpoints, then voting. The target contributes only endpoint counts to the choice. All three specimens informed design. Each cap is planned independently.

Under a two-section cap at gap eight, the window rule resolved ⟨n⟩ and equal-label rule ⟨n⟩ versus ⟨n⟩ for alternating ends. At gap four the counts were ⟨n⟩, ⟨n⟩ and ⟨n⟩. Equal-label weighting did not reliably improve mean resolution by label either. No strategy is promoted. Run python -B shared_selection_test.py to replay all caps and compare the browser output with independent scoring.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/shared_selection_test.py`.*

### Hindsight limits on schedule selection

For each budget, score the three recorded schedules after observing outcomes. For each depth group independently take the maximum number of resolved windows. Summing these maxima gives the exact limit for this menu under independent group caps. For the label mean, each resolved window instead contributes the reciprocal of its specimen-wide eligible label count divided by the number of eligible labels. The two objectives can select different schedules. Neither calculation feeds the learned selector.

| Gap | Alternating ends | Best schedule per specimen | Best schedule per depth group | All eligible windows |
|---|---:|---:|---:|---:|
| 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/shared_selection_test.py`.*

The cap is two additional sections per group. The comparison pools three specimens after maximizing within each. The remaining ⟨n⟩ unknown windows at gap eight include actual connections that cannot be certified while an entire plane is hidden. The limits do not cover new schedules, extra data, anatomical assumptions or clinical imaging. Run python -B shared_selection_test.py for independent scoring across all caps.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/shared_selection_test.py`.*

### Exhaustive section sets

Run python -B subset_paths.py to replay every subset of internal planes at gaps 2, 4 and 8 from the pinned stacks. Bit zero denotes offset one. Counts are indexed by the subset mask. Each group also stores a histogram of the smallest number of observations that determines each window independently. The aggregate file retains no image planes. Run python -B subset_paths_test.py for independent extreme-completion floods on synthetic stacks, agreement with every earlier schedule prefix and all nonempty browser choices.

For any proper subset a missing plane could be empty, so only disconnections can be proved. A connected reference always admits a connected completion. For a disconnected reference fill every hidden plane entirely with the label. Failure to connect in that maximum completion proves disconnection. At full reveal both outcomes are determined. Order has no effect on the final bound for a given subset.

| Gap | Two offsets chosen on other specimens | Best fixed per specimen | Best per shared group | Best per window | Disconnected in reference |
|---|---:|---:|---:|---:|---:|
| 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/subset_paths.py`, `python -B tests/subset_paths_test.py`.*

Each row pools counts after each specimen is scored separately. The first column chooses a common pair for the target by maximizing the mean fraction resolved on the other two specimens with ascending mask ties. The remaining maxima use hindsight. Shared choices expose all windows at one depth together. Separate window choices can conflict and cannot claim the same cost. Under the two-section limit at gap eight, 27118 connected and 31 disconnected windows cannot be determined even separately. The learned fixed pairs again trail alternating ends on pooled counts. None of these schedules have been independently validated for medical imaging.

### Numerical transport range during partial observation

Section tracer version 5 exports evidence.transport and a transport result after each adaptive reveal. The quantity is the fraction of initial tracer present on the upper plane at one second. It is neither cumulative passage nor an estimate of human exposure. Use the existing reflecting, constant-diffusivity, equal-volume model with no consumption.

Uniformization rewrites the diffusion process as random neighbor proposals at a constant rate equal to twice the sum of the three directional rates. Each directional rate is 10 square micrometres per second divided by squared axis spacing in micrometres. Starting from an upper-face indicator, propagate terminal probabilities backward for each possible jump count. A proposed jump to observed background reflects. A proposal to observed label moves. For a hidden destination, take the larger continuation probability of moving or staying. At every occupied source of any fixed completion this choice dominates that completion's transition by induction. Averaging uniformly over labeled lower-face cells and weighting by Poisson jump counts preserves the upper inequality in exact arithmetic. Different jumps may assume incompatible masks, so the maximum need not be attainable.

For a missing plane the lower endpoint is zero because the whole plane could be empty. A proved disconnection gives exactly zero. With no missing plane the relaxation disappears. Stop when a geometric bound on omitted Poisson mass is at most 1e-12. The extra 1e-11 numerical margin is heuristic. Floating-point rounding is not formally certified. Work limits return UNKNOWN. Percentages in the interface are rounded for display. Use exported fractions for comparisons.

Run python -B transport_envelope_test.py to enumerate all 765 eligible two-column masks of depths two through five at spacings 2, 3 and 4 micrometres. An independent symmetric eigensolver found the largest excess upper endpoint over the attainable maximum was about ⟨n⟩ percentage points across ⟨n⟩ ambiguous observation histories. Run python -B section_path_test.py for three-axis checks. The tested masks are synthetic.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/transport_envelope_test.py`, `python -B tests/section_path_test.py`.*

### Fixed hidden anatomy

Section tracer version 6 also estimates the maximum over fixed binary fillings. With at most eight hidden cells and at most two million products of filling count, grid size and Poisson terms, enumerate every assignment. Each assignment stays fixed through time. The receipt records the number evaluated and the winning bits in ascending flattened window index, horizontal coordinate fastest. A missing plane can always be empty so the minimum remains zero. For larger problems, simulate one attainable filling with every hidden cell labeled and retain the relaxed upper estimate. The resulting staticMaximum.lower is a lower estimate of the maximum, never a guaranteed minimum transfer. ZERO and UNKNOWN follow the earlier connectivity and work rules.

The independent small-grid enumeration in transport_envelope_test.py now checks the exported winning bits and both endpoints of the maximum estimate. The largest upper excess in ⟨n⟩ partial histories was about ⟨n⟩ of the initial tracer. This improvement only applies where enumeration ran. Neither the rounding allowance nor the biological model is independently certified.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The browser test defaults to Edge. To run the bundled headless browser instead, set the environment variable SIM_TEST_BROWSER to bundled for the test process. Receipt downloads are paced in both modes.

### Symmetric and distance limits on fixed anatomy

Version 7 retains the one-second reflecting diffusion model. The upper estimate for larger masks is now the smallest of three restrictions and the original relaxation. They require a symmetric generator, fixed anatomy, equal cell volumes, no loss and no imposed flow.

1. For a fixed mask the jump matrix is symmetric, so the sum of transition probabilities from the lower to upper face equals the reverse sum for each jump count. Take the smaller of the two relaxed sums before Poisson weighting. Both use the original lower-face count for normalization.
2. The diffusion exponential has eigenvalues in [0,1]. Subtracting half the identity leaves the cross-face sum unchanged and bounds its operator norm by one half. Multiply by the square root of the upper to lower labeled-cell count ratio to bound the fraction.
3. Let Q be the generator and mu be twice the sum of directional jump rates on axes with more than one cell. The jump matrix P = I + Q/mu has spectrum in [-1,1]. Its nth power equals the average Chebyshev polynomial of the first kind evaluated at P with degree given by the absolute position of a symmetric unit walk after n steps. This follows by taking the expected cosine of the walk position times an angle. Each polynomial has norm at most one. Degrees below the axial gap have zero cross-face entries by locality. Average the remaining probability over a Poisson count of mean mu times one second and multiply by the same square-root ratio. As before the numerical padding is heuristic.

Run python -B paired_transport_test.py. For 27 endpoint and spacing combinations, each with 1024 fixed hidden masks, compare dense symmetric eigenvalue solutions and independently check the walk tail using the difference of independent Poisson counts. The mean excess upper estimate fell from ⟨n⟩ to ⟨n⟩ percentage points, with improvements above ⟨n⟩ percentage points in ⟨n⟩ cases. Worst excess remained ⟨n⟩ percentage points. These are synthetic two-column examples with ten hidden cells. Larger anatomical volumes may have different errors.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/paired_transport_test.py`.*

### Atlas transport replay

Run python -B atlas_transport.py to regenerate atlas_transport.js using the pinned specimen stacks. The first examples for each available specimen, gap, candidate label and nearest-plane outcome come from atlas_paths.js. This selection deliberately covers different reconstruction outcomes and cannot estimate their prevalence. The source fingerprints bind the numerical snapshot to the input metadata, prior examples, retrieval code and solvers used for this run. Run python -B atlas_transport_test.py to compare current fingerprints, saved ranges and browser output, including a deliberately mismatched origin.

The 11 by 11 transverse windows have 3, 5 or 9 planes. Replay begins with the two end planes and reveals sections cumulatively from the smaller face until the connectivity bounds agree. For each state, independently exponentiate the sparse diffusion operator on the complete grid and on a grid with every hidden cell filled. The complete grid is solved once per example and reused for that example's states. These comparisons use the same hypothetical spacing of 2 micrometres in every direction, one second of diffusion at 10 square micrometres per second and reflecting boundaries. This is a computational check. The source tissue identities and biological transport remain unverified.

| Specimen | Examples | Observation states | Initial upper reductions above 0.0001 percentage points |
|---|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_transport.py`, `python -B tests/atlas_transport_test.py`.*

Across ⟨n⟩ selected examples the mean starting upper estimate decreased from ⟨n⟩ to ⟨n⟩ of initial tracer. The mean complete-grid result was ⟨n⟩. This difference is not an error estimate against the maximum attainable transfer because the actual atlas grid is only one possible completion. Both independently solved values lay inside the reported numerical range within 1e-12 of initial tracer at all ⟨n⟩ states. This does not check every possible filling of these large gaps.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_transport.py`, `python -B tests/atlas_transport_test.py`.*

### Physical scale sensitivity on complete atlas windows

The three fingerprinted Amira headers declare uniform coordinates and bounding boxes without explicit physical units. [Supplementary Table 1, printed page 82](https://pure.uva.nl/ws/files/20042030/Chapter_2.2.pdf#page=41) supplies calculated depth resolution and section count. The table document fingerprint is recorded in atlas_spacing.py. Values were transcribed from the table. The script verifies the pinned atlas streams but does not independently parse the paper. Counts alone cannot establish that published sections and exported planes coincide.

| Specimen | File planes | Published sections | Centre depth step if units are micrometres | Published depth step in micrometres | Largest absolute difference at 60 seconds in percentage points |
|---|---:|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_spacing.py`, `python -B tests/atlas_spacing_test.py`.*

The comparison holds the two transverse centre pitches fixed and substitutes the published depth step. A third scenario divides each span by its cell count instead of the count minus one. The largest observed shift was in the preserved path example for candidate myocardium in specimen 836 at gap two. The upper face held ⟨n⟩ versus ⟨n⟩ of the initial synthetic tracer after 60 seconds. Each result is conditional on the scenario. No alignment correction or section insertion is inferred for 6524.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_spacing.py`, `python -B tests/atlas_spacing_test.py`.*

Run python -B atlas_spacing.py to regenerate 240 complete-window examples at three pitches and two elapsed times. This uses reflecting boundaries and hypothetical diffusivity of 10 square micrometres per second. The program rejects mass drift above 1e-10 and negative values below -1e-12. The calculation uses sparse matrix exponential action. Very small positive values should not be interpreted quantitatively. Run python -B atlas_spacing_test.py for a separate dense eigensolver check on a synthetic winding mask and browser checks across every example. The original one-second partial-grid replay retains its separate invented isotropic spacing.

### Joint replay of missing sections and uncertain spacing

Run python -B atlas_joint.py with NumPy, SciPy and Numba installed to regenerate atlas_joint.js. Inputs are the fingerprinted atlas stacks, existing spacing scenarios and prior adaptive section order. A compiled two-direction recurrence applies the version 7 reflecting diffusion relaxation at one and sixty seconds. The distance term uses the difference of independent Poisson counts. Complete-grid sparse exponential results are checked at each reveal. If a disconnection is established, the tracer fraction is zero in this model. Otherwise the range starts at zero while any plane is hidden. After full reveal, use the minimum and maximum of the three complete-grid calculations. These extrema cover three discrete scenarios only. They are neither a continuous spacing bound nor a confidence interval. The floating-point margin remains heuristic.

The viewer's upper estimate is the largest of the three scenario estimates. The same 240 deliberately selected examples contribute equally. For windows with only one hidden plane, the first reveal already gives the complete grid.

| Elapsed seconds | Mean starting upper estimate | Mean upper estimate after one reveal | Mean complete-grid scenario spread |
|---|---:|---:|---:|
| 1 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ percentage points |
| 60 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ percentage points |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_joint.py`, `python -B tests/atlas_joint_test.py`.*

Run python -B atlas_joint_test.py for 913 states across three scenarios and two times, comparison with the independent complete-grid results, exhaustive filling of a small synthetic passage, browser checks across ⟨n⟩ time and reveal combinations and an origin-mismatch test. The count discrepancy for specimen 6524 and uncertain coordinate units remain unresolved.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_joint_test.py`.*

### Three-dimensional observation replay

Open anatomy.html at #gapDemo to compare two synthetic stacks without a file. Both start with identical observed faces. One has an empty middle section. The shapes have no anatomical interpretation. In Local reconstruction run the one-second diffusion comparison in the section sampling panel to display a local stack with the same control.

The scene uses orthographic projection with the sampled axis vertical and the two remaining grid axes in ascending index order across the plane. Rotation changes the view around the sampled axis. Supplied spacing controls proportions by default. Equal-cell display affects the drawing only. Amber and blue denote the two end faces, green marks additional observations and dashed frames represent unknown planes. Only selected-label cells are drawn. A blank observed layer and a hidden layer are different evidence states. Colors do not encode tracer concentration.

The frame reader accesses only revealed cells. The underlying retrospective solver has access to the full grid for scoring and simulation of later observations. This is not prospective or blinded validation. The displayed state uses the corresponding recorded connectivity and numerical range. Replay stops on a decisive path result. Receipts retain the full adaptive trace independently of display position.

Run node section_scene_test.js for guarded reads and independent coordinate checks on all three axes. Run python -B section_demo_test.py for matched initial frames, differing terminal outcomes, display proportions and narrow layout. The bundled browser mode of label_stack_test.py also checks real local import, rotation, reveal, reversal and invalidation on changed sampling budget.

### Local three-dimensional replay of atlas windows

Open section_view.html#paths, select the specimen, gap, candidate label and outcome, and choose its authorized local Amira labels file under View the observed anatomy. The expected ⟨n⟩ filenames are 3DAtlas_CS13-836-labels-v2016-01.am, 3DAtlas_CS18-6524-labels-v2016-01.am and 3DAtlas_CS23-9226-labels-v2016-01.am. The file name alone has no evidentiary role. Only these three fingerprinted byte sequences are accepted. This viewer is for atlas labels only. Use the synthetic demonstration in anatomy.html#gapDemo when the source files are unavailable.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_crop_hashes.py`, `python -B tests/atlas_scene_test.py`.*

The browser checks the Secure Hash Algorithm 256-bit digest of the complete local file before decoding the label stream. A single reusable plane supplies the selected windows. Each crop is encoded as binary membership, one byte per cell in increasing horizontal, vertical and depth order with horizontal index fastest. Every crop must match the corresponding digest derived from the independent image stack file. These are two representations of the same specimen, not independent biological evidence. A changed specimen hides incompatible geometry. Clear local geometry drops references to the decoded crops and clears the canvas. The viewer does not upload the file or save a volume. Clearing is not secure memory erasure.

Observed sections drive geometry and numerical bounds together. The spacing selector inside the geometry panel controls the displayed scenario. The proportions checkbox changes only the drawing. The comparison is retrospective and the full crop is available in memory. File identity and crop equality do not establish tissue identity, acquisition authenticity, physical scale or patient transport.

Run python -B atlas_crop_hashes.py to regenerate crop digests from pinned image stacks. Run python -B atlas_scene_test.py for the offline rejection test or add --atlas for the in-memory comparison of the three pinned Amira files. The latter checks ⟨n⟩ crops, ⟨n⟩ display states, an intentionally incorrect crop digest, specimen switching and clearing. The original catalog transport limitations in ATLAS_STREAM.md apply.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_crop_hashes.py`, `python -B tests/atlas_scene_test.py`.*

### Candidate label identity audit

Run python -B atlas_identity.py to regenerate the numeric audit from the pinned Amira and image stack pairs. The browser uses the material position counted from zero, with exterior at zero, to associate a candidate name with a grid value. This is a hypothesis about conventions. The material's separately declared identifier differs from that position for all ⟨n⟩ selected specimen-label combinations. In 29 cases another material declares the selected grid number. In the remaining case, the neural canal candidate in specimen 836, no material declares that number. A discrepancy does not establish which convention the authors intended.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_identity.py`.*

The candidate palette comparison multiplies each Amira channel by ⟨n⟩ and uses the largest absolute difference across red, green and blue against the stack palette. At one channel level the diagonal assignment is feasible. Fix background and retain all other material slots, including unused position ⟨n⟩ in specimen 6524. Require a one-to-one assignment among these slots. The first threshold at or above one allowing a different assignment for position i is the smallest bottleneck of a nontrivial directed cycle through i. Each such cycle specifies a permutation with all other positions unchanged. Conversely any permutation moving i contains such a cycle. The audit computes minimum bottleneck return paths and combines them with every outgoing edge except the diagonal. The slider reports the first whole level admitting an alternative using the stored floating-point costs. Relaxing tolerance never changes the replay geometry.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_identity.py`, `python -B tests/atlas_identity_test.py`.*

| Specimen | Non-background positions | Positions forced at tolerance one | Selected candidates with distinct declared identifiers and grid values |
|---|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_identity.py`, `python -B tests/atlas_identity_test.py`.*

The selected ten names per specimen were already screened for palette uniqueness. They cannot establish performance for the other labels. The viewer checks specimen fingerprints against the crop manifest and code against the label metadata and available crops. A candidate can have no qualifying replay window, as for the thyroid in 836. Color evidence does not validate histological identity or establish that two specimens have corresponding anatomy.

Run python -B atlas_identity_test.py to compare the algorithm with exhaustive permutations on small synthetic matrices and exercise all 30 browser mappings. Add --atlas to independently forbid the diagonal match for each selected candidate and compare minimum-cost assignments immediately below and at each reported threshold on the pinned data.

### Testing the numbering conventions against whole-grid proportions

The section viewer compares two explicit hypotheses. For a named material, count the voxels at its zero-based table position or at its declared numeric identifier. Compare each unordered pair of candidate names within a specimen with the ratio of its two positive reported volumes. The discrepancy is the larger of the count ratio and volume ratio divided by the smaller. It is dimensionless. The common cell volume cancels for a uniform grid. Ratios cannot establish the physical unit or correct systematic segmentation differences.

Source: [University of Amsterdam supplementary archive](https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip), Supplementary Excel 1.xls, Absolute volumes, rows ⟨n⟩, ⟨n⟩ and ⟨n⟩. The generator checks both archive and workbook fingerprints, finds each specimen by stage and number, and checks column names. This is a same-atlas consistency check. The two file formats are also representations of the same underlying geometry. The pairs reuse structures and do not constitute independent replications.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_convention.py`, `python -B tests/atlas_convention_test.py`.*

| Specimen | Matched pairs | Position closer | Median position discrepancy | Median identifier discrepancy |
|---|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_convention.py`, `python -B tests/atlas_convention_test.py`.*

In 836 the declared identifier for candidate myocardium selects zero voxels despite a positive workbook volume. ⟨n⟩ pairs were excluded from both scores and the conflict remains visible. For the liver and mesonephros pair the identifier discrepancy was ⟨n⟩ compared with ⟨n⟩ for position. No mapping is automatically changed. The ten selected candidates per specimen previously passed a palette screening step, so wider atlas performance remains unknown.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_convention.py`, `python -B tests/atlas_convention_test.py`.*

Run python -B atlas_convention.py with requests and xlrd 2.0.2 available to regenerate the aggregate counts and workbook observations. Run python -B atlas_convention_test.py for the offline browser comparison using independent logarithmic scoring. Add --atlas to repeat workbook retrieval and verify all 60 counts through the Amira decoders. No downloaded source files are saved.

### Additional structures without palette screening

The expanded comparison excludes the original ten workbook columns before pairing. For each specimen the denominator is ⟨n⟩ additional nonblank headers from column D onward on Absolute volumes. This includes totals and compound measurements, so it is not a count of distinct organs. The rule ignores case, whitespace runs and underscores only. Qualifiers, punctuation and words remain significant. Match a unique normalized header to a unique non-background material, require a unique positive declared identifier within the byte range, then require a positive volume and occupied values under both numbering rules. No color or numerical closeness enters name matching. The viewer reports exclusions by workbook cell.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_extension.py`, `python -B tests/atlas_extension_test.py`.*

| Specimen | No exact name | Ambiguous identifier | Eligible | Position closer | Identifier closer |
|---|---:|---:|---:|---:|---:|
| 836 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | UNKNOWN | UNKNOWN |
| 6524 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 9226 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_extension.py`, `python -B tests/atlas_extension_test.py`.*

The single eligible additional candidate in specimen 836 was pancreas. There is no within-panel ratio for that specimen. All nine exceptions in 9226 involved lung mesenchyme or cushion tissue. Their reported volume per grid cell under positional numbering differed substantially from the other candidates. Possible causes include measurement scope, segmentation or mapping differences. The comparison does not identify the cause or warrant relabeling. These are additional columns on the same specimens, with dependent pairs and substantial exclusions.

Run python -B atlas_extension.py with requests and xlrd 2.0.2 available. It reuses the fingerprinted workbook reader and compares all ⟨n⟩ grid-value frequencies from each image stack against Amira counts before writing atlas_extension.js. Run python -B atlas_extension_test.py for exact matching edge cases, independent logarithmic pair scores, exception selection, exclusion coverage and mismatched workbook handling. The selected viewer example and existing simulation labels are unchanged.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_extension.py`, `python -B tests/atlas_extension_test.py`.*

### Specimen 9226 boundary sensitivity

Select Carnegie stage 23 specimen 9226 in the section viewer. This retrospective test examines the two candidates implicated in the nine additional ratio exceptions. It uses the whole grid, independently of the path example. Inputs are pinned by atlas_stream.py and the supplementary workbook reader in atlas_convention.py. The reported Absolute volumes cells are Y36, X36, AY36, AW36, AZ36 and AV36. The respiratory tree workbook heading includes lumen. Its correspondence to the shorter material name is an explicit hypothesis. The cardiac components sum to the reported total. No biological identity or cause is assigned.

For a reference with positive count and volume, the implied target is the candidate workbook volume multiplied by the reference count divided by the reference volume. The default reference is stomach at Q36. The other thirteen choices are the eligible additional structures excluding both exceptional candidates. All fourteen give the same first layer count enclosing each target.

The observed and largest-component cell counts, the targets using stomach and the layer counts for lung mesenchyme and cushion tissue are not reproduced here: they are derived from the de Bakker atlas or its thesis supplement, whose licence for such values is not cleared. Build them on your own computer with `python -B build_local_data.py` (docs/obtaining_data.md); they are then in `data/derived/atlas_boundary.js`.

At each step the lower extreme removes all cells adjacent by a face to the allowed exterior. The upper extreme adds all reachable permitted neighbors. Restricted exchanges start at the respiratory tree or the myocardial and lumen candidates, respectively. Removed cells extend the exterior for the next step. No original grid values are overwritten. The layer count is an index distance, not a physical thickness. Crossing the target does not establish anatomical feasibility.

Transferring cells between partners conserves the total. Lung mesenchyme plus respiratory tree has about three times the cells implied by stomach. The combined excess ranges from ⟨n⟩ to ⟨n⟩ across reference choices. The three cardiac candidates have ⟨n⟩ cells versus ⟨n⟩ implied by stomach, with excess from ⟨n⟩ to ⟨n⟩. Neither combined discrepancy can be eliminated solely by internal relabeling under those reference assumptions.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B build_local_data.py`, `python -B src/atlas_boundary.py`, `python -B tests/atlas_boundary_test.py`.*

Run python -B atlas_boundary.py with requests and xlrd 2.0.2 available to regenerate the aggregate data. Run python -B atlas_boundary_test.py for independent synthetic set operations and all viewer combinations. Append --atlas for an independent queue traversal of the Amira grid, checking the image-stack calculations at depths zero through ⟨n⟩ in both directions and both exchange regimes.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_boundary.py`, `python -B tests/atlas_boundary_test.py`.*

### Directional travel sensitivity for specimen 9226

Run `python -B atlas_distance.py` to regenerate the aggregate curves and
`python -B atlas_distance_test.py --source` to compare them against a
separate shortest-path implementation on the Amira encoding of the same
segmentation. Omit the flag for synthetic and browser tests only.

Each path crosses shared faces. Each move costs one centre spacing along
that axis, rounded to millionths of an assumed micrometre for reproducible
ties. These digits describe arithmetic resolution only. Positive weights
bound the number of moves by ⟨n⟩ divided by the smallest spacing, rounded
down. The crop includes an extra grid position beyond that reach. For
removal, paths start outside the candidate and travel inside it. For
addition, they start inside and travel outside. Restrictions constrain
the exterior labels. The first sufficient budget counts enough reachable
positions to cover the absolute difference from the continuous target.
It permits a subset of tied positions, without enforcing shape or topology.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_distance.py`, `python -B tests/atlas_distance_test.py`.*

With stomach as reference, the unrestricted lung mesenchyme removal
threshold ranges from ⟨n⟩ to ⟨n⟩ assumed micrometres. The cushion tissue
addition threshold ranges from ⟨n⟩ to about ⟨n⟩. Neither is a measured
boundary displacement. All scenarios share the same source segmentation,
and none establishes a correct anatomical assignment or physical calibration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/atlas_distance.py`, `python -B tests/atlas_distance_test.py`.*

### Rotating the evaluation specimen

Open section_view.html#rotation and run python -B section_rotation_test.py.
The test recomputes the six rules from section_errors.js and section_middle.js
using independent array operations, then replaces each evaluation specimen's
errors with a constant. The choices must stay fixed and the reported scores
must change accordingly. Each specimen contributes ten labels at six budgets.
A peak is the largest of ⟨n⟩ offset-averaged errors, not a single offset.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_rotation_test.py`.*

The original worst-of-two rule averaged ⟨n⟩, ⟨n⟩ and ⟨n⟩ on
836, 9226 and 6524 respectively. A single training-selected axis chose X
each time and averaged ⟨n⟩, ⟨n⟩ and ⟨n⟩. The original rule's
largest errors all occurred at four planes, for thyroid gland, mesonephros
and stomach respectively. No single rule won every comparison across
specimens. No default changed. The three folds overlap in training data,
and stage is confounded with specimen. These are exploratory results on
previously examined grids. The next comparison should test whether
concentrating on four-plane failures improves performance at fixed cost
without degrading the larger budgets, before evaluating on fresh grids.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_rotation_test.py`.*

### Four guided planes per structure

Run python -B section_target.py to rebuild section_target.js from three pinned
Amira volumes in memory. Run python -B section_target_test.py for offline
checks. The section_view.html#target comparison fixes the axis using the
worst-of-two rule and changes only the four plane locations and weights.
The generator checks all 90 four-plane baseline records against the source
profiles. No anatomical contours or source arrays are exported.

For each axis, rescale the two training profiles to the unit interval and
interpolate their cumulative cell fractions at evaluation grid boundaries.
Choose internal boundaries nearest the quartiles of a mixture of half uniform
mass and one quarter per training specimen. Enforce nonempty strata.
Within each stratum of width w, choose floor(w times u) from its start,
using a common uniform u in [0,1). Multiply the section count by w.
Every plane has inclusion probability 1/w, so the sum estimates the full
label count without bias over starts. Integrate absolute percentage error
and all-zero frequency over the union of fractional breakpoints.
Miss probabilities refer only to this offset distribution.

Across ten labels per grid, mean miss percentages changed from ⟨n⟩ to
⟨n⟩ on 836, ⟨n⟩ to ⟨n⟩ on 9226 and ⟨n⟩ to ⟨n⟩ on 6524.
Volume error increased in ⟨n⟩ of ⟨n⟩ pairs. Two pairs had more misses.
No default changes. Equal cost means four planes for one label, excluding
registration, acquisition and interpretation costs. This retrospective
experiment cannot establish performance on new individuals or ultrasound.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_target.py`, `python -B tests/section_target_test.py`.*

### Landmark alignment for four-plane estimates

Run python -B section_registration.py to reproduce the original guided
scores on all 90 combinations of specimen, target and axis, then export
aggregate aligned scores. Run python -B section_registration_test.py
offline. Select Landmark alignment in section_view.html#target.

Each grid occupies a unit cube. Use centres of labelled grid cells,
weighted equally within a label. Exclude the queried label and withhold
both cardiac labels or both neural labels when either is queried. For each
source independently, fit eight or nine equally weighted corresponding
centres using least squared distance over all 48 signed axis permutations
and a free translation. Reject degenerate or tied fits. The mean of the
two transformed source centres predicts the withheld centre before
clipping. Distances are dimensionless. For sampling, deposit projected
profile mass linearly between grid centres, assigning overshoot to the
nearest edge. The outside fraction is the maximum across both sources
and three axes, then across labels in the overview. The original guidance
uses cumulative interpolation, so resampling and edge effects may also
contribute to differences. Axis selection stays unchanged.

Average absolute volume error fell in each specimen, but increased in
⟨n⟩ of ⟨n⟩ label comparisons. Mean centre distance increased on 836 and
6524. Up to ⟨n⟩ percent of one projected profile lay outside specimen
836. These exploratory results assume access to additional labelled
centres from the evaluation specimen. Acquisition cost is unknown.
No default changed. Test the effect of resampling alone and sensitivity
to imperfect landmarks before attributing improvements to registration.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_registration.py`, `python -B tests/section_registration_test.py`.*

### Matched projection and uncertain evaluation landmarks

Run python -B section_sensitivity.py to regenerate selected-axis aggregate
scores and python -B section_sensitivity_test.py for offline checks. In
section_view.html#target select Resampling alone, Matched alignment or
either landmark noise bound. The control uses identical centre deposition
with identity orientation and zero translation. Axis selection stays fixed.
The matched contrast still includes edge assignment after transformation.

With seed 6524836, draw 32 independent uniform coordinate perturbation
fields per evaluation grid. Reuse each field across withheld targets and
both scales. Multiply by 0.01 or 0.05 axis lengths and clip to the unit
cube. Only retained evaluation landmarks move. Refit both source mappings
before scoring. Average across trials after integrating over plane offsets.
Synthetic perturbations describe sensitivity, not calibrated uncertainty.

Matched mean absolute volume errors before and after alignment were
⟨n⟩ to ⟨n⟩ percent on 836, ⟨n⟩ to ⟨n⟩ on 9226 and ⟨n⟩ to
⟨n⟩ on 6524. ⟨n⟩ of thirty comparisons worsened. Under the larger
noise bound, the largest increase versus unperturbed alignment was ⟨n⟩
percentage points for surrounding mesenchyme and mesentery on 836.
The labels share landmarks and each stage has one specimen. Generalization
and effects of systematic landmark bias remain unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_sensitivity.py`, `python -B tests/section_sensitivity_test.py`.*

### Guided sections in the local anatomy viewer

Open anatomy.html, select local reconstruction and load the original Amira
labels for specimen 836 or 9226. Open Estimate this label from sparse sections
with one of the ten matching numeric codes. Choose Four aligned regions or
Four broadened regions. The three-dimensional stack shows the actual loaded
cells on the four planes. Other volumes and unmatched labels keep the cyclic
plan. Specimen 6524 has a separate indexed viewer and exceeds the full-grid decoder
limit. Neither orientation nor anatomical identity is independently established.

Run python -B guided_catalog.py to rebuild the boundary table from pinned
sources. Each set of boundaries must reproduce the corresponding zero-shift
aggregate scores in section_bias.js. The table contains no source masks.
The local viewer checks the file fingerprint, dimensions and numeric label.
The broadened plan averages eleven projected profiles shifted by minus five
through plus five percent of the selected axis before partitioning.

The common offset runs from 0 through 999 thousandths. For each region,
add the floor of its width times the fractional offset to its lower index.
The estimated grid count sums the four counts weighted by region widths.
The record includes the method, source fingerprints, cuts, indices, counts,
weights and misses. Miss frequency on this discrete slider can differ from
the continuous offset integral in section_view.html. The full grid supports
retrospective scoring. This does not test prospective acquisition or clinical
performance. Equal-spacing downstream experiments are excluded in guided mode.

Run node guided_sampling_test.js offline for all 40,000 slider settings on
synthetic profiles. Run python -B guided_stack_test.py with network access
to test both original volumes, cursor navigation and measurement records.

### Second-pass detection and volume estimation

In the guided viewer, Additional sections defaults to Four planes only.
A second pass uses (t + 500) modulo 1000 for initial slider tick t.
Every catalog region spans at least two planes. This gives a distinct
second section in each region. The two available policies are:

* Check four more after a miss. Only four initial zeros trigger a second
  pass. Its observations count for detection and have zero volume weight.
  This preserves the original estimator even if new cells are detected.
* Always use eight planes. Each cell count receives half its region width
  as weight. The estimate averages the two passes. Pairing is a permutation
  of the ⟨n⟩ ticks, preserving their mean estimate. Discretization may
  still leave nonzero mean signed error against the full grid.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/guided_follow_atlas_test.py`.*

Every initial hit is retained. A miss after both passes requires both
offsets to miss, so detection agrees between policies for every tick.
The conditional policy averages four plus four times the first miss fraction
in plane count. This cost excludes acquiring landmarks. The updated record
uses atlas-guided-v2 for either additional-section policy. Indices and
weights are in acquisition order. The stack is sorted by grid position.

Run python -B guided_follow_atlas_test.py to compare the implementation
with array calculations on both pinned volumes. Across ten labels and two
plans equally weighted per specimen, misses fell from ⟨n⟩ to ⟨n⟩
percent on 836 and from ⟨n⟩ to zero percent on 9226. Conditional mean
costs were ⟨n⟩ and ⟨n⟩ planes. Always sampling eight reduced average
absolute percentage error from ⟨n⟩ to ⟨n⟩ and ⟨n⟩ to ⟨n⟩
respectively. These are dependent retrospective comparisons. The atlas
labels and chosen offsets cannot establish clinical sensitivity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/guided_follow_atlas_test.py`.*

### Carnegie stage 18 guided sections

In anatomy.html choose the local reconstruction tab, then Carnegie stage
18 / specimen 6524 / guided sections. Use that panel's own file picker for
the original Amira labels. Its independent selection, offset, measurement
record and Release study button do not change the regular surface viewer.
It draws sections only. It does not infer a continuous surface, physical
spacing, growth, tissue identity or physiological state.

The viewer checks the complete file fingerprint before starting a local
worker. The worker reuses one decoded axial plane, retaining horizontal
runs for ten numeric labels and a count profile for each chosen axis.
The browser projects requested masks from these runs. Every displayed
pixel indicates at least one occupied cell. Measurement counts preserve
full resolution. The ⟨n⟩ bytes of run blocks measured here exclude
the compressed input, decoder buffers, profiles, worker and rendering
overhead. Peak browser memory was not measured. The worker rejects run
block storage above 96 times 1,048,576 bytes. The existing dense decoder
limit is unchanged. Clearing the study invalidates outstanding work and
drops active viewer references. Actual memory reclamation is browser managed.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/guided_catalog.py`, `node tests/middle_index_test.js`, `python -B tests/middle_index_test.py`.*

Run python -B guided_catalog.py --middle to rebuild the section boundaries
and compare both plans with the zero-shift scores. The default command
continues to target the two smaller grids. No source masks are exported.
Run node middle_index_test.js for synthetic block, axis and rejection tests.
Run python -B middle_index_test.py for the pinned cross-format comparison
and python -B middle_view_test.py for browser and measurement record checks.
The latter two commands require network access. The image stack independently
matched ⟨n⟩ profile counts and ⟨n⟩ masks, including ⟨n⟩ nonempty masks.
This checks two encodings of the same labels. It provides no independent
biological validation. The browser checks covered three combinations of
mode, position and follow-up per label and a modified-file rejection.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/guided_catalog.py`, `node tests/middle_index_test.js`, `python -B tests/middle_index_test.py`.*

### Three-stage spatial comparison

From Compare specimens in anatomy.html open stage_view.html. Select the
three original Amira label files for Carnegie stages 13, 18 and 23 together.
Order and filenames do not matter. The viewer checks each whole-file
fingerprint against the local guided catalogues, rejects duplicates and
indexes one grid at a time in a local worker. Release files clears the
selection and active geometry references. Browser memory reclamation timing
is outside the application. No atlas volumes are bundled.

The centre is the arithmetic mean of all occupied cell centres after each
axis has been divided by its grid dimension. Dot positions use at most
6,000 cells selected by evenly spaced ranks in file order. The sample
can miss thin or disconnected features. Display density, grid counts and
distances are not calibrated physical measurements. Dots show atlas label
positions after an exploratory transformation. There is no interpolation
between specimens. Superimposed colours can mix. Isolate one stage to
inspect overlap using the same camera framing.

The reference is held fixed. For each of the other two specimens, exclude
the target and any paired cardiac or neural label, then fit signed axis
permutations and translation by least squares. Reject degenerate or ambiguous
fits. Repeat with every remaining landmark dropped in turn. The largest
shift compares refitted target centres to the original fitted centre.
Changes in axis orientation include axis swaps and sign reversals. Neither
a stable fit nor a small withheld distance establishes anatomical validity.

Run python -B stage_geometry_test.py for the numerical comparison and
python -B stage_view_test.py for the local browser workflow. Both require
network access to fetch the pinned inputs in memory. The numerical test
checks against the Python fit and prior full-profile average centre errors.
These checks reuse the same three atlas specimens. Independent biological
validation, anatomical orientation and individual trajectories remain unknown.

### Joint alignment and interactive omissions

Choose Joint across three stages in stage_view.html to minimize the sum
of squared landmark residuals across all three pairs. The reference stays
fixed. For each of the ⟨n⟩ pairs of signed axis permutations, translating
each landmark mean onto the reference mean also aligns the two other means.
Reject a tied optimum within 1e-12 squared unit-cube distances. As for the
pairwise fit, a degenerate or ambiguous omission makes the comparison
unavailable. Pairwise remains the default.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_joint_test.js`, `python -B tests/stage_joint_test.py`, `python -B tests/stage_view_test.py`.*

Omit another landmark applies the corresponding refit to all displayed
target cells. Dashed rings mark original centres. The scale includes a
bounding sphere around every possible refit of the candidate, keeping
the camera fixed across omissions for one method and reference. The
alternative method's text reports its original error and largest shift
across all omissions. Candidate or method changes can alter the scale.

Run node stage_joint_test.js for synthetic transforms, withheld input
mutation and invalid cases. Run python -B stage_joint_test.py to compare
with an independent array solution that minimizes dispersion around the
three-specimen mean. This also runs the pairwise numerical regression.
Run python -B stage_view_test.py for browser selection, omission, release
and duplicate rejection. Both Python commands read pinned inputs online.

Across ⟨n⟩ directed comparisons the mean original centre error was ⟨n⟩
for both methods. Joint alignment decreased the maximum omission shift
in two comparisons and increased it in four. The largest shift across all
cases rose from ⟨n⟩ to ⟨n⟩, while axis changes fell from ⟨n⟩ to ⟨n⟩
across ⟨n⟩ directed omission fits. The original target remains withheld
throughout. Repeated comparisons share specimens and most landmarks.
These results give no general improvement in stability.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_joint_test.js`, `python -B tests/stage_joint_test.py`, `python -B tests/stage_view_test.py`.*

### Rotation without reflection

In stage_view.html, Axis rotations only restricts the original pairwise
search to the 24 signed permutations with determinant +1. Continuous
rotation uses the existing quaternion solver to minimize squared distances
over rotations with determinant +1. Both translate the moving landmark
mean to the reference mean. Neither rescales the already normalized point
cloud. The solver stores the mapping from the first to the second frame
on the second frame. Rotation change is the relative rotation angle in
degrees between a refit and the original fit. The largest angle and the
largest shift of the withheld centre can come from different omissions.

Run node stage_rotation_test.js to check direction and reflection rejection,
python -B stage_rotation_test.py for real atlas comparisons with independent
matrix enumeration and singular value decomposition, and python -B
stage_view_test.py for the browser. The Python tests require network access
to retrieve pinned volumes in memory. The numerical test checks 60 full
fits and 516 omission fits per new method, including the transformed
withheld centres. The initial implementation applied the inverse rotation.
The independent solver detected this, and the corrected mapping passed.

Across the same ⟨n⟩ directed comparisons, mean withheld error, mean largest
omission shift and worst shift in dimensionless unit-cube coordinates were
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_rotation_test.js`, `python -B tests/stage_rotation_test.py`, `python -B tests/stage_view_test.py`.*

| Pairwise method | Mean error | Mean largest shift | Worst shift |
|---|---:|---:|---:|
| Signed axes including reflections | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Axis rotations only | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Continuous rotation | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_rotation_test.js`, `python -B tests/stage_rotation_test.py`, `python -B tests/stage_view_test.py`.*

Continuous rotation lowered error in ⟨n⟩ comparisons and raised it in ⟨n⟩.
Largest omission shift improved in ⟨n⟩ and worsened in ⟨n⟩. Directions share
specimens and landmarks. The unit cube changes relative axis lengths and
physical handedness is unverified. These retrospective results leave the
original default unchanged.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_rotation_test.js`, `python -B tests/stage_rotation_test.py`, `python -B tests/stage_view_test.py`.*

### Coordinate sensitivity in the three-stage comparison

Grid proportions defaults to Unit cube. For the other options the viewer
reads each matched file's bounds and checks the resulting pitches against
atlas_spacing.js. Header centres divides each span by one fewer than the
plane count. Header edges divides by the count. Section table depth uses
the centres convention in the first two axes and assumes the calculated depth
that Table S1 lists for stages 13, 18 and 23 (data/derived/table_s1.js, built
locally; not redistributed). For stage 18 the grid's ⟨n⟩ planes differ from the
number of sections Table S1 lists. This discrepancy is unresolved.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_scale_test.js`, `python -B tests/stage_scale_test.py`, `python -B tests/stage_view_test.py`.*

Box length equals pitch times plane count, including cell widths at both
ends. The source origin is immaterial because every fit translates centres.
Equal grid volume divides lengths by the geometric mean of the three box
lengths per specimen. Assumed millimetres divides by 1,000 under the
unverified assumption that the input lengths are micrometres. Scaling is
applied to landmark centres, target points and the reference box before
refitting. The closer camera option fits projected visible points and
refit markers together. It does not change the numerical measurements.

Mean withheld centre distances across 60 directed comparisons follow.
Compare within a row. The unit cube deforms proportions, the equal-volume
scenario preserves relative axis lengths and assumed lengths include
differences in overall specimen and field size.

| Proportions | Units | Pairwise | Continuous rotation |
|---|---|---:|---:|
| Unit cube | Dimensionless | ⟨n⟩ | ⟨n⟩ |
| Header centres | Equal-volume relative | ⟨n⟩ | ⟨n⟩ |
| Header edges | Equal-volume relative | ⟨n⟩ | ⟨n⟩ |
| Section table depth | Equal-volume relative | ⟨n⟩ | ⟨n⟩ |
| Header centres | Assumed millimetres | ⟨n⟩ | ⟨n⟩ |
| Header edges | Assumed millimetres | ⟨n⟩ | ⟨n⟩ |
| Section table depth | Assumed millimetres | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_scale_test.js`, `python -B tests/stage_scale_test.py`, `python -B tests/stage_view_test.py`.*

Continuous rotation reduced error in ⟨n⟩ of ⟨n⟩ comparisons under either
header convention and ⟨n⟩ under the depth table. Larger deteriorations
elsewhere reversed its mean advantage in all six scaled scenarios.
No physical accuracy or preferred anatomical alignment is established.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_scale_test.js`, `python -B tests/stage_scale_test.py`, `python -B tests/stage_view_test.py`.*

Run node stage_scale_test.js for synthetic bounds and geometry checks.
Run python -B stage_scale_test.py for independent array fits and omission
checks, and python -B stage_view_test.py for the browser including rejection
of a changed pitch and recovery in cube mode. Python tests stream the
pinned inputs. These scenarios reuse the same three specimens.

### Matching landmark spread across stages

In stage_view.html, Specimen size defaults to Keep input size. Choosing
Match landmark spread multiplies each moving grid by the reference
landmarks' root mean square distance to their centroid divided by the
corresponding moving-grid distance. The factor is dimensionless. This
uniform rescaling is applied after the grid proportion setting and before
registration. It applies to every displayed point. The reference is fixed.
Each omission recomputes the factor without the omitted landmark, target or
paired exclusion. Input box sizes remain pre-fit. Even when the reference
uses assumed millimetres, the overlay cannot measure individual growth.

Run node stage_size_test.js for identical synthetic anatomy placed in
differently padded grids. With equal-volume normalization and unchanged
pitch, matching eliminated the induced positional offset to within 1e-10
relative units for all four alignment choices. The test also checks that
changing the withheld centre leaves every fitted transform unchanged.

Run python -B stage_size_test.py to check scale ratios from pair distances
and fitted positions using the three pinned specimens. Each row averages
60 directed comparisons in equal-volume reference coordinates. Peak shift
is measured per comparison over all single landmark omissions, then averaged.

| Proportions | Fit | Input error | Matched error | Input peak shift | Matched peak shift |
|---|---|---:|---:|---:|---:|
| Header centres | Pairwise | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header centres | Continuous | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header edges | Pairwise | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header edges | Continuous | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Section table | Pairwise | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Section table | Continuous | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_size_test.js`, `python -B tests/stage_size_test.py`, `python -B tests/stage_view_test.py`.*

Both averages worsened in each row. Padding invariance on identical shapes
does not establish predictive value across developmental stages. Differences
in structure, segmentation and file framing remain confounded. Run
python -B stage_view_test.py for the browser comparison, including the
selected omission's scale and rendering. Both Python tests require network
access for the original inputs.

### Regional correction after continuous rotation

In stage_view.html choose Regional correction. The original pairwise default
is unchanged. The comparison card uses continuous rotation as the baseline.
Each transformed point receives a normalized Gaussian-weighted mean of the
remaining landmark residual vectors, multiplied by a dimensionless gain.
The bandwidth is the root mean square distance of moving landmarks from
their mean after any optional size matching. Each refit recomputes the
bandwidth, residual vectors and gain without the additional omitted landmark.

The displacement derivative equals the weighted cross-covariance of residuals
and rotated landmark positions divided by squared bandwidth, times the gain.
For unit projection directions the standard deviation of each projection
is bounded by half its point-set diameter. Cauchy-Schwarz therefore bounds
the operator norm before gain by the product of the two diameters divided
by four times squared bandwidth. The gain is one if this bound is at most
one half. Otherwise it reduces the bound to one half. Integrating along
a straight segment and applying the triangle inequality bounds the final
distance between two points between 0.5 and 1.5 times their separation
after optional sizing. This argument assumes exact arithmetic and one fixed
fit. It does not ensure volume preservation, tissue mechanics or consistency
between separately fitted targets. The reported centre is the transformed
original centre. A nonlinear map need not preserve the cloud centroid.

The following means use 60 directed held-out comparisons per row and no
landmark resizing. Distances are dimensionless. Non-cube rows normalize
grid volumes while preserving the indicated proportions. The last two
columns give the single worst shift after an extra landmark omission.

| Proportions | Rotation error | Regional error | Improved | Rotation worst shift | Regional worst shift |
|---|---:|---:|---:|---:|---:|
| Unit cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Section table depth | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_regional_test.js`, `python -B tests/stage_regional_test.py`, `python -B tests/stage_view_test.py`.*

Run node stage_regional_test.js for synthetic separations and label exclusion.
Run python -B stage_regional_test.py for independent numerical checks against
the same pinned specimens, and python -B stage_view_test.py for browser
interaction. The Python tests require network access. The three individuals
were repeatedly examined. There is no evidence of prospective performance.

## Additional individuals, frozen comparison

Reproduce with python -B stage_additional.py from this directory with access to
the [atlas catalogue](http://3datlas.3dembryo.nl/) under its terms.
See STAGE_ADDITIONAL.md for the design and stage_inputs.py for compressed
file fingerprints. Initial transport was unauthenticated. Matching bytes
cannot establish publisher identity. The independent decoders agreed on
every grid digest, so counts and first moments use one common byte sequence.
Palette checks compare material order and color within one channel level
among listed entries. Anatomical equivalence remains uncertain.

Decoded fingerprints (Secure Hash Algorithm, 256 bits) by Carnegie stage

- 15  ⟨n⟩
- 16  ⟨n⟩
- 17  ⟨n⟩

*⟨n⟩: digests of the decoded label grids, computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`; they are the `decoded` fields of `data/derived/intermediate_grids.js` (`python -B src/intermediate_grids.py`).*

Each pair gives continuous rotation then regional correction. Distances
are dimensionless. Shift is the maximum movement after omitting one
additional landmark. Regressions count increased error and increased
shift respectively among ⟨n⟩ related comparisons. Myocardium and
Oesophagus were excluded. Prediction agreement tolerance was ⟨n⟩
absolute per coordinate across the two implementations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_additional.py`.*

|Proportions|Mean error|Worst error|Mean shift|Worst shift|Regressions|
|---|---|---|---|---|---|
|Centres|.0635497 / .0584364|.1533162 / .1521037|.0226601 / .0228100|.0409645 / .0411004|⟨n⟩ / ⟨n⟩|
|Edges|.0634937 / .0584231|.1532491 / .1521363|.0226489 / .0228020|.0409476 / .0410990|⟨n⟩ / ⟨n⟩|
|Cube|.0595616 / .0594026|.1501887 / .1562605|.0248686 / .0253698|.0636715 / .0606962|⟨n⟩ / ⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_additional.py`.*

Keep correction optional. The advantage in average error depends on the
coordinate assumptions and mean omission sensitivity rose in every scenario.

### Additional centre ranks across specimens

Run python -B stage_view_test.py with access to the pinned source files.
The exploratory comparison uses stage 13 as reference, pairwise fitting,
unit cubes, no resizing, neural canal withheld with its neural tube partner.
For each repeated additional candidate name, compare the transformed
full-grid centre against the destination's additional named centres only
(⟨n⟩, ⟨n⟩ or ⟨n⟩ depending on stage). Repeat in reverse. A tie within
1e-12 times the greater of one and the matched distance precludes unique
first place. Refit both moving stages with the same landmark removed.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_view_test.py`.*

Observed across 29 groups and 70 related directions, 27 uniquely nearest
in the full fit, four uniquely nearest in the full fit and all eight
single omissions, 27 changing unique-first status on at least one omission.
These are descriptive results for this coordinate choice. Do not infer
anatomical identity, patient trajectories or a population success rate.

### Reference-frame sensitivity of additional centre ranks

Run python -B stage_view_test.py or expand Compare alignment stability
in the three-stage viewer and choose Compare five methods. For the
following exploratory run, withhold Neural_canal and its partner, keep
input size, and equalize grid volumes. Of 70 directed comparisons, count
the same directions uniquely nearest under the full fit and all eight
single omissions in every reference frame. The intersection is evaluated
separately for each row and method.

|Proportions|Pairwise|Joint|Axis rotations|Continuous rotation|Regional|
|---|---:|---:|---:|---:|---:|
|Unit cube|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|Header centres|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|Header edges|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|Section table depth|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_view_test.py`.*

The cube pairwise result varied from four stable directions using stage 13
as reference to twenty using either later stage. Joint fits gave twenty
in every frame. Both methods permit reflections. Equal totals across
spacing assumptions do not establish identical membership. These related
observations cannot select a biologically correct coordinate convention.

### Joint axis rotations only

The sixth viewer method jointly minimizes summed squared landmark distances
over all three pairs, allowing translations and ⟨n⟩ orientation-preserving
axis rotations per moving specimen. The optional spread adjustment precedes
rotation and is recalculated for each omission. The frozen study solver is
unchanged. Run node stage_proper_joint_test.js and python -B stage_view_test.py.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_proper_joint_test.js`, `python -B tests/stage_view_test.py`.*

Using the preceding reference-frame protocol, counts out of ⟨n⟩ follow.
Full counts were identical across reference choices within each method.
Stable requires unique first place across all frames and omissions.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_proper_joint_test.js`, `python -B tests/stage_view_test.py`.*

|Proportions|Full joint with reflections allowed|Full joint rotations only|Stable joint rotations only|
|---|---:|---:|---:|
|Unit cube|⟨n⟩|⟨n⟩|⟨n⟩|
|Header centres|⟨n⟩|⟨n⟩|⟨n⟩|
|Header edges|⟨n⟩|⟨n⟩|⟨n⟩|
|Section table depth|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_proper_joint_test.js`, `python -B tests/stage_view_test.py`.*

Stable totals matched the unrestricted joint totals for each scenario.
Membership equality was not tested. File handedness remains unknown.
Preserving orientation in file coordinates does not establish anatomical
laterality. No default change.

### Paired joint membership audit

The follow-up checks membership directly for the six-method protocol
above. Match by exact candidate group and directed specimen pair, then
by reference stage and omitted landmark name, including the full fit.
The group index belongs only to the current in-memory study. The viewer
offers the first differing fit in reference and omission order.

Of 70 directions, both joint methods retained the same 20 stable
directions in the cube scenario and the same 16 within each other
scenario. No direction was stable exclusively under one joint method.
Within each scenario three directions changed unique-nearest status
between methods in at least one of the ⟨n⟩ fits per direction. These
statements compare methods within each scenario only. Equal rank status
does not imply equal geometry, correct laterality or anatomical identity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_benchmark_test.js`, `python -B tests/stage_view_test.py`.*

Run node stage_benchmark_test.js for synthetic membership swaps and
python -B stage_view_test.py for the browser comparison.

### Section-band tracer experiment

Use the three-stage viewer with Stomach as target, unit cube, dimensionless
time 0.1 and coupling 0.1. Each specimen starts with concentration one
throughout the target and zero elsewhere. The ten-label network seals all
other boundaries. The section-band option splits each label by the integer
part of three times the zero-based section index divided by section count.
Only occupied compartments enter the solver. Original shared grid faces
determine links, including same-label contacts across cuts. All links use
the same hypothetical exchange coefficient. Disconnected pieces within
one compartment still mix instantly. Sampling affects display only.

|Stage|Tracer outside target, whole labels|Tracer outside target, bands|
|---|---:|---:|
|13|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_slabs_test.js`, `python -B tests/stage_network_test.py`, `python -B tests/stage_view_test.py`.*

Run node stage_slabs_test.js, python -B stage_network_test.py and
python -B stage_view_test.py. These comparisons measure sensitivity to
a partition and an assumed internal exchange rule. The file axes have
no verified anatomical alignment. The experiment does not establish
physical transport, developmental trends or convergence under refinement.

### Internal mixing sensitivity

For the preceding Stomach experiment keep dimensionless time and external
coupling at 0.1. Only the internal coefficient changes. The limit contracts
same-label bands linked by shared faces, sums their volumes and combines
parallel external interfaces. All three specimens had ten resulting groups.
This checks connectivity at band resolution only. Pieces within one band
remain pooled even when spatially disconnected.

|Stage|Outside target at sealed cuts|At internal 100|Fast limit|Largest band concentration gap at internal 100|
|---|---:|---:|---:|---:|
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_slabs_test.js`, `python -B tests/stage_view_test.py`.*

The limit agreed with the whole-label network to within 1e-12 in tracer
fraction. A synthetic disconnected case retained an extra group. This
tests a mixing assumption at fixed spatial resolution. No physiological
coefficient or spatial convergence is inferred. Reproduce with
node stage_slabs_test.js and python -B stage_view_test.py.

### Connectivity inside section bands

Run python -B stage_components_test.py and python -B stage_view_test.py.
The original horizontal runs are joined where their intervals overlap
across adjacent rows or sections within one third and one label.
Corner and edge touches do not connect cells. Across the ten shared labels,
⟨n⟩ label-band combinations in stage 13, 16 in stage 18 and 12 in stage 23
contained multiple connected pieces. A path outside a band may reconnect
pieces. These counts do not establish anatomical discontinuity.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_components_test.py`, `python -B tests/stage_view_test.py`.*

The Disconnected band pieces colour mode uses the same sampled cell ranks
as the target cloud. Counts include all cells. Tied largest pieces use the
first indexed root. Independent reference tests checked sizes and counts on
14 synthetic grids and sampled membership where the largest piece was unique.
The section-band tracer still mixes these pieces instantly. Agreement in
the fast-mixing test above concerns the coarser band graph only.

### Connected pieces within bands

This optional mode gives each face-connected piece in each section third
its own well-mixed compartment. All pieces of the target begin at unit
concentration. Every other piece starts empty. Only observed shared faces
between included pieces create links. Same-label cuts use internal mixing.
All other interfaces use external coupling. A piece may have no displayed
sample and still contribute its full volume and measured contacts.

The sparse solver applies exact two-compartment exchanges in forward and
reverse order for half a step each. The display uses 128 steps and reports
the largest absolute concentration change from 64 steps. This comparison
does not bound the remaining error. The existing whole-label and band
experiments remain available.

Stomach, unit cube, model time 0.1, both coupling values 0.1

|Stage|Pieces|Outside target, pooled bands|Outside target, connected pieces|Maximum step difference|
|---|---:|---:|---:|---:|
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_piece_graph_test.py`, `python -B tests/stage_view_test.py`.*

Run python -B stage_piece_graph_test.py for independent component and
face enumeration plus a matrix exponential reference on three small grids.
Run python -B stage_view_test.py for the three fingerprinted specimens.
The graph depends on segmentation, file axes and band cuts. Physiological
exchange and real-grid convergence remain unestablished.

### Full-graph time integration check

The preceding 128-step results remain the historical baseline. The viewer
now uses uniformization for connected pieces when the work estimate permits.
Each interval has maximum exit rate times duration at most 16. The series
includes orders zero through 64. Above ⟨n⟩ intervals or ⟨n⟩ million estimated
node-plus-edge iterations, the display explicitly identifies the 128-step
fallback. The displayed difference always uses 64 split steps as comparator.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_evolution_test.py`, `node tests/stage_evolution_test.js`, `python -B tests/stage_view_test.py`.*

For Stomach, unit cube, model time 0.1 and both coefficients 0.1, compare
all piece concentrations with a separately assembled SciPy sparse matrix
exponential on the same graph. Errors are maximum absolute differences.

|Stage|64 steps|128 steps|256 steps|512 steps|Series|Series outside target|
|---|---:|---:|---:|---:|---:|---:|
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_evolution_test.py`, `node tests/stage_evolution_test.js`, `python -B tests/stage_view_test.py`.*

Run python -B stage_evolution_test.py for pinned source replay, node
stage_evolution_test.js for analytical pair and work-limit cases and
python -B stage_view_test.py for the browser path. Agreement covers these
settings and the time solver only. Graph reconstruction is shared.
Spatial convergence, stiff fallback accuracy on full graphs and
physiological validity remain unknown.

### Nested section sensitivity in connected-piece mode

The resolution selector rebuilds the connected graph from the same section
runs at 3, 6 and 12 bands. Band index is the integer part of zero-based
section index times band count divided by depth. The viewer checks each
label's cell total and inter-label face counts along each axis against the
original grid before enabling comparison. The pooled mode stays at thirds.

Stomach, unit cube, model time 0.1, internal and external coupling 0.1.
Each entry gives piece count and percentage of synthetic tracer outside
the target. The series solver ran for all nine cases.

|Stage|3 bands|6 bands|12 bands|
|---|---|---|---|
|13|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|
|18|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|
|23|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_refine_test.js`, `python -B tests/stage_view_test.py`.*

Each additional cut introduces finite resistance at the same coefficient.
This probes model sensitivity. It cannot establish convergence to a fixed
continuum equation. Stage 18 changed more at the second subdivision.
Run node stage_refine_test.js and python -B stage_view_test.py.

### Axial diffusion option for connected pieces

Only same-label links change. Multiply shared normalized face area by
internal diffusivity and divide by the absolute difference in mean section
depth of the two pieces. Means use all grid cells, weighted equally.
Lengths are normalized by the cube root of the input box volume.
The rule approximates paths by their section-axis projection. It ignores
lateral offsets, path curvature and within-piece concentration gradients.

Run node stage_distance_test.js for the reflecting unit column with the
first third initially filled. At dimensionless time 0.3 and diffusivity
0.1, maximum absolute error against cell averages of the cosine-series
solution declined from 0.081602 to 0.023477, 0.006348, 0.001621 and
0.0004075 for 3, 6, 12, 24 and 48 bands respectively.

Run python -B stage_view_test.py for Stomach, unit cube, time 0.1,
external coefficient 0.1 and internal diffusivity 0.1. Percent of
synthetic tracer outside the target follows.

|Stage|3 bands|6 bands|12 bands|Solver|
|---|---:|---:|---:|---|
|13|⟨n⟩|⟨n⟩|⟨n⟩|Series|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩ split steps|
|23|⟨n⟩|⟨n⟩|⟨n⟩|Series|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_distance_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_distance_reference.py`.*

Run python -B stage_distance_reference.py for an independent sparse
matrix exponential on the same stage 18 graphs. Absolute transfer fraction
differences were ⟨n⟩, ⟨n⟩ and ⟨n⟩. Maximum local concentration
differences were ⟨n⟩, ⟨n⟩ and ⟨n⟩. The six-to-twelve band
change persists in the reference calculation. Convergence on irregular
specimen geometry and physiological validity remain unestablished.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`.*

### Connected pieces in three-dimensional blocks

Select Connected pieces within bands, 3 x 3 x 3 spatial blocks and axial
diffusion. Each file axis is divided into thirds. Horizontal runs are split
at block boundaries before joining adjacent rows and planes. Components
connect only across measured faces. The internal distance uses the two
cell-weighted component centres projected onto the normal of their shared
cut. This can underestimate curved paths. Block numbers start at one,
with the first file axis varying fastest.

With the preceding Stomach settings, the browser produced the following
synthetic fractions outside the target. The last column is the maximum
absolute concentration difference from a separate 64-step calculation.

|Stage|Pieces|Outside target|Solver|Difference|
|---|---:|---:|---|---:|
|13|⟨n⟩|⟨n⟩|Series|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩ split steps|⟨n⟩|
|23|⟨n⟩|⟨n⟩|Series|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_blocks_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_distance_reference.py`.*

Run node stage_blocks_test.js for uneven geometry and one-dimensional
reductions on each axis. Run python -B stage_view_test.py for the full
browser check. Run python -B stage_distance_reference.py --blocks for an
independent time solution on the same stage 18 graph. Reference transfer
was ⟨n⟩, absolute fraction difference ⟨n⟩ and maximum absolute
local concentration difference ⟨n⟩. These comparisons do not
establish spatial convergence or biological accuracy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_blocks_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_distance_reference.py`.*

### Stiff graph integration follow-up

The earlier split-step discrepancies above are historical baselines.
For workloads exceeding the uniformization limit, the viewer now tries
a Chebyshev expansion of the same reversible exchange generator. The
maximum exit rate times model time sets the expansion scale. Backward
modified Bessel ratios give normalized weights. Degree is the ceiling of
⟨n⟩ plus 12 times the square root of the scale, capped at 8192 with at
most ⟨n⟩ million estimated node-plus-edge iterations. The degree heuristic
is empirical. Values outside [0,1] by at most 1e-11 are clipped, and
a relative balance error above 1e-10 or a larger overshoot rejects this
path. The explicitly labelled split-step fallback remains available.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`, `node tests/stage_evolution_test.js`, `python -B tests/stage_stiff_test.py`.*

Run python -B stage_distance_reference.py --all for an independent
SciPy matrix exponential on the same stage 18 graphs under the preceding
Stomach distance-aware settings. All ⟨n⟩ had scale ⟨n⟩ and used
degree ⟨n⟩. Maximum absolute local concentration discrepancies follow.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`.*

|Partition|Earlier 128 split steps|Chebyshev|
|---|---:|---:|
|3 bands|⟨n⟩|⟨n⟩|
|6 bands|⟨n⟩|⟨n⟩|
|12 bands|⟨n⟩|⟨n⟩|
|Spatial blocks|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`, `node tests/stage_evolution_test.js`, `python -B tests/stage_stiff_test.py`.*

Run node stage_evolution_test.js for analytic checks and work limits,
python -B stage_stiff_test.py for twelve additional synthetic graphs and
python -B stage_view_test.py for browser integration. These checks
address time integration only. Neither solver agreement nor conservation
establishes correct graph anatomy, exchange coefficients or spatial
convergence.

### Nested three-axis sensitivity

Run node stage_blocks_test.js to exercise uneven cuts and disconnected
regions. Run python -B stage_view_test.py to reproduce the browser study.
Choose Stomach, unit cube, connected pieces, axial diffusion, model time
0.1, coupling 0.1 per model time and linked internal mixing. Only the
spatial grouping changes. The original segmentation stays fixed.

Each finer graph removes its new within-label cuts for the matching step.
The lowest linear cell offset identifies each reconstructed parent. The
viewer checks parent cell counts and every oriented contact total between
parents before allowing comparison. The weighted column is the square
root of the volume-weighted mean squared concentration difference from
the preceding grid. Peak is the largest absolute piece difference.
Concentrations and the fraction of initial tracer outside the source are
dimensionless. Values below are rounded.

| Carnegie stage | Blocks per axis | Outside fraction | Weighted | Peak |
|---|---:|---:|---:|---:|
|13|⟨n⟩|⟨n⟩| - | - |
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩| - | - |
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩| - | - |
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_blocks_test.js`, `python -B tests/stage_view_test.py`.*

Stage 18 shows larger changes on the second refinement even with the
Chebyshev solver throughout. Stage 23 retains a large peak despite a
smaller weighted difference. Spatial convergence is UNKNOWN. Changes
include any numerical solver error. These are distinct specimens and
synthetic initial conditions, with no longitudinal or clinical inference.

### Where the stage 18 sensitivity occurs

Run python -B stage_distance_reference.py --nested for the same settings.
The sparse matrix exponential uses the same connected geometry and
parent mapping as the viewer. It independently assembles exchange rates,
integrates in time and computes the weighted decomposition. Maximum
absolute concentration disagreement across all three grids was below
⟨n⟩ across the recorded runs. The test compares both components and the overall difference
with the viewer calculation to an absolute tolerance of 1e-11.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`.*

| Blocks per axis | Parent mean shift | Within-parent spread | Mean shift share of squared difference | Surrounding mesenchyme and mesentery share of squared difference |
|---|---:|---:|---:|---:|
|3 to 6|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|6 to 12|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`.*

For each parent, subtract its old concentration from the volume-weighted
mean of its children to measure shift. Subtract that new mean from each
child to measure spread. Both columns report volume-weighted root mean
squares. The cross term vanishes because deviations sum to zero with
these weights. Label shares group the original squared differences by
label and are a separate breakdown. They include the effect of label
volume. They do not measure biological vulnerability or identify a
causal mechanism. Independent geometry checks remain necessary.

### Tissue volume and shared faces

In the stage 18 study above, open Spatial change by tissue at six or
twelve blocks per axis. Surrounding mesenchyme and mesentery (label ⟨n⟩)
occupies ⟨n⟩ of the volume of the ten included labels. Its share of
squared change is about ⟨n⟩ and 32 times its volume share, respectively.
The denominator excludes all other labels and empty space.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

| Blocks per axis | Root mean square change within label 45 | Label volume in pieces touching Stomach | Label squared change in those pieces |
|---|---:|---:|---:|
|3 to 6|⟨n⟩|⟨n⟩|⟨n⟩|
|6 to 12|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

A fine piece counts once if it shares any face with a source piece.
Contact describes the whole connected piece, regardless of the number
of exposed cells. Neither physical distance nor a biological transport
path follows from this classification. The local root mean square is
dimensionless. Zero total change leaves the contribution share undefined.

The nested reference test uses the independently assembled sparse
exchange matrix applied to the initial source indicator to check contact
membership in aggregate. This equivalence requires positive exchange
along every shared face, as used in this experiment. It checks contact
shares for labels with weighted squared contribution above 1e-16.

The reference command also reports Separated, followed by label number,
fraction of label volume and fraction of label squared change. These
pieces lack a direct source face but their coarse parent had one.
For label ⟨n⟩ the fractions were ⟨n⟩ and ⟨n⟩ at six blocks per
axis, then ⟨n⟩ and ⟨n⟩ at twelve. The geometry is fixed. Refinement
separates cells that shared one concentration in the coarse solve.
Whether refining only these parents improves agreement remains untested.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Selective source-contact refinement

Enable Compare selective refinement at six or twelve blocks per axis
with the same Stomach settings above. Both endpoints of each coarse
source-to-other-label contact are split into their fine children.
All other parents retain one concentration each. Summed fine faces
define mixed interfaces. For same-label axial diffusion, the face normal
selects the axis of centroid separation even at a mixed-size interface.
No fine concentration is used to select the split. The comparison still
requires full geometry and the viewer renders the full fine solution.

| Carnegie stage | Blocks per axis | Mixed pieces | Coarse difference | Mixed difference |
|---|---|---:|---:|---:|
|13|⟨n⟩ to ⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|13|⟨n⟩ to ⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩ to ⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩ to ⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩ to ⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩ to ⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_adaptive_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_distance_reference.py`.*

Both differences are dimensionless volume-weighted root mean square
concentration deviations from the corresponding uniform fine solve.
The fine solution is itself sensitive to resolution.

Run node stage_adaptive_test.js for layered reductions on each axis,
python -B stage_view_test.py for the six comparisons and
python -B stage_distance_reference.py --nested for the stage 18 timing
study. After one warm-up pair, five alternating-order pairs produced
median solver times in milliseconds of ⟨n⟩ uniform versus ⟨n⟩ mixed
at six blocks per axis, and ⟨n⟩ versus ⟨n⟩ at twelve. Mixed assembly
from existing graphs took ⟨n⟩ and 6.0 milliseconds in single observations.
The number of links fell from ⟨n⟩ to ⟨n⟩ and ⟨n⟩ to ⟨n⟩ respectively.
Host load varied during the run. Input decoding, grid construction and
rendering are excluded. No end-to-end speedup has been established.
The original sparse reference checked the uniform solution and the projected
difference. The additional mixed calculation follows below.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_adaptive_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_distance_reference.py`.*

### Independent mixed assembly and time integration

Run python -B stage_distance_reference.py --nested for stage 18.
Append --specimen CS13-836 or --specimen CS23-9226 for the other two
specimens. Run python -B stage_adaptive_reference_test.py offline for a
permuted analytic pair, disconnected cells and seven corruption checks.

The Python reference starts with the viewer's fine pieces and shared
faces. It recovers coarse connectivity from block coordinates and labels,
detects source contact on fine faces, and groups unrefined children by
sparse connected components. It sums cell counts and coordinate moments
from children and integrates face orientations separately. The viewer
mapping is used only to compare membership and reorder results.
A sparse matrix exponential advances the independently assembled system.
The unit cube, Stomach source, axial rule, model time 0.1 and both
exchange coefficients 0.1 are fixed for these checks.

| Carnegie stage | Fine blocks per axis | Mixed pieces | Links | Maximum absolute concentration difference |
|---|---:|---:|---:|---:|
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|13|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|18|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`, `python -B tests/stage_adaptive_reference_test.py`.*

All ⟨n⟩ had identical membership and link support. Maximum absolute
dimensionless interface weight difference was below ⟨n⟩. Maximum
relative tracer balance residual in the reference was below ⟨n⟩.
Concentration tolerance is 1e-9 absolute and interface weight tolerance
is 1e-11 relative. Agreement does not test segmentation, the fine piece
extractor, the choice of exchange law or any biological outcome.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_distance_reference.py`, `python -B tests/stage_adaptive_reference_test.py`.*

### Cross-format cell membership and contact geometry

Run python -B stage_geometry_reference_test.py for an offline uneven
grid with a diagonal disconnection, excluded label and a depth cut.
Run python -B stage_geometry_reference.py to check all three pinned
specimens. Both formats are processed in memory. The comparison reads
viewer geometry from the Amira volume and independently uses the
Tagged Image File Format stack for the same specimen.

The reference splits each axis by integer coordinate thresholds,
then labels face-connected cells separately for each code and block.
The minimum linear cell offset supplies a one-to-one correspondence.
It checks code, block, count and all three sums of cell-centre coordinates.
For every cell in file order it encodes the corresponding viewer piece
number plus one as a little-endian unsigned 16-bit integer, reserving
zero for excluded cells. Secure Hash Algorithm 256-bit digests of these
streams must match. A separate neighbour comparison counts shared faces
by axis across each piece pair, including depth slab boundaries. The
probe rejects graphs larger than 65,535 pieces and big-endian hosts.

This checks the implementation of the spatial partition against the
same label field in a different format. It shares the catalog of
selected codes and dimensions. Anatomical interpretation, segmentation
quality, scale and the accuracy of the physical model remain untested.

All nine comparisons passed. Each entry gives connected pieces followed
by distinct contacting pairs.

| Carnegie stage | 3 blocks per axis | 6 blocks per axis | 12 blocks per axis |
|---|---:|---:|---:|
|13|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|
|18|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|
|23|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_geometry_reference_test.py`, `python -B src/stage_geometry_reference.py`.*

### Stage 23 liver volume against a published collection

In the three-stage comparison select Liver, a non-cube spacing option
and Assumed millimetres. Each card uses the original label count times
the product of the three assumed cell pitches before alignment, display
resizing or sampling. Dimensionless modes suppress physical volume.

The [Kyoto Collection liver study](https://pubmed.ncbi.nlm.nih.gov/22095951/)
reports a stage 23 liver mean of 77.40 cubic millimetres and standard
deviation of 31.30 in the [results accompanying Figure 7A](https://mhlw-grants.niph.go.jp/system/files/2011/112042/201113009A/201113009A0028.pdf#page=11).
The reference is descriptive. The study reconstructed liver outlines
from magnetic resonance sections. Equivalence to atlas label ⟨n⟩,
specimen independence and preparation effects are UNKNOWN.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_scale_test.js`, `python -B tests/stage_view_test.py`, `python -B tests/atlas_volume_reference_test.py`.*

A separate count of the cells of label ⟨n⟩ in the pinned image stack for
specimen 9226 (derived from the atlas; not reproduced here) is used. All three spacing scenarios exceed the
published mean. The ratio is dimensionless.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_scale_test.js`, `python -B tests/stage_view_test.py`, `python -B tests/atlas_volume_reference_test.py`.*

| Spacing convention | Assumed cubic millimetres | Ratio to Kyoto mean |
|---|---:|---:|
| Header edges | ⟨n⟩ | ⟨n⟩ |
| Header centres | ⟨n⟩ | ⟨n⟩ |
| Section table depth | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_scale_test.js`, `python -B tests/stage_view_test.py`, `python -B tests/atlas_volume_reference_test.py`.*

Supplementary Excel 1, cell T36, holds the workbook volume for this specimen
(data/derived/thesis_volumes.js once built; not redistributed). Treated as
cubic micrometres, it is within about 0.03 percent of the header-centre
calculation. This checks
consistency with the atlas workbook under assumed units. No scale was
fitted to either source. A single specimen cannot establish a population
distribution, clinical range or developmental abnormality.

Reproduce with node stage_scale_test.js, python -B stage_view_test.py
and python -B atlas_volume_reference_test.py --fetch with xlrd 2.0.2.

### Stage 23 liver share and specimen size

Select Liver and expand Liver share of reported volume in the stage 23
card. This comparison uses published observations, independent of the
grid display scale. The viewer uses specimen 9226. The workbook test
also checks specimen ⟨n⟩, which has no geometry loaded in this view.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`, `node tests/stage_scale_test.js`, `python -B tests/stage_view_test.py`.*

[Supplementary workbook 1](https://pure.uva.nl/ws/files/20042724/Supplementary_materials_chapter_2.2.zip)
reports two stage 23 specimens. Divide hepatic diverticulum / liver by
total intra-embryonic volume within a single row. The common volume unit
cancels. Both quotients matched the separate Relative volumes sheet.

| Specimen | Listed days | Absolute volumes cells | Relative volumes cell | Liver share |
|---|---:|---|---|---:|
|950|⟨n⟩|T35 / D35|S34|⟨n⟩|
|9226|⟨n⟩|T36 / D36|S35|⟨n⟩|

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`, `node tests/stage_scale_test.js`, `python -B tests/stage_view_test.py`.*

[Kyoto study, printed page 56](https://mhlw-grants.niph.go.jp/system/files/2011/112042/201113009A/201113009A0028.pdf#page=12)
reports stage 23 means of 77.40 cubic millimetres for liver and 1458.40
for whole embryo. Their ratio is 5.307%. This differs in definition
from averaging each embryo's fraction. The standard deviation of paired
fractions cannot be inferred from separate marginal standard deviations.

Under the atlas cubic micrometre assumption, the workbook liver volume
for 9226 is ⟨n⟩ times the Kyoto mean. This factors into a ⟨n⟩-fold
total volume ratio and a ⟨n⟩-fold ratio of shares. For 950 the latter
ratio is ⟨n⟩. The factorization is arithmetic. Unconfirmed denominator
boundaries, preparation and the two distinct specimens preclude causal
attribution or a within-embryo growth estimate. The separate grid
estimates above must not be divided by a fixed workbook denominator
when experimenting with spacing.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/atlas_volume_reference_test.py`, `node tests/stage_scale_test.js`, `python -B tests/stage_view_test.py`.*

Reproduce with python -B atlas_volume_reference_test.py --fetch,
node stage_scale_test.js and python -B stage_view_test.py.
### Organ proportions across 17 stages

Open stage_shares.html from the three-stage viewer. The original atlas
files and the generated report stay outside the repository. The local
report is for private inspection. With the project Python dependencies,
requests and xlrd 2.0.2, run these commands in PowerShell.

    python -B stage_shares.py "$env:TEMP\organ-shares.json"
    python -B stage_shares_test.py "$env:TEMP\organ-shares.json"

Choose an unused output filename. The generator uses the fingerprinted
supplementary archive and workbook from atlas_convention.py. Match exact
tissue headings independently on each sheet, then stage and specimen,
checking listed day. The observed absolute volume divided by the total
intra-embryonic volume must agree with the reported fraction within
1e-12 relative tolerance, with zero absolute tolerance. Zero is a number.
A blank absolute cell paired with an unavailable spreadsheet result has
no numeric share. Absence of an entire relative sheet row is tracked
separately. The viewer accepts only the exact report fingerprint.

Across ten tissues and ⟨n⟩ specimens, ⟨n⟩ shares matched, ⟨n⟩ measurements
were missing and ⟨n⟩ were unpaired (specimens ⟨n⟩ and H983). Tissue
definitions include lumen for stomach and oesophagus and exclude lumen
for neural tube. Categories can overlap. Do not sum them to reconstruct
whole volume. Two specimens per stage do not define population limits.
The chart deliberately has no interpolation, forecast or patient input.
*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_shares.py`, `python -B tests/stage_shares_test.py`.*

### Withheld-stage comparison

The organ proportion explorer tests the next Carnegie stage using three
consecutive earlier stage means. It fits a straight line with equal
stage weights and bounds the predicted share to [⟨n⟩,1]. Carry-forward
uses the last mean on exactly the same test stages. Each error is the
mean absolute difference over measured specimens in the withheld stage,
then averaged equally across stages for that tissue. Stage number is an
ordinal index. Equal spacing is a modelling assumption, unrelated to
elapsed days.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

Each test with at least four preceding scored stages uses the largest
prior absolute individual trend error since the last gap as its range
radius around the bounded prediction. Endpoints are limited to [0,1].
Every scored specimen must fall inside for a hit. Neither this rule nor
its coverage has been calibrated on independent data.

| Minimum measurements per stage | Tissue-stage tests | Measured values scored | Range hits / eligible tests | Tissues with lower trend error |
|---|---:|---:|---:|---|
|1|⟨n⟩|⟨n⟩|⟨n⟩ / ⟨n⟩|Mesonephros, neural canal|
|2|⟨n⟩|⟨n⟩|⟨n⟩ / ⟨n⟩|Mesonephros|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

The two modes evaluate different subsets. Neural canal retains just
one test stage in the second mode. For liver, carry-forward and trend
mean absolute errors are ⟨n⟩ and ⟨n⟩ percentage points respectively
in the first mode. These overlapping tests share specimens and training
windows. They do not establish generalization to new individuals.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

Run node stage_forecast_test.js for leakage and missing-stage checks.
The stage_shares_test.py command above also compares both viewer modes
against a separate least-squares calculation for all ten tissues.

### Nonlinear comparison on identical withheld stages

The model selector in stage_shares.html adds two fixed alternatives.
Limited slope extends the latest share by the median of zero and the
two preceding signed changes. Logistic fits a straight line to the
logarithms of the odds of the last three mean shares and transforms
the result back to a proportion. Any training mean at zero or one
causes an explicit carry-forward fallback. No atlas fold needed it.
Each model computes its own range from its prior errors. No model uses
the held-out observations to select a slope or range.

| Minimum measured per stage | Model | Tissues beating carry-forward / tied / worse | Range hits / eligible | Liver mean absolute error in percentage points |
|---|---|---|---|---:|
|1|Carry-forward|Reference|Not evaluated|⟨n⟩|
|1|Linear|⟨n⟩ / ⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩|
|1|Limited slope|⟨n⟩ / ⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩|
|1|Logistic|⟨n⟩ / ⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩|
|2|Carry-forward|Reference|Not evaluated|⟨n⟩|
|2|Linear|⟨n⟩ / ⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩|
|2|Limited slope|⟨n⟩ / ⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩|
|2|Logistic|⟨n⟩ / ⟨n⟩ / ⟨n⟩|⟨n⟩ / ⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Mesonephros was the only tissue with smaller error than carry-forward
for every candidate under both inclusion rules. This exploratory result
reuses observations seen when designing the comparison and needs new
specimens for confirmation. Counts of hits ignore range width. No
candidate was promoted to an individual forecast.

The same two test commands above now cover nonlinear models. The browser
check recomputes each stage forecast using a separate median or polynomial
fit in Python and checks scores and interval endpoints. The synthetic
checks change withheld and later observations, test a known logistic
curve and verify endpoint fallback.

### Choosing a model from earlier errors

Select Choose from earlier errors in stage_shares.html. For each tissue
the first three scored stages use carry-forward. Every stage records
the mean absolute error of all four candidates after the prediction.
The next choice minimizes accumulated stage error since the last gap.
Candidates within 1e-12 of the minimum in summed share units are tied.
Priority is carry-forward, limited slope, linear trend and logistic.
A gap clears all model scores, stage means and range errors. Range
width uses previous misses of the policy as it actually ran.

The viewer shows both the full replay and the subset where the policy
had enough previous scores to choose. The following results use only
that subset. Ties compare mean absolute errors within each tissue.

| Minimum measurements | Eligible stages across tissues | Scored measurements | Choices other than carry-forward | Tissues improved / tied / worse / unavailable |
|---|---:|---:|---:|---|
|1|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩ / ⟨n⟩ / ⟨n⟩ / ⟨n⟩|
|2|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩ / ⟨n⟩ / ⟨n⟩ / ⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

For the first rule, the mean absolute errors in percentage points were
⟨n⟩ versus ⟨n⟩ for mesonephros, ⟨n⟩ versus ⟨n⟩ for
myocardium and ⟨n⟩ versus ⟨n⟩ for heart lumen, carry-forward
first. Mesonephros and myocardium improved under both rules. The
complete-pair rule left neural canal without an eligible choice.
These are retrospective comparisons within the same report. The rule
was designed after inspecting fixed-model results. External predictive
performance is unknown.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

Run node stage_forecast_test.js for controlled decisions and perturbations.
The browser test above independently reconstructs all four candidates,
their accumulated losses, selected models and ranges in Python.

### External liver endpoints

Select Hepatic diverticulum / liver and open Compare liver predictions
with the Kyoto Collection. The comparison uses the numerical results
on [printed page 56 of the Kyoto study](https://mhlw-grants.niph.go.jp/system/files/2011/112042/201113009A/201113009A0028.pdf#page=12).
Stages 14 and 22 have reported mean liver shares with standard deviations
of ⟨n⟩ and ⟨n⟩ percentage points respectively. Stage 23 uses ⟨n⟩ divided
by ⟨n⟩, a ratio of two mean volumes. These endpoints are deliberately
not pooled into a single accuracy score.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`, `python -B tests/stage_shares_test.py`.*

All entries below are percentages. Each direct fit uses the preceding
three atlas stages. Adaptive choices may use additional earlier atlas
errors. Target and later observations are excluded before fitting.

| Carnegie stage | Published comparison | Carry-forward | Linear | Limited slope | Logistic | Adaptive |
|---|---:|---:|---:|---:|---:|---:|
|14|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|22|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|23 (ratio of means)|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`, `python -B tests/stage_shares_test.py`.*

Requiring two measured specimens per training stage excludes stage 14
because of stage 11 and stage 23 because of stage 22. It leaves stage 22
itself eligible since stages 19 through 21 have pairs. The external test
does not need a matching target row in the atlas.

The published numbers were known before this comparison. They are not
inputs to the selection algorithm. Differences in specimen preparation,
denominator boundaries and potential overlap preclude interpreting this
as independent clinical calibration. The large stage 14 logistic miss
is retained. No refitting was performed against these endpoints.

Run node stage_forecast_test.js and python -B stage_shares_test.py with
the verified local report path. The latter checks the displayed signed
differences against a separate Python calculation for each eligible
model and checks unavailable endpoints in the paired setting.

### Forecast horizon sensitivity

Open Compare one, two and three stages ahead in stage_shares.html.
For target stage t and horizon h, fit the three means ending at t minus h.
Evaluate the fitted line or log odds directly h stages ahead. Limited
slope extends the bounded direction rule by h steps before clipping the
share. Carry-forward uses the last available mean. No intervening value
enters the fit. Adaptive selection and historical ranges at each horizon
use only errors whose outcomes were known by the forecast cutoff.

The display compares the intersection of test targets across horizons.
This requires six consecutive stages meeting the inclusion rule. The
intervening observations affect retrospective eligibility only. There
were ⟨n⟩ tissue-stage targets covering ⟨n⟩ measured values per horizon.
Requiring complete pairs left 44 targets and 88 values. These counts
repeat individuals across tissues. The original one-stage panel retains
its broader test set. Stage increments do not represent equal time.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`, `python -B tests/stage_shares_test.py`.*

Liver mean absolute errors on the same eight target stages, in percentage
points, allowing one or two measurements per stage:

| Stages ahead | Carry-forward | Linear | Limited slope | Logistic | Adaptive |
|---|---:|---:|---:|---:|---:|
|1|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|2|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|3|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`, `python -B tests/stage_shares_test.py`.*

At stage 16 the three-stage logistic prediction from stages 11 to 13
was ⟨n⟩ percent. Its mean absolute miss across the two measurements
was ⟨n⟩ percentage points. No earlier three-stage error was available
to estimate a range. Bounding a share between zero and one provides no
assurance of anatomical plausibility. This exploratory model remains
unsuitable for individual prediction.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`, `python -B tests/stage_shares_test.py`.*

Run node stage_forecast_test.js for delayed feedback and cutoff mutation
checks. Run python -B stage_shares_test.py with the local report for
independent fits and replay, matched targets, browser scores and layout.

### Warnings for extrapolation beyond recent changes

For each forecast, take the larger absolute difference between consecutive
means in the three training stages. Flag when the distance from the last
mean exceeds that step multiplied by the horizon, plus ⟨n⟩ in fraction
units for rounding. This is a descriptive comparison on an ordinal axis.
It provides no anatomical bound. The original score, model choices and
range calculation are unchanged. A separate replay substitutes the
carry-forward error on each flagged test without retraining.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

The following rows use the logistic model. Better and worse compare
stage mean absolute errors against carry-forward with ties within 1e-12
in fraction units. Missed means worse than carry-forward without warning.
The first three rows use the same 77 targets, the last three use 44.

| Minimum specimens | Stages ahead | Warnings | Worse | Better | Tied | Missed |
|---|---:|---:|---:|---:|---:|---:|
|1|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|1|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|1|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|2|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|2|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|
|2|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|⟨n⟩|

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

The stage 16 liver forecast at horizon three triggered a warning. The
largest recent change was ⟨n⟩ percentage points per stage. Across
the eight matched liver stages, substituting carry-forward on warnings
would reduce the logistic error from ⟨n⟩ to ⟨n⟩ percentage points.
Always using carry-forward yielded ⟨n⟩. The rule was devised after
seeing the extreme miss. This replay cannot establish prospective value.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_forecast_test.js`.*

Run node stage_forecast_test.js and the stage_shares_test.py browser
check with the pinned local report. The latter checks warnings against
independent predictions and compares hypothetical errors on the same
targets. Inspect flagged predictions in the horizon comparison.

### Earlier stages versus the loaded specimens

In stage_view.html load the three original Amira label files. Use the
local observation file control above the statistics cards to select
the same pinned report used by stage_shares.html. Change Withheld
candidate to switch the tissue on all three cards. The model, horizon
and training-pair controls affect only the report panel.

The reader checks size and the full report fingerprint before parsing.
A card requires a unique catalog label, one workbook tissue heading,
one observation with the same stage and specimen identifier, and a
matched share. Candidate mappings preserve the workbook definitions
including lumen for stomach and oesophagus, excluding lumen for neural
tube and using the hepatic diverticulum / liver column for Liver.
These definitions may differ from the geometric labels. Neither bar
uses the grid box as its denominator. Each observed share comes from
the workbook's total intra-embryonic volume for that specimen.

The prediction uses atlas observations through the cutoff only. The
three counts correspond to the consecutive training stages ending at
that cutoff. A missing training stage prevents fitting but leaves the
observed value visible. Requiring pairs applies to training only.
The signed difference is prediction minus observed share. Historical
ranges summarize earlier misses. They have no clinical interpretation.

| Stage and specimen | Workbook liver share | One-stage linear prediction | Training counts |
|---|---:|---:|---|
|13 / 836|⟨n⟩|Unavailable|⟨n⟩, ⟨n⟩, ⟨n⟩|
|18 / 6524|⟨n⟩|⟨n⟩|⟨n⟩, ⟨n⟩, ⟨n⟩|
|23 / 9226|⟨n⟩|⟨n⟩|⟨n⟩, ⟨n⟩, ⟨n⟩|

*⟨n⟩: computed from the de Bakker atlas files and thesis supplement; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_report_test.js`, `python -B tests/stage_view_test.py`, `python -B tests/stage_shares_test.py`.*

Run node stage_report_test.js with the report path to reproduce this
example. Set the STAGE_SHARE_REPORT environment variable to the path
before running python -B stage_view_test.py to exercise the optional
panel. Without that variable the browser test skips the panel checks.
Run python -B stage_shares_test.py with the report path to exercise
the standalone reader. Keep generated observation files outside the
repository.

### Within-tissue radial prediction

Open How does the tissue fill space? in the three-stage comparison.
For each selected candidate, measure distances in the chosen grid
proportions from the full label centre to the viewer's deterministic
sample of at most 6,000 cell centres. Sort those distances and select
1,000 midpoint ranks using floor((index + 0.5) times sample size / 1000)
with zero-based indexing. Divide each profile by the root mean square
of the selected radii. Radius units are dimensionless.

Retain stage 18 or add the stage 13 to 18 difference once. Pool adjacent
out-of-order quantiles by least squares, bound below at zero and normalize
again. Stage 23 enters only the score. The error is the root mean square
of quantile differences. The table averages these errors across ten
labels with equal weights.

| Grid proportions | Stage 18 retained | Extrapolation | Labels improved |
|---|---:|---:|---:|
| Unit cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Header centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Section table depth | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_radial_test.js`, `python -B tests/stage_radial_test.py`, `python -B tests/stage_view_test.py`.*

Only the neural tube improved in each comparison. The scenarios reuse
specimens. A radial profile discards direction, absolute scale and
topology. A good score cannot establish surface agreement. The stage
index step is an assumption across three individuals. The scoring
specimen was previously examined in this project.

Run node stage_radial_test.js for synthetic invariances and failures.
Run python -B stage_radial_test.py to serialize and hash predictions
before fetching stage 23. Separate array calculations and isotonic
regression reproduced the viewer profiles and scores within 1e-12
absolute tolerance, sharing the viewer samples and centres.
Run python -B stage_view_test.py for the browser chart and clearing
checks. No source geometry is written to disk by the numerical replay.

### Directional shape replay

For each target tissue, measure signed sample offsets from its full grid
centre along the nine unit vectors toward other tissue centres in that
specimen. Divide by the root mean square sample radius. Each profile uses
200 sorted values at zero-based indices floor((i+0.5)*N/200), where i
runs from 0 to 199 and N counts sampled points. The viewer shows the
central ⟨n⟩ percent of positions and the median. This spread describes
space within a specimen and carries no forecast confidence level.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_radial_test.py`, `python -B tests/stage_view_test.py`.*

Compare keeping stage 18 with twice stage 18 minus stage 13, pooling
crossing ranks by least squares within each direction. Stage 23 supplies
its own corresponding axes for scoring only. Compute dimensionless root
mean square error over ranks and directions, then average the ten tissue
errors equally. Lower is better.

| Grid | Keep stage 18 | Extrapolate | Tissues improved by extrapolation |
|---|---:|---:|---:|
| cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| table | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_radial_test.py`, `python -B tests/stage_view_test.py`.*

Keep persistence as the reference. The four grids reinterpret the same
specimens. Directions are dependent and reflect changes in nearby landmarks
as well as target shape. Reflection and absolute size are invisible.
The nine fitted profiles need not describe any single realizable surface.
This retrospective comparison cannot establish individual development.

Run node stage_projection_test.js for synthetic invariance and failure
cases. Run python -B stage_radial_test.py to freeze prediction bytes before
loading stage 23 and compare against independent array calculations and
isotonic regression using shared samples and centres. All ⟨n⟩ directional
comparisons passed at absolute tolerance 1e-12. Run python -B stage_view_test.py
to exercise direction selection, tissue changes and clearing in the browser.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_radial_test.py`, `python -B tests/stage_view_test.py`.*

### Two-stage mean as a competing estimate

After seeing the extrapolation results, we tested whether giving equal
weight to stages 13 and 18 at each rank could reduce specimen variation.
This exploratory replay reuses stage 23. Freezing the predictions before
fetching stage 23 prevents a computational dependency within the run,
but the design has already seen the outcome.

| Grid | Keep stage 18 | Two-stage mean | Tissues with lower error from averaging |
|---|---:|---:|---:|
| cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| table | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The stomach and myocardium had lower error from averaging on every grid.
Liver and heart lumen improved only on cube, thyroid gland only on edges
and centres. The average across tissues favored keeping stage 18 on every
grid. Preserve that reference and test the two consistent tissue findings
on separate specimens before considering any tissue-specific selection.
The numerical replay above checks the mean errors by direction and across
directions with the same absolute tolerance. All scores are dimensionless.

### Sensitivity to which cells are sampled

Run python -B stage_sampling_test.py. For each tissue the sampler walks
occupied cells in storage order, taking one cell per equal rank interval
at a fractional offset of ⟨n⟩, ⟨n⟩, ⟨n⟩ (viewer default), ⟨n⟩ or
⟨n⟩. Each stage uses one offset across tissues. All 125 combinations
of three offsets are evaluated per grid, holding full centres fixed.
The difference is two-stage mean error minus stage 18 persistence error,
averaged equally across ten tissues. Positive values favor persistence.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_sampling_test.py`.*

| Grid | Dimensionless mean difference range | Stomach averaging wins | Heart muscle averaging wins |
|---|---:|---:|---:|
| cube | ⟨n⟩ to ⟨n⟩ | ⟨n⟩/125 | ⟨n⟩/125 |
| edges | ⟨n⟩ to ⟨n⟩ | ⟨n⟩/125 | ⟨n⟩/125 |
| centres | ⟨n⟩ to ⟨n⟩ | ⟨n⟩/125 | ⟨n⟩/125 |
| table | ⟨n⟩ to ⟨n⟩ | ⟨n⟩/125 | ⟨n⟩/125 |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_sampling_test.py`.*

The cube stomach difference spans ⟨n⟩ to +⟨n⟩. This qualifies
the default-sample result above. Only myocardium consistently favored
averaging across all tested settings. No new specimens were observed.
These are sensitivity ranges without a probability interpretation.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_sampling_test.py`.*

### Full-grid check of the two selected tissues

Run python -B stage_full_grid_test.py to stream the same three pinned
specimens and check all 24 displayed errors in stage_view.html at six
decimal places. The replay enumerates occupied grid indices directly from
decoded planes for stomach and myocardium. It checks strict index order,
counts and centres against the horizontal-run reader and compares the
stage 13 one-direction-at-a-time calculation to a matrix calculation.
All occupied positions contribute to the normalization and sorted ranks.
Scoring still uses 200 ranks on each of nine axes. Other tissue centres
provide the landmarks. No raw geometry is saved.

Averaging gave the lowest error in both tissues on all four grids. The
smallest improvement over persistence was ⟨n⟩ for stomach on cube,
within the spread from changing sample origin. The largest heart muscle
improvement was ⟨n⟩ on centres. These dimensionless differences
compare profiles of segmented grid positions, not biological cell counts.
The tissues were selected after seeing the sampled results. The same
specimens and labels underlie both calculations, so this only checks
whether systematic subsampling changes the observed ordering.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_full_grid_test.py`.*

### All ten tissues on full grids

The expanded stage_full_grid_test.py supersedes the two-tissue coverage
limit above. Run python -B stage_full_grid_test.py to compare all 120
displayed errors, tissue identifiers and highlighted minima. The reader
keeps flat indices for one specimen, expands one tissue at a time into
16-bit unsigned grid coordinates, computes the radius from axis counts
and fills one reusable projection array in chunks of ⟨n⟩ positions.
The largest tissue in this replay was the stage 18 neural canal with
⟨n⟩ grid positions. The browser shows recorded aggregate scores
for the selected tissue and can reveal the whole table.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_full_grid_test.py`.*

Mean dimensionless errors across the ten labels, weighted equally, follow.
The final column counts labels for which retaining stage 18 was best.
The two-stage mean won all remaining comparisons.

| Grid | Retain | Two-stage mean | Extrapolate | Retain wins |
|---|---:|---:|---:|---:|
| cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |
| table | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/10 |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_full_grid_test.py`.*

The three stages still represent three different specimens. Full coverage
of labeled positions removes the sampling step only. Segmentation,
spacing, landmark choice and the 200-rank representation remain sources
of uncertainty. Keep stage 18 persistence as the overall reference.

### Directional profile overlay

In stage_view.html enable Show profile direction in the scene. The
landmark selector beside the scene and the selector in the profile chart
control the same measurement. Each visible stage uses its own full-grid
target centre and landmark centre. The arrow connects those two points
after applying the active fit, including the selected omission. When the
projected endpoints are within 26 canvas pixels, a small ring and text
replace the arrow to avoid implying an identifiable screen direction.
The camera can zoom out to include the endpoints. Close view frames only
visible layers.

The chart measures the original scaled grid before registration. In
particular a nonlinear fit can bend the path between the two endpoints.
The straight arrow shows their displayed relationship only. Its projected
length has no interpretation as tissue growth, displacement over time or
a physical transport path. Changing the overlay does not alter the scores.
Run python -B stage_view_test.py for real-file interaction checks.

### Landmark-guided sampled sections

In stage_view.html choose a profile landmark and enable Highlight a
cross-section through the target. The section and directional chart
share the same signed offsets. Each offset is the dot product of a
sample position relative to the full target centre with the unit vector
toward the landmark centre, divided by the root mean square sample
radius. Grid proportions apply before the calculation. Position and
thickness are dimensionless multiples of that stage-specific radius.

A point belongs if its offset is at least position minus half the
thickness and strictly below position plus half the thickness. The
viewer preserves each original sample index through alignment. White
dots highlight members in the fitted scene and the count includes
members hidden by overlapping markers. A nonlinear fit may bend the
displayed slab. Rotation and refitting leave original membership
unchanged for a given target, landmark, grid and slab. Equal normalized
offsets need not correspond to homologous tissue between specimens.

This view samples up to 6,000 grid positions per target. An empty
selection does not prove a gap in the full tissue. Counts cannot
establish cross-sectional area or numbers of biological cells.
Run node stage_projection_test.js for geometry and boundary cases and
python -B stage_view_test.py for the three-file viewer regression.

### Counting every labeled centre in a selected slab

Enable the section highlight, choose the profile landmark and click
Measure full grid. The viewer reuses the horizontal runs from indexing.
It tests the original grid centres at the chosen spacing against the
same half-open bounds and sample-derived radius used by the highlight.
Within each run the signed projection is monotone. Search the run in
reverse for negative horizontal slope and subtract the lower-bound
indices of the two limits. A constant run is wholly inside or outside.
A mismatched total or invalid run makes the measurement unavailable.

The full calculation uses grid coordinates directly. The display sample
stores fractional positions at 32-bit precision, so rounding can affect
membership exactly at a boundary. The count describes centres, without
partial occupancy corrections, surface area or biological cell inference.
The run index stays in memory until the comparison is released. The
button avoids repeating the search on every slider movement.

Default unit cube, stomach toward heart lumen, position zero and thickness
0.2 in sample radius units, with all three layers visible:

| Stage | Inside slab | Total labeled grid centres |
|---|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_section_reference_test.py`, `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

Run python -B stage_section_reference_test.py to enumerate the original
stomach positions from decoded planes and compare with these counts.
Run node stage_projection_test.js for exhaustive synthetic comparisons
and python -B stage_view_test.py for the corresponding browser controls.
The reference calculation shares the pinned files and full tissue
centres. It checks the counting algorithm on those inputs only.

### Central-plane area through occupied boxes

Measure full grid also reports the area of the intersection between the
central plane and the union of occupied grid boxes. This is independent
of slab thickness. It uses the selected spacing and sample radius before
alignment. The unit cube and shape modes give relative square units.
Length mode with a non-cube spacing gives assumed square millimetres.
Neither specimen calibration nor true tissue boundaries are established.

Each horizontal run forms one rectangular box. Project its three side
lengths onto the unit plane normal, take absolute values and order them
from largest to smallest as A, B and C. Let t be half their sum minus
the absolute distance of the box centre from the plane. Let F be the
cumulative distribution of the sum of two independent uniform coordinates
on [0,B] and [0,C]. The section area is box volume times
(F(t) - F(t - A)) / A. This follows by integrating the uniform density
along the widest projected side. Add box contributions with compensated
summation. For an axis-aligned plane, grid intervals include their lower
face and exclude their upper face to count a shared face once.

In the default stomach example above the central plane has areas
⟨n⟩, ⟨n⟩ and ⟨n⟩ in relative square units for
stages 13, 18 and 23. The separate Python reference intersects individual
box edges, sorts vertices in the plane and sums polygon areas. It shares
the original labels and centre coordinates. Agreement at seven displayed
significant digits checks computation on these inputs only. Do not infer
physical growth from the relative values.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_section_reference_test.py`, `python -B tests/stage_view_test.py`.*

Run node stage_projection_test.js for analytic shapes and shared faces,
python -B stage_section_reference_test.py for the polygon reference and
python -B stage_view_test.py for the displayed values and unit switching.

### Face-on section drawings

Measure full grid also draws the central plane for each visible specimen.
The renderer solves the plane equation along its largest absolute normal
component, clips each intersected run rectangle to the remaining two
faces and maps the vertices onto an orthonormal basis in that plane.
The basis follows local file axes. A change of dominant component can
rotate the drawing. Orientation does not establish anatomical laterality.

The viewer compares the summed signed polygon area in magnitude against
the independent analytic box formula before painting. A relative difference
above 0.0000001 suppresses the drawing. The two methods share the grid,
plane and intersected runs. Agreement does not validate the segmentation
or guarantee that every small feature survives rasterization.

Each image fits its own bounding box. The scale bar spans one quarter of
the longer bounding dimension in the selected units. Compare numbers and
bars rather than apparent screen sizes. The drawing represents the central
plane alone. Slab thickness controls the separate grid-centre count.
Changing section parameters clears the old drawings until remeasurement.

Run node stage_projection_test.js to compare signed polygon sums against
analytic areas. Run python -B stage_view_test.py to check three rendered
stomach sections against the edge-intersection references, inspect nonempty
canvas pixels, change the section and measure a single neural canal layer.

### Shared upward direction for face-on sections

The default now replaces local grid orientation when a common landmark
is available. In each specimen, take the unit normal from the target
centre toward the profile landmark. For each other candidate, project
its unit direction from the target into the plane. Its projected length
is the dimensionless sine of the angle to the normal. Reject a candidate
if any stage has an undefined direction or a projected length below 0.1.
This cutoff is a display heuristic. It limits amplification of directional
noise when normalizing a short projection. It has no clinical meaning.

Automatic mode maximizes the smallest projected length over all three
stages, including hidden stages. Ties use sorted label order. The selector
also offers each eligible landmark and local grid axes. If no candidate
qualifies, the viewer explicitly reports local grid orientation. The
upward vector points along the normalized projection. The rightward vector
is the cross product of the upward vector and the profile normal. Proper
rotations preserve this construction. Mirrored file coordinates can
reverse the horizontal direction. This provides no left-right anatomical
identification or proof of homologous sections.

Orientation affects the drawing and the fitted scale bar. The section
plane, occupancy and area calculations are independent of this choice.
Changing orientation clears prior drawings until Measure full grid runs
again. Run node stage_projection_test.js for orientation geometry and
python -B stage_view_test.py for the automatic, manual and local modes.
 
### Shared scale and centre for visible cuts

The viewer now defaults to a common frame after Measure full grid.
The earlier individual fit remains available by clearing Share scale and
centre across visible cuts. Switching modes reuses measured polygons.
The common square spans twice the largest absolute in-plane coordinate
across all valid visible polygons. Its origin is the projection of each
specimen's full target centre onto its section plane. Changing the set
of visible stages can change the common span.

The cross marks that origin. The ring marks the section area centroid.
For each polygon, sum signed triangle areas times triangle centroids
and divide the combined first moment by the total signed area. This
weights separated pieces by area and allows centroids outside tissue.
Offset is the in-plane distance from cross to ring. Empty sections
contribute no bounds or centroid. Individual fitting centres the
bounding box and hides both markers.

In the default unit cube stomach comparison, individual box intersections
give offsets of ⟨n⟩, ⟨n⟩ and ⟨n⟩ in relative
units at stages 13, 18 and 23 respectively. The reference calculation
uses box edges and polygon moments in a different plane basis. Both
calculations use the same file labels, centres and profile direction.
The offsets are within-specimen shape measurements. They cannot establish
movement between stages. In relative modes the shared display scale
compares normalized geometry. A shared physical scale remains conditional
on the selected file spacing and assumed units.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_section_reference_test.py`, `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

Run python -B stage_section_reference_test.py for the individual box
reference, node stage_projection_test.js for common bounds and
python -B stage_view_test.py for offset and display switching checks.

### Pairwise section overlap

After measuring with a shared scale and a shared upward landmark, expand
Compare shared and distinct regions. At least two visible sections must
pass the drawing checks. A local grid orientation or an individual fit
disables comparison. Changing the section clears the previous comparison.

The renderer fills each unannotated polygon path on a transparent square
centred at the projected tissue centre. A pixel belongs to the section
when its opacity is at least 128 on the 0 to 255 scale. White shows the
intersection, teal the first stage alone and orange the second alone.
Overlap is the intersection count divided by the union count. A mask
with no occupied pixels at any tested resolution leaves the score
unavailable. The largest area discrepancy compares the two raster areas
at 1,024 pixels per side to their respective analytic areas using the
larger absolute relative difference. This is not an overlap error bound.

Default stomach section with the automatic shared guide, unit cube
spacing and software canvas rendering in Edge, in percent:

| Stages | 256 per side | 512 per side | 1,024 per side |
|---|---:|---:|---:|
| 13 and 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 and 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 and 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

Each pair uses the same frame determined by all visible sections.
These are approximate geometric comparisons of different specimens.
The numbers depend on landmarks, orientation, grid proportions and
rasterization. They cannot identify shared biological material, track
movement or establish normal development. Run node stage_projection_test.js
for mask arithmetic and python -B stage_view_test.py for real imports,
area checks and clearing on changes of scale and orientation.

### Sensitivity to the upward landmark

Open Compare shared and distinct regions and choose Compare all upward
landmarks when at least two guides qualify. The viewer projects the
existing polygon coordinates into each alternative orthonormal basis
using the four pairwise dot products of the original and new basis vectors.
The plane, profile landmark, projected tissue centre and spacing stay
fixed. The square frame spans twice the largest distance of any visible
polygon vertex from its origin. This encloses every tested rotation.
Each row uses 1,024 pixels per side. The preview fits the selected
orientation more tightly, so rounding and boundary pixels can differ.

Default stomach sections with all eight eligible landmarks, unit cube
spacing and software canvas rendering in Edge:

| Stages | Automatic guide | Minimum | Maximum |
|---|---:|---:|---:|
| 13 and 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 13 and 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 and 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

For stages 13 and 18, myocardium gave the minimum and surrounding
mesenchyme and mesentery gave the maximum. The automatic guide is chosen
by angular separation before scoring. Its high overlap in this pair
does not establish anatomical correctness. The ⟨n⟩ percentage-point
spread exceeds the observed resolution variation in the earlier preview.
These ranges describe sensitivity to the eligible landmarks on three
specimens. They do not estimate population variability or prediction
uncertainty. Missing pixel coverage prevents reporting a complete range.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

Run node stage_projection_test.js to compare transformed coordinates
against direct projection and python -B stage_view_test.py for the
three-specimen comparison and guide table.

### Multi-landmark section alignment and held-out scoring

Choose Multiple landmarks in the upward direction selector to fit
rotations using every eligible projected direction with equal weight.
The stage 13 frame follows the automatic guide. For each other stage,
average the sines and cosines of directional differences from stage 13.
Use the angle of this vector to rotate the basis. This minimizes the sum
of squared chord distances on the unit circle. The minimum resultant
length across fitted stages measures agreement on a zero to one scale.
The option requires two guides and a mean resultant length above ⟨n⟩
in each fit. No reflection, translation or scaling is fitted.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_orientation_test.py`, `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

For the direction consistency report, remove one eligible guide at a
time. Choose the highest-ranked remaining single guide and fit the
multi-landmark alternative using only the remaining guides. Score both
by the mean absolute shortest angular difference of the omitted projected
direction between stages, in degrees. Each pair requires at least three
eligible guides and all folds to be defined. The target, axis and
specimens remain shared. Overlap never enters the fit or selection.

Run python -B stage_orientation_test.py to compare the viewer against an
independent planar orthogonal Procrustes calculation using singular value
decomposition with reflections excluded. All ⟨n⟩ ordered target and axis
choices times three stage pairs per spacing agreed within 1e-8 degrees
absolute tolerance. Each table mean weights the ⟨n⟩ pair scores equally.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_orientation_test.py`.*

| Grid | Automatic single, degrees | Multiple, degrees | Multiple lower |
|---|---:|---:|---:|
| cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/270 |
| edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/270 |
| centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/270 |
| table | ⟨n⟩ | ⟨n⟩ | ⟨n⟩/270 |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_orientation_test.py`, `node tests/stage_projection_test.js`, `python -B tests/stage_view_test.py`.*

Keep automatic single-guide alignment as the default. The multi-landmark
fit had greater mean disagreement under every convention, despite lower
errors for some choices. Directional disagreement can reflect anatomy
as well as orientation. These dependent comparisons of three specimens
do not validate registration or establish patient trajectories.
Run node stage_projection_test.js for constructed counterexamples and
python -B stage_view_test.py for viewer switching and preserved area.

### Reflection diagnostic for section coordinates

The direction consistency disclosure now compares a third method. In
each held-out fold, fit both possible planar orientations to stage 13
using the remaining directions. For each sign, average the complex unit
vectors for the reference angle minus the signed source angle. The
argument of the mean gives the rotation. Choose the sign with the larger
mean magnitude, which minimizes squared chord distance on the training
directions. The sign is never chosen from the held-out error.

If the two magnitudes differ by at most 1e-10, leave that stage's sign
unresolved. Withhold the pair mean if any fold for that pair is ambiguous.
Opposite orientation counts compare the two fitted signs in each fold.
A fit that mirrors both stages preserves their relative handedness.
No reflection is applied to the section drawings by this diagnostic.

Run python -B stage_orientation_test.py to replay all ordered choices.
An independent matrix decomposition checks the held-out mean angles
and counts of opposite signs. Each row below averages 270 pair scores
in degrees. Wins and losses compare reflection allowed against rotation
only for multiple landmarks, with differences within 1e-8 degrees tied.

| Grid | Rotation only | Reflection allowed | Lower | Higher | Tied |
|---|---:|---:|---:|---:|---:|
| cube | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| table | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_orientation_test.py`.*

Allowing reflection reduced the stage 13 versus ⟨n⟩ mean on each grid,
but increased the other two pair means and the overall mean on each
grid. Keep the diagnostic separate from displayed anatomy. Directional
disagreement can also arise from specimen differences, segmentation,
landmark choice or spacing. Neither the sign nor the score establishes
anatomical laterality. The same three specimens supply all comparisons.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_orientation_test.py`.*

### Surrounding tissue on the target plane

After Measure full grid, select Show all ten tissues on these planes.
Each stage retains the selected target centre, the target sample radius,
the profile direction and the current in-plane orientation for every
label. Only the occupied runs and expected label count change. This
keeps a displaced plane at the same location for all ten structures
within a specimen. The separate context panels share a scale across
visible stages and include all valid section bounds. Their frame can
differ from that of the target-only panels.

The table gives central-plane area in relative square units or assumed
square millimetres according to the active grid convention. Select a
tissue in the table to dim other structures across the visible stages.
Selecting it again restores the full display. Zero indicates no positive
area on this plane in the current segmentation. It cannot establish
an absent organ. Blank space can contain any of the omitted labels.
The colour scheme identifies labels across panels. Neither colours nor
shared planes establish homologous anatomy or longitudinal development.

Run python -B stage_context_area_test.py to enumerate individual occupied
boxes in bounded batches and calculate reference polygons by intersecting
their edges. Run python -B stage_view_test.py to compare the browser's
horizontal-run calculation with the 30 reference areas at absolute
tolerance 1e-12 in relative square units, including 11 zero-area cases.
The reference uses the same source grids and target and landmark centres.
It covers the default stomach centre plane toward the heart lumen at
stages 13, 18 and 23. Run node stage_projection_test.js for a displaced
plane across adjacent synthetic labels and face ownership.

### Specimen-specific sections for every occupied nonzero code

After Measure full grid and Show all ten tissues on these planes, select
All codes for a visible stage. The specimen panel keeps the target
plane and fits its own scale to the full section. The ten shared labels
retain their colours. Extra labels use local codes and show candidate
names only when available. Colours and equal numbers across specimens
cannot establish matching structures. A zero area disables highlighting
for that row. The separate ten-tissue view remains available.

The optional index stores horizontal runs for extra labels in memory.
Its limit is 16,777,216 runs per specimen, with two unsigned 32-bit
integers per run, at most 128 mebibytes of run data. A mebibyte is
1,048,576 bytes. This excludes overhead, copies and the shared index.
Beyond the limit the extra section is unavailable. Changing the plane
clears the local section. During a local calculation the viewer yields
between batches and checks that the panel is still connected.

Default stomach centre plane toward the heart lumen, unit cube:

| Stage | Occupied nonzero codes | Positive areas | Extra codes | Positive extra areas |
|---|---:|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_all_codes_test.py`, `node tests/stage_materials_test.js`, `python -B tests/stage_view_test.py`.*

Run python -B stage_all_codes_test.py for an exhaustive decoded-plane
scan of nonzero codes outside the ten shared labels. The reference
intersects individual grid boxes and compares the resulting polygon
areas with the run calculation at absolute tolerance 1e-12 in relative
square units. The two calculations share the source grids and target
and landmark centres. Run node stage_materials_test.js for row splits,
sample stability and block transitions. Run python -B stage_view_test.py
for the specimen controls and shared area consistency. These tests do
not validate candidate names or establish complete anatomical coverage.

For specimen-local extras the browser builds drawing paths in groups
of at most 512 polygons. This limits individual path size for dense
structures such as stage 18 code ⟨n⟩, which produced 218,147 intersected
runs on the default plane. The area sum uses all polygons before display
rasterization. Antialiasing at batch edges can affect individual pixels.
The progress indicator updates between labels, so a single large label
can still delay interaction.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_all_codes_test.py`, `node tests/stage_materials_test.js`, `python -B tests/stage_view_test.py`.*

### Inspecting a point on a tissue section

Select a point in a surrounding-tissue canvas or focus the canvas and
use the arrow keys. Hold Shift for ten canvas pixels per step. Escape
clears selection. A ring locates the point and the readout gives the
stage, zero-based source grid indices in file axis order and the code
when available. Selecting a table row clears the point cursor.

The inverse transform removes the canvas translation, shared zoom and
vertical flip. It reconstructs a point from the full target centre, the
normal times the signed plane offset and the two in-plane basis vectors.
Divide each coordinate by its axis extent, multiply by the corresponding
grid dimension and take the floor. The lower face belongs to a cell and
the upper face to its neighbour. Points beyond the grid are reported
separately. The viewer searches the sorted horizontal runs of each
displayed label for the resulting linear index. Clicking the ten-label
view cannot identify an omitted label. Switch to the single specimen
all-code view for the remaining occupied nonzero labels.

This identifies the grid box at the requested coordinate. Antialiased
pixels can mix adjacent colours and a thin region can be narrower than a
screen pixel. The readout does not infer identity from colour. Local code
numbers and provisional candidate names remain specific to the source.
Run node stage_projection_test.js for inverse mapping and ownership tests
and python -B stage_view_test.py for pointer and keyboard interaction.

### Why a section code remains unresolved

Select a coloured region or its active row in a single specimen section.
The point inspector reports the stored code. For additional codes with
competing colour matches it also explains the ambiguity. Slot numbers
are local to one material table. Reproduce with
`python -B stage_palette_audit.py` and `node stage_names_test.js`.
The first command reads the pinned file pairs and checks the derived
index sets against stage_palette_audit.js. The browser uses these
precomputed sets with the matching specimen fingerprint.

A match permits one level per channel on a scale from 0 through 255.
For each competing slot, fix its assignment to the selected position
and test whether the remaining table admits a full matching using
only allowed pairs. An uncoloured background is fixed to position zero.
Stage 18 retains the unoccupied slot 95. This calculation tests a
hypothesis about the table and cannot establish anatomical identity.

| Stage | Nonzero positions failing bidirectional uniqueness | Positions with only one option under the extra assumption |
|---|---:|---|
| 13 | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩, ⟨n⟩, ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_palette_audit.py`, `node tests/stage_names_test.js`.*

All five conditional results remain unresolved. Even under this assumption
code ⟨n⟩ permits slots 1 and 31 at stage 18 and slots 1 and 23 at stage 23.
Stage 13 has a unique colour match for code ⟨n⟩. No assignment is transferred
between specimens or introduced into the alignment by this diagnostic.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_palette_audit.py`, `node tests/stage_names_test.js`.*

### Perpendicular cuts through one selected cell

In the stage comparison, open the tissue sections, choose an All codes
stage and select a point on the cut. Arrow keys move the selection and
Escape clears it. The three additional views each span 81 by 81 stored
cells, centred on the cell containing the selected point. X, Y and Z
denote the first, second and third file axes. The first displayed axis
increases rightward and the second downward. The fixed index appears in
the caption. Orientation relative to patient anatomy remains unknown.

The views read runs of consecutive labelled cells from the source grid.
They use the table colours, preserve zero separately from out-of-bounds
locations, and use the selected spacing model for display proportions.
They show discrete sections through the cell centre. The original oblique
plane may intersect the cell away from its centre. No interpolation or
anatomical correspondence across specimens is assumed.

Run `node stage_windows_test.js` for comparisons with synthetic dense
volumes and `python -B stage_view_test.py` for browser interaction and
independent source checks at selected centres.

#### Following a structure through the volume

The marker on the original oblique cut stays fixed while the volume
centre moves. Click a cell in any perpendicular cut to centre all three
views on it. Arrow keys move along the displayed axes. Page Up adds one
to the fixed file index and Page Down subtracts one. Hold Shift for ten
cells. Moves beyond the stored grid are ignored. Home or Return to marked
cell restores the starting position. Selecting another point on the
original cut sets a new starting position.

The volume readout reports offsets in cells along the three file axes.
Unequal spacing means equal index steps may cover different distances.
The table highlight and original section readout continue to describe
the initial selection. The volume readout follows the new centre,
including zero and unresolved codes. This interaction follows stored
labels within one specimen and does not establish continuity between
regions or developmental stages.

#### Local three-dimensional surface

Open Explore the local three-dimensional surface below the perpendicular
cuts. The viewer reconstructs the current nonzero code from its stored
runs in a box reaching up to 15 cells from the volume centre on each
axis. All matching cells are included, even disconnected pieces.
Changing the volume centre updates the surface. Drag or use arrow keys
to orbit and press Home while focused on the surface to reset the camera.

The reconstruction uses rectangular cell faces with proportions from
the selected spacing model. Teal counts faces touching a different
stored value, including zero. Amber marks artificial cuts where the
adjacent cell outside the window has the same code. Grey marks missing
neighbours beyond the source file. Counts include hidden faces and
internal cavities. They are dimensionless face counts, not physical
areas. The cursor ring is projected over the surface even when the
selected cell is hidden. No smoothing, gap filling or inferred biological
identity is used.

Run node stage_local_surface_test.js for synthetic boundary cases.
The stage_view_test.py browser regression compares the initial local
counts for code ⟨n⟩ at each of three specimens against separately decoded
source cells and their immediate neighbours.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_local_surface_test.js`.*

#### Isolating the cursor piece

The default surface shows all matching cells. Select Isolate the piece
under the cursor to keep only matching cells reachable from the centre
by crossing shared faces inside this window. Edge and corner contacts
do not join pieces. The summary gives the piece count and the number of
cells in the cursor piece out of all matching cells. The surface and its
face counts follow the selected mode. The perpendicular sections retain
every code for context.

A piece is local to the current box. Two pieces can reconnect beyond
the cut, so moving the window can change membership even when the
centre code stays constant. No anatomical identity or whole-specimen
disconnection follows from this calculation.

#### Following paths outside the crop

After isolating the cursor piece, enable Follow connections through the
full specimen grid. The viewer groups the selected code's maximal row
runs across adjacent rows and planes, allowing shared faces only. Each
local piece is assigned to the full component of one of its cells.
The surface still shows the original window. It now includes every local
piece connected to the cursor through the stored grid. Surface counts
remain local. The separate full component count includes cells outside
the window. The viewer retains only the current code's partition.

For code ⟨n⟩ in each pinned specimen, the following controls use zero-based
file coordinates. Grid cells are discrete samples. No correspondence of
code ⟨n⟩ between specimens is implied.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_reconnect_reference.py`, `python -B tests/stage_view_test.py`.*

| Stage | Cursor | Connected local pieces | Visible cells with full paths | Full cursor component | All components of this code |
|---|---|---:|---:|---:|---:|
| 13 | ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_reconnect_reference.py`, `python -B tests/stage_view_test.py`.*

Run python -B stage_reconnect_reference.py to check the reference counts.
Its output lists local pieces, connected local pieces, visible cells,
full cursor component cells and total components. It uses independent
component labeling on the same decoded sources. Stage 18 joins labels
in 16-plane groups by shared faces across group boundaries. Run
python -B stage_view_test.py to check browser counts and restoration
of the local view. These checks cannot validate source segmentation,
anatomical identity or connections beyond the stored field.

#### Whole-component overview

In the local surface panel, enable isolation, full specimen paths and
Show whole component. The blue model covers the entire connected
component containing the cursor. Uncheck the overview to return to the
local surface at the same camera angle. The ring projects the selected
source cell centre and can appear over an intervening surface.

The renderer fits blocks to the component bounds, starting with at most
64 blocks per file axis. It halves the resolution limit and rebuilds
if the boundary exceeds 120,000 faces. Each source cell contributes
once to the population of one block. Any positive population fills
the display block. Partial blocks end at the component bounds.
Neighbouring blocks influence lighting only. The blue model can hide
gaps, thicken thin structures and introduce apparent contacts. Use the
source cuts for detail. Local counts above the overview remain local.

The reference script above now appends occupied block count and maximum
block widths in source cells along the three file axes. It reduces dense
component masks directly, independently of the viewer's run aggregation.
The three checked code ⟨n⟩ examples used the initial resolution limit.
No inference of biological continuity follows from display occupancy.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

#### Specimen assembly

In the section viewer, select All codes for a stage and expand Assemble
specimen tissues. The default shows all pieces of ten shared candidates.
All nonzero codes expands the selection to every occupied nonzero code
in that file. Clear selection and search by name or code to isolate a
structure. Searching changes the list only. Hidden entries keep their
selection. Unresolved codes remain numbered. Presets restore full depth.

The depth control retains layers from the start of file axis Z.
Drag or use arrow keys to rotate. Home resets the camera. Changing
visibility preserves camera angles and the common spatial frame.

The renderer uses the selected spacing model and one fixed file grid
with at most 80 display blocks per axis. It retains a separate occupancy
bit for each candidate in every block. Filtering combines only the
visible bits. White shading identifies multiple visible codes in one
block, including codes separated by empty source samples. The displayed
surface encloses the union of occupied blocks. The depth cut may expose
artificial faces. Apparent contacts and gaps require source inspection.
The view cannot establish tissue identity, patient orientation or
correspondence across stages.

Run node stage_assembly_test.js for synthetic checks and python -B
stage_view_test.py for the browser comparison with direct source scans.

Default ten-candidate selection

| Stage | Occupied display blocks | Blocks containing several codes |
|---|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_assembly_test.js`, `python -B tests/stage_view_test.py`.*

All nonzero codes at full depth

| Stage | Occupied codes | Occupied display blocks | Blocks containing several codes |
|---|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_assembly_test.js`, `python -B tests/stage_view_test.py`.*

The browser regression checks every code's sample total and both
presets' occupied and mixed block counts against direct scans of the
decoded source grids. Code counts describe stored segmentation labels.
They cannot establish that every anatomical structure was segmented.

#### Original depth planes

Open Inspect original depth planes in the specimen assembly. The
section starts in the last retained block layer. Use the source slider
to visit individual file-axis Z indices starting at zero. The assembly
keeps the entire block layer containing the selected plane. Changing
the assembly depth moves the section to the last plane in the new layer.

The section uses one canvas pixel per stored grid sample. Fit width
resizes the image for display and Actual pixels sets one layout pixel
per sample. This is an index view without physical spacing correction.
X increases rightward and Y downward. Visible codes use the assembly
legend colours. Grey marks hidden codes and dark blue marks stored zero.
Select a point to read its stored code and open three perpendicular
cuts showing all codes, including any hidden in the assembly.

Run node stage_native_test.js to check extraction across row, plane and
storage boundaries. The stage_view_test.py browser regression compares
the full canvas pixel buffer at the middle plane of each specimen with
a separate rendering of directly decoded labels using the displayed
legend. This tests file reconstruction and colour mapping at those
planes. It does not validate tissue identity or patient orientation.

#### Source-resolution surface projections

In Inspect original depth planes, select a first visible surface in
Source view. Both directions use the inclusive range from file index
zero to the selected depth. The first option starts at zero and the
second starts at the selected depth. The file axes X and Y still
increase rightward and downward in both views. Each image pixel before
resizing represents one line of sight through stored samples.

The renderer visits the selected codes in depth order. Once a pixel
has a hit, later samples on its ray are skipped. Hidden codes and
stored zero are transparent. Dark blue indicates no visible hit in the
selected range. Clicking a hit opens perpendicular cuts through its
actual grid position, with all codes shown for context.

Optional shading uses bounded differences of neighbouring hit depths
in grid units. It is illustrative and can emphasize sampling steps.
Turn shading off for the original legend colours. Neither projection
corrects for physical spacing or establishes anatomical orientation.

Run node stage_native_test.js to compare first hits and depths with
exhaustive scans of synthetic grids. The stage_view_test.py regression
compares both unshaded projections with direct scans of the source
files through the middle plane, with all nonzero codes selected.

#### Oblique source tracing

Rotate the specimen assembly, select visible codes and set the depth
cut. Choose Trace original grid at this angle. The worker uses the
current orthographic camera, spacing model and retained depth layers.
It intersects rays with the original horizontal runs of selected labels,
visiting rows and depth planes from the camera towards the specimen.
A run represents adjacent rectangular grid cells of one code. A click
on a hit opens unfiltered perpendicular cuts at the first intersected
source cell. Changing camera, depth or visibility cancels any pending
trace and restores the block preview.

The default 800 by 500 trace samples one ray per pixel centre. Thin structures
between rays can be missed. Hidden codes and zero are transparent.
Lighting uses neighbouring hit depths and is illustrative. Tracing
preserves the grid geometry under the selected spacing assumptions.
It cannot verify the segmentation, physical scale or biological identity.

Run node stage_oblique_test.js for comparison with exhaustive individual
cell intersections on synthetic grids. Run python -B stage_view_test.py
to test the worker, point selection, source labels and preview restoration
in the specimen viewer.

#### Fine sampling and missed surface hits

Choose Fine in Trace resolution before starting an oblique trace.
The camera and field of view stay fixed. Each standard pixel is sampled
at nine positions on a three by three grid. The centre ray retains
the standard direction and position. The 2400 by 1500 image stores
each result separately. Actual trace pixels opens the scrollable
full-size view. Fit trace resizes the image for the screen.

The summary counts standard centres with a hit, groups whose centre
missed but another ray hit, and groups with more than one nonzero
visible code. The last two counts can overlap. Inspect a missed centre
visits the first successful ray in each missed group in row order.
The displayed coordinates and perpendicular cuts belong to that
successful ray. Blank rays are never assigned a neighbouring label.

These counts describe this camera, clipping depth and selection only.
Small objects can still fall between rays. Visible sample counts
cannot establish area, volume or biological identity.

#### Empty-space skipping in oblique views

The worker groups 16 adjacent rows across 16 adjacent depth planes.
For each group it records the minimum start and maximum end along
file axis X of all selected horizontal runs. A ray can advance directly
to the next group when the current one is empty or the entire ray
segment is outside those bounds. Near the bounds a margin of one
ten-millionth of a grid cell keeps the ordinary row checks active.
The bounds can include empty gaps. They never substitute for a hit.

Run node stage_oblique_test.js to compare synthetic intersections and
the two traversal paths. Run python -B stage_trace_benchmark.py for
standard frames or append --fine for fine frames. The benchmark uses
the ten candidate codes, equal grid spacing, full depth, yaw 0.62
radians and tilt negative 0.4 radians. It compares the raw bytes of
the source indices, label codes and floating-point distances. The
reference path disables skipping inside the same tracer. It shares
camera and intersection logic, so this test isolates the effect of
skipping. The synthetic cell-box tests provide a separate reference.

The reported milliseconds include index preparation and tracing in
Node.js. They exclude file loading, segmentation decoding, browser
worker startup, copying inputs into the worker, shading and display.
Each path runs once before three alternating timed pairs. Machine
load can materially affect elapsed time.

#### Automatic source tracing

Choose Auto trace after movement in the specimen assembly to refresh
the source view after camera, selection or depth changes. This option
starts off. The viewer displays the block preview during movement and
waits 250 milliseconds after the most recent preview before launching
a trace at the chosen resolution. Changing the view invalidates the
previous trace, closes its point inspection and cancels pending work.
Stop automatic tracing, Cancel trace and Return to block preview each
leave the viewer in manual mode. Closing the assembly ends the session.

Run python -B stage_auto_trace_test.py for a synthetic browser test
that holds worker replies, delivers them out of order and checks
cancellation. Run python -B stage_view_test.py to compare automatic
and manual images after a camera reset and a tissue selection change.
Browser timing starts at manual trace dispatch or at scheduling after
the automatic preview. It ends after canvas pixel upload and coverage
calculation. Automatic timing includes the 250 millisecond pause.
Neither timing includes initial loading, block preview rendering or
the monitor's presentation delay.

#### Retrospective contact prediction

Open Stage 23 anatomy test in the comparison viewer. Each row covers
one unordered pair of the ten shared candidates. View pair sets the
first label as the withheld candidate and the second as its context
across all three stages. This changes the display and alignment only.

For a pair, count shared grid faces twice and divide by the sum of
the two labels' boundary face counts. Each denominator includes every
other label, stored zero and the field edge. This dimensionless share
is independent of display scaling. It weights all file-axis faces
equally, so it need not equal a physical surface area fraction.

Persistence copies the stage 18 share. The trend adds the stage 13 to
18 difference once and clips the result to the unit interval. This
uses equal increments in stage number, with no assumption about days.
The prediction function receives only the earlier two share arrays.
Stage 23 counts are read for scoring. The candidate list was selected
across all three files, so this is a retrospective comparison within
a fixed list. Each pair receives equal weight. Pairs share labels and
are dependent. One target specimen cannot establish generalization.

Run node stage_contact_forecast_test.js and node stage_faces_test.js
for the model and face-count checks. Run python -B stage_view_test.py
for the integrated comparison. The reference in stage_contact_reference.py
uses the same source decoder and separately counts six faces per cell,
subtracting two for each internal same-label adjacency. It checks each
pair's shares, extrapolation and target face count plus aggregate scores.

### How sensitive is the contact forecast to grid spacing and candidate selection?

In the three-file stage viewer, open the stage 23 anatomy test.
The primary table counts individual grid faces. The sensitivity lines
also weight each face by the product of the two perpendicular-to-normal
grid pitches. This estimates staircase surface area, with no smoothing.
The viewer divides all areas within each grid by its cell volume, which
cancels in the dimensionless share. The reference multiplies pitches
directly. Both use the same decoder and assumptions about label identity.
Header edges divide each span by its cell count. Header centres divide by
one less. Table depth replaces only the centre model's third pitch with
the specimen-specific section spacing used by stage_scale.js.

Each value below is trend mean absolute error minus persistence mean
absolute error in percentage points. Negative values favor the trend.
Removing a candidate excludes its nine pairs from scoring only. Each
remaining pair keeps its original boundary denominator. This is a
sensitivity analysis, with no refitting or simulated tissue removal.

| Weighting | All 45 pairs | 36 pairs excluding neural tube | Largest gap across exclusions |
|---|---:|---:|---:|
| Equal faces | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ (liver) |
| Header edges | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ (myocardium) |
| Header centres | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ (myocardium) |
| Table depth | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ (myocardium) |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

The neural tube exclusion gives the smallest gap in every row.
Keep the original candidate set. Selecting exclusions after inspecting
stage 23 would bias the comparison. The pairs share labels and come from
only three individuals. These ranges are neither confidence intervals
nor evidence that a biological mechanism caused the reversal.

Under each of the three area models, omitting either neural canal or
neural tube pairs individually changes the winner. No other individual
omission does. These two checks share one excluded pair, so the result
does not isolate which interface drives the change. Test the contribution
of that shared pair separately before interpreting either label.

Follow-up on the shared pair alone using the reference recount. For each
model in table order, calculate 100 times the difference between absolute
trend and persistence errors for the neural canal / neural tube pair.
This gives ⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ percentage points,
the largest positive difference in each model. Subtract that contribution
from 45 times the unrounded full gap and divide by 44. The remaining
gaps are +⟨n⟩, ⟨n⟩, ⟨n⟩ and ⟨n⟩ percentage points.
Excluding this one interface alone suffices to reverse all three
area-weighted comparisons. This exploratory calculation used the same
three files and was selected after inspecting the omission results.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Inspecting the original grid behind a forecast pair

After loading the three verified grids in stage_view.html, open the
stage 23 anatomy test and choose View pair for Neural canal / Neural tube.
Open Inspect contact below the statistics for each stage. This control is available for
two shared candidates with at least one common face in that specimen.
The slider uses one-based file plane numbers. Most shared faces returns
to the earliest plane with maximal unweighted count. Plane numbers are
local to a specimen and imply no registration across specimens.

The streaming scan bins every candidate contact by axis and plane before
point sampling. Each face belongs to the cell with the higher index along
its normal. A face between planes therefore belongs to the later plane.
The profile must sum to the complete interface counts on all three axes.
Each displayed section is reconstructed from the two original labels'
row runs and independently recounted against the preceding section.
A mismatch suppresses the section. Both paths share the file decoder.

White, gold and coral mark cells touching the other candidate within
the plane, across planes, or both. A marked cell may own multiple faces.
Counts refer to faces, not highlighted pixels. Hidden structures and
stored zero use the same background. These are unscaled segmentation
sections, with no inferred tissue identity or physical contact mechanism.

Reproduced with python -B stage_view_test.py for the neural canal and
neural tube candidates. Columns give counts of faces by adjacency.

| Stage | Peak plane | Horizontal | Vertical | To preceding plane |
|---|---:|---:|---:|---:|
| 13 | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 18 | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 23 | ⟨n⟩ of ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_view_test.py`.*

At the stage 18 peak, ⟨n⟩ of ⟨n⟩ faces cross planes. This is a
local observation. Check adjacent planes and section spacing before
interpreting this concentration. The peak alone cannot establish
whether segmentation, sampling or anatomy produced the difference.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/stage_view_test.py`.*

### Contact concentration across sections

Inspect contact includes a selectable profile. Gold shows faces to
the preceding plane and teal shows faces within the selected plane.
Each chart has its own maximum. The slider provides single-plane access
where several planes occupy one screen pixel. The section view reports
each plane's area divided by the full area of that same pair, before
alignment. This denominator differs from the forecast's combined tissue
boundaries. All three estimates use the original grid spacing scenarios
regardless of the selected display scale.

The reference scan records cumulative face counts by orientation for
the neural canal and neural tube candidates. Successive differences
give the plane profiles. For each profile returned by verify_contact,
locate the earliest maximum of counts and sum the normalized area
fractions from two planes before through two after. Results in percent
are rounded. Plane numbers start at one.

| Stage | Five counts centered on maximum | Count peak | Area peak in all three models | Count peak share of area | Five-plane share of area |
|---|---|---:|---:|---:|---:|
| 13 | ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩–⟨n⟩ |
| 18 | ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩–⟨n⟩ |
| 23 | ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩, ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩–⟨n⟩ | ⟨n⟩–⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

Stage 18 shows a two-plane spike with a small fraction of total
interface area. The ⟨n⟩ across-plane fraction at plane ⟨n⟩ describes
the directions of faces there only. The five-plane windows have
different physical widths across grids. These exploratory ranges
describe spacing assumptions and cannot establish a developmental
trajectory or distinguish anatomy from segmentation artifacts.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then the panel or check described in this section.*

### Sensitivity to one missing section

Under Inspect contact, choose Inspect largest change for a spacing
model. Each interior plane is replaced in turn by the previous plane
and then, in a separate experiment, by the next plane. The viewer
displays both signed percentage changes in total pair interface area.
The original section stays visible. Endpoints are excluded. If the
largest absolute change ties, the first plane and then the earlier
neighbor take precedence.

For a replacement at plane i, subtract the in-plane contacts at i and
add those at the copied neighbor. Subtract both original cross-plane
seams touching i. The copy meets an identical plane on one side, so
add only the contacts between planes i−1 and i+1. During decoding the
worker retains one additional plane to count those contacts. Grid
dimensions and spacing stay fixed. This experiment preserves the
observed labels outside the selected plane.

| Stage | Most faces | Largest absolute effect | Copied plane | Reduction in total neural canal / neural tube area |
|---|---:|---:|---:|---:|
| 13 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩–⟨n⟩ |
| 18 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩–⟨n⟩ |
| 23 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩–⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_faces_test.js`, `python -B tests/stage_view_test.py`.*

All three spacing assumptions select the same replacement per specimen.
At stage 18, replacing plane ⟨n⟩ itself reduces area by only ⟨n⟩–⟨n⟩
across both directions and all spacing models. The most populated plane
and the most influential plane differ in each specimen.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_faces_test.js`, `python -B tests/stage_view_test.py`.*

Run node stage_faces_test.js for the full synthetic rebuild comparison.
Run python -B stage_view_test.py for the three source grids. The reference
uses the same decoder, differences of cumulative counts, and recomputed
totals to check selected sections and the maximum absolute effect.
These ranges describe specific perturbations. They do not quantify
actual missingness, multiple consecutive errors, segmentation accuracy,
developmental change or the effect on a forecast with changing tissue
boundary denominators.

### Forecast sensitivity with recomputed boundaries

Open the stage 23 anatomy test and expand the missing-section question.
One interior plane in one specimen is replaced by either neighboring
plane. All 45 pairs stay in the score. The scanner updates each tissue's
surface against every other code, stored zero and the lateral field
edges. End caps are unchanged. New shared faces can arise between labels
with no prior contact. If a tissue vanishes, the comparison is unknown.
A stage 13 or 18 change updates the forecast. A stage 23 change updates
only the scoring target. This is a retrospective perturbation test.

Mean absolute error of trend minus persistence, in percentage points.
Each row covers ⟨n⟩ stage 13, ⟨n⟩ stage 18 and ⟨n⟩ stage 23 scenarios.
There were no unknown comparisons on these inputs.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_contact_forecast_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_replacement_reference.py`.*

| Weighting | Stage 13 range | Stage 18 range | Stage 23 range |
|---|---:|---:|---:|
| Equal faces | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| Header edges | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| Header centres | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |
| Table depth | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ | ⟨n⟩ to ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_contact_forecast_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_replacement_reference.py`.*

Persistence retained the lower error. The smallest gap was about ⟨n⟩
when stage 23 plane ⟨n⟩ was replaced by ⟨n⟩ under header centres.
The ⟨n⟩ replacements are reused across four weighting assumptions.
They do not supply independent observations or a population error bound.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_contact_forecast_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_replacement_reference.py`.*

Run node stage_contact_forecast_test.js for 36 rebuilt synthetic cases,
new contacts and label loss. Compare the Replacements lines from
python -B stage_view_test.py against python -B stage_replacement_reference.py.
Each reference tuple gives the error gap, replaced plane and copied plane
using one-based indices. The reference uses cell counts and directed
adjacency histograms, subtracting twice the internal same-label contacts
from twice the cell count along each axis. It shares the source decoder
and label catalog. All ⟨n⟩ extrema matched in both plane indices with
absolute gap differences below ⟨n⟩ percentage points on this run.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_contact_forecast_test.js`, `python -B tests/stage_view_test.py`, `python -B src/stage_replacement_reference.py`.*

### Consecutive missing sections and forecast ranking

Run python -B stage_replacement_reference.py --blocks for the offline
sweep. The viewer also supports individual consecutive gaps. The extended
scan uses a rolling window to count contacts across each gap. It copies
the earlier flank, the later flank or the nearest surviving flank into
each missing plane, preserving spacing. Gaps have two surviving neighbors.
Only one specimen changes per run. The score is mean absolute trend
error minus mean absolute persistence error across all ⟨n⟩ pairs.
A negative gap favors the trend. If any candidate disappears the entire
comparison is unknown. Counts include four weighting assumptions per
reconstruction and are not independent observations.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_replacement_reference.py`.*

| Missing planes | Evaluations | Unknown | Trend wins | Smallest scored gap in percentage points |
|---:|---:|---:|---:|---:|
| 2 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 4 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 8 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 16 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| 32 | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_replacement_reference.py`, `python -B src/stage_gap_replay.py`, `python -B tests/stage_gap_test.py`.*

The one reversal changes the scoring target. In stage 23, replace
planes ⟨n⟩–⟨n⟩ with plane ⟨n⟩ and ⟨n⟩–⟨n⟩ with plane ⟨n⟩, numbering
from one. Header centres give a gap of ⟨n⟩ percentage points.
Header edges for the same reconstruction give +⟨n⟩. Both forecasts
were frozen from the unchanged stages 13 and 18. The sign depends on
the reconstruction and spacing convention. This retrospective search
does not support adopting the trend or estimating the probability of
missing data. Equal plane counts span different distances across grids.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_replacement_reference.py`, `python -B src/stage_gap_replay.py`, `python -B tests/stage_gap_test.py`.*

Run python -B stage_gap_replay.py to reconstruct that target explicitly
and recount the three grids through the viewer face counter. It returned
⟨n⟩ and ⟨n⟩ percentage points for trend and persistence.
Both paths share the decoder and candidate mapping. Run python -B
stage_gap_test.py to check the histogram arithmetic against padded
three-dimensional arrays for every interior gap length in two small grids.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/stage_gap_replay.py`, `python -B tests/stage_gap_test.py`.*

### Interactive reconstruction

Load the three matched grids in stage_view.html. Open Reconstruct
consecutive missing sections. The initial stage 23 example uses planes
⟨n⟩ through ⟨n⟩ and copies the nearest surviving plane. Move the slider
from ⟨n⟩ to ⟨n⟩ to cross the switch from source plane ⟨n⟩ to ⟨n⟩.
The three views show original labels, copied labels and differences
among the ten candidates. All remaining labels collapse to background.
A gold pixel can represent a change between two candidates or between
a candidate and background. The main three-dimensional scene stays
original. Select the stage, first missing plane, gap length and fill
rule to rerun the comparison. Valid gaps require two surviving flanks.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_gap_test.js`, `python -B tests/stage_view_test.py`.*

The viewer subtracts all affected contacts and boundary faces, adds
the copied planes' within-plane contributions, then recounts the single
transition between flanks. It reports the original and changed mean
absolute error gaps for all four weightings. Missing candidates suppress
the comparison. Stage 23 changes only scoring. This is a retrospective
sensitivity analysis on distinct specimens.

Run node stage_gap_test.js for 258 scored and 48 unknown synthetic
comparisons against explicit reconstructions. Run python -B
stage_view_test.py for the atlas replay, fill rule, slider transition,
invalid range, stage change and reset checks.

### Rotating the missing-section volume

Inside Reconstruct consecutive missing sections, expand Rotate the
reconstructed volume. The three synchronized views show only the
selected block, excluding both surviving flanks. The rotation slider
turns the camera around the second grid axis. The visible candidate
selector filters both volumes and highlights changes involving that
candidate on either side. The original section slider remains separate.

The renderer uses header-centre pitch ratios and parallel rays. For
each screen column it sorts crossings of the first and third grid axes.
Each open interval contains one cell along the ray. A ray on a grid
boundary uses the higher-index cell. Original and copied labels are
tested separately in depth order. The gold comparison records the first
label difference along each ray, even when an unchanged cell occludes
the difference in the two surface views. Colors use depth shading.
The display samples 360 by 360 rays, so absence from a view cannot
establish absence from the full volume. All codes outside the ten
candidates are collapsed to background. The images do not determine
forecast scores. Closing the volume releases its reconstructed stack.

Run node stage_gap_volume_test.js to compare ray order and entry depths
with per-cell box intersections, including tests for occlusion, filters,
invalid spacing and missing data. Run python -B stage_view_test.py for
the three-file viewer, rotation replay, filtering and scenario reset.

### Closed tracer comparison after reconstruction

In Rotate the reconstructed volume, choose a starting candidate under
Synthetic tracer with both consumption and refill at zero. Time and coupling are dimensionless, initially 0.1 each.
The two shaded views show the selected block but concentrations are
computed on the complete ten-candidate grid. The visible candidate
filter only changes rendering. Gold continues to mean anatomical change.
Turn the tracer off to restore candidate colors.

Each candidate is one well-mixed compartment. All interfaces to omitted
labels and the exterior are closed. Volume is the fraction of grid cells
in the compartment. Shared area is divided by the square of the cube
root of the full box volume using header-centre spacing. Each pair's
flux is the coupling times normalized area times concentration difference.
Starting concentration is one in one candidate and zero elsewhere.
The initial mass therefore depends on that candidate's volume. Each
column of results is normalized to its own initial mass. Concentrations
and mass shares have different meanings. A lost candidate prevents the
comparison. No biological permeability, production, consumption,
circulation, physical elapsed time or clinical requirement is inferred.

The original grid provides counts. The reconstructed model adds gains
and subtracts losses from all changed planes, then uses the full revised
interface counts from the gap experiment. With stage 23 planes ⟨n⟩–⟨n⟩
filled from the nearest flank and Neural tube selected, the Neural canal
candidate received ⟨n⟩ versus ⟨n⟩ of the initial tracer
mass at the default controls. Maximum relative mass error was below
⟨n⟩ in this example. This result is conditional on the selected graph.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_gap_network_test.js`, `node tests/stage_exchange_test.js`, `node tests/stage_gap_volume_test.js`.*

Run node stage_gap_network_test.js for full-grid rebuilds and separate
explicit midpoint integration. Across 126 synthetic network states the
maximum absolute mass-share difference fell from 2.18501e-5 at 32
steps to 3.35104e-7 at 256 steps. Run node stage_exchange_test.js,
node stage_gap_volume_test.js and node stage_gap_test.js for adjacent
checks. Run python -B stage_view_test.py for atlas rendering, mass
balance, zero elapsed time, unchanged gold view and color restoration.

### Synthetic consumption and source refill

In the volume comparison, select a starting candidate under Synthetic
tracer. Consumption and refill default to zero, preserving the closed
solver. Both are dimensionless rates per unit of model time. Consumption
removes the same fraction per unit time from each compartment. Refill
acts only at the starting compartment, proportional to its concentration
deficit relative to a reservoir fixed at one. This assumed reservoir
has no finite capacity. No tissue-specific biological rates are fitted.

For concentration c in a compartment of normalized volume V, the
consumption term in the amount derivative is −V k c. The source adds
V r (1 − c), where k is consumption and r is refill. Exchange is the
same symmetric area-weighted flux as in the closed model. The solver
exponentiates a linear system including the concentration integrals
and one constant coordinate. It scales to row-sum norm at most 0.5,
uses 18 Taylor terms beyond the identity and squares back. The reported
relative error is the absolute discrepancy between initial plus supplied
and remaining plus consumed, divided by initial plus supplied. The
solver rejects discrepancies above 1e-9. All amounts use each grid's
own initial mass as unit. These amounts cannot establish absolute demand.

Stage 23 nearest-flank replacement of planes ⟨n⟩–⟨n⟩ with Neural tube
selected, time and coupling ⟨n⟩, consumption ⟨n⟩ and refill ⟨n⟩ produced
the following dimensionless ratios in the browser regression.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_gap_balance_test.js`, `python -B tests/stage_view_test.py`.*

| Geometry | Supplied | Consumed | Remaining |
|---|---:|---:|---:|
| Original | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |
| Reconstructed | ⟨n⟩ | ⟨n⟩ | ⟨n⟩ |

*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_gap_balance_test.js`, `python -B tests/stage_view_test.py`.*

Run node stage_gap_balance_test.js for single-compartment analytical
solutions, uniform decay, isolated regions and independent midpoint
integration. Maximum absolute difference in the synthetic four-region
test fell from ⟨n⟩ at 128 steps to ⟨n⟩ or less at 1024 steps.
Run python -B stage_view_test.py for the paired atlas balance, zero time,
unchanged anatomical difference image and return to tissue colors.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `node tests/stage_gap_balance_test.js`, `python -B tests/stage_view_test.py`.*
