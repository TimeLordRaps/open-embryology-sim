# Study design: parents' size as the baseline for fetal growth and neonatal survival

Status: **draft protocol for discussion.** No data have been requested, no
analysis has been run, and nothing here is a clinical tool. The validation
status of this repository is unchanged: biological and clinical validation
are `NOT_ESTABLISHED`.

## Scope and where the work lives

This repository models the embryonic period (Carnegie stages 13 to 23, about
weeks 4 to 8). Almost everything this study measures happens later: fetal
growth on ultrasound from the second trimester, birth, and the neonatal
period. The simulation side of that work is being started in a sister
repository, `open-perinatal-sim` (private for now). This document sits here
because the question came out of this project and because the INTERGROWTH-21st
fetal standards that the comparison needs are already ported and tested in
`src/intergrowth_prior.py` and `src/intergrowth_size.js`.

## 1. Question

Can a fetus's growth be judged better against what its own parents' size
predicts than against a population or demographic standard, and does that
judgement, combined with serial growth and Doppler measures, identify the
pregnancies in which a timed intervention changes neonatal survival?

The intuition: a fetus can be small because its parents are small
(constitutional smallness) or because the placenta is failing (growth
restriction). Only the second needs action. If both parents' measured height
and weight carry most of what demographic categories are used as proxies for,
conditioning on the parents directly should separate the two better and
should need no demographic label at all.

## 2. Hypotheses

Pre-specified, in order of priority.

- **H1 (discrimination).** Among singleton pregnancies, a fetal size z-score
  conditioned on both parents' height and weight discriminates the primary
  outcome (section 5) better than the same measure on the INTERGROWTH-21st
  standard, measured as a gain in the area under the ROC curve and in net
  benefit over a pre-specified range of thresholds.
- **H2 (demographics add little).** Once both parents' anthropometrics are in
  the model, adding self-reported ethnicity or region does not improve
  discrimination or calibration by more than a pre-specified margin.
- **H3 (dynamics beat size).** Growth velocity across serial scans and
  Doppler indices add more to prediction than the choice of size baseline.
  This is the hypothesis the authors of this draft consider most likely to be
  true, and H1 may fail because of it.
- **H4 (actionability, exploratory).** Among pregnancies flagged as growth
  restricted, the timing of delivery relative to the flag is associated with
  the primary outcome in a way that differs between "parentally small" and
  "growth restricted" fetuses. Observational data cannot establish that an
  intervention works; H4 only asks whether the flag picks out a group where a
  trial would be worth running.

## 3. What already exists, and why the result is not a foregone conclusion

Every source below was read for this draft on 2026-12-18. Figures are copied
from the source; see section 10 for what could not be checked.

- **Customised charts.** The GROW method (Gardosi and colleagues, Perinatal
  Institute) adjusts expected fetal weight for maternal height, maternal
  weight, parity and ethnic origin. Its FAQ does not mention paternal size.
  This study differs in two ways: it adds the father, and it tests whether
  ethnicity can be dropped once both parents are measured.
- **Evidence that growth restriction drives stillbirth.** Gardosi et al.,
  *BMJ* 2013;346:f108, 92,218 singleton pregnancies in the West Midlands,
  2009 to 2011, 389 stillbirths. Birth weight below the 10th customised
  centile carried an adjusted relative risk of stillbirth of 6.5 (95% CI 4.9
  to 8.4) when not detected antenatally and 3.4 (2.2 to 5.2) when detected.
  160 of the 195 growth-restricted stillbirths (82%) had not been detected.
- **Evidence that customisation does not improve prediction.** Iliodromiti
  et al., *PLoS Med* 2017;14:e1002228, 979,912 term singleton pregnancies in
  Scotland. Partial customisation (maternal height, parity, sex, gestational
  age; weight and ethnicity were not available) gave an AUROC for mortality of
  0.61 (0.60 to 0.62) against 0.62 (0.60 to 0.63) without customisation, and a
  net reclassification index of −0.027.
- **Meta-analysis.** Chiossi et al., *Ultrasound Obstet Gynecol*
  2017;50:156–166, 20 observational studies, 1,095,589 women. Both chart types
  identified small babies at higher risk. The pooled odds ratio for
  intrauterine death was 7.8 (4.2 to 12.3) with customised charts and 3.3 (1.9
  to 5.0) with population charts, but the intervals overlap and no study
  compared the methods head to head, so the authors could not call either
  superior.
