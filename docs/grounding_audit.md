# Grounding audit: confidence bounds, sample size, and demographic conditioning

Baseline audit: after merge 41d68bb. Updated for the v0.2.1 corrections and for v0.3.0.

## The standard proposed

Two rules are adopted as the target standard for this document. They are
**targets**, not current behaviour. Nothing below is changed in code by this
audit.

1. **Bound-bearing rule.** A quantity is grounded only if its external source
   supplies a confidence bound (or a dispersion measure from which one can be
   derived, plus n). A single stated value with no dispersion is *transcribed*,
   not *grounded*, and keeps an epistemic label that says so.
2. **Law-of-large-numbers rule.** Any bound that is quoted must be traceable to
   an n. Intervals whose width is set by a floored or assumed spread are
   labelled as floors, not as sampling confidence. A tight interval from a
   small n is a defect, not a success.

The reason rule 1 matters: a transcription that is digit-perfect still carries
the uncertainty of one specimen. Calling it "grounded" imports the appearance
of measurement that the source does not have.

## Classification key

- **B** — source supplies dispersion and n. Bound derivable today.
- **T** — transcribed single value. Digits verified; no dispersion, no n.
- **F** — interval exists but its width is a floor or assumption, not sampling.
- **S** — scenario range across assumptions. Explicitly NOT an interval.
- **I** — invented. No external source at all.
- **N** — numerical solver or precision gate (tolerances, term limits, iteration
  caps). Grounded by convergence or residual sweeps, not by an external source.
  Used by `src/parameters.js` (`epistemicClass`) and `AGENTS.md`.

None of T, F, S, I or N is an empirical confidence interval.

## Inventory of grounded or grounding-adjacent positions

