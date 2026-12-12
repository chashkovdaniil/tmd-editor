const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");

let WorkoutStore, loadExerciseCatalog, weightHints;
before(async () => {
  const { outputFiles } = buildSync({
    stdin: {
      resolveDir: __dirname,
      contents: `
        export { WorkoutStore } from "../src/workoutStore";
        export { loadExerciseCatalog } from "../src/exerciseCatalog";
        export { weightHints } from "../src/weightHints";
      `,
    },
    bundle: true, write: false, format: "esm", platform: "node",
  });
  const code = Buffer.from(outputFiles[0].contents).toString("base64");
  ({ WorkoutStore, loadExerciseCatalog, weightHints } = await import("data:text/javascript;base64," + code));
});

const catalog = "Данные/Упражнения.json";
const json = "gym/day.json";
const md = "gym/day.tmd";
const workout = [{ position: 1, name_id: 7, sets: [{ position: 1, weight: 80, reps: 6 }] }];

function fixture() {
  const files = new Map([
    [catalog, JSON.stringify([{ name: "Жим лёжа", id: 7, "1RM": 100, aliases: ["Жим"] }])],
    [md, "[[Грудь]]\n### Жим\n50х8\n"],
  ]);
  const adapter = {
    exists: async path => files.has(path),
    read: async path => {
      if (!files.has(path)) throw new Error("Missing file: " + path);
      return files.get(path);
    },
    process: async (path, fn) => {
      const next = fn(await adapter.read(path));
      files.set(path, next);
      return next;
    },
    rename: async (from, to) => {
      assert(!files.has(to));
      files.set(to, await adapter.read(from));
      files.delete(from);
    },
  };
  const vault = {
    adapter,
    read: file => adapter.read(file.path),
    process: (file, fn) => adapter.process(file.path, fn),
    create: async (path, content) => {
      assert(!files.has(path));
      files.set(path, content);
      return { path, extension: path.split(".").pop() };
    },
    delete: async file => files.delete(file.path),
    rename: async (file, path) => {
      await adapter.rename(file.path, path);
      file.path = path;
    },
  };
  return { files, vault, store: new WorkoutStore(vault), file: { path: md, extension: "tmd" }, session: {} };
}

test("import Markdown, allocate IDs, keep blank cells and never persist weight hints", async () => {
  const { files, vault, store, file, session } = fixture();
  const tmd = await store.load(file, session);
  assert.equal(tmd.exercises[0].name, "Жим лёжа");
  assert.deepEqual(tmd.exercises[0].table[1], ["50", "8"]);
  const items = await loadExerciseCatalog(vault.adapter, md);
  assert.equal(weightHints("день л", items).get("жим лежа"), "55–65 кг");
  assert.equal(weightHints("день т", items).get("жим лежа"), "75–85 кг");
  tmd.exercises[0].table.push(["", ""]);
  tmd.exercises.push({ name: "Тяга", table: [["Вес", "Повторы"], ["0", ""]] });
  await store.save(file, tmd, session);
  const rows = JSON.parse(files.get(json));
  assert.deepEqual(rows[0].sets[1], { position: 2, weight: null, reps: null });
  assert.deepEqual(rows[1].sets[0], { position: 1, weight: 0, reps: null });
  const entries = JSON.parse(files.get(catalog));
  assert.equal(entries[0]["1RM"], 100);
  assert.equal(entries.length, 2);
  assert.notEqual(rows[1].name_id, 7);
  assert.deepEqual(entries[1], { id: rows[1].name_id, name: "Тяга", category_id: null, "1RM": null });
  assert.equal(files.get(md), "[[Грудь]]\n");
  assert.deepEqual((await store.load(file, {})).exercises[0].table[2], ["", ""]);
});

test("duplicate the authoritative JSON, rename the pair and edit independently", async () => {
  const { files, store, file, session } = fixture();
  files.set(json, JSON.stringify(workout));
  const original = new Map(files);
  const copy = await store.duplicate(file);
  assert.equal(files.get(copy.path), "[[Грудь]]\n");
  const data = await store.load(copy, session);
  await store.rename(copy, "gym/new.tmd");
  data.exercises[0].table[1][1] = "9";
  await store.save(copy, data, session);
  assert.equal(JSON.parse(files.get("gym/new.json"))[0].sets[0].reps, 9);
  assert.equal(files.get("gym/new.tmd"), "[[Грудь]]\n");
  for (const [path, content] of original) assert.equal(files.get(path), content);
  assert.equal(files.size, original.size + 2);
});

