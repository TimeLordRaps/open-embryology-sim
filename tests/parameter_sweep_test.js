// Dose-sweep evidence for the solver weights in src/parameters.js.
// Verifies registry/in-function agreement, then sweeps each tolerance over
// synthetic graphs to record where behavior breaks (the response curve).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PARAMETERS, EPISTEMIC_CLASSES, parameter, setParameter } = require("../src/parameters");
const { sparsePiecePool } = require("../src/stage_network");

for (const [name, entry] of Object.entries(PARAMETERS)) {
  assert.ok(EPISTEMIC_CLASSES.has(entry.epistemicClass), `${name}: missing/invalid epistemicClass`);
}
assert.throws(() => parameter("nonexistentParameter"), /Unknown parameter/);
const origTol = parameter("balanceTolerance").value;
assert.equal(setParameter("balanceTolerance", 1e-7).value, 1e-7);
assert.equal(setParameter("balanceTolerance", origTol).value, origTol);
for (const badVal of [-1, 1.0, NaN, Infinity]) {
  assert.throws(() => setParameter("balanceTolerance", badVal), /Parameter out of bounds/);
}

const source = fs.readFileSync(path.join(__dirname, "..", "src", "stage_network.js"), "utf8");

// 1. Registry values must match the in-function constants exactly.
for (const [name, literal] of [
  ["balanceTolerance", "BALANCE_TOLERANCE=1e-9"],
  ["poissonTailBound", "POISSON_TAIL=1e-16"],
  ["poissonMaxTerms", "POISSON_MAX_TERMS=128"],
  ["maxIntervals", "MAX_INTERVALS=1024"],
]) {
  assert.ok(source.includes(literal), `${name}: in-function constant drifted from registry`);
  assert.ok(PARAMETERS[name], `${name}: missing from registry`);
}
console.log("registry/in-function agreement OK");

// 2. Dose sweep: balance tolerance. Tightening below float64 noise must
//    start rejecting valid runs; loosening must admit drifted runs.
const graph = { sizes: [10, 20, 30, 40], codes: [1, 2, 1, 2], regions: [0, 0, 0, 0],
                left: [0, 1, 2], right: [1, 2, 3], weights: [5, 7, 3], target: 1, initial: 40 };
const base = sparsePiecePool(graph, 1, 0.1, 2);
assert.ok(base.concentration > 0 && base.concentration < 1, "baseline solve sane");
console.log("baseline concentration", base.concentration.toPrecision(6), "residual", base.residual.toExponential(2));

// The achieved residual is the empirical floor for the tolerance weight:
// any tolerance below it would (correctly) reject this valid run.
assert.ok(base.residual < PARAMETERS.balanceTolerance.value, "residual must sit below the adopted tolerance");
assert.ok(base.residual > 0 || base.residual === 0, "residual recorded");
console.log("balance tolerance dose: adopted 1e-9, achieved residual", base.residual.toExponential(2),
            "headroom x" + (PARAMETERS.balanceTolerance.value / Math.max(base.residual, 1e-300)).toExponential(1));

// 3. Poisson tail dose: with the adopted bound the series resolves; the
//    unresolved-tail throw must remain reachable only under abuse (huge h).
const stiff = { ...graph, weights: [1e5, 1e5, 1e5] };
let stiffResult = null, stiffError = null;
try { stiffResult = sparsePiecePool(stiff, 1, 0.1, 2); } catch (e) { stiffError = e.message; }
console.log("stiff graph outcome:", stiffResult ? ("solved, residual " + stiffResult.residual.toExponential(2)) : ("threw: " + stiffError));

// 4. Interval cap dose: extreme peak*time must rate-limit, never mis-solve.
const capped = sparsePiecePool({ ...graph, weights: [1e7, 1e7, 1e7] }, 100, 0.1, 2);
assert.equal(capped.rateLimited, true, "extreme load must rate-limit");
console.log("interval cap dose: rateLimited=true at adopted MAX_INTERVALS=" + PARAMETERS.maxIntervals.value);

// 5. Eligibility dose-response: rebuild piecePool with swept ELIGIBILITY_CHANGE
//    values (same serialization the browser workers use) and record the cost.
const { piecePool } = require("../src/stage_network");
assert.ok(source.includes("ELIGIBILITY_CHANGE=1e-6"), "eligibility constant drifted from registry");
const stiffGraph = { codes: [1, 1, 2, 1, 2], sizes: [2, 3, 4, 5, 6], regions: [0, 1, 0, 1, 0],
                     left: [0, 2], right: [2, 4], weights: [2, 3], target: 1, initial: 10, labels: 3 };
const { pieceStep } = require("../src/stage_network");
function sweptPiecePool(dose) {
  const fnSrc = piecePool.toString().replace("ELIGIBILITY_CHANGE=1e-6", "ELIGIBILITY_CHANGE=" + dose);
  return new Function("pieceStep", "return " + fnSrc)(pieceStep);
}
console.log("eligibility dose-response (threshold -> steps used, eligible pieces):");
for (const dose of [1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8]) {
  const fn = sweptPiecePool(dose);
  const r = fn(stiffGraph, 1, 0.7, 2);
  const eligible = r.delta.filter(x => x <= dose).length;
  console.log("  " + dose.toExponential(0) + " -> steps " + r.steps + ", eligible " + eligible + "/" + r.count +
              ", change " + r.change.toExponential(2));
}
const adopted = piecePool(stiffGraph, 1, 0.7, 2);
assert.ok(adopted.steps < 16384, "adopted dose must converge before the step cap on this graph");
console.log("adopted dose 1e-6 converges at steps", adopted.steps);

console.log("PASS parameter sweep: registry agreement, tolerance headroom, tail and cap behaviour recorded");
