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
  them within 0.0726 mm. The old copy remains in git history and in the v0.1.0
  to v0.2.1 release assets (offline bundles); whether to purge those is the
  owner's decision.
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
  days and 15 to 95 mm. The four equations are checked against the paper's
  Table 2 weekly means (within 0.21 SD), against each other (the two SD
  equations agree within 9%; the size and dating equations invert within
  0.7 days), and one-coefficient copying slips of 1 to 2% in the mean and
  dating equations are shown to be caught (`node tests/crl_dating_test.js`).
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
  interobserver variability for fetal biometry:
  - **Head Circumference:** 95% limits of agreement ±3.0% (`0.67` Z-score)
    intraobserver; ±4.9% (`0.99` Z-score) interobserver.
  - **Femur Length:** 95% limits of agreement ±6.6% (`0.94` Z-score)
    intraobserver; ±11.1% (`1.43` Z-score) interobserver.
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
    these as "Rodesch et al. (1992) / Jauniaux & Burton". A reviewer recalls
    the exact values from Jauniaux et al. 2000 (*Am J Pathol*) instead. The
    paper could not be reached from the review environment, so the recorded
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

What the repository itself redistributes, the licence as the source states it
*where this repository has recorded that statement*, and whether
redistribution is cleared. "UNKNOWN" means no licence statement is recorded
here; it is not a guess that the material is restricted or free. Publishers'
sites could not be reached from the v0.3.0 review environment, so nothing
below was newly checked online.

| Bundled in | What is bundled | Source | Licence (as recorded) | Redistribution cleared? |
|---|---|---|---|---|
| `src/reference_data.js` | Nothing copied (v0.3.0). 10th/50th/90th HC/AC/FL rows computed from published equations at load time | Papageorghiou et al., *Lancet* 2014;384:869-79, Table 2 (equations) | Equations: facts, not a table. Oxford centile tables: UNKNOWN (§2) | Equations: yes (no table copied). Tables: **no**, kept out (fetch_sources.py, gitignored `data/`) |
| `src/serial_growth_chart.js` | Nothing copied (v0.3.0). Millimetre equivalents of scores −3 to +3 for HC/AC/FL/BPD/OFD at nine weeks, computed from the same equations at load time (the 315 values copied from the Oxford z-score PDFs up to v0.2.1 are removed) | Papageorghiou et al., *Lancet* 2014;384:869-79, Table 2 (equations) | Equations: facts, not a table. Oxford z-score tables: UNKNOWN (§2) | Equations: yes (no table copied). Tables: **no**; `src/serial_growth_source.py` only compares them online and writes nothing |
| `src/maternal.js` | 81 values: maternal haemoglobin 10th/50th/90th centiles, g/L, exact weeks 14–40 | Ohuma et al., *EClinicalMedicine* 2020, PMC7788439, Table 3 (§11) | UNKNOWN | **Not confirmed.** Confirm: the licence line on the PMC7788439 article page or the publisher's version (Europe PMC `fullTextXML` `<license>` element), then record it here. Checked against the source by `src/verify_maternal.py` (network) |
| `src/gestation_flow_data.js`, `src/gestation_flow_comparison.js` | Umbilical venous flow 5th/10th/50th/90th/95th centiles, weeks 19–34 (Tables 2 and 3, total mL/min and mL/kg/min, 2 × 16 rows), and Table 4's matched-week comparison values (Japan, Italy, Norway) | Ozawa et al. 2023, *J Med Ultrason*, doi:10.1007/s10396-023-01315-w, PMC10353956, Tables 2–4. Table 4's Italy and Norway values are themselves cited from other studies | UNKNOWN | **Not confirmed.** Confirm: the `<license>` element of the Europe PMC `fullTextXML` that `src/gestation_flow_source.py` already fetches, and, for Table 4, the terms of the two cited studies |
| `src/kidney_data.js` (derived from `src/kidney_reference.py`) | Stage-level summaries (means, SDs, counts, derived forecasts) from Tables 1 and 2 | Ishiyama et al. 2018, *PLOS ONE*, doi:10.1371/journal.pone.0203623, PMC6128595 | CC BY 4.0, as recorded in `anatomy_sources.md` (Replicated kidney volume fractions) | Yes under CC BY 4.0 with attribution, if that record is correct. The pinned article XML (`src/kidney_reference.py`) can be re-read to confirm its `<license>` element |
| `src/brain_*_data.js` (band, bilateral, contact, exchange, octants, rotation, sectors, shape, ventricles), `src/brain_weeks.js` | Derived statistics of fetal brain atlas label maps (voxel counts, histograms, centres, distances, digests); no label maps or images | CHN fetal brain atlas, `github.com/Thea-Eddie-Amy/CHN-fetal-brain-atlas` at commit `6c5d0e34…`, weeks 23–38 (`src/brain_atlas.js`); label names from MIRTK DrawEM (`ALBERT` label list, commit `d2ff4e30…`) | UNKNOWN for both | **Not confirmed.** Confirm: the LICENSE file (or its absence) of each repository at the pinned commits, and any data-use terms in the atlas paper; then record whether derived aggregate statistics may be redistributed |
| Downloaded at run time by `src/brain_weeks.py` and `src/brain_overlap.py` (not bundled) | Atlas `Atlas_{week}w_{tissue,all}_labels.nii.gz` label maps, read into memory only and never saved | Same CHN atlas repository and commit | UNKNOWN | Not redistributed (read in memory, digest-pinned). Using them still depends on the atlas terms above |

Not in this table: de Bakker et al. (2016) atlas files (CC BY-NC-ND 4.0) are
never bundled (`AGENTS.md`); the Santos et al. eLife supplement is parsed in memory
from the pinned file by `src/stage_replicates.py` and is not bundled.

## Grounding rules for this project

1. No external dataset is bundled without verified redistribution terms.
2. Published aggregate statistics (with terms permitting reuse) may ground
   priors; record-level data stays with its governors.
3. Any grounding changes the epistemic label only for the specific quantity
   grounded (e.g. "size prior calibrated to INTERGROWTH-21st centiles"),
   never for the whole model. Biological/clinical validation remains
   NOT_ESTABLISHED until independent outcome evidence exists.
