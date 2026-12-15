"""INTERGROWTH-21st fetal size standards as the calibration global prior.

Python port of src/intergrowth_size.js (Papageorghiou et al., Lancet 2014,
Table 2). Coefficients copied digit for digit; tests/intergrowth_prior_test.py
verifies agreement with the JS implementation and with the published centile
tables in src/reference_data.js. These describe healthy, well-nourished
pregnancies; they are a reference prior for synthetic scenarios, not a
clinical tool.
"""
from __future__ import annotations

import math

_L = math.log

# metric -> (mean_fn, sd_fn), weeks -> millimetres
EQUATIONS = {
    "Head Circumference": (
        lambda t: -28.2849 + 1.69267 * t**2 - 0.397485 * t**2 * _L(t),
        lambda t: 1.98735 + 0.0136772 * t**3 - 0.00726264 * t**3 * _L(t) + 0.000976253 * t**3 * _L(t) ** 2,
    ),
    "Biparietal Diameter": (
        lambda t: 5.60878 + 0.158369 * t**2 - 0.00256379 * t**3,
        lambda t: math.exp(0.101242 + 0.00150557 * t**3 - 0.000771535 * t**3 * _L(t) + 0.0000999638 * t**3 * _L(t) ** 2),
    ),
    "Occipitofrontal Diameter": (
        lambda t: -12.4097 + 0.626342 * t**2 - 0.148075 * t**2 * _L(t),
        lambda t: math.exp(-0.880034 + 0.0631165 * t**2 - 0.0317136 * t**2 * _L(t) + 0.00408302 * t**2 * _L(t) ** 2),
    ),
    "Abdominal Circumference": (
        lambda t: -81.3243 + 11.6772 * t - 0.000561865 * t**3,
        lambda t: -4.36302 + 0.121445 * t**2 - 0.0130256 * t**3 + 0.00282143 * t**3 * _L(t),
    ),
    "Femur Length": (
        lambda t: -39.9616 + 4.32298 * t - 0.0380156 * t**2,
        lambda t: math.exp(0.605843 - 42.0014 * t**-2 + 0.00000917972 * t**3),
    ),
}

SIZE_RANGE = (14.0, 40.0)
CENTILE_Z = {3: -1.880793608151251, 5: -1.6448536269514722, 10: -1.2815515655446004,
             50: 0.0, 90: 1.2815515655446004, 95: 1.6448536269514722, 97: 1.880793608151251}


def size_moments(metric: str, week: float) -> tuple[float, float]:
    if metric not in EQUATIONS:
        raise ValueError(f"Unknown measurement {metric}")
    if not (SIZE_RANGE[0] <= week <= SIZE_RANGE[1]):
        raise ValueError("Gestational age outside 14 to 40 exact weeks")
    mean_fn, sd_fn = EQUATIONS[metric]
    mean, sd = mean_fn(week), sd_fn(week)
    if not (sd > 0) or not math.isfinite(mean):
        raise ValueError("Equation undefined at this age")
    return mean, sd


def size_centile(metric: str, week: float, centile: int) -> float:
    if centile not in CENTILE_Z:
        raise ValueError(f"Centile must be one of {sorted(CENTILE_Z)}")
    mean, sd = size_moments(metric, week)
    return mean + CENTILE_Z[centile] * sd


def size_z(metric: str, week: float, millimetres: float) -> float:
    if not (millimetres > 0) or not math.isfinite(millimetres):
        raise ValueError("Measurement must be positive millimetres")
    mean, sd = size_moments(metric, week)
    return (millimetres - mean) / sd


def prior_means(week: float) -> dict[str, float]:
    """Global-prior mean size (mm) per metric at an exact gestational age."""
    return {metric: size_moments(metric, week)[0] for metric in EQUATIONS}
