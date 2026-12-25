# Crown-rump length bounds, Carnegie stages 13 to 18

`src/early_crl_bounds.py` gives each stage's crown-rump length with intervals
that are honest about how few embryos stand behind it. It reads the same pinned
supplement as `src/stage_replicates.py` (Santos et al., *eLife* 88584,
supplementary file 2, version 1).

## Why

`docs/grounding_audit.md` lists two gaps this works on:

- **G6a.** Santos report a mean and SD from at most 4 to 8 embryos per stage
  (fewer where a length is blank: 3 to 6 embryos with a crown-rump length). An SD from
  that few embryos is itself very uncertain, so a band of mean ± 1.96 SD is too
  narrow. The audit asks for intervals that state n and widen for it.
- **G1a, in part.** No source in the repository bounded the size of a Carnegie
  13 to 23 embryo. Santos cover stages 13 to 18. Stages 19 to 23 are still
  uncovered.

## What each number is

For a stage with n embryos that have a crown-rump length, sample mean m and
sample SD s (n − 1 in the denominator), at 95%:

| Name | Formula | Says where |
|---|---|---|
| `mean_ci` | m ± t(0.975, n−1) · s / √n | the stage's true mean lies |
| `sd_ci` | s · √((n−1)/χ²(0.975, n−1)) to s · √((n−1)/χ²(0.025, n−1)) | the true between-embryo SD lies |
| `prediction` | m ± t(0.975, n−1) · s · √(1 + 1/n) | one more embryo of that stage would fall |
| `widening` | prediction half-width / (1.96 · s) | how much wider than a naive band |

Units are millimetres throughout. The denominator n is the number of embryos
with a recorded length at that stage, which can be smaller than the number of
embryos at that stage. The source test prints n for every stage.

With n = 4 the band for one embryo is 1.82 times as wide as mean ± 1.96 s, and
the upper end of the SD interval is about 3.7 times s. With n = 2 the band for
one embryo is ± 15.6 s and the upper end of the SD interval is about 32 times s.
That is the point of G6a.

## Assumptions and limits

- Length is normal within a stage and embryos are independent. With so few
  embryos neither can be tested, so both are assumptions. The mean interval is
  fairly robust to heavy tails; the SD interval and the band for one embryo
  are not.
- Blank lengths are assumed missing for reasons unrelated to size.
- s includes measurement error as well as true spread between embryos.
- The collection is not a random sample of pregnancies, so "true mean" means
  the mean of the population this collection samples.
- If length was used as a secondary staging criterion, the spread within a
  stage is narrower than it would be under staging by form alone.
- These are fixed specimens. Fixation and processing shrink tissue, so the
  lengths are not ultrasound lengths of living embryos.
- One collection. Differences between collections are not in s.
- A Carnegie stage is a morphological stage, not an age.
- `stages_consistent_with` lists the stages a length does not rule out. It is
  not a staging method, and it says nothing about stages 19 to 23.

## Checks

- `tests/early_crl_bounds_test.py` (no network): hand-worked values against
  printed t and χ² tables, agreement with scipy's interval functions, and a
  simulation showing each interval covers its target about 95% of the time at
  n = 4, 5 and 8, where a naive band does not.
- `tests/early_crl_bounds_source_test.py` (needs the supplement): 26 embryos in
  all, means and SDs within rounding of the paper's Table 2, every interval
  equal to an independent numpy and scipy computation, a leave-one-out check
  that held-out embryos fall outside their band no more often than the model
  allows, and the full table printed.
