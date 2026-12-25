"""Carnegie stage to gestational age, with the spread the sources allow.

Two independent routes, reported side by side, never merged into one number:

1. **Printed age.** Yamada and Takakuwa (2012, The Human Embryo, InTech; CC BY
   3.0) print one age after fertilisation for each stage (src/data/
   carnegie_stage_table.json says where each value comes from and its caveat).
   Gestational age since the last menstrual period (LMP) is that plus 14 days,
   the "some 2 weeks" of O'Rahilly and Muller 2010. The +14 is a convention
   (class I): it assumes ovulation on day 14 of the cycle, which varies between
   women.
2. **Length dating.** The stage's printed crown-rump length (one value, or the
   2.5-3 mm printed for stage 11) is put through the INTERGROWTH-21st
   crown-rump-length dating equation (Papageorghiou et al. 2014; the same
   equation as src/crl_dating.js), which open-perinatal-sim also uses. This is
   only defined for 15-95 mm, so only stages 19-23 are covered. Class I as a
   mapping: the stage lengths were measured on collection specimens (stages
   13-23: the Kyoto Collection), not by ultrasound in living embryos, so this
   route says what age a living embryo of that length would be dated to, not
   what age the stage is.

Where both routes cover a stage, `stage_age` says whether their intervals
overlap. Nothing here stages an embryo: O'Rahilly and Muller warn that "a stage
should never be assigned merely on the basis of embryonic length".

Epistemic class: T for the printed values (no n or SD is given per stage, so a
printed value is a single typical figure, not an estimate with an interval); I
for the +14 days and for treating a specimen length as an ultrasound CRL.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TABLE_PATH = ROOT / "src" / "data" / "carnegie_stage_table.json"
POSTFERTILISATION_TO_LMP_DAYS = 14.0
EPISTEMIC_CLASS = {"printed_ages": "T", "lmp_offset": "I", "length_dating": "I"}

# INTERGROWTH-21st CRL dating (Papageorghiou et al., UOG 2014;44:641-8), the
# same coefficients as src/crl_dating.js crlEquations.meanGa / sdGa.
CRL_DATING_MM = (15.0, 95.0)


def ga_days_from_crl(crl_mm: float) -> tuple[float, float]:
    if not (isinstance(crl_mm, (int, float)) and not isinstance(crl_mm, bool) and math.isfinite(crl_mm)
            and CRL_DATING_MM[0] <= crl_mm <= CRL_DATING_MM[1]):
        raise ValueError(f"CRL dating is defined from 15 to 95 mm, not {crl_mm!r}")
    return (40.9041 + 3.21585 * crl_mm ** 0.5 + 0.348956 * crl_mm,
            2.39102 + 0.0193474 * crl_mm)


def load_table(path: Path = TABLE_PATH) -> dict[int, dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    cols = data["columns"]
    out = {}
    for row in data["rows"]:
        rec = dict(zip(cols, row))
        out[int(rec["stage"])] = rec
    return out


def stage_age(stage: int, table: dict | None = None) -> dict:
    """Ages for one Carnegie stage by both routes, in days since LMP."""
    table = table or load_table()
    if not isinstance(stage, int) or isinstance(stage, bool) or stage not in table:
        raise ValueError(f"Carnegie stage must be one of {sorted(table)}, not {stage!r}")
    r = table[stage]
    off = POSTFERTILISATION_TO_LMP_DAYS
    printed = {"yamada2012_point": r["age_days"] + off}
    # One printed age per stage, so the envelope (lowest to highest printed age) is that age twice.
    envelope = [printed["yamada2012_point"], printed["yamada2012_point"]]
    dating = None
    lo_mm, hi_mm = r["length_min_mm"], r["length_max_mm"]
    if lo_mm >= CRL_DATING_MM[0] and hi_mm <= CRL_DATING_MM[1]:
        (a, sa), (b, sb) = ga_days_from_crl(lo_mm), ga_days_from_crl(hi_mm)
        dating = {
            "at_length_min": [a, sa], "at_length_max": [b, sb],
            "range_with_1_96_sd": [a - 1.96 * sa, b + 1.96 * sb],
            "overlaps_printed_envelope": (a - 1.96 * sa) <= envelope[1] and envelope[0] <= (b + 1.96 * sb),
        }
    return {
        "stage": stage,
        "length_range_mm": [lo_mm, hi_mm],
        "length_measure": "crown-rump length as printed, collection specimens",
        "ga_days_lmp_printed": printed,
        "ga_days_lmp_envelope": envelope,
        "ga_days_lmp_from_length": dating,
        "convention": "days since the last menstrual period = days after fertilisation + 14 (class I)",
        "epistemic": dict(EPISTEMIC_CLASS),
    }


def stage_age_table() -> list[dict]:
    t = load_table()
    return [stage_age(s, t) for s in sorted(t)]
