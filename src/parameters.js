// Model parameter registry: every load-bearing constant in one place,
// named, bounded, and justified. Hand-tuned values are adopted only with
// dose-sweep evidence (tests/parameter_sweep_test.js) bound in a receipt.
// Units are dimensionless unless stated; rates are per background time unit.
// Epistemic classes follow docs/grounding_audit.md:
//   B = bound-bearing external source, T = transcribed single value,
//   F = floored/assumed interval, S = scenario range, I = invented/model choice,
//   N = numerical solver/precision gate (grounded by convergence/residual sweeps).

const EPISTEMIC_CLASSES = new Set(["B", "T", "F", "S", "I", "N"]);

const PARAMETERS = {
  // --- solver tolerances ---
  balanceTolerance: { value: 1e-9, min: 0, max: 1e-6, unit: "fraction of initial pool", epistemicClass: "N",
    why: "Regional and joint conservation must hold to 1e-9; looser values let drift pass silently, tighter values reject valid float64 results." },
  eligibilityChange: { value: 1e-6, min: 0, max: 1e-3, unit: "fraction", epistemicClass: "N",
    why: "A piece/result is shown only if doubling resolution changes it by <=1e-6. This is the numerical-eligibility gate used across the viewer." },
  poissonTailBound: { value: 1e-16, min: 0, max: 1e-12, unit: "probability", epistemicClass: "N",
    why: "Geometric majorant cutoff for the uniformization series; below float64 resolution relative to unit concentrations." },
  poissonMaxTerms: { value: 128, min: 16, max: 1024, unit: "terms", epistemicClass: "N",
    why: "Hard cap on series terms per interval; exceeding it throws instead of returning an unresolved tail." },
  maxIntervals: { value: 1024, min: 1, max: 16384, unit: "intervals", epistemicClass: "N",
    why: "Sparse-solver interval cap; beyond it the result is rateLimited (no numeric output) rather than silently inaccurate." },
  maxStepsSequential: { value: 16384, min: 1, max: 1048576, unit: "steps", epistemicClass: "N",
    why: "Sequential-sweep step cap; the refinement loop stops here and reports the achieved change honestly." },
  // --- regional calibration (src/regional_calibration.py mirrors these) ---
  priorStrength: { value: 50, min: 1, max: 10000, unit: "pseudo-observations", epistemicClass: "I",
    why: "Shrinkage anchor: a region needs ~50 screenings before local evidence outweighs the global prior." },
  minCellCount: { value: 20, min: 1, max: 10000, unit: "screenings", epistemicClass: "I",
    why: "Cells below this count are suppressed (never fitted), protecting against small-cell re-identification and noise fits." },
};

function parameter(name) {
  const entry = PARAMETERS[name];
  if (!entry) throw Error("Unknown parameter: " + name);
  return entry;
}

function setParameter(name, value) {
  const entry = parameter(name);
  if (!Number.isFinite(value) || value < entry.min || value > entry.max)
    throw Error("Parameter out of bounds: " + name + "=" + value + " not in [" + entry.min + ", " + entry.max + "]");
  entry.value = value;
  return entry;
}

if (typeof module !== "undefined") Object.assign(module.exports, { PARAMETERS, EPISTEMIC_CLASSES, parameter, setParameter });
// CI demonstration only: edits a receipt-bound source without re-issuing the receipt.