- **Trial of implementation.** The DESiGN cluster randomised trial (Vieira et
  al., *PLoS Med* 2022;19:e1004004; 13 units in England) found no improvement
  in antenatal detection of small-for-gestational-age babies with the Growth
  Assessment Protocol: 25.9% against 27.7% with standard care.
- **Healthy fetuses grow alike across populations.** INTERGROWTH-21st Fetal
  Growth Longitudinal Study (Papageorghiou et al., *Lancet* 2014;384:869–79):
  4,321 women at eight urban sites in eight countries, scanned every 5 weeks
  from 14 weeks. A companion paper (Villar et al., *Lancet Diabetes
  Endocrinol* 2014) attributed only 1.9% to 3.5% of the total variability in
  crown-rump length, fetal head circumference and newborn length to
  differences between sites. This supports H2 for skeletal growth in healthy
  pregnancies; it says nothing directly about weight or about the father.
- **The father's contribution is real but smaller.** In 3,407 Generation R
  parent-child trios (Mook-Kanamori et al., *PLoS ONE* 2012,
  doi:10.1371/journal.pone.0039901), the father-offspring slope for
  third-trimester estimated fetal weight was 0.116 (0.082 to 0.150) against
  0.215 for the mother. For third-trimester femur length the paternal slope
  was 0.140 (0.106 to 0.174).

So the honest prior is that parental conditioning helps distinguish small
from sick, the father adds a modest amount, and the size baseline on its own
has so far not improved prediction of death. H3 is the likeliest result.

## 4. Exposures and predictors

| Block | Variables | Timing | Notes |
|---|---|---|---|
| Mother | Measured height; measured weight at booking (pre-pregnancy if recorded) | Booking | Self-report allowed only as a sensitivity analysis |
| Father | Measured height and weight | Any time in pregnancy | Generation R measured fathers; ALSPAC used questionnaires (section 6) |
| Derived | Mid-parental height; each parent's BMI | | Pre-specify the functional form (restricted cubic splines) |
| Fetal size | HC, BPD, AC, FL, estimated fetal weight | Each scan | z-scores on INTERGROWTH-21st (14 to 40 weeks only) |
| Fetal growth | Change in AC and EFW z-score between scans; crossing of centiles | Between scans | The Delphi consensus uses crossing of more than two quartiles |
| Doppler | Umbilical artery PI, middle cerebral artery PI, cerebroplacental ratio, uterine artery PI; ductus venosus where early FGR is suspected | Second and third trimester | Generation R measured uterine and umbilical artery resistance |
| Dating | First-trimester crown-rump length | Before 14 weeks | Dating error propagates into every z-score |

Growth restriction is defined by the Delphi consensus (Gordijn et al.,
*Ultrasound Obstet Gynecol* 2016;48:333–339, Table 6). Early FGR (before 32
weeks): AC or EFW below the 3rd centile, or absent end-diastolic flow in the
umbilical artery; or AC or EFW below the 10th centile together with uterine
or umbilical artery PI above the 95th centile. Late FGR (32 weeks or later):
AC or EFW below the 3rd centile; or two of AC or EFW below the 10th centile,
crossing more than two quartiles, and CPR below the 5th centile or umbilical
artery PI above the 95th centile. The study repeats each definition with the
parental baseline in place of the population centile, which is the core
comparison.

## 5. Outcomes

- **Primary:** a composite adverse perinatal outcome: stillbirth from 24
  weeks, neonatal death before 28 days, or severe neonatal morbidity
  (pre-specified list, e.g. hypoxic-ischaemic encephalopathy, intraventricular
  haemorrhage grade 3 or 4, necrotising enterocolitis, bronchopulmonary
  dysplasia, ventilation over 24 hours).
- **Secondary:** stillbirth alone; neonatal death alone; NICU admission;
  5-minute Apgar below 7; umbilical artery pH below 7.05 (the components
  DIGITAT used); birth weight below the 3rd centile.

Stillbirth alone is too rare in any one cohort for a stable prediction model
(section 8), which is why the primary outcome is a composite. A
stillbirth-specific analysis needs pooled cohorts or registry linkage.

## 6. Candidate cohorts

Access terms change; each entry records what was found on 2026-12-18.

