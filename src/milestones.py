"""Developmental milestones carried across the embryonic-fetal handoff.

Each milestone has the Carnegie-stage window in which its sources say it is
normally complete, and the source's own words. Statuses never claim more than
the sources do:

reference_status, for a given stage:
  expected_not_yet       the stage is before the window
  within_normal_window   the stage is inside the window: complete or not, both are normal
  expected_complete      the stage is after the window
  after_embryonic_period the event completes after stage 23, outside this simulator

observed_status, when a caller supplies the stage at which completion was seen
(or that it was not complete at the record's stage):
  on_time                complete at or before the window's last stage
  late                   complete after the window, or still incomplete after it
  not_modelled           nothing observed was supplied. This simulator does not
                         simulate morphogenesis timing, so its own runs always
                         report not_modelled.

"Late" means outside the window the cited sources describe, from small
samples (n is given where the source gives it). It is not a diagnosis and
carries no risk estimate: no source here links these timings to outcomes.
Ages in the sources: O'Rahilly and Muller (postovulatory days), Santos et al.
and Hikspoors et al. (days after fertilisation).
"""
from __future__ import annotations

from dataclasses import dataclass

LAST_EMBRYONIC_STAGE = 23


@dataclass(frozen=True)
class Milestone:
    id: str
    label: str
    window: tuple | None          # (first, last) Carnegie stage of normal completion; None if after stage 23
    source: str
    quote: str                    # verbatim only from CC BY sources; otherwise a paraphrase, marked
    n: str


MILESTONES = (
    Milestone("rostral_neuropore_closed", "Rostral (anterior) neuropore closed", (11, 11),
              "O'Rahilly and Muller 1987, stage 11 (Carnegie Publication 637)",
              "Paraphrase: closure of the rostral neuropore completes during stage 11.",
              "13 sectioned embryos (Streeter's survey); one delayed closure noted at stage 12"),
    Milestone("caudal_neuropore_closed", "Caudal (posterior) neuropore closed", (12, 13),
              "Santos et al., eLife 2023;12:RP88584 (CC BY); O'Rahilly and Muller 1987, stage 12",
              "PNP closure is complete in most CS13 human embryos",
              "n = 40 (stages 10-13); 6 of 12 completely closed at stage 13"),
    Milestone("foramen_primum_closed", "Primary atrial foramen (foramen primum) closed", (16, 17),
              "O'Rahilly and Muller 1987, stage 16; Hikspoors et al., Commun Biol 2022 (CC BY 4.0)",
              "Paraphrase (O'Rahilly and Muller): the foramen primum closes at stages 16-17; Hikspoors: primary septum and cushions 'have fused in nearly all embryos' at CS17.",
              "not stated (Hikspoors: one reconstructed heart per stage)"),
    Milestone("outflow_tract_septated", "Outflow tract septated (proximal part last)", (18, 20),
              "Hikspoors et al., Commun Biol 2022 (CC BY 4.0), Fig. 9",
              "between CS18 and CS20 in the proximal outflow tract",
              "one reconstructed heart per stage"),
    Milestone("interventricular_foramen_closed", "Interventricular foramen closed by the membranous septum", (20, 20),
              "Hikspoors et al., Commun Biol 2022 (CC BY 4.0)",
              "closure of the middle portion of the interventricular foramen to proceed, with closure completed at CS20",
              "one reconstructed heart per stage; variability not reported"),
    Milestone("secondary_palate_fused", "Secondary palate fused", None,
              "Mulder et al., Birth Defects Res 2026;118:e70029 (abstract read)",
              "Paraphrase: shelves first meet at stage 23; fusion completes at or after 9 weeks after conception.",
              "26 specimens"),
    Milestone("eyelids_fused", "Eyelids fused", None,
              "O'Rahilly and Muller 1987, stage 23",
              "Paraphrase: at stage 23 the eyelids have begun to fuse at their corners; the eyes may be largely open.",
              "not stated"),
)
BY_ID = {m.id: m for m in MILESTONES}


def _stage(x, name):
    if not isinstance(x, int) or isinstance(x, bool) or not 1 <= x <= LAST_EMBRYONIC_STAGE:
        raise ValueError(f"{name} must be a Carnegie stage 1-23, not {x!r}")
    return x


def reference_status(milestone: Milestone, stage: int) -> str:
    _stage(stage, "stage")
    if milestone.window is None:
        return "after_embryonic_period"
    first, last = milestone.window
    if stage < first:
        return "expected_not_yet"
    if stage <= last:
        return "within_normal_window"
    return "expected_complete"


def observed_status(milestone: Milestone, stage: int, observed: int | str | None = None) -> str:
    """observed: the stage at which completion was seen, "not_complete", or None."""
    _stage(stage, "stage")
    if observed is None:
        return "not_modelled"
    if observed != "not_complete":  # check the value before any shortcut, so a typo is never passed through
        _stage(observed, "observed completion stage")
        if observed > stage:
            raise ValueError("completion cannot be observed after the record's own stage")
    if milestone.window is None:
        # Completion is after stage 23; anything seen inside the embryonic period
        # is outside what the sources describe, and nothing is called late.
        return "not_modelled"
    last = milestone.window[1]
    if observed == "not_complete":
        return "late" if stage > last else "on_time"
    return "on_time" if observed <= last else "late"


def milestone_report(stage: int, observed: dict | None = None) -> list[dict]:
    observed = observed or {}
    unknown = set(observed) - set(BY_ID)
    if unknown:
        raise ValueError(f"Unknown milestone(s): {sorted(unknown)}")
    return [{
        "id": m.id,
        "label": m.label,
        "normal_window_stages": list(m.window) if m.window else None,
        "reference_status": reference_status(m, stage),
        "observed_status": observed_status(m, stage, observed.get(m.id)),
        "source": m.source,
        "source_n": m.n,
    } for m in MILESTONES]