| ID | Position | Current | Class | What must improve |
|---|---|---|---|---|
| G1 | `src/intergrowth_prior.py` / `src/intergrowth_size.js` — INTERGROWTH-21st size means/SDs, 14–40 wk | SD equations, z-scores, `CENTILE_Z` | **B** | Nothing on the bound. But see G1a. |
| G1a | Same, applied to Carnegie 13–23 specimens | `SIZE_RANGE = (14.0, 40.0)` vs Carnegie 13–23 | **Partly closed** (CS13–18 via G16, **B**); CS19–23 **BLOCKED** | INTERGROWTH still cannot set the scale of any specimen (ranges do not overlap, and the code refuses to extrapolate). `src/early_crl_bounds.py` bounds crown-rump length for stages 13–18 from Santos et al.; stages 19–23 still need an early-embryo source with values and dispersion. |
| G2 | `src/crl_dating.js` — crown-rump length dating, 58–105 d, 15–95 mm | Four equations, two SD equations | **B (weak)** | The two SD equations agree within 9%, which is itself a dispersion disagreement. Quoting a bound while the SDs differ by 9% needs that spread carried explicitly. Above about 94.22 mm the dated age passes day 105, so the size-equation cross-check SD and the envelope are null there (never extrapolated). |
| G3 | `src/maternal.js` — maternal haemoglobin, weeks 14–40 | 10th/50th/90th percentiles, PMC7788439 Table 3 | **T** | Cohort is n=3,502 across 8 sites (`docs/grounding_sources.md` §11), but `src/maternal.js` holds centiles without per-week n or CI. Needs per-week n and CI extracted. Licence of the bundled values: CC BY 4.0 (the article's licence statement, PMC7788439; `docs/grounding_sources.md` §15). |
| G4 | `src/reference_data.js` — INTERGROWTH HC/AC/FL 10th/50th/90th rows | Computed at load time from the G1 equations (v0.3.0); no Oxford table bundled | **B** (as G1) | The copied Oxford table (class T, reuse terms unverified) was removed; it can be fetched into gitignored `data/` and compared with the equations (`fetch_sources.py`, `tests/intergrowth_tables_test.py`, SKIP when absent). The old copy was in the history and release assets up to v0.2.1; this repository starts again at v0.3.0 without it. The serial laboratory's z-score chart (`src/serial_growth_chart.js`, 315 values copied from the Oxford z-score PDFs up to v0.2.1) is likewise computed from the G1 equations since v0.3.0. |
| G5 | Table S1 physical scale, via `src/uva_chapter.py` + `tests/atlas_scale_reference_test.py`; values built locally into `data/derived/table_s1.js` (`src/table_s1.py`), not redistributed | Size mm, thickness µm, sections, spacing µm for 836/6524/9226 | **T** | One reconstruction per stage. n=1. No dispersion exists to derive. The gap between file-centre spacing and calculated depth on 836 is a source conflict, not noise. |
| G6 | `src/stage_replicates.py` — Santos et al. eLife 88584 supp 2 | Per-stage mean **and sample SD**, `COUNTS={13:7,14:5,15:7,16:8,17:4,18:6}` | **B** | This is the best-positioned existing source: real SDs with real n. But n=4–8. LLN does not save it; see G6a. |
| G6a | Same | SDs from n=4–8 | **B** for crown-rump length (via G16); **F** for other uses | An SD estimated from 4 observations has very large sampling error. For crown-rump length, `src/early_crl_bounds.py` now states n and widens for it (t-based mean CI, chi-square SD CI, prediction band for one embryo). Any other interval built on these SDs must do the same or stay labelled as the spread of a tiny sample. |
| G7 | `src/regional_calibration.py` `_shrunk_estimate` | `±1.96 * post_sd`, `post_sd = local_sd / sqrt(n + 50)` | **F** | Three defects, see below. |
| G8 | `src/regional_calibration.py` variance floor | `var = max(var, (0.05*global)**2)` | **F** | The comment is honest ("floor the spread … so intervals stay honest"). But a 5% floor is an assumption, and any interval at the floor is not a confidence statement. Must be labelled as a floor in the UI, never as a CI. |
| G9 | `src/atlas_joint.py` three-scenario spread | "neither a continuous spacing bound nor a confidence interval" | **S** | Correctly disclaimed. Keep as scenario range. Do not upgrade to an interval. |
| G10 | `src/parameters.js` — `priorStrength: 50`, `minCellCount: 20` | Justified in prose, dose-swept | **I** | Chosen constants, not measured. Fine as model choices; must never be presented as empirical. |
| G11 | Exchange/uptake rates (e.g. loss 0.10/s, range 0.05–0.15) | Invented | **I** | No physiological calibration. Correctly labelled. |
| G12 | `src/embryo_volume_prior.py` — Rousian et al. (2010) first-trimester EV equations (40–90 d) | Transcribed regression mean equations (`EPISTEMIC_CLASS = "T"`); local authorized loader | **T** | Needs residual SD and per-week `n` extracted before emitting intervals (`B`). The CRL operating range `CRL_MM_RANGE = (2.0, 70.0)` has no recorded source (`CRL_MM_RANGE_CLASS = "I"`); the CRL span of Rousian's embryos is UNKNOWN here. |
| G13 | `src/transport_bounds.py` — intervillous pO2, 8–10 and 12–13 weeks | 17.9 ± 6.9 and 60.7 ± 8.5 mmHg, mean ± 1 SD | **T**; attribution **UNKNOWN** | Recorded as Rodesch et al. (1992) / Jauniaux & Burton. A reviewer recalls these exact values from Jauniaux et al. 2000 (*Am J Pathol*); the paper could not be reached, so the attribution is flagged unverified (`attribution_status = "UNKNOWN"`), not changed. Needs the source table and its n (`docs/grounding_sources.md` §8). |
| G14 | `src/transport_bounds.py` — low/high widths for O2 diffusivity (1.0e-9–2.5e-9 m²/s) and interface permeability (1.0e-5–6.0e-5 m/s) | Nominals attributed to Chernyavsky et al. (2010) / Pearce et al. (2016); widths unattributed | **I** (`width_class = "I"`) | No source is recorded for either width. Needs published ranges with their basis, or stays a stated model choice. |
| G15 | `src/transport_bounds.py` — Damköhler number and dimensionless residence time envelopes | Scenario envelopes built from G13 and G14 (`EPISTEMIC_CLASS = "S"`) | **S** | A scenario range across assumptions, not an interval. Inherits G13's unverified attribution and G14's unsourced widths. |
| G16 | `src/early_crl_bounds.py` — crown-rump length, Carnegie stages 13–18 (Santos et al., eLife 88584, supp. 2) | Per-stage n, t-based 95% CI for the mean, chi-square 95% CI for the SD, 95% prediction band (`EPISTEMIC_CLASS = "B"`) | **B** | Partly closes G1a and addresses G6a for this measurement. Fixed specimens, one collection, normality assumed with n as low as 3; stages 19–23 uncovered. |

## Detailed findings

### G7 — historical: the original shrinkage interval had three problems

`_shrunk_estimate` in `src/regional_calibration.py` (as of v0.2.0) returned a 95%-style
interval. Read carefully against the LLN rule:

1. **The `local_sd` passed in is a between-cell spread, not within-cell.**
   In `fit_pack`, `var_v` is computed from deviations of *cell means* around the
   weighted mean. That is between-group variance. Dividing it by `sqrt(n + 50)`
   treats it as if it were the sampling sd of a mean. These are different
   quantities, and the code comment calls the result a "posterior sd", which it
   is not without a within-cell variance term.

2. **`n` is a sum of screening counts, not an independent-sample count.**
   `n_total = sum(c.n for c in usable)`. If the cells overlap in population, or
   are aggregate summaries of the same underlying cohort, the effective sample
   size is smaller than `n_total`, and `1/sqrt(n)` overstates precision. Aggregate
   cells also discard within-cell dispersion, so the LLN argument cannot be
   applied to them at all.

3. **The prior contributes `50` pseudo-observations to the width but not to the
   uncertainty.** Adding 50 to `n` inside `sqrt` makes the interval *narrower*
   than the prior's own uncertainty would justify. With few real screenings the
   honest width is dominated by the prior's quality, which is not measured
   anywhere.

**Improvement needed:** carry a within-cell dispersion (or an explicit
`n_effective`) into the interval, and make the prior's own uncertainty a stated
input rather than an implicit `sqrt(n+50)`.

### G8 — the 5% floor is doing real work and is not a bound

When a region has one usable cell, `var_v` collapses to zero and the floor
takes over. So the intervals you actually display for small-n regions are
*entirely determined by an assumed 5%*, not by any data. That is defensible as
a conservative default, and the code says so. But under the bound-bearing rule
those intervals must be rendered differently from data-derived ones, otherwise
a reader sees a plausible ±interval and infers evidence that is not there.

### G1a — the largest single gap

This is the finding that constrains everything else. INTERGROWTH-21st starts at
14 exact weeks. The repo's specimens are Carnegie stages 13–23, which are early
embryonic (roughly weeks 4–8 post-fertilisation). `size_moments` raises
`ValueError` outside 14–40, so the code already refuses the extrapolation —
which is correct behaviour.

Consequence: **the repo's one genuinely bound-bearing size source cannot ground
its own specimens.** Any physical-scale grounding must come from an early-embryo
source, and that source must publish both values and dispersion.

*Update (v0.2.1/v0.3.0):* `src/early_crl_bounds.py` (G16) now bounds crown-rump
length for Carnegie stages 13–18 from Santos et al. (per-stage n, small-sample
intervals), which partly closes this gap. Stages 19–23 remain uncovered.

### G2 — carry the SD disagreement, not just the mean

`docs/grounding_sources.md` records that the two SD equations in
`src/crl_dating.js` agree within 9%. That 9% *is* an uncertainty measure that
currently appears in prose and not in any interval. Under the bound-bearing rule
it should be propagated: a dating SD of ~3 days at 45 mm moving a 20-week HC by
~0.8 SD is a bound the repo already computed and already discards. *(Note:
`src/crl_dating.js` now exposes `sdDisagreement`, `envelopeLow`/`envelopeHigh`,
and `zIfOlderEnvelope`/`zIfYoungerEnvelope`.)*

### Cross-study contradictions and calibration conflicts (`tests/cross_study_consistency_test.py`)

1. **INTERGROWTH-21st CRL vs. Rousian age fit (corrected):** The
   [2012 corrigendum](https://doi.org/10.1093/humrep/des135) changes the
   log10 intercept from −16.50 to −16.10. Across nine sampled ages (58–90
   days, every four days), the CRL-fed volume divided by the corrected
   age-fit volume is 0.610–0.991 (peak at 70 days). The previous >2× claim
   is withdrawn. Nakashima's fixed CS23 mean is 1.357 cm³ versus a 3.641 cm³
   age-fit estimate at 70 days; this is descriptive, not a matched-stage or
   clinical validation. A nonlinear equation evaluated at a cohort's mean
   CRL is not the cohort's mean volume.
2. **Fixed-histology shrinkage vs. live 3D ultrasound:**
   Fixed specimens and live ultrasound may differ because of preparation,
   modality, and measurement definitions. No numerical shrinkage correction
   is established here, and linear and volumetric changes are not equivalent.
3. **First-trimester dating standards (Robinson 1975 / Hadlock 1992 vs. INTERGROWTH-21st 2014):**
   Published clinical comparisons report **0–2 day** systematic offsets across
   dating formulas (with INTERGROWTH-21st reading ~1–2 days older in some
   windows), which shifts 20-week size z-scores by ~0.25–0.5 SD.
4. **CS13 specimen 836 spacing conflict (`G5`):**
   on CS13 specimen 836 the file-centre spacing and Table S1's calculated
   depth disagree (unresolved). Table S1's values are not redistributed
   (licence not cleared); they are in `data/derived/table_s1.js` once built.

## v0.2.1 regional calibration safeguards

The in-sample fit error cannot select a pack. Adoption compares the
candidate and incumbent (or the global baseline) on one explicitly
supplied panel, and rejects missing provenance or age bands shared with
either fit. Duplicate age bands within a region are rejected before they
can inflate counts. Callers still must establish subject independence and
effective sample sizes. Floored and between-cell intervals are assumptions,
not calibrated confidence intervals.

## Demographic / regional conditioning: current state

The user's proposal is region- or demographic-stratified grounding. Current state:

- `src/regional_calibration.py` has the *shape* of this: `ScreeningCell(region,
  age_band, n, mean_velocity, mean_size)` and per-region packs with digests.
- `MIN_COUNT = 20` suppression and `PRIOR_STRENGTH = 50` exist.
- **There is no demographic stratification beyond `age_band`.** No region, sex,
  parity, altitude, nutrition or socioeconomic dimension exists anywhere in the
  cell schema.
- **No aggregate demographic source is currently wired to anything.** Every
  candidate in `docs/grounding_sources.md` is unbundled and unverified.

So the regional layer is a scaffold with no data. That is worth stating plainly:
the schema is ready, the evidence is not.

## Candidate external sources to verify

**These are candidates, not verified facts.** I could not check licences,
current access terms, or whether dispersion is published, because this session
has no web-search or fetch tool. Each row needs the same treatment as
`docs/grounding_sources.md`: what was read, when, and what remains UNKNOWN.

Priority is set by what this audit needs — bound-bearing plus demographic
stratification plus (ideally) early gestation.

| Candidate | Why it is on the list | Must be verified before use |
|---|---|---|
| WHO Global Health Observatory / UN MGB | Country-level aggregates, many indicators, free access | Which indicators publish n and CI, and reuse terms |
| UN Inter-agency Group for Child Mortality Estimation (UN IGME) | Explicit modelled estimates **with uncertainty intervals** by country/region | Licence; whether intervals are citable per quantity |
| IHME Global Burden of Disease | Uncertainty intervals are standard in GBD output; regional strata | Licence is restrictive for redistribution; terms for derived aggregates |
| DHS Program | Country/region birth histories, anthropometry | Free registration; redistribution restricted; whether aggregate tables publish CI |
| INTERGROWTH-21st (existing) | Already the best size prior | Table reuse terms still unverified; does not cover Carnegie stages |
| Kyoto Collection series (`docs/grounding_sources.md` §5, §13: Shiraishi 2015, Nakashima 2012, Hirose 2012, Otani 2008, Nishimura 1968, Yamada 2004/2007) | Covers CS13–23 normal & anomaly 3D morphometry with mean ± SD | Full-text per-stage `n` and publisher reuse terms (Shiraishi 2015 is CC BY-NC-ND 4.0) |
| Rotterdam Periconceptional Cohort ("Predict Study", `docs/grounding_sources.md` §12) | Longitudinal 3D US EV & CRL (weeks 7–11) linked to congenital anomalies & SGA | Extract residual SD and `n` for `src/embryo_volume_prior.py` |
| 3DISCO Human Embryo Atlas (Belle et al. 2017, `docs/grounding_sources.md` §14) | Cellular/vascular 3D mapping in unsectioned first-trimester embryos | Availability of open aggregate morphometric tables (`mean, SD, n`) |
| LSHTM SSA harmonised resource (existing, `docs/grounding_sources.md` §1) | 5.9M birth records, harmonised | Aggregate tables not part of the open download; reuse terms unknown |

The UN IGME row is the only candidate whose *defining feature* is published
uncertainty intervals, which makes it the best structural fit for the
bound-bearing rule. That is an observation about its design, not a claim that
its terms permit reuse.

## Suggested order of work

1. **Relabel, don't recompute.** Distinguish transcribed (T) from grounded (B)
   in the UI and in `docs/transparency.md`. This needs no external data and
   fixes the over-claim in both directions: the README is too pessimistic about
   depth spacing, and the interval displays are too confident about floors.
2. **Fix G7/G8 interval honesty.** Carry within-cell dispersion and effective n;
   label floored intervals as floors.
3. **Propagate G2's 9% SD disagreement** into the dating interval.
4. **Close the rest of G1a** (stages 19–23) with an early-embryo source, only once its terms are verified. Stages 13–18 are covered by G16.
5. **Add demographic strata** to `ScreeningCell` only when a real bound-bearing
   aggregate source is adopted. Do not extend the schema ahead of evidence —
   an unused `region` field with no data behind it is the same over-claim in a
   different place.

## What this audit did not cover

- It read the grounding-bearing modules and the prose in `anatomy_sources.md`
  and `docs/`, but not all 5,280 lines of the latter.
- No external source was fetched, licensed, or checked.
- No code was changed. Every class above describes current behaviour.
