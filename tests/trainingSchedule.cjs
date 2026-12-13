const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { transformSync } = require("esbuild");

const moduleShim = { exports: {} };
const source = fs.readFileSync(path.join(__dirname, "../src/trainingSchedule.ts"), "utf8");
new Function("module", "exports", transformSync(source, { loader: "ts", format: "cjs" }).code)(
  moduleShim, moduleShim.exports,
);
const { defaultTrainingSchedule, localDateKey, upcomingTraining, validTrainingSchedule } = moduleShim.exports;
const plan = (patch = {}) => ({ ...defaultTrainingSchedule(), startDate: "2026-12-13", ...patch });

test("two full rest days mean every third calendar day, then repeat the six-step cycle", () => {
  const events = upcomingTraining(plan(), "2026-12-12", 7);
  assert.deepEqual(events.map(x => x.date),
    ["2026-12-13", "2026-12-16", "2026-12-19", "2026-12-22", "2026-12-25", "2026-12-28", "2026-12-31"]);
  assert.deepEqual(events.map(x => [x.step.muscle, x.step.intensity]), [
    ["back", "heavy"], ["chest", "heavy"], ["legs", "heavy"], ["back", "light"],
    ["chest", "light"], ["legs", "light"], ["back", "heavy"],
  ]);
  assert.equal(upcomingTraining(plan(), "2026-12-17", 1)[0].step.muscle, "legs");
});

test("weekday mode starts on the next chosen day and advances across weeks", () => {
  const config = plan({ mode: "weekdays", weekdays: [5, 1, 3] });
  const events = upcomingTraining(config, "2026-12-13", 6);
  assert.deepEqual(events.map(x => x.date),
    ["2026-12-14", "2026-12-16", "2026-12-18", "2026-12-21", "2026-12-23", "2026-12-25"]);
  assert.equal(events[3].step.intensity, "light");
  assert.deepEqual(upcomingTraining(config, "2026-12-24", 1), [events[5]]);
});

test("date arithmetic ignores time and rejects impossible or missing dates", () => {
  assert.equal(localDateKey(new Date(2026, 11, 13, 23, 59)), "2026-12-13");
  assert.deepEqual(
    upcomingTraining(plan({ startDate: "2026-03-28" }), "2026-03-27", 3).map(x => x.date),
    ["2026-03-28", "2026-03-31", "2026-04-03"],
  );
  for (const bad of [defaultTrainingSchedule(), plan({ startDate: "2026-02-29" }),
    plan({ intervalDays: 0 }), plan({ mode: "weekdays", weekdays: [] }), plan({ steps: [] })]) {
    assert.equal(validTrainingSchedule(bad), false);
    assert.deepEqual(upcomingTraining(bad, "2026-12-13"), []);
  }
});
