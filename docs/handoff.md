# Handoff to later-stage simulators

`src/handoff_record.py` writes one small JSON record for an embryo at its last
modelled Carnegie stage (23 by default). A later-stage simulator can read it as
its starting state. This repository works the same whether or not anything
reads it; nothing here depends on a downstream project.

```
python -B src/handoff_record.py --stage 23 --out handoff_record.json
```

## What the record holds

| Field | Meaning | Class |
|---|---|---|
| `carnegie_stage` | the stage the record describes | |
| `gestational_age_days_lmp.printed` | O'Rahilly and Muller's 1987 age for the stage and the range in the US National Museum of Health and Medicine copy, each + 14 days | T (+14: I) |
| `gestational_age_days_lmp.printed_envelope` | the widest range those two give | T |
| `gestational_age_days_lmp.from_length` | the stage's length range put through the INTERGROWTH-21st CRL dating equation, ± 1.96 SD; null below 15 mm (stages 10-18) | I |
| `length_mm` | the stage's printed length range (fixed specimens), and a specimen length if one is supplied | T |
| `milestones` | neural tube, heart and palate milestones with their normal stage windows and statuses | T windows |
| `epistemic`, `not_claimed` | what the record does not establish | |

Days are counted from the last menstrual period (LMP) throughout, the
convention later-stage fetal standards use. The +14 days from age after
fertilisation is a convention (O'Rahilly and Muller 2010: "some 2 weeks").

## The two routes to an age agree where both exist

For stages 19-23 the printed ages and the length-dated ages are independent:
one comes from staged specimen collections, the other from an ultrasound dating
equation applied to the stage's length. Their intervals overlap at every one of
those stages (stage 23: printed 70-74 days, length-dated 61-75 days). That is
agreement between two imperfect routes, not a validation: the lengths are
fixed-specimen greatest lengths, not ultrasound crown-rump lengths, and the
printed tables give no n or SD per stage.

## What is not bundled, and how to get it

O'Rahilly and Muller's 2010 revised ages (Cells Tissues Organs 2010;192:73-84,
doi:10.1159/000289817, table on p. 75) are not included: the article is
subscription-only and the one readable copy is a third-party transcription
marked "All rights reserved". Anyone with access can read them there; they are
not used by any code here. Quotations in `src/milestones.py` are verbatim only
from CC BY sources (Santos et al. 2023, Hikspoors et al. 2022); the others are
paraphrased with a citation.

## Milestones

| Milestone | Normally complete | Source |
|---|---|---|
| Rostral neuropore closed | stage 11 | O'Rahilly and Muller 1987 |
| Caudal neuropore closed | stages 12-13 | Santos et al. 2023 (n = 40), O'Rahilly and Muller 1987 |
| Foramen primum closed | stages 16-17 | O'Rahilly and Muller 1987; Hikspoors et al. 2022 |
| Outflow tract septated | stages 18-20 | Hikspoors et al. 2022 |
| Interventricular foramen closed | stage 20 | Hikspoors et al. 2022 |
| Secondary palate fused | after stage 23 (9 weeks after conception or later) | Mulder et al. 2026 (abstract) |
| Eyelids fused | after stage 23 | O'Rahilly and Muller 1987 |

`reference_status` says where the record's stage sits against each window.
`observed_status` is `on_time` or `late` only when a caller supplies the stage at
which completion was seen; this simulator does not simulate morphogenesis, so
its own records say `not_modelled`. "Late" means outside the window small
samples describe. It is not a diagnosis, and no source here links these
timings to risk or outcome, so the record carries no risk.

## Compatibility rule

The record's `version` is MAJOR.MINOR.PATCH, and `schemas/handoff_record.v1.schema.json`
is its contract.

- PATCH: wording or source notes change; no field, unit or meaning changes.
- MINOR: a new optional field is added. Readers must ignore fields they do not
  know, so a 1.x reader can read any 1.y record.
- MAJOR: a field is removed, renamed, made required, or changes unit or
  meaning. Readers refuse a MAJOR they do not know.

The schema checks a 1.0.x record exactly: unknown fields are refused
(`additionalProperties: false`), the version pattern is anchored, and the
record must carry its disclosures (both validations `NOT_ESTABLISHED`, an
evidence class from B/T/F/S/I/N for each estimate, at least one `not_claimed`
entry). A reader given a newer 1.y record (y > 0) checks it against the same
schema with every `additionalProperties: false` removed and the version read
as 1.0.0, so the fields version 1.0 promises are still checked and new
optional fields are ignored (open-perinatal-sim's `handoff.py` does this).

`tests/handoff_record_test.py` enforces this: the schema's SHA-256 is pinned per
version, so changing the schema without a bump fails; the stage 23 record must
equal `tests/golden/handoff_record_cs23.json`; and a stand-in downstream reader,
written only against version 1, must read every stage's record, ignore an
unknown field and refuse an unknown major version.

## Not established

That any embryo of a stage has the printed age; a stage from a length; any link
from milestone timing to later risk. Biological and clinical validation:
NOT_ESTABLISHED.
