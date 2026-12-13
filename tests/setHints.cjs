const assert = require("node:assert/strict");
const test = require("node:test");
const { join } = require("node:path");
const { buildSync } = require("esbuild");
const shim = { exports: {} };
const result = buildSync({
  entryPoints: [join(__dirname, "../src/weightHints.ts")],
  bundle: true, write: false, platform: "node",
});
new Function("module", "exports", result.outputFiles[0].text)(shim, shim.exports);
const { previousSetHint, workingReps, intensityHints } = shim.exports;

test("previous sets are display-only and preserve zero or unknown weight", () => {
  assert.deepEqual(previousSetHint(), {});
  assert.deepEqual(previousSetHint({ reps: 0, weightKg: 90 }), {});
  assert.equal(previousSetHint({ reps: 7, weightKg: 0 }).weight, "0");
  assert.equal(previousSetHint({ reps: 7, weightKg: null }).weight, undefined);
  const old = Object.freeze({ reps: 9, weightKg: 52.5 });
  assert.equal(previousSetHint(old).weight, "52,5");
  assert.equal(previousSetHint(old).reps, "9");
});

test("RIR targets use exercise-specific estimates and actual weight", () => {
  const hints = (day, weight) => intensityHints("Жим лёжа", 120, day, weight);
  assert.equal(hints("light", "").weight, "66–78");
  assert.equal(hints("light", "").reps, "14–20");
  assert.equal(hints("light", "72").reps, "≈16");
  assert.equal(hints("heavy", "").weight, "90–102");
  assert.equal(hints("heavy", "").reps, "4–10");
  assert.equal(hints("heavy", "96").reps, "≈7");
  assert.equal(hints("heavy", "102").reps, "≈4");
  assert.equal(hints("heavy", "97,5").reps, "≈6");
  assert.equal(workingReps("ЖИМ ЛЕЖА", 80, 2), 7);
  assert.equal(workingReps("Жим ногами", 80, 2), 11);
  assert.equal(workingReps("Жим гантелей лёжа", 80, 2), 8);
  assert.equal(workingReps("Жим лёжа", 80, 3), 6);
  for (const weight of ["40", "117", "130", "70,", "-10", "0", "Свой"]) {
    assert.equal(hints("heavy", weight).reps, undefined);
  }
  assert.equal(workingReps("Жим лёжа", 95, 3), undefined);
});
