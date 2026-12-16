# External grounding sources — verified access terms

Candidate external data and standards that could ground the simulator's
synthetic scenarios in measured populations. **Nothing below is bundled in
this repository.** Each entry records what was verified, when, and what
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
- **In-tree status:** The published mean/SD *equations* (Papageorghiou et
  al., Lancet 2014, Table 2) are implemented in `src/intergrowth_size.js`
  and `src/intergrowth_prior.py`, cross-checked against the repo's
  reference tables (max gap 0.073 mm) and against each other (4e-16).
  Equations are facts about the standard; the *tables* remain subject to
  the unverified terms above. The calibration layer can use equation
  means as its global prior today.
- **Usable here:** The equation means are the global prior for the regional
  calibration layer (velocity/size multipliers relative to an international
  standard, rather than invented curves).
- **Unknown:** License for redistributing the published tables.
- **Cross-check (src/intergrowth_size.js):** the mean and SD equations of
  Papageorghiou et al., Lancet 2014;384:869-79, Table 2
  (doi:10.1016/S0140-6736(14)61490-2), for all five measurements. The 10th, 50th
  and 90th centile tables for head circumference, abdominal circumference and
  femur length already in `src/reference_data.js` agree with these equations
  within 0.073 mm at all 243 values
  (`node tests/intergrowth_size_test.js`). This checks the copied numbers; it
  does not settle the reuse terms above.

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
  45 mm) moves a 20-week head circumference by about 0.8 SD.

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
    — whole embryonic and brain tissue volumes (mean ± SD) across CS13–23.
  - Nakashima et al. (2012), *Congenital Anomalies*,
    [doi:10.1111/j.1741-4520.2011.00345.x](https://doi.org/10.1111/j.1741-4520.2011.00345.x)
    — whole embryonic and brain-vesicle volumes (mean ± SD) across CS17–23.
  - Hirose et al. (2012), [PMID:22095951](https://pubmed.ncbi.nlm.nih.gov/22095951/).
- **CRL and external morphometry:**
  - Nishimura et al. (1968), *Teratology*,
    [doi:10.1002/tera.1420010306](https://doi.org/10.1002/tera.1420010306)
    — 1,213 intact embryos baseline.
  - Otani et al. (2008), *Congenital Anomalies*,
    [doi:10.1111/j.1741-4520.2007.00176.x](https://doi.org/10.1111/j.1741-4520.2007.00176.x)
    — external morphometry across CS14–23 (CRL 6.5–29.3 mm).
- **Access:** **Not yet verified** (journal subscription / publisher reuse
  terms unverified; no tables bundled).
- **Unknown:** Per-stage sample sizes (`n`), full per-stage summary tables,
  and whether open-access author copies or reusable summary terms exist.

## Grounding rules for this project

1. No external dataset is bundled without verified redistribution terms.
2. Published aggregate statistics (with terms permitting reuse) may ground
   priors; record-level data stays with its governors.
3. Any grounding changes the epistemic label only for the specific quantity
   grounded (e.g. "size prior calibrated to INTERGROWTH-21st centiles"),
   never for the whole model. Biological/clinical validation remains
   NOT_ESTABLISHED until independent outcome evidence exists.
