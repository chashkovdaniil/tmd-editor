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

test("workout labels preserve custom names and recognize scheduled and catalog groups", () => {
  const { parseWorkoutTitle, formatWorkoutTitle, trainingLabel } = moduleShim.exports;
  const groups = ["Грудь", "Спина", "Икры"];
  for (const title of [null, "Спина", "Грудь · тяжёлая", "Икры · лёгкая", "После работы · Грудь · лёгкая",
    "Утренняя · пробежка", "Лёгкая", "Спина, бицепс"]) {
    assert.equal(formatWorkoutTitle(parseWorkoutTitle(title, groups)), title);
  }
  const planTitle = trainingLabel({ muscle: "back", intensity: "heavy" });
  const parsed = parseWorkoutTitle(planTitle, groups);
  assert.deepEqual(parsed, { name: "", group: "Спина", intensity: "heavy" });
  assert.equal(formatWorkoutTitle({ ...parsed, group: "Икры", intensity: "light" }), "Икры · лёгкая");
});

test("template selection matches the latest group and intensity, including legacy names", () => {
  const { plannedWorkoutSource } = moduleShim.exports;
  const rows = [
    { id: 2, date: "2026-11-30", title: "Спина, бицепс · тяжёлая" },
    { id: 4, date: "2026-12-03", title: "Спина · лёгкая" },
    { id: 1, date: "2026-11-26", title: "Грудь, трицепс · тяжёлая" },
    { id: 3, date: "2026-12-02", title: "Грудь · лёгкая" },
    { id: 5, date: "2026-12-05", title: null },
    { id: 6, date: "2026-12-20", title: "Грудь · тяжёлая" },
  ];
  const match = (muscle, intensity) => plannedWorkoutSource(rows, { muscle, intensity }, "2026-12-14")?.id;
  assert.equal(match("chest", "heavy"), 1);
  assert.equal(match("back", "light"), 4);
  assert.equal(match("legs", "light"), undefined);
  rows.push({ id: 7, date: "2026-12-11", title: "Вечер · Грудь · тяжелая" });
  assert.equal(match("chest", "heavy"), 7);
});

test("template weights survive first save without stale reps, original IDs or notes", () => {
  const code = fs.readFileSync(path.join(__dirname, "../src/workoutSetDraft.ts"), "utf8");
  const out = { exports: {} };
  new Function("module", "exports", transformSync(code, { loader: "ts", format: "cjs" }).code)(out, out.exports);
  const { templateDraft, prepareSetChanges } = out.exports;
  const previous = { exercises: [
    { id: 8, name: "Жим", notes: "Старый результат", sets: [
      { id: 99, position: 1, weightKg: 52.5, reps: 12 },
      { id: 100, position: 3, weightKg: 70, reps: null },
    ] },
    { id: 9, name: "Жим", sets: [{ id: 101, position: 1, weightKg: 0, reps: 6 }] },
    { id: 10, name: "Брусья", sets: [{ id: 102, position: 1, weightKg: null, reps: 8 }] },
  ] };
  const draft = templateDraft(previous);
  assert.deepEqual(draft.exercises.map(x => x.name), ["Жим", "Жим", "Брусья"]);
  const changes = prepareSetChanges({ exercises: [] }, draft.rows, draft.exercises);
  const sets = changes.flatMap(row => row.sets);
  assert.deepEqual(sets.map(set => set.weightKg), [52.5, 70, 0, null]);
  assert.ok(sets.every(set => set.reps === null));
  const ids = [...draft.exercises, ...sets].map(row => row.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every(id => id < 0 && id >= draft.lastId));
  assert.equal(previous.exercises[0].sets[0].reps, 12);
});
