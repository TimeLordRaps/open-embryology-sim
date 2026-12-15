# Outreach draft — LSHTM harmonised perinatal data team

**Status: DRAFT — not sent. Requires Tyler's approval before sending.**
**To:** Joseph Waiswa Akuze (joseph.waiswa@lshtm.ac.uk), Prof. Eric Ohuma (Eric.Ohuma@lshtm.ac.uk)
**Subject:** Open Embryology Sim — interest in your SSA harmonised perinatal resource and INTERGROWTH-21st grounding

---

Dear Dr Akuze and Professor Ohuma,

I am Tyler Roost, an independent open-source developer (TimeLordRaps) building
**Open Embryology Sim**, part of the Open-X-Sims family. I am writing because
your harmonised perinatal data resource for sub-Saharan Africa (5,996,390
births, 66 countries) and the reproducible pipeline behind it are exactly the
kind of grounding infrastructure this project needs — and because Professor
Ohuma's INTERGROWTH-21st work is the natural global prior for the growth
modelling I am building.

**What the project is.** A multiscale computational simulation of human
development over pinned Carnegie-stage atlas specimens (stages 13–23), with
verified closed-pool/joint-pool solvers on tissue contact graphs, fictional-case
clinic planning exercises distributed as single-file offline pages (for
low-resource settings: no server, install, or internet required), and a
regional calibration layer that fits region-specific growth multipliers from
aggregate screening summaries with shrinkage toward a global prior.

**What it is not.** Not a medical device; no diagnostic, dosing, or treatment
use. All rates are currently synthetic and dimensionless. Biological and
clinical validation are explicitly NOT_ESTABLISHED in every artifact the
project publishes. No patient-level data is collected or stored anywhere in
the system — the calibration intake accepts aggregate summaries only, with
minimum-count suppression.

**Transparency commitments.** The project is being released through
ClaimGarden (claimgarden.com) with machine-checkable evidence: a
verifier-standard SIM domain certificate (replay and conservation invariants
PASS), three generic-run receipts that validate and reproduce byte-identically,
and solver agreement with independent matrix-exponential references to ~1e-13.
A public transparency dossier (`docs/transparency.md`) discloses identity,
funding (self-funded, no sponsor), data provenance and licenses, limitations,
and known unknowns. Atlas specimen data (de Bakker et al., CC BY-NC-ND) is not
bundled or redistributed.

**Why I am writing.** Three specific interests, in order:

1. **Methodology.** Your five-stage harmonisation framework (ethical
   acquisition and governance; variable mapping; standardisation; linkage;
   QA) is the model I would like our aggregate-screening intake to follow.
   I have read the open pipeline release (MIT) and would welcome any guidance
   on applying it at clinic-summary scale.
2. **Federated aggregates — we bring the calculator, you keep the data.**
   I do not want record-level data, anonymised or otherwise. Instead, the
   project provides a small, auditable, stdlib-only calculator
   (`federated_aggregate_calculator.py`, enclosed/linked) that runs locally
   on records that never leave your custody and emits only aggregate cells
   (region × age band: count, mean velocity, mean size) in the exact format
   our regional calibration consumes. Cells below n=20 are suppressed
   entirely; optional Laplace noise (differential privacy, epsilon recorded
   in a digest-bound manifest) can be applied to the means. The manifest
   records the tool's own SHA-256, input row count, suppression count, and
   privacy settings — so any aggregate we ever receive is accompanied by
   proof of exactly how it was produced. If your team were willing to run
   such a calculator over the harmonised resource (or advise on the cell
   definitions), the resulting regional aggregates would ground our priors
   in measured populations instead of invented curves.
3. **INTERGROWTH-21st terms.** Professor Ohuma — as former INTERGROWTH-21st
   lead statistician, you may know the cleanest route: are the published
   fetal-growth centile tables reusable (with attribution) in an open-source
   teaching/planning tool, and if so under what terms?

I would welcome a brief call or an email reply if any of this is of interest,
and I completely understand if capacity does not permit engagement. Either way,
thank you for releasing the pipeline openly — it is already improving how this
project thinks about data governance.

With appreciation,
Tyler Roost
Open Embryology Sim · github.com/TimeLordRaps/open-embryology-sim

---

## Sending checklist (for Tyler)

- [ ] Confirm sender identity/signature block is accurate.
- [ ] Decide: send to both recipients together, or Akuze first (project lead)?
- [ ] Attach or link: docs/transparency.md, verification-receipt.json.
- [ ] Do not attach atlas data or any patient-derived material (none exists).
- [ ] Log send date + any reply in this file.