test("duplicate a legacy .md without modifying it", async () => {
  const { files, store } = fixture();
  const path = "gym/legacy.md";
  const source = "### Жим лежа\n25х10\n";
  files.set(path, source);
  const copy = await store.duplicate({ path, extension: "md" });
  assert.equal(files.get(path), source);
  assert.equal(copy.extension, "tmd");
  assert.deepEqual((await store.load(copy, {})).exercises[0].table[1], ["25", "10"]);
});

test("do not overwrite concurrent JSON or Markdown edits", async () => {
  for (const path of [json, md]) {
    const { files, store, file, session } = fixture();
    const data = await store.load(file, session);
    files.set(path, path === json ? "[]" : "### Другая тренировка");
    const snapshot = new Map(files);
    await assert.rejects(store.save(file, data, session), /изменились/);
    assert.deepEqual(files, snapshot);
  }
});

test("invalid JSON, unknown IDs and conflicting positions never fall back to Markdown", async () => {
  const { files, store, file } = fixture();
  for (const bad of ["{", "{}", JSON.stringify([{ ...workout[0], name_id: 99 }]), JSON.stringify([...workout, ...workout])]) {
    files.set(json, bad);
    const snapshot = new Map(files);
    await assert.rejects(store.load(file, {}));
    assert.deepEqual(files, snapshot);
  }
});

test("native copy with identical Markdown inherits the original JSON", async () => {
  const { files, store } = fixture();
  files.set(json, JSON.stringify(workout));
  files.set("gym/day 1.tmd", files.get(md));
  const copy = await store.load({ path: "gym/day 1.tmd", extension: "tmd" }, {});
  assert.deepEqual(copy.exercises[0].table[1], ["80", "6"]);
  assert.equal(files.get("gym/day 1.json"), files.get(json));
});

test("failed rename rolls back the companion and collisions leave both files intact", async () => {
  const { files, vault, store, file } = fixture();
  files.set(json, JSON.stringify(workout));
  files.set("gym/taken.json", "[]");
  const original = new Map(files);
  await assert.rejects(store.rename(file, "gym/taken.tmd"));
  vault.rename = async () => { throw new Error("rename failed"); };
  await assert.rejects(store.rename(file, "gym/next.tmd"), /rename failed/);
  assert.deepEqual(files, original);
});

test("queued edits are saved in order before duplication", async () => {
  const { files, store, file, session } = fixture();
  const original = await store.load(file, session);
  const updated = structuredClone(original);
  updated.exercises[0].table[1][0] = "75";
  const [, , copy] = await Promise.all([
    store.save(file, original, session),
    store.save(file, updated, session),
    store.duplicate(file),
  ]);
  assert.equal(files.get(copy.path.replace(/\.tmd$/, ".json")), files.get(json));
  assert.equal(JSON.parse(files.get(json))[0].sets[0].weight, 75);
});

test("workout notes and cell values live only in JSON", async () => {
  const { files, store, session } = fixture();
  const file = await store.create({ path: "gym" });
  const tmd = await store.load(file, session);
  assert.deepEqual(tmd.exercises, []);
  tmd.exercises.push({
    name: "Жим лёжа", note: "Начало\nВторая строка",
    table: [["Вес", "Повторы"], ["70", "8"], ["Лента | синяя", ""], ["", ""]],
  });
  await store.save(file, tmd, session);
  assert.equal(files.get(file.path), "");
  assert.deepEqual(await store.load(file, {}), tmd);
});

test("do not create a blank JSON when an existing workout is missing its data", async () => {
  const { files, store, file } = fixture();
  for (const header of ["", "[[Ноги]]\n"]) {
    files.set(md, header);
    await assert.rejects(store.load(file, {}), /Не найден/);
    assert.equal(files.has(json), false);
  }
});

test("shared note survives import, duplication and removal of the first exercise", async () => {
  const { files, store, file, session, vault } = fixture();
  files.set(md, "[[День]]\n\nРазминка\n### Жим\n50х8\n### Жим\n60х6");
  const data = await store.load(file, session);
  assert.equal(files.get(md), "[[День]]\n");
  assert.equal(JSON.parse(files.get(json))[0].workout_note, "Разминка");
  data.exercises.shift();
  vault.process = () => assert.fail("ordinary edits must not write the .tmd");
  await store.save(file, data, session);
  const copy = await store.duplicate(file);
  assert.equal(files.get(copy.path), "[[День]]\n");
  assert.equal((await store.load(copy, {})).preamble, "Разминка");
});
