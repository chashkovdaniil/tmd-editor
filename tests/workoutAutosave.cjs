const test = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const { join } = require("node:path");

const { outputFiles } = buildSync({
  entryPoints: [join(__dirname, "../src/workoutAutosave.ts")],
  platform: "node", bundle: true, write: false,
});
const shim = { exports: {} };
new Function("module", "exports", outputFiles[0].text)(shim, shim.exports);
const { WorkoutAutosave } = shim.exports;
const baseline = { id: 0, date: "2026-12-13", title: null, exercises: [], notes: null };
const draft = reps => ({
  baseline,
  exercises: [{ id: -1, name: "Жим", notes: null }],
  rows: { [-1]: [{ id: -2, position: 1, weight: "72,5", reps }] },
});
const stored = reps => ({
  ...baseline, id: 7, exercises: [{ id: 8, name: "Жим", notes: null, position: 1, muscleGroup: null,
    sets: [{ id: 9, position: 1, weightKg: 72.5, reps, extraJson: "{}" }] }],
});

test("debounces input and leaves an untouched workout uncreated", async () => {
  const calls = [];
  const queue = new WorkoutAutosave(async (_, changes) => {
    calls.push(changes);
    return stored(12);
  }, () => {}, assert.fail);
  await queue.flush();
  assert.equal(calls.length, 0);
  queue.edit(draft("1"));
  queue.edit(draft("12"));
  await new Promise(resolve => setTimeout(resolve, 520));
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0].sets[0].reps, 12);
  assert.equal(queue.busy, false);
});

test("a second edit during insert reuses assigned workout, exercise and set IDs", async () => {
  const calls = [];
  let release, latest;
  const queue = new WorkoutAutosave(async (...args) => {
    calls.push(args);
    if (calls.length === 1) await new Promise(resolve => { release = resolve; });
    return stored(calls.length);
  }, current => { latest = current; }, assert.fail);
  queue.edit(draft("1"));
  const writing = queue.flush();
  queue.edit(draft("2"));
  const leaving = queue.flush();
  release();
  await Promise.all([writing, leaving]);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1][0], stored(1));
  assert.equal(calls[1][2], undefined);
  assert.deepEqual(calls[1][1], [{ exerciseId: 8, sets: [{ id: 9, position: 1, weightKg: 72.5, reps: 2 }] }]);
  assert.deepEqual(latest.baseline, stored(2));
  assert.equal(latest.rows[-1][0].weight, "72,5");
  assert.equal(queue.busy, false);
});

test("failed validation and write conflicts retain the draft until corrected or discarded", async () => {
  let calls = 0;
  const queue = new WorkoutAutosave(async () => { calls++; throw new Error("conflict"); }, assert.fail, assert.fail);
  queue.edit(draft("a"));
  await assert.rejects(queue.flush(), /Повторы/);
  assert.equal(calls, 0);
  queue.edit(draft("3"));
  await assert.rejects(queue.flush(), /conflict/);
  assert.equal(queue.busy, true);
  queue.discard();
  await queue.flush();
  assert.equal(calls, 1);
  assert.equal(queue.busy, false);
});
