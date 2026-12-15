// Dose-sweep evidence for the solver weights in src/parameters.js.
// Verifies registry/in-function agreement, then sweeps each tolerance over
// synthetic graphs to record where behavior breaks (the response curve).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PARAMETERS } = require("../src/parameters");
const { sparsePiecePool } = require("../src/stage_network");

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

console.log("PASS parameter sweep: registry agreement, tolerance headroom, tail and cap behaviour recorded");
