const assert = require("node:assert/strict");
const test = require("node:test");
const { join } = require("node:path");
const { buildSync } = require("esbuild");
const shim = { exports: {} };
const result = buildSync({
  entryPoints: [join(__dirname, "../src/workoutTonnage.ts")],
  bundle: true, write: false, platform: "node",
});
new Function("module", "exports", result.outputFiles[0].text)(shim, shim.exports);
const { workoutTonnage } = shim.exports;

test("sums each set's recorded weight times reps, including decimals", () => {
  assert.equal(workoutTonnage([{weightKg: 85, reps: 9}, {weightKg: 82.5, reps: 8}]), 1425);
});
test("ignores incomplete sets and does not infer a bodyweight", () => {
  assert.equal(workoutTonnage([{weightKg: 85, reps: 8}, {weightKg: null, reps: 10}, {weightKg: 85, reps: 0}]), 680);
  assert.equal(workoutTonnage([{weightKg: null, reps: 10}]), null);
  assert.equal(workoutTonnage([{weightKg: 0, reps: 10}]), 0);
});
