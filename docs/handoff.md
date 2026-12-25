# Handoff to later-stage simulators

`src/handoff_record.py` writes one small JSON record for an embryo at its last
modelled Carnegie stage (23 by default). A later-stage simulator can read it as
its starting state. This repository works the same whether or not anything
reads it; nothing here depends on a downstream project.

```
python -B src/handoff_record.py --stage 23 --out handoff_record.json
```

The file is written as UTF-8 with `\n` line endings on every platform, so it is
byte-identical on Windows. A bad argument, or an `--out` path that cannot be
written (a folder, a missing directory), prints one error line and exits 2.

## What the record holds

| Field | Meaning | Class |
|---|---|---|
| `carnegie_stage` | the stage the record describes | |
| `gestational_age_days_lmp.printed` | the stage's age after fertilisation printed by Yamada and Takakuwa 2012 (*The Human Embryo*, InTech; CC BY 3.0), + 14 days | T (+14: I) |
| `gestational_age_days_lmp.printed_envelope` | the lowest and highest printed age; with one printed age per stage, that age twice | T |
| `gestational_age_days_lmp.from_length` | the stage's length range put through the INTERGROWTH-21st CRL dating equation, ± 1.96 SD; null exactly when the length range is not wholly inside 15-95 mm (stages 10-18), required otherwise | I |
| `length_mm` | the stage's printed crown-rump length as `[low, high]` (one value twice, except stage 11, printed as 2.5-3 mm; collection specimens), and a specimen length if one is supplied | T (specimen: as supplied) |
| `milestones` | neural tube, heart and palate milestones with their normal stage windows and statuses | T windows |
| `epistemic`, `not_claimed` | what the record does not establish | |