| Cohort | Size and years | Fathers | Scans | Doppler | Access |
|---|---|---|---|---|---|
| **Generation R** (Rotterdam) | 9,778 mothers, births April 2002 to January 2006 | Height and weight measured at a physical exam; 6,347 fathers (71%) took part, number with both measures not stated | Early, mid and late pregnancy | Uterine and umbilical artery, second and third trimester | Collaboration request to the study lead; reviewed by the Management Team; Erasmus MC ethics approval; supervising PI assigned |
| **NICHD Fetal Growth Studies – Singletons** (USA) | 2,334 low-risk women, 12 sites, 2009 to 2013; plus 468 with obesity and 171 dichorionic twin pregnancies | **None found.** The cohort profile (Grewal et al., *Int J Epidemiol* 2018;47(1)) describes only maternal anthropometry | Five research ultrasounds, 2D and 3D | Not confirmed | Requests with a short protocol through NICHD's data-sharing site; whether this cohort is in NICHD DASH was not confirmed |
| **ALSPAC** (Avon, UK) | 13,761 women, deliveries due April 1991 to December 1992 | Questionnaire: paternal pre-pregnancy BMI reported; partner's self-reported height used in published work (Ong et al., *BMJ* 2000) | Ultrasound results abstracted for 8,369 pregnancies; whether biometry is included was not confirmed | Not found | Proposal to the Executive Committee; costs set out in the access policy |
| **Born in Bradford** (UK) | 12,453 women, 13,776 pregnancies, 2007 to 2011 | 3,448 fathers recruited; height and weight **not listed** in the 2025 data summary | 45,835 scans from 11,979 participants; whether biometry is included was not confirmed | Not found | Expression of interest, Executive Committee review, data sharing agreement and invoice |
| **INTERGROWTH-21st FGLS** (8 countries) | 4,321 analysed (4,607 enrolled) | Paternal height not mentioned in the papers read | Every 5 weeks from 14 weeks | Not part of the standards | Through the Oxford INTERGROWTH-21st team; terms not checked |

Fit to the question: **Generation R is the only cohort found that measured
both parents and has serial scans and Doppler.** It is the natural
development cohort. ALSPAC and Born in Bradford are candidates for external
validation only if their scan files hold biometry and their father data
cover height and weight; both need confirming in their variable catalogues
before an application. The NICHD Fetal Growth Studies suit the mother-only
arm and the serial-growth analysis, not the paternal question.
INTERGROWTH-21st supplies the standard, not the outcomes.

`docs/grounding_sources.md` section 1 logs a harmonised perinatal data
resource for sub-Saharan Africa (LSHTM). It was not re-checked for parental
measures here.

## 7. Confounders and effect modifiers

Pre-specified using a causal diagram before any data are seen.

- **Mediators, not confounders, for H1:** preeclampsia and gestational
  hypertension, placental disease (abruption, infarction, histology where
  available), gestational diabetes. They sit on the path from parents to
  outcome for some fetuses; adjusting for them answers a different question.
  The primary model leaves them out; a secondary model includes them to ask
  whether growth adds information beyond known disease.
- **Confounders and precision variables:** parity, maternal age, smoking
  (both parents), alcohol, pre-existing diabetes and hypertension, assisted
  conception, fetal sex, gestational age at each scan.
- **Effect modifiers to test:** parity, fetal sex, early versus late onset
  (32-week split), maternal BMI category, and whether the mother and father
  differ greatly in size.
- **Exclusions:** multiple pregnancies, major congenital anomalies,
  chromosomal abnormalities, pregnancies without a first-trimester dating
  scan.
- **Paternity:** cohorts record the partner, not necessarily the biological
  father. This is reported as a limit rather than tested.

## 8. Analysis plan

**Models compared, all with the same outcome and the same people:**

1. Population baseline: INTERGROWTH-21st z-scores for AC and EFW at the last
   scan before 36 weeks.
