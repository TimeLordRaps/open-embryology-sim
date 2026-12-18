"""Carnegie stage to gestational age, with the spread the sources allow.

Two independent routes, reported side by side, never merged into one number:

1. **Printed ages.** O'Rahilly and Muller give an age after fertilisation for each
   stage (1987 point values; 2010 revised ranges; a second range column in the
   US National Museum of Health and Medicine copy). Gestational age since the
   last menstrual period (LMP) is that plus 14 days, the "some 2 weeks" of
   O'Rahilly and Muller 2010. The +14 is a convention (class I): it assumes
   ovulation on day 14 of the cycle, which varies between women.
2. **Length dating.** The stage's printed length range is put through the
   INTERGROWTH-21st crown-rump-length dating equation (Papageorghiou et al.
   2014; the same equation as src/crl_dating.js), which open-perinatal-sim also
   uses. This is only defined for 15-95 mm, so only stages 18-23 are covered.
   Class I as a mapping: the stage lengths are greatest lengths of fixed
   specimens (shrunk by fixation, measured by caliper), not ultrasound CRLs of
   living embryos, so this route says what age a living embryo of that length
   would be dated to, not what age the stage is.

Where both routes cover a stage, `stage_age` says whether their intervals
overlap. Nothing here stages an embryo: O'Rahilly and Muller warn that "a stage
should never be assigned merely on the basis of embryonic length".

Epistemic class: T for the printed values (no n or SD is given per stage, so
the ranges are printed ranges, not confidence intervals); I for the +14 days
and for treating a fixed-specimen length as an ultrasound CRL.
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
    printed = {
        "orahilly1987_point": r["age_1987_days"] + off,
        "orahilly2010_range": [r["age_2010_min_days"] + off, r["age_2010_max_days"] + off],
        "nmhm_range": [r["age_nmhm_min_days"] + off, r["age_nmhm_max_days"] + off],
    }
    lows = [printed["orahilly1987_point"], printed["orahilly2010_range"][0], printed["nmhm_range"][0]]
    highs = [printed["orahilly1987_point"], printed["orahilly2010_range"][1], printed["nmhm_range"][1]]
    envelope = [min(lows), max(highs)]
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
        "length_measure": "greatest length, fixed specimens",
        "ga_days_lmp_printed": printed,
        "ga_days_lmp_envelope": envelope,
        "ga_days_lmp_from_length": dating,
        "convention": "days since the last menstrual period = days after fertilisation + 14 (class I)",
        "epistemic": dict(EPISTEMIC_CLASS),
    }


def stage_age_table() -> list[dict]:
    t = load_table()
    return [stage_age(s, t) for s in sorted(t)]
