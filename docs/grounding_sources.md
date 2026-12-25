# External grounding sources — verified access terms

Candidate external data and standards that could ground the simulator's
synthetic scenarios in measured populations. **Raw cohort records and atlas files are not bundled.** Published reference centiles are transcribed in source; this is not a blanket grant of redistribution rights. Each entry records what was verified, when, and what
remains unknown. Access terms must be rechecked before any use.

## 1. Harmonised perinatal data resource for sub-Saharan Africa (LSHTM, 2026)

- **What:** Reproducible harmonisation + predictive-modelling pipeline over
  5,996,390 birth records from 66 countries (ALERT, EN-INDEPTH, PTBi, PRECISE,
  WHO MCS, NCOPS, DHS). Five-stage harmonisation framework; 13 harmonised
  domains; environmental linkage (ERA5, CHIRPS, SRTM, ACAG, MODIS).
- **Access:** Pipeline code is **open, MIT license** (Zenodo
  [10.5281/zenodo.19037184](https://zenodo.org/records/19037183), verified
  2026-12-15). The unified birth-record dataset is **governed data** held by
  the contributing studies — not part of the open download.
- **Usable here:** The harmonisation framework (variable mapping, recoding,
  QA checks) is reusable methodology for any future aggregate-screening
  intake. Published aggregate results could ground regional priors if/when
  released with clear terms.
- **Unknown:** Whether aggregate tables (by country/region) are published
  under reusable terms.

## 1a. Carnegie stage lengths and ages; developmental milestones (added for the handoff record)

- **Yamada S, Takakuwa T. Introduction - Developmental Overview of the Human
  Embryo.** In: *The Human Embryo* (eds Yamada S, Takakuwa T), InTech, 2012,
  section 2.1. "This is an open access article distributed under the terms of
  the Creative Commons Attribution 3.0 License" (the chapter's first page). The
  stage table (`src/data/carnegie_stage_table.json`): one crown-rump length and
  one age after fertilisation per stage, 10-23, as printed. Caveat: the chapter
  bases stages 13-23 on Kyoto Collection specimens (Nishimura et al. 1968, 1974)
  and stages 1-11 on O'Rahilly and Muller (1987), so some values restate older
  work; the grant is the chapter's.
- **O'Rahilly R, Muller F. Developmental Stages in Human Embryos.** Carnegie
  Institution of Washington Publication 637, 1987 (open scan at
  publicationsonline.carnegiescience.edu; the scan page states no terms).
  Per-stage text for milestones (paraphrased with a citation). Its Table 0-1
  lengths and ages, read from the US National Museum of Health and Medicine copy
  (which names no source and states no terms; federal hosting does not make
  Carnegie's table public domain), were the stage table until 2026-12-25 and
  were replaced before v0.3.0 was released, because no reuse terms are stated.
- **O'Rahilly R, Muller F. Cells Tissues Organs 2010;192:73-84**
  (doi:10.1159/000289817), paywalled ("All rights reserved"). Its revised ages
  are **not bundled**: the only readable copy is the Endowment for Human
  Development's transcription (ehd.org, "All rights reserved").
- **Santos C et al. eLife 2023;12:RP88584** (CC BY), already used for
  `src/early_crl_bounds.py`: caudal neuropore closure, n = 40.
- **Hikspoors JPJM et al. Commun Biol 2022** (doi:10.1038/s42003-022-03153-x,
  CC BY 4.0): atrial, ventricular and outflow tract septation by stage.
- **Mulder PP et al. Birth Defects Res 2026;118:e70029** (abstract read only):
  secondary palate fusion timing, n = 26.

Only numbers are used, with citations, and verbatim quotations only from the
CC BY sources; no table layout, figure or text body is copied. The stage table's
numbers come from the CC BY 3.0 chapter by Yamada and Takakuwa (2012), with
attribution.

## 2. INTERGROWTH-21st fetal growth standards (Oxford)

- **What:** International prescriptive fetal-growth standards (head
  circumference, biparietal diameter, abdominal circumference, femur length,
  occipitofrontal diameter, 14+0 to 40+0 weeks) and newborn size standards,
  with published centile/z-score tables and calculator apps.
- **Access:** Standards tables are downloadable from Oxford
  (intergrowth21.ndog.ox.ac.uk). **Redistribution/reuse terms NOT yet
  verified** — must be confirmed before any table is copied into this repo.
- **In-tree status (v0.3.0):** No INTERGROWTH-21st table is bundled. The
  published mean/SD *equations* (Papageorghiou et al., Lancet 2014;384:869-79,
  Table 2, doi:10.1016/S0140-6736(14)61490-2) are implemented in
  `src/intergrowth_size.js` and `src/intergrowth_prior.py` (agreeing to 4e-16),
  and `src/reference_data.js` computes the 10th/50th/90th centile rows from them
  at load time. Equations are facts about the standard; the Oxford *tables*
  remain subject to the unverified terms above.
- **Removed copy:** Releases up to v0.2.1 shipped 243 HC/AC/FL 10th/50th/90th
  values copied from the Oxford PDFs in `src/reference_data.js` (reuse terms
  UNKNOWN). They were removed in v0.3.0; the equations reproduce every one of
  them within 0.0726 mm. The old copy was in the history and the v0.1.0 to
  v0.2.1 release assets (offline bundles); this repository starts again at
  v0.3.0 without them.
- **Optional local cross-check:** `python -B fetch_sources.py` downloads the
  three PDFs into memory, refuses any whose SHA-256 differs from its pin in
  `src/local_data.py` (HC `fa87fdc0…0b84b5`, AC `35f48fdb…a1e932`, FL
  `5d373c8c…8a69c`), extracts the 10th/50th/90th columns by text order and
  cell position, refuses any extraction whose canonical-JSON SHA-256 differs
  from its pin, and writes it to the gitignored `data/` folder.
  `python -B tests/intergrowth_tables_test.py` then compares the equations
  with the tables (pass bound 0.1 mm; the removed copy agreed within
  0.0726 mm). Without `data/` the test is a SKIP, never a PASS
  (`SIM_REQUIRE_LOCAL_DATA=1` makes it a FAIL). The fetched files must not be
  committed or redistributed.
- **Usable here:** The equation means are the global prior for the regional
  calibration layer (velocity/size multipliers relative to an international
  standard, rather than invented curves).
- **Unknown:** License for redistributing the published tables.

- **Cross-check (src/crl_dating.js):** first-trimester dating from
  crown-rump length, from Papageorghiou et al., Ultrasound Obstet Gynecol
  2014;44:641-8 (doi:10.1002/uog.13448, open access, CC BY-NC-ND), 58 to 105
  days and 15 to 95 mm. The four equations are checked against each other
  (the two SD equations agree within 9%; the size and dating equations invert
  within 0.7 days; `node tests/crl_dating_test.js`). The paper's Table 2 weekly
  means are not in the repository (CC BY-NC-ND 4.0); typed locally into
  `data/derived/crl_table2.js`, they check the equations (within 0.21 SD) and
  show that one-coefficient copying slips of 1 to 2% in the mean and dating
  equations are caught (`node tests/crl_table2_test.js`).
  The fitted centile chart is printed as an image and the Oxford online
  tables could not be read, so neither is checked. A dating error keeps its
  size in days, so `laterSizeZ` shows how one dating SD (about 3 days at
  45 mm) moves a 20-week head circumference by about 0.8 SD. Above about
  94.22 mm the dating equation (valid to 95 mm) dates past day 105, the end of
  the size equations' range (`gaFromCrl(95)` is 105.40 days); there the
  size-equation cross-check SD and the dating envelope are reported as null
  rather than extrapolated (v0.3.0).

## 3. PRISMA (Pregnancy Risk, Infant Surveillance, and Measurement Alliance)

- **What:** Multi-country LMIC research network; 20,000+ participants across
  6 countries since 2022, followed from early pregnancy to age 5; harmonised
  protocol across sites; ~500,000 live births in analyses.
- **Access:** Governed research data via the alliance; no open download
  identified. Collaboration/data-access application would be required.
- **Usable here:** Long-term grounding partner candidate; its harmonised
  protocol is the model for what regional screening intake should capture.
- **Unknown:** Data-access process, costs, and whether aggregate releases exist.

## 4. Demographic and Health Surveys (DHS)

- **What:** Population-representative household surveys including birth
  histories and anthropometry in many African countries.
- **Access:** Free registration for researchers; country datasets under DHS
  terms (redistribution restricted).
- **Usable here:** Country-level aggregate indicators (e.g. birthweight
  distributions) could ground regional size priors at population level.
- **Unknown:** Which specific indicators are published as reusable aggregates.

## 5. Kyoto Collection early-embryo morphometry & volumetric series (CS13–23)

Identified via correspondence with Prof. Shigehito Yamada (Kyoto University,
2026-12-16) as candidate references for closing the early-embryo scale gap
(`G1a` in `docs/grounding_audit.md`, Carnegie stages 13–23):

- **Embryonic and organ/brain volumes (MR microscopy):**
  - Shiraishi et al. (2015), *NeuroImage*,
    [doi:10.1016/j.neuroimage.2015.04.044](https://doi.org/10.1016/j.neuroimage.2015.04.044)
    — whole embryonic and brain tissue volumes (mean ± SD) across CS13–23
    (**n = 101** embryos total; CS13 total brain tissue `1.15 ± 0.43 mm³` to
    CS23 `189.10 ± 36.91 mm³`).
  - Nakashima et al. (2012), *Congenital Anomalies*,
    [doi:10.1111/j.1741-4520.2011.00345.x](https://doi.org/10.1111/j.1741-4520.2011.00345.x)
    — whole embryonic and brain-vesicle volumes (mean ± SD) across CS17–23
    (`106.55 ± 21.08 mm³` at CS17 to `1,357.28 ± 392.20 mm³` at CS23).
  - Hirose et al. (2012), [PMID:22095951](https://pubmed.ncbi.nlm.nih.gov/22095951/).
- **CRL and external morphometry:**
  - Nishimura et al. (1968), *Teratology*,
    [doi:10.1002/tera.1420010306](https://doi.org/10.1002/tera.1420010306)
    — 1,213 intact embryos baseline.
  - Otani et al. (2008), *Congenital Anomalies*,
    [doi:10.1111/j.1741-4520.2007.00176.x](https://doi.org/10.1111/j.1741-4520.2007.00176.x)
    — external morphometry across CS14–23 (CRL 6.5–29.3 mm).
- **Access:** Shiraishi et al. (2015) is **open access under CC BY-NC-ND 4.0**
  (confirmed by Prof. Shigehito Yamada, 2026-12-17 JST; same `NC-ND`
  constraint as de Bakker et al. 2016 — do not bundle adapted/modified
  tables into the Apache-2.0 repo). Access/reuse terms for Nakashima et al.
  (2012), Hirose et al. (2012), Otani et al. (2008), and Nishimura et al.
  (1968) remain **not yet verified**.
- **Unknown:** Per-stage `n` breakdown and full per-stage summary tables.

## 6. UN IGME (child & neonatal mortality estimates with uncertainty intervals)

- **What:** Modelled country/regional neonatal and child mortality estimates
  with explicit uncertainty intervals, accessible via UNICEF Data
  (`data.unicef.org`) SDMX REST API.
- **Access:** **CC BY 3.0 IGO** (verified 2026-12-16 via UNICEF Data terms);
  freely shareable and adaptable with attribution to UN IGME / UNICEF / WHO /
  World Bank / UN Population Division and clear indication of any changes.
- **Usable here:** Best-fit external source for regional/demographic
  calibration priors with published uncertainty intervals (see
  `docs/grounding_audit.md`).
- **Unknown:** Which specific neonatal indicators align cleanest with
  `ScreeningCell` regional strata without conflating mortality with growth.

## 7. INTERGROWTH-21st ultrasound repeatability (Sarris et al., 2012)

- **What:** Sarris et al., *Ultrasound Obstet Gynecol* 2012;39(3):266–273
  ([doi:10.1002/uog.10082](https://doi.org/10.1002/uog.10082)) — intra- and
  interobserver variability for fetal biometry: 95% limits of agreement, in
  percent (and as Z-scores), for head circumference, abdominal circumference
  and femur length, intraobserver and interobserver. The values are not
  reproduced in this repository because the journal's reuse terms are
  unknown (section 15): the user types the six percentages from their own
  copy into `data/transcribed/sarris_limits.json`, and
  `build_local_data.py` checks them against a pinned digest
  (docs/obtaining_data.md).
- **Usable here:** Anchors the currently dimensionless/synthetic reading-noise
  SDs in `docs/scenarios.md` and `pages/pregnancy.html` to measured scan–rescan
  variability.
- **Unknown:** Full-text sample `n` per gestational band and journal reuse
  terms for copying full subgroup tables.

## 8. First-trimester oxygen tension & placental transport parameters

- **Oxygen tension (`pO2`, Jauniaux / Burton / Rodesch):**
  - 8–10 weeks gestation: **17.9 ± 6.9 mmHg** (mean ± SD).
  - 12–13 weeks gestation: **60.7 ± 8.5 mmHg** (mean ± SD).
  - **Attribution UNKNOWN (unverified).** `src/transport_bounds.py` records
    these as "Rodesch et al. (1992) / Jauniaux & Burton". The exact values
    may instead come from Jauniaux et al. 2000 (*Am J Pathol*). That paper
    has not been checked, so the recorded
    attribution is kept and flagged (`attribution_status = "UNKNOWN"`;
    `docs/grounding_audit.md` G13). To confirm: read the results table of
    Jauniaux et al., *Am J Pathol* 2000, and of Rodesch et al., *Obstet
    Gynecol* 1992, and record which reports 17.9 ± 6.9 and 60.7 ± 8.5 mmHg
    and its n. The ±values are 1 SD of the source sample, not confidence
    intervals.
- **Transport parameters (Chernyavsky et al. 2010; Pearce et al. 2016; Jensen & Chernyavsky 2019):**
  - Oxygen diffusivity in plasma/blood $D \sim 1.7 \times 10^{-9}\text{ m}^2/\text{s}$.
  - Effective materno-fetal interface permeability $w \sim 2.8 \times 10^{-5}\text{ m/s}$.
  - Dissolved intervillous entrance concentration $c_0 \sim 6.7 \times 10^{-2}\text{ mol/m}^3$;
    hemoglobin-bound capacity $c_{\max} \approx 7.3\text{–}9.8\text{ mol/m}^3$.
- **Widths without a source:** only the nominal D and w above are attributed.
  The low/high values in `src/transport_bounds.py` (D 1.0e-9 to
  2.5e-9 m²/s; w 1.0e-5 to 6.0e-5 m/s) have no recorded source and are
  labelled class I (model choice), not literature bounds (`G14`).
- **Usable here:** Provides physical-unit order-of-magnitude bounds to
  parameterize Damköhler-like uptake-to-transport ratios in
  `src/stage_network.js` as literature-bounded scenario envelopes (`S`),
  replacing single invented rates (`G11`).
- **Unknown:** Exact `n` and dispersion on $D$, $w$, and metabolic uptake
  for weeks 4–8 specifically (pending researcher follow-up).

## 9. WHO Global Health Observatory (GHO) OData API

- **What:** Country- and region-level maternal, neonatal, and perinatal health
  indicators via the public OData endpoint (`ghoapi.azureedge.net`, no
  authentication or API key required).
- **Access:** **CC BY 4.0** (WHO Terms and Conditions for Datasets, verified
  2026-12-16; third-party-credited indicators excluded from WHO CC BY).
- **Usable here:** Programmatic source for meta-aggregate regional priors
  alongside UN IGME (§6).
- **Unknown:** Indicator-by-indicator availability of `n` and uncertainty
  bounds for specific perinatal/growth metrics.

## 10. Open-access CS14–23 morphometry candidate (*PLOS ONE*, urinary collecting system)

- **What:** *"Branching morphogenesis of the urinary collecting system in the
  human embryonic metanephros"* (*PLOS ONE*, open access / PMC) — reports
  crown-rump length means, SDs, and stage sample sizes (`n ≈ 10–12` per
  stage) across Carnegie stages 19–23 (plus metanephros/UCS morphometry).
- **Access:** *PLOS ONE* articles are **CC BY 4.0** (per-article license and
  exact DOI/PMC ID still to be pinned in-tree before any table transcription).
- **Usable here:** Can be combined as a **meta-aggregate** with Santos et al.
  (*eLife* 88584, CS13–18, `src/stage_replicates.py`) and Kyoto Collection
  summaries (§5) to span CS13–23 with explicit per-stage `n` and SD.
- **Unknown:** Exact DOI, exact per-stage `n` (including CS14–18), and
  fixation-shrinkage comparability across collections.

## 11. Maternal haemoglobin cohort context (PMC7788439, `src/maternal.js`)

- **What:** *"International values for haemoglobin distributions in healthy
  pregnant women"* (*EClinicalMedicine* 2020, PMC7788439; INTERGROWTH-21st
  Fetal Growth Longitudinal Study).
- **Cohort & variance:** **n = 3,502** women across 8 sites (Brazil, China,
  India, Italy, Kenya, Oman, UK, USA); within-site variance accounted for
  **47%** of total variance vs. **13%** between-site variance.
- **Licence:** the article states "This is an open access article under the CC
  BY license (http://creativecommons.org/licenses/by/4.0/)" and "© 2020 World
  Health Organization" (PMC7788439, checked 2026-12-22). The 81 centile values
  in `src/maternal.js` are redistributed under CC BY 4.0 with attribution
  (section 15).
- **Remaining gap (`G3`):** `src/maternal.js` still stores 10th/50th/90th
  centiles without per-week `n` or CIs; per-week sample counts from the full
  text remain to be checked.

## 12. Rotterdam Periconceptional Cohort ("Predict Study", Erasmus MC)

- **What:** Prospective periconceptional cohort using 3D transvaginal
  ultrasound + Virtual Reality (V-Scope) longitudinally at ~7, 9, and 11 weeks
  to measure Embryonic Volume (EV) and CRL and link early trajectories to SGA,
  preterm birth, and congenital anomalies.
- **In-tree status:** Published regression mean equations from Rousian et al.
  (2010, *Human Reproduction*, 5+5 to 12+6 weeks / 40–90 days) are implemented
  in `src/embryo_volume_prior.py` (`EPISTEMIC_CLASS = "T"`). No cohort data or
  tables are bundled; `load_authorized_morphometry_json()` lets users load and
  validate their own locally authorized summary tables.
- **Access:** Cohort datasets are governed by Erasmus MC; published equations
  are non-copyrightable facts.
- **Unknown:** Residual SDs and per-week `n` from Rousian et al. (2010) and
  subsequent Predict Study curves (needed to upgrade `G12` from `T` to `B`).

The age-based Rousian regression uses the [2012 corrigendum](https://doi.org/10.1093/humrep/des135).

## 13. Kyoto Collection 3D anomaly studies (holoprosencephaly & cardiac)

- **What:** Yamada et al. (2004, *Birth Defects Res A*,
  [doi:10.1002/bdra.20048](https://doi.org/10.1002/bdra.20048),
  [PMID:17096815](https://pubmed.ncbi.nlm.nih.gov/17096815/)) and Yamada et al.
  (2007, *Anat Rec*,
  [doi:10.1002/ar.20427](https://doi.org/10.1002/ar.20427),
  [PMID:17525942](https://pubmed.ncbi.nlm.nih.gov/17525942/)) — 3D
  reconstruction of holoprosencephalic and normal/malformed embryonic hearts
  and great vessels in the Kyoto Collection.
- **Access:** Publisher/reuse terms **not yet verified**; no tables or 3D
  models bundled.
- **Unknown:** Sample counts, quantitative dispersion tables, and reuse terms.

## 14. 3DISCO light-sheet human embryo atlas (Belle, Chédotal et al., 2017)

- **What:** Belle et al., *Cell* 2017;169(1):161–173.e12
  ([doi:10.1016/j.cell.2017.03.008](https://doi.org/10.1016/j.cell.2017.03.008),
  [PMID:28340341](https://pubmed.ncbi.nlm.nih.gov/28340341/)) — whole-mount
  immunostaining, 3DISCO clearing, and light-sheet 3D mapping of first-trimester
  peripheral nervous, vascular, cardiopulmonary, and urogenital systems.
- **Access:** Imaging datasets require academic request / MTA via Institut de
  la Vision; reuse terms for any derivative summary tables **not yet verified**.
- **Unknown:** Whether open aggregate morphometric tables (`mean, SD, n`) exist.

## 15. Licence register for values bundled in `src/`

What the repository itself redistributes, the licence as the source states it,
and whether redistribution is cleared. "UNKNOWN" means no licence statement was
found; it is not a guess that the material is restricted or free. The owner's
rule is: if the licence is not cleared, keep it out. Since v0.3.0, every value
below marked **not cleared** is out of the repository: `build_local_data.py`
builds it on the user's own computer into the gitignored `data/derived/`
folder, pinned by SHA-256 in `src/derived_registry.js` and checked on every
load ([obtaining_data.md](obtaining_data.md)). Releases up to v0.2.1 and their
history contained these values; this repository starts again at v0.3.0 without
them (2026-12-25).

The repository's line on facts, unchanged: regression coefficients,
thresholds and single reported estimates are cited as facts with their source;
whole tables, datasets and values derived from datasets are not. Pure SHA-256
digests of whole source files identify a file and carry none of its content, so
they stay (for example the atlas file pins in `src/atlas_stream.py`,
`src/atlas_6524.py`, `src/specimen_pair.js`, `src/network_benchmark.js`,
`src/slice_decode.js`, `src/label_stack.js` and the CHN label-map pins in
`src/brain_atlas.js`); digests of crops or derived content moved with the
values (`atlas_crop_hashes.js`). A built file that records the SHA-256 of the script that
made it (`atlas_spacing.js`, `atlas_transport.js`, and `atlas_joint.js` and
`atlas_distance.js`, which record the digests of those two) is re-pinned when that script
changes; its values stay the same.

Licence statements checked on 2026-12-22:

- Ohuma et al. 2020 (PMC7788439): "This is an open access article under the CC
  BY license (http://creativecommons.org/licenses/by/4.0/)", "© 2020 World
  Health Organization".
- Ozawa et al. 2023 (PMC10353956): "This article is licensed under a Creative
  Commons Attribution 4.0 International License".
- de Bakker PhD thesis (University of Amsterdam, dare.uva.nl record
  cfb70f9b-ebc4-4dda-b1cf-421e78cbd612): no licence stated; the page says
  "Copyright UvA 2026".
- de Bakker et al. 2016 atlas files: CC BY-NC-ND 4.0 (no derivatives); no
  licence for derived values.
- CHN fetal brain atlas (github.com/Thea-Eddie-Amy/CHN-fetal-brain-atlas): no
  LICENSE file and no data-use terms in the repository.
- Sarris et al. 2012 (UOG/Wiley): reuse terms unknown.

| Values | Source | Licence (as found) | Status |
|---|---|---|---|
| `src/reference_data.js`, `src/serial_growth_chart.js`: nothing copied; centiles and z-score equivalents computed from the published equations | Papageorghiou et al., *Lancet* 2014;384:869-79, Table 2 (equations) | Equations: facts. Oxford centile and z-score tables: UNKNOWN (§2) | Equations: in the repository. Tables: **not cleared**, kept out (`fetch_sources.py`, gitignored `data/`) |
| `src/maternal.js`: 81 values, maternal haemoglobin 10th/50th/90th centiles, g/L, weeks 14-40 | Ohuma et al., *EClinicalMedicine* 2020, PMC7788439, Table 3 (§11) | CC BY 4.0 (quoted above) | **Cleared**, CC BY 4.0 with attribution; stays. Checked against the source by `src/verify_maternal.py` (network) |
| `src/gestation_flow_data.js`: umbilical venous flow centiles, weeks 19-34 (Tables 2 and 3) | Ozawa et al. 2023, *J Med Ultrason*, doi:10.1007/s10396-023-01315-w, PMC10353956 | CC BY 4.0 (quoted above) | **Cleared**, CC BY 4.0 with attribution; stays. The Japan values of Table 4 are these same medians |
| Table 4's Italy and Norway columns (formerly `src/gestation_flow_comparison.js`) | Bellotti et al. and Acharya et al., quoted in Ozawa et al. 2023, Table 4 | The two quoted studies: UNKNOWN | **Not cleared**: moved to `data/derived/gestation_flow_comparison.js` (`src/gestation_flow_source.py --write`) |
| `src/kidney_data.js`, `src/kidney_regions.js`, `src/kidney_plans.js` and other `src/kidney_*.js` | Ishiyama et al. 2018, *PLOS ONE*, PMC6128595 | CC BY 4.0 (all PLOS articles; `anatomy_sources.md`) | Cleared, CC BY 4.0 with attribution |
| `src/early_crl_bands.js` (per-stage n, mean, SD of crown-rump length, stages 13-18) | Santos et al., *eLife* 88584, supplementary file 2 | CC BY 4.0 (eLife) | Cleared, CC BY 4.0 with attribution |
| `src/brain_reference.js` (25 brain volumes, Table 2) | Kyriakopoulou et al., doi:10.1007/s00429-016-1342-6, PMC5504265 | CC BY 4.0 (as recorded in `src/brain_reference.js`) | Cleared, CC BY 4.0 with attribution |
| Values derived from the atlas label and grey files of six specimens (CS13-836, CS15-3512, CS16-6517, CS17-6521, CS18-6524, CS23-9226): voxel counts, bounding boxes, dimensions, file sizes, material-name lists and label codes, centroids, path and sampling statistics, error tables, digests of crops (formerly `src/sequence_grids.js`, `intermediate_grids.js`, `atlas_identity.js`, `atlas_crop_hashes.js`, `atlas_paths.js`, `atlas_joint.js`, `atlas_spacing.js`, `atlas_transport.js`, `atlas_distance.js`, `section_errors.js`, `section_middle.js`, `section_bias.js`, `section_registration.js`, `section_sensitivity.js`, `section_target.js`, `shared_paths.js`, `subset_paths.js`, `guided_catalog.js`, `guided_middle.js`, `contact_replay.js`, `stage_palette_audit.js`; the stage 18 label codes in `stage_names.js` and `intermediate.js` and the palette match indices in `palette_evidence.js`, now `atlas_codes.js`; the stage 18 face-connected region results of `src/middle_view.js`, now `mesentery_components.js`; results that tests compared with written values, now `stage_view_reference.js`) | de Bakker et al. 2016 3D atlas, streamed at run time from 3datlas.3dembryo.nl (`src/atlas_stream.py`) | Files CC BY-NC-ND 4.0; derived values: no licence | **Not cleared**: moved to `data/derived/` (same names; `atlas_codes.js`, `mesentery_components.js` and `stage_view_reference.js` new) |
| "Supplementary Excel 1.xls", sheet "Absolute volumes" (formerly `atlasVolumeRows` and the compartment constants in `src/palette_evidence.js` and the stage 23 total in `src/stage_scale.js`, now `thesis_volumes.js`; and inside `atlas_convention.js`, `atlas_extension.js`, `atlas_boundary.js`) | de Bakker PhD thesis, chapter 2.2 supplement (UvA ZIP, `src/atlas_convention.py`) | No licence stated (quoted above) | **Not cleared**: moved to `data/derived/` (`src/thesis_volumes.py`, `src/atlas_convention.py`) |
| Table S1 section counts, thickness, calculated depth and size (formerly in `src/specimen3512.js`, `src/middle_view.js`, `src/label_stack.js`, `src/stage_scale.js`, `src/stage_view.js`, `src/atlas_spacing.py` and three tests, now `table_s1.js`) | Same thesis chapter, Table S1 | No licence stated | **Not cleared**: moved to `data/derived/table_s1.js` (`src/table_s1.py`, or typed from the user's copy) |
| Statistics derived from the fetal brain atlas label maps (formerly `src/brain_*_data.js` (band, bilateral, contact, exchange, octants, rotation, sectors, shape, ventricles), `brain_weeks.js`, `brain_stationary.js`, `brain_volume_pair.js`, `brain_centres.js`, `brain_overlap.js`) and 13 central ages from the atlas paper's Supplementary table 6 (formerly in `src/brain_atlas.js`, now `chn_ages.js`), and the template grid size (formerly written in the brain modules, tests and `pages/serial_growth.html`; now read from each map's header, and `chn_grid.js` for the panels that work before a map is loaded) | CHN fetal brain atlas at commit `6c5d0e34…`, weeks 23-38; label names from MIRTK DrawEM (`ALBERT`, commit `d2ff4e30…`) | None found (quoted above) | **Not cleared**: moved to `data/derived/`. The label maps themselves are still downloaded at run time by the page and by `src/brain_weeks.py` and `src/brain_overlap.py`, into memory only, never saved: the user obtaining the data |
| Pairwise limits of agreement (formerly `src/repeat.js`) | Sarris et al. 2012 (§7) | UNKNOWN | **Not cleared**: moved to `data/derived/sarris_limits.js`, typed from the user's copy |
| Table 2 weekly CRL means and SDs, weeks 9-13 (formerly in `tests/crl_dating_test.js`) | Papageorghiou et al., UOG 2014 | CC BY-NC-ND 4.0: non-commercial, which Apache-2.0 cannot promise | **Not cleared**: moved to `data/derived/crl_table2.js`, typed from the paper (`tests/crl_table2_test.js`) |
| `src/crl_dating.js`, `src/embryo_reference.js`, `src/velocity.js`, `src/serial_growth.js`: regression coefficients | Papageorghiou et al., UOG 2014 (CRL dating); Rousian et al. 2010 and its 2012 corrigendum; Ohuma et al., PMC7858163 Table 6; "Correlation models for monitoring fetal growth", Table 5 | Papageorghiou UOG 2014: CC BY-NC-ND. Others: UNKNOWN | Stay: coefficients are cited as facts with their source |
| `src/stage_scale.js` (also read by `src/stage_shares.js`): stage 23 liver volume 77.40 ± 31.30 mm³ and whole embryo 1458.40 mm³ | Kyoto collection: MHLW report 201113009A0028 p. 12, Anat Rec 295 (2012) Fig 7A | UNKNOWN (§5) | Stay: two single reported estimates cited with their source |
| `src/label_stack.js`: specimen sizes (4 and 31 mm) and section thickness (15 and 12 µm) for specimens 836 and 9226 | *Developmental Stages in Human Embryos* (O'Rahilly & Müller 1987), Appendix 1, via UNSW Embryology | UNKNOWN | Stay: single reported facts cited with their source |

Not in this table: the de Bakker et al. (2016) atlas files themselves (label
maps, grey images, meshes; CC BY-NC-ND 4.0) are never bundled (`AGENTS.md`);
the Santos et al. eLife supplement file is parsed in memory by
`src/stage_replicates.py` and is not bundled.

**Still in the tree, for the owner to decide:** the committed tutorial pictures
(`docs/tutorial/img/`), which show pages as they were when the pictures were
taken; the pregnancy timeline picture shows the Sarris head circumference limit.
Their recorded visible text in `docs/tutorial/shots.json` no longer contains it.

**Taken out after the first pass (v0.3.0):** `.recovery-grid.json` (per-label
results of a spacing analysis on the atlas files) is removed. The results of
analyses run on the atlas files, the thesis supplement and the CHN atlas that
research notes stated in prose and tables (`anatomy_sources.md`,
`STAGE_3512.md`, `MIDDLE_FACE_AUDIT.md`, `SHIFT_STUDY.md`, `CONTACT_LENS.md`,
`ATLAS_STREAM.md`, `COPILOT_HANDOFF.md`) and in the atlas viewer page
(`pages/stage_view.html`, including its 120-value full-grid table) are replaced
by ⟨n⟩, with the commands that reproduce them after
`python -B build_local_data.py`; methods, caveats and validation labels are
unchanged. `pages/.stage_view.recovered.html`, an unreferenced copy of that
page, is removed. The `receipts/tissue_series` bundle is removed,
because its captured output and the copy of it inside the receipt are such
results and cannot be removed without breaking the receipt's digest;
`vstd run vstd_tissue_series_manifest.json --output data/receipts/tissue_series`
issues it locally from the built data. `tests/stage_view_test.py` no longer
states an atlas-derived shift; it compares the two values the page shows. The
selection of numbers to replace was made by a script with stated rules and
checked by hand in part, so a derived number may remain; please report one.
`src/stage_reconnect_reference.py` checks its counts by SHA-256 instead of
listing them.

**Taken out in the third pass (v0.3.0):** grid sizes, bounding-box spans and data
lengths of the atlas files are no longer written in code and tests; they are read from
the header of the file being checked (`src/amira_header.py`; `stage18Frame` in
`src/slice_decode.js`). Plane and material counts that checks compared with written
values are taken from the locally built files in `data/derived/` (`sequence_grids.js`,
`atlas_identity.js`, `atlas_crop_hashes.js` with `atlas_joint.js`, `guided_middle.js`,
`table_s1.js`). Results computed from the atlas files that tests and scripts compared
with written values (region, face, cell, code, candidate, group and direction counts,
scores, and the reference voxel of `tests/stage_view_test.py` and
`src/stage_reconnect_reference.py`) are compared with SHA-256 pins
(`check_pin` in `src/local_data.py`). A pin identifies a value without stating it, but a
pin of a few small numbers can be found again by trying every possible value, so these
pins are fingerprints, not secrets. The stage 13 grayscale file and data sizes are gone
from `src/amira_volume.js`, and the stage 18 data length from `src/middle_index.js`;
`pages/serial_growth.html` no longer states the number of paired regional centres or
the CHN grid spacing.

**Taken out in the fourth pass (v0.3.0):**

- `src/atlas_spacing.py` reads the Table S1 section counts and depths from
  `data/derived/table_s1.js` (which `build_local_data.py` now builds before
  `atlas_spacing.js`); `src/atlas_6524.py` takes the stage 18 image size and plane count
  from the label file's header, its material count from `data/derived/atlas_identity.js`,
  and checks the declared codes with no cell by SHA-256 pin. Because both scripts' SHA-256
  is recorded inside `atlas_spacing.js` and `atlas_transport.js`, those two files, and
  `atlas_joint.js` and `atlas_distance.js` (which record their digests), are re-pinned in
  `src/derived_registry.js`.
- The CHN template grid size is no longer written anywhere. `src/brain_grid.js` reads it
  from the NIfTI-1 header of each label map the page loads (and `src/brain_weeks.py`,
  `src/brain_centres.py` and the brain tests from the file they read); the page also loads
  `data/derived/chn_grid.js` (new, `src/chn_grid.py`) for the panels that work from built
  statistics before a map is loaded, and refuses a map with another grid. The section
  canvases and sliders of `pages/serial_growth.html` size themselves when a map is loaded.
  The grid centre, the length of the decompressed file and the rotating view's frame are
  computed from the size. Synthetic Node tests use small grids of their own.
- The two stage 18 results of the middle study (`src/middle_view.js`) are in
  `data/derived/mesentery_components.js` (new, `src/mesentery_components.py --write`);
  without it the page shows a notice in place of that sentence.
- Atlas results that tests and scripts compared with written values: in
  `tests/stage_view_test.py`, `tests/middle_view_test.py`,
  `tests/stage_context_area_test.py`, `tests/stage_section_reference_test.py`,
  `tests/label_cursor_atlas_test.py`, `src/stage_gap_replay.py` and
  `src/station_branch_replay.py`. Results checked within a tolerance are compared, with the
  same tolerance, with `data/derived/stage_view_reference.js` (new,
  `src/stage_view_reference.py`) or with values computed from built files (the stage 23
  liver volumes from the cells in `atlas_convention.js` and the pitches in
  `atlas_spacing.js`; the liver share from `thesis_volumes.js`); exact results are compared
  with SHA-256 pins. The Kyoto estimates (77.40 ± 31.30 and 1458.40 cubic millimetres) and
  the 5.31% ratio of their means are cited facts and stay.

**Identifiers kept.** Label codes (0 to 255) are the names of materials in the atlas file
format; in these files a material's declared Id can differ from the code used in the grid,
so a code cannot be looked up by name from the header. Codes used only to select or name a
material stay, because a code alone carries no measured value: the vascular candidate lists
of `src/label_stack.js` (and the same lists in `tests/contact_stage_test.py`, which checks
that the page used them, and in `src/adaptive_station_benchmark.py`), the workbook-cell and
name tables `GROUPS` and `NAMES` of `src/atlas_boundary.py`, the label selected by the
middle study (`src/middle_view.js`, `tests/middle_view_test.py`), the stage 23 liver code in
`src/stage_scale.js`, the material option in `tests/stage_view_test.py` and the codes read in
`tests/label_cursor_atlas_test.py`. Where a code was paired with a measured result (the
interface counts of `tests/middle_view_test.py`, the remaining palette slots of
`tests/stage_view_test.py`), the result is now compared with a SHA-256 pin. The 84 paired
regions of `src/brain_atlas.js`, `src/brain_trend.js` and `src/brain_field.js` are the
DrawEM label dictionary (MIRTK, `ALBERT` labels 1 to 87 without 83 to 85, as the code lists
them), not a count taken from the CHN maps.

**Still in the code, for the owner to decide:**

- Plane positions of the stage 23 gap that `src/stage_gap_replay.py` rebuilds (the planes it
  copies), and the default gap start the browser test types; they locate a defect in the
  atlas file. Reading them from the file needs a detector for repeated planes.
- `src/adaptive_station_benchmark.py`: without `--atlas`, its synthetic jobs use a spacing
  rounded from the stage 23 grid pitch.
- The squared radii that `tests/brain_miss_test.py` uses as inputs, the site number in an
  optional preview of `tests/contact_stage_test.py`, and other small counts that tests of
  the atlas pages compare with written values: the scans find numbers of four digits or
  more, so smaller ones may remain; please report one.

## Grounding rules for this project

1. No external dataset is bundled without verified redistribution terms.
2. Published aggregate statistics (with terms permitting reuse) may ground
   priors; record-level data stays with its governors.
3. Any grounding changes the epistemic label only for the specific quantity
   grounded (e.g. "size prior calibrated to INTERGROWTH-21st centiles"),
   never for the whole model. Biological/clinical validation remains
   NOT_ESTABLISHED until independent outcome evidence exists.