2. Maternal baseline: z-score relative to expected size given the mother's
   height and weight (a GROW-style adjustment refitted in the development
   cohort; GROW's own coefficients are not public in a form checked here).
3. Parental baseline: as 2, adding the father's height and weight.
4. Parental baseline plus demographics (tests H2).
5. Each of 1 to 3 plus growth velocity and Doppler (tests H3).

**Pre-specified metrics.** Discrimination (AUROC with 95% CI; the difference
between models by paired bootstrap), calibration (calibration slope,
calibration-in-the-large, flexible calibration curve), net benefit across a
threshold range fixed in advance, and reclassification tables at the 3rd and
10th centile cut-offs. Report following TRIPOD+AI (Collins et al., *BMJ*
2024;385:e078378).

**Sample size.** Riley et al. (*BMJ* 2020;368:m441) set criteria for
developing a binary-outcome prediction model: a shrinkage factor of at least
0.9 and the overall risk estimated to within 0.05, among others (criteria
confirmed through a secondary source; see section 10). The table applies
those formulas with an assumed Cox-Snell R² of 15% of its maximum. **Every
number in it is an illustration (`I` in the grounding key), not a power
calculation for a real cohort.**

| Outcome prevalence | Predictor parameters | Minimum n | Events |
|---|---:|---:|---:|
| 5% (composite) | 12 | 2,137 | 107 |
| 5% (composite) | 20 | 3,562 | 179 |
| 10% (composite incl. NICU) | 12 | 1,446 | 145 |
| 0.3% (stillbirth alone) | 12 | 17,930 | 54 |

Generation R's size is enough for the composite outcome with a modest number
of parameters. It is not enough for stillbirth alone; that needs pooling.

**Missing data.** Multiple imputation by chained equations including the
outcome, with the number of imputations at least the percentage of
incomplete cases. Paternal measures will be missing more often than maternal
ones and probably not at random (absent fathers differ); a sensitivity
analysis restricted to complete trios, and a delta-adjusted analysis, bound
the effect.

**Validation.** Internal: bootstrap optimism correction. External: a second
cohort with the same variables (ALSPAC or Born in Bradford if the checks in
section 6 pass), plus internal-external cross-validation by site if several
cohorts are pooled.

**H4 (exploratory).** Target-trial emulation of "deliver within 7 days of an
FGR flag" against "expectant management", among flagged pregnancies,
stratified by parental-baseline status. Two randomised trials bound what to
expect. DIGITAT (Boers et al., *BMJ* 2010;341:c7087; 650 women, 36 to 41
weeks) found no important difference in adverse neonatal outcome between
induction and expectant monitoring (5.3% against 6.1%). TRUFFLE (Lees et
al., *Lancet* 2015; 503 women with very preterm FGR) found no significant
difference in two-year survival without impairment between three
delivery-timing triggers (77%, 84% and 85%; p = 0.09). An observational
emulation that found a large benefit would contradict both and should be
read as confounding by indication until proven otherwise.

## 9. Limits

- The evidence that customised charts predict stillbirth better than
  population charts is mixed (Gardosi 2013 against Iliodromiti 2017, Chiossi
  2017 and the DESiGN trial). This study could easily confirm the null.
- Most deaths and serious complications come from preeclampsia, placental
  disease, infection and anomalies. Parental size can only sharpen the growth
  signal; it cannot see those causes.
- Only one cohort found measured fathers directly. Self-reported paternal
  height and weight are biased, and the bias may differ by group.
- Observational data cannot show that an intervention changes survival. H4
  can only motivate a trial.
- The cohorts are mostly European or North American and from the 1990s to
  2010s; ultrasound practice and neonatal care have changed since.
- Recorded partner is not always the biological father.
- Nothing here enters this repository's simulation or pages. If a module is
  ever built from the results, every parameter takes a grounding class from
  `docs/grounding_audit.md`.

## 10. What was and was not verified

Verified by reading the source on 2026-12-18: every figure in section 3; the
Delphi definitions; cohort sizes, years and access routes for Generation R,
NICHD Fetal Growth Studies, ALSPAC and Born in Bradford; the DIGITAT and
TRUFFLE results (TRUFFLE through the *Lancet* commentary by Vora and
Chescheir, not the trial paper itself); the TRIPOD+AI citation.

Not verified:

- The exact formulas behind the sample-size table and the 15%-of-maximum R²
  default. The two criteria named in section 8 were confirmed from a
  secondary source (PMC11234534); the full Riley et al. paper was not
  available to read. Recompute with the `pmsampsize` package before use.
- Whether the NICHD Fetal Growth Studies are in NICHD DASH, and whether they
  recorded Doppler.
- Whether ALSPAC and Born in Bradford scan records contain biometry, and
  whether Born in Bradford holds fathers' height and weight.
- How many Generation R fathers have both height and weight measured.
- INTERGROWTH-21st data access terms and whether paternal height was
  recorded.
- TRUFFLE's gestational age range (believed to be 26 to 32 weeks; not
  confirmed in the text read).
- The stillbirth prevalence of 0.3% in the sample-size table is an
  assumption, not a sourced rate.