Days are counted from the last menstrual period (LMP) throughout, the
convention later-stage fetal standards use. The +14 days from age after
fertilisation is a convention (O'Rahilly and Muller 2010: "some 2 weeks").

`length_mm.specimen` is a measurement of one real specimen, recorded exactly as
the caller supplies it (above 0 and below 200 mm). It is not checked against
`length_mm.stage_range`, and nothing in the record says the two agree: a stage
is never assigned or checked from length ("a stage should never be assigned
merely on the basis of embryonic length", O'Rahilly and Muller), the printed
lengths were measured on collection specimens, and a supplied length may be
measured another way. A 150 mm specimen at stage 10 is recorded as
150 mm; a reader that wants a consistency check applies its own.

## The two routes to an age agree where both exist

For stages 19-23 the printed age and the length-dated ages come by two routes:
one is the age printed for staged specimens, the other an ultrasound dating
equation applied to the stage's printed length. The dated range contains the
printed age at every one of those stages (stage 23: printed 66 days,
length-dated 63-75 days). That is agreement between two imperfect routes, not a
validation and not independent: both use the same source's stage description,
the lengths are specimen lengths, not ultrasound crown-rump lengths, and the
source gives no n or SD per stage.

## Where the stage table comes from

`src/data/carnegie_stage_table.json` holds, for stages 10-23, the crown-rump
length and the age after fertilisation printed in the stage descriptions of
Yamada S, Takakuwa T. Introduction - Developmental Overview of the Human
Embryo. In: Yamada S, Takakuwa T, eds. *The Human Embryo*. InTech; 2012
(section 2.1). The chapter is published under the Creative Commons Attribution
3.0 License, and this file reuses its numbers with that attribution. The chapter
says its stages 13-23 rest on Kyoto Collection specimens (Nishimura et al. 1968,
1974) and stages 1-11 follow O'Rahilly and Muller (1987), so some values restate
older work; the CC BY grant is the chapter's, and nothing here claims it covers
those earlier works. Stage 11 is printed as 2.5-3 mm; stages 14 and 15 are both
printed as 34 days. Before v0.3.0 was released the table came from the US
National Museum of Health and Medicine copy of O'Rahilly and Muller's 1987
table, which states no reuse terms, so it was replaced.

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

`reference_status` says where the record's stage sits against each window:
`expected_not_yet` (before it), `within_normal_window` (inside it: complete or
not, both are normal), `expected_complete` (after it) or
`after_embryonic_period` (the event completes after stage 23, outside this
simulator).

`observed_status` reports only what a caller says was seen; this simulator does
not simulate morphogenesis, so its own records always say `not_modelled`. A
milestone seen complete at some stage completed at or before that stage, at an
unknown time, so a sighting of completion after the window is not evidence that
it was late. Only a sighting of the milestone *not* complete after the window's
last stage is.

| `observed_status` | What was seen | A reader can conclude | A reader cannot conclude |
|---|---|---|---|
| `on_time` | complete at a stage no later than the window's last stage, including a stage before the window's first | it completed by the end of the normal window | when it completed, or whether it was early |
| `not_late_so_far` | not complete at the record's stage, which is before or inside the window | it is not late as of that stage | that it will complete in time |
| `complete_timing_unknown` | complete, but first seen only after the window, with no sighting of it incomplete after the window | it is complete by the record's stage | that it was late, or on time |
| `late` | not complete at a stage after the window's last stage (the record's stage, or an earlier sighting supplied with the later completion) | it was still incomplete after the end of the window the cited small samples describe | a diagnosis, a cause, or any risk |
| `not_modelled` | nothing was supplied, or the milestone completes after stage 23 | nothing about timing | anything about timing |

`on_time` means "seen complete at or before the window's end" and makes no
claim about early completion; the contract has no `early` status. A completion
seen before the window's first stage is `on_time`, and the same milestone's
`reference_status` is then `expected_not_yet`: the two fields answer different
questions (where the record's stage sits against the window, and what was
seen), so that pair is valid and says only that the milestone was complete by
a stage before its usual window.

"Late" means outside the window small samples describe. It is not a diagnosis,
and no source here links these timings to risk or outcome, so the record
carries no risk. A caller supplies a completion sighting as a stage, a
not-complete sighting at the record's stage as `"not_complete"`, or both
sightings as `{"seen_complete_at": s, "last_seen_not_complete": r}` with r < s
(`milestones.milestone_report`).

## Checking a record

A record is valid when it passes the schema **and**
`handoff_record.check_record(record)`, which raises `ValueError` for what a JSON
Schema cannot state, or what standard validators do not enforce:

- nothing is nested more than 64 levels deep, counting the record itself as
  level 1 and each object or list inside it as one more level. The check runs
  first and without recursion, so a very deep file is refused with
  `ValueError`, not `RecursionError`;
- every number anywhere in the record is finite. Python's `json` reads `NaN`,
  `Infinity` and `-Infinity`, and a standard validator lets them through
  `"type": "number"`;
- `carnegie_stage` and both entries of every non-null `normal_window_stages`
  are integers. JSON Schema counts 23.0 as an integer, so a standard validator
  accepts `"carnegie_stage": 23.0`; `check_record` refuses it (and `true`);
- when `from_length` is present, `range_with_1_96_sd` starts after day 0, and
  `overlaps_printed_envelope` is exactly whether that range and
  `printed_envelope` overlap, ends included (`range[0] <= envelope[1]` and
  `envelope[0] <= range[1]`), as `stage_age.py` computes it;
- every range is in order: `printed_envelope`,
  `length_mm.stage_range`, `from_length.range_with_1_96_sd` and each
  `normal_window_stages` have low <= high, and the printed age lies inside
  `printed_envelope`;
- `from_length` is null exactly when the stage's length range is not wholly
  inside 15-95 mm, the range the dating equation covers (stages 10-18 of the
  bundled table; stage 18 is 13 mm). For stages 19-23 it must be present;
- milestone ids are unique; a milestone with no window says
  `after_embryonic_period` and `not_modelled`; `reference_status` matches the
  stage and window; `late` and `complete_timing_unknown` need the record's
  stage after the window, and `not_late_so_far` needs it inside or before.

`build_record` runs `check_record` before returning, so the producer never emits
a record that fails it. Readers run the schema, then `check_record`; it reads
only fields contract 1.0 defines, so it applies to any 1.y record. After a
standard validator (python-jsonschema, Draft 2020-12, for example)
`check_record` is **required**, not optional: that validator accepts 23.0 as an
integer and NaN or Infinity as numbers, and only `check_record` refuses them.
This repository's `src/schema_check.py` refuses them too, but the contract does
not rely on which validator a reader uses.

A record file is UTF-8 JSON with no duplicate keys. The producer writes plain
ASCII (`ensure_ascii`) with no byte-order mark; a careful reader may tolerate a
UTF-8 BOM, but a writer should not add one. Python's `json` keeps the last of
two duplicate keys without warning, so a reader that cares refuses them while
parsing (for example with an `object_pairs_hook`).

## What the contract does not guarantee

Producer and readers both accept these as the producer states them; neither the
schema nor `check_record` checks them, and a reader must not treat them as
checked:

- `from_length.range_with_1_96_sd` is not checked against
  `from_length.at_length_min` or `from_length.at_length_max`. Only its own
  order, its start after day 0 and the overlap flag are checked.
- The printed age (`printed.yamada2012_point`, `printed_envelope`) is not
  checked against the stage's row in the printed table. It is checked only for
  order and for lying inside the envelope.
- `length_mm.specimen` is a value the caller supplies. That it is a length in
  mm above 0 and below 200 is enforced by the producer only (`build_record`
  refuses anything else); the schema and `check_record` accept any finite
  number there, and nothing checks it against `length_mm.stage_range`.
- `not_claimed` entries are not checked for content: any distinct, non-blank
  text passes. A reader cannot rely on a particular disclaimer being listed.

Readers may apply a stricter policy of their own on top of the contract without
that becoming a contract rule. For example, a reader may refuse:

- a printed age range that starts at or before day 0, or after day 90;
- objects or lists nested more than 64 levels deep (contract 1.0 needs 4);
- a version whose MINOR or PATCH part is longer than 9 digits;
- a file with repeated JSON keys (see above).

open-perinatal-sim's reader does all four. A record that such a reader refuses
can still be a valid 1.0 record, and a producer change is not needed to satisfy
one reader's policy. The producer itself never writes a record nested more than
64 levels deep, and `check_record` refuses one (below).

## Compatibility rule

The record's `version` is MAJOR.MINOR.PATCH, and `schemas/handoff_record.v1.schema.json`
is its contract.

An acceptable version 1 string is exactly `1.` MINOR `.` PATCH, where MINOR and
PATCH are each `0` or a run of ASCII digits 0-9 that does not start with `0`.
Nothing else is allowed: no leading zeros (`1.01.0`), no sign, no spaces or
newlines, no pre-release or build suffix (`1.0.0-rc`, `1.0.0+x`), no other
digit characters. As a regular expression matched against the whole string:
`1\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)`. The 1.0 schema itself accepts only
`1.0.` PATCH by this rule; a newer `1.y.z` is read as described below.

- PATCH: wording or source notes change; no field, unit or meaning changes.
- MINOR: a new optional field is added. Readers must ignore fields they do not
  know, so a 1.x reader can read any 1.y record.
- MAJOR: a field is removed, renamed, made required, or changes unit or
  meaning. Readers refuse a MAJOR they do not know.

The schema checks a 1.0.x record exactly: unknown fields are refused
(`additionalProperties: false`), anchored patterns end in `$(?![\s\S])` so a
trailing newline is refused by every validator (Python's `re` lets `$` match
before a final newline), and the record must carry its disclosures (both
validations `NOT_ESTABLISHED`, an evidence class from B/T/F/S/I/N for each
estimate, at least one distinct, non-blank `not_claimed` entry, non-blank
text fields, at least one milestone and no repeated entries). A reader given a newer 1.y record (y > 0) checks it against the same
schema with every `additionalProperties: false` removed and the version read
as 1.0.0, so the fields version 1.0 promises are still checked and new
optional fields are ignored (open-perinatal-sim's `handoff.py` does this).

`tests/handoff_record_test.py` enforces this: the schema's SHA-256 is pinned per
version, so changing the schema without a bump fails; the stage 23 record must
equal `tests/golden/handoff_record_cs23.json`; and a stand-in downstream reader,
written only against version 1, must read every stage's record, ignore an
unknown field and refuse an unknown major version.

The record carries `producer.version`, this repository's version from
`pyproject.toml`. The golden file is compared with that field left out, so it
can still hold an older producer version. When this record ships in a release,
regenerate `tests/golden/handoff_record_cs23.json` and open-perinatal-sim's
`contracts/handoff_record_v1_example.json` from the released version, so both
carry its producer version.

## Not established

That any embryo of a stage has the printed age; a stage from a length; any link
from milestone timing to later risk. Biological and clinical validation:
NOT_ESTABLISHED.
