const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { build } = require("esbuild");
const initSqlJs = require("sql.js");
const { renderToStaticMarkup } = require("react-dom/server");

function loadPlugin(files = new Map(), folderPaths = [], viewBundle) {
  const bundle = viewBundle ?? fs.readFileSync(path.join(__dirname, "../dist/main.js"), "utf8");
  class TFolder {
    constructor(path) {
      this.path = path;
      this.name = path.split("/").at(-1);
    }
  }
  class TFile {
    constructor(path) { this.path = path; }
  }
  const database = new TFile("Тренировки/workouts.sqlite");
  const folders = folderPaths.map(path => new TFolder(path));
  const ready = [];
  const commands = [];
  const views = new Map();
  const notices = [];
  const events = new Map(), intervals = new Map(), timeouts = new Map();
  let timeId = 0, mtime = 10, binaryReads = 0;
  class Plugin {
    app = {
      vault: {
        adapter: {
          exists: async file => files.has(file),
          read: async file => files.get(file),
          readBinary: async file => { binaryReads++; return files.get(file); },
          stat: async file => files.has(file) ? { mtime, ctime: mtime, size: files.get(file)?.byteLength ?? 0 } : null,
        },
        on: (name, callback) => {
          const ref = {};
          events.set(ref, { name, callback });
          return ref;
        },
        offref: ref => events.delete(ref),
        read: async file => files.get(file.path),
        getAllLoadedFiles: () => folders,
        getAbstractFileByPath: path => files.has(path) && path === database.path ? database : null,
        modifyBinary: async (target, bytes) => {
          assert.equal(target, database);
          files.set(target.path, bytes);
          mtime++;
        },
        createFolder: async name => {
          assert.equal(folders.some(folder => folder.path === name), false);
          const folder = new TFolder(name);
          folders.push(folder);
          return folder;
        },
        create: async (name, data) => {
          assert.equal(files.has(name), false, "refuse to overwrite");
          files.set(name, data);
          return { path: name };
        },
        createBinary: async (name, data) => {
          assert.equal(files.has(name), false, "refuse to overwrite");
          files.set(name, data);
          return { path: name };
        },
        readBinary: async file => files.get(file.path),
      },
      workspace: { on: () => ({}), onLayoutReady: fn => ready.push(fn), detachLeavesOfType() {} },
    };
    loadData() {}
    addSettingTab() {}
    registerView(type, create) { views.set(type, create); }
    registerExtensions() {}
    registerEvent() {}
    addCommand(command) { commands.push(command); }
  }
  class Notice { constructor(message) { notices.push(message); } }
  const module = { exports: {} };
  class FileView {
    constructor(leaf) {
      this.app = leaf.app;
      this.containerEl = { children: [null, {}] };
    }
  }
  vm.runInNewContext(bundle, {
    module,
    exports: module.exports,
    require: name => {
      if (viewBundle && (name === "react" || name === "react/jsx-runtime")) return require(name);
      assert.equal(name, "obsidian", "no external runtime modules except Obsidian");
      return { Plugin, Notice, TFile, TFolder, PluginSettingTab: class {}, FileView };
    },
    atob,
    TextDecoder,
    TextEncoder,
    console,
    setInterval: fn => { intervals.set(++timeId, fn); return timeId; },
    clearInterval: id => intervals.delete(id),
    setTimeout: fn => { timeouts.set(++timeId, fn); return timeId; },
    clearTimeout: id => timeouts.delete(id),
    // Any runtime fetch for SQLite/WASM would fail this smoke test.
    fetch: () => { throw new Error("offline"); },
  });
  const plugin = new module.exports.default();
  return {
    plugin, commands, notices, files, folders,
    fireReady: () => Promise.all(ready.map(fn => fn())),
    createView: () => views.get("tmd-view")({ app: plugin.app }),
    poll: () => Promise.all([...intervals.values()].map(callback => callback())),
    touch: () => { mtime++; },
    emit: (name, path, oldPath) => {
      for (const event of events.values()) if (event.name === name) event.callback({ path }, oldPath);
    },
    flush: async () => {
      const queued = [...timeouts.values()];
      timeouts.clear();
      await Promise.all(queued.map(callback => callback()));
    },
    watched: () => [events.size, intervals.size],
    reads: () => binaryReads,
  };
}

const filename = "workouts.sqlite";
const oldTestName = "TMD-SQLite-test.sqlite";
const catalogPath = `Тренировки/${filename}`;
const mainPath = "Тренировки/main.tmd";
const marker = "<!-- tmd-editor:sqlite-dashboard:v1 -->\n";

test("built plugin creates an empty production catalog offline after layout is ready", async () => {
  const workout = "Тренировки/13.12.26.tmd";
  const original = "[[13.12.26]]";
  const existing = new Map([
    [workout, original],
    ["Тренировки/13.12.26.json", "[]"],
    ["Тренировки/Данные/Упражнения.json", '[{"id":42,"name":"Жим лёжа","1RM":100}]'],
    ["Тренировки/Данные/Категории.json", '[{"id":3,"name":"Грудь"}]'],
    ["Тренировки/" + oldTestName, "old experiment"],
  ]);
  const { plugin, commands, notices, files, fireReady } = loadPlugin(
    new Map(existing), ["Тренировки"],
  );
  await plugin.onload();
  assert.deepEqual(files, existing, "no writes before workspace readiness");
  const prepare = commands.find(command => command.id === "prepare-sqlite-catalog");
  assert.ok(prepare);
  await Promise.all([fireReady(), prepare.callback()]);
  assert.equal(files.size, existing.size + 2);
  for (const [file, contents] of existing) assert.equal(files.get(file), contents);
  assert.equal(files.get(mainPath), marker);
  assert.equal(files.get(workout), original);
  const bytes = files.get(catalogPath);
  assert.ok(bytes);
  assert.equal(Buffer.from(bytes).subarray(0, 16).toString(), "SQLite format 3\0");
  assert.match(notices[0], /создан пустой каталог SQLite/);
  const SQL = await initSqlJs();
  const db = new SQL.Database(new Uint8Array(bytes));
  try {
    assert.equal(db.exec("PRAGMA user_version")[0].values[0][0], 2);
    assert.deepEqual(db.exec("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")[0].values,
      [["exercises"], ["muscle_groups"], ["workout_exercises"], ["workout_sets"], ["workouts"]]);
    assert.deepEqual(db.exec("SELECT (SELECT count(*) FROM exercises), (SELECT count(*) FROM muscle_groups)")[0].values,
      [[0, 0]], "no seed or import in the SQLite catalog");
    db.run("PRAGMA foreign_keys = ON");
    db.run("INSERT INTO muscle_groups (id, name) VALUES (9, 'Грудь')");
    db.run("INSERT INTO exercises (id, name, muscle_group_id, one_rep_max, aliases_json) VALUES (?, ?, ?, ?, ?)",
      [42, "Жим лёжа", 9, 100, '["Жим штанги"]']);
    assert.throws(() => db.run("INSERT INTO exercises (name, muscle_group_id) VALUES ('Тяга', 999)"), /FOREIGN KEY/);
    assert.throws(() => db.run("DELETE FROM muscle_groups WHERE id=9"), /FOREIGN KEY/);
    assert.throws(() => db.run("INSERT INTO exercises (name, aliases_json) VALUES ('Тяга', '{}')"), /CHECK/);
    assert.deepEqual(db.exec("PRAGMA foreign_key_check"), []);
  } finally { db.close(); }
  await prepare.callback();
  assert.equal(files.get(catalogPath), bytes);
  assert.match(notices.at(-1), /уже есть.*не изменён/);
});

test("existing catalog bytes are untouched when the dashboard is missing", async () => {
  const { plugin, notices, files, fireReady } = loadPlugin(new Map([[catalogPath, "keep"]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.equal(files.get(catalogPath), "keep");
  assert.equal(files.get(mainPath), marker);
  assert.match(notices[0], /main.tmd.*обзор/);
});

test("existing nested folder is used and the old root demo is not touched", async () => {
  const { plugin, files, folders, fireReady } = loadPlugin(new Map([[oldTestName, "old"]]), ["Спорт/Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.ok(files.has(`Спорт/Тренировки/${filename}`));
  assert.equal(files.get("Спорт/Тренировки/main.tmd"), marker);
  assert.equal(files.get(oldTestName), "old");
  assert.equal(folders.length, 1);
});

test("absent workout folder is created in the vault root", async () => {
  const { plugin, files, folders, fireReady } = loadPlugin();
  await plugin.onload();
  await fireReady();
  assert.equal(folders[0].path, "Тренировки");
  assert.ok(files.has(catalogPath));
});

test("ambiguous nested folders are not guessed", async () => {
  const { plugin, files, notices, fireReady } = loadPlugin(new Map(), ["A/Тренировки", "B/Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.equal(files.size, 0);
  assert.match(notices[0], /несколько папок/);
});

test("unloaded plugin does not run a queued startup write", async () => {
  const { plugin, files, folders, fireReady } = loadPlugin();
  await plugin.onload();
  plugin.onunload();
  await fireReady();
  assert.equal(files.size, 0);
  assert.equal(folders.length, 0);
});

test("a pre-existing main.tmd is not overwritten or converted", async () => {
  const ordinaryWorkout = "[[my existing file]]";
  const { plugin, files, fireReady } = loadPlugin(new Map([[mainPath, ordinaryWorkout]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.equal(files.get(mainPath), ordinaryWorkout);
  assert.ok(files.has(catalogPath));
});

test("when both files are already present, startup has no writes or notices", async () => {
  const { plugin, files, notices, fireReady } = loadPlugin(new Map([[mainPath, marker], [catalogPath, "keep"]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.deepEqual([...files], [[mainPath, marker], [catalogPath, "keep"]]);
  assert.deepEqual(notices, []);
});

// Exercise the registered FileView with real SQLite and substitute only the DOM mount.
let viewBundle;
function bundleForViews() {
  viewBundle ??= build({
    absWorkingDir: path.join(__dirname, ".."),
    entryPoints: ["src/main.ts"],
    bundle: true,
    write: false,
    platform: "node",
    external: ["obsidian", "react"],
    loader: { ".wasm": "base64", ".sql": "text" },
    define: { "process.env.NODE_ENV": JSON.stringify("production"), __TMD_SHADCN_CSS__: JSON.stringify("") },
    plugins: [{
      name: "capture-view",
      setup(build) {
        build.onResolve({ filter: /^react-dom$/ }, () => ({ path: "react-dom", namespace: "view-test" }));
        build.onLoad({ filter: /.*/, namespace: "view-test" }, () => ({
          contents: `exports.render = (element, node) => { node.rendered = element; };
            exports.unmountComponentAtNode = node => { delete node.rendered; };`,
        }));
      },
    }],
  }).then(output => output.outputFiles[0].text);
  return viewBundle;
}

function viewState(view) {
  return view.containerEl.children[1].rendered;
}

test("opening main.tmd reads its sibling schema and sample rows without writing", async () => {
  const { plugin, files, folders, fireReady, createView } = loadPlugin(
    new Map(), ["Спорт/Тренировки"], await bundleForViews(),
  );
  await plugin.onload();
  await fireReady();
  const file = { name: "main.tmd", parent: folders[0], path: "Спорт/Тренировки/main.tmd" };
  const dbPath = "Спорт/Тренировки/" + filename;
  const before = [...files];
  const view = createView();
  await view.onLoadFile(file);
  const props = viewState(view).props;
  assert.equal(props.path, dbPath);
  const exercises = props.objects.find(o => o.name === "exercises");
  assert.equal(props.version, 2);
  assert.equal(props.workouts.length, 0);
  assert.match(renderToStaticMarkup(viewState(view)), /В SQLite пока нет тренировок/);
  assert.ok(props.objects.some(o => o.name === "muscle_groups"));
  const sets = props.objects.find(o => o.name === "workout_sets");
  assert.equal(sets.foreignKeys[0][1], "workout_exercises");
  assert.equal(sets.preview.rows.length, 0);
  assert.match(exercises.ddl, /name TEXT NOT NULL/);
  assert.equal(exercises.foreignKeys[0][1], "muscle_groups");
  assert.equal(exercises.preview.rows.length, 0);
  assert.deepEqual([...files], before, "no companion JSON or changes to the database");

  // Model a new file arriving through sync before main.tmd is reopened.
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(`CREATE TABLE parent (id INTEGER PRIMARY KEY);
    CREATE TABLE "has ""quotes""" (id INTEGER REFERENCES parent(id), name TEXT);
    CREATE INDEX names ON "has ""quotes""" (name);
    CREATE VIEW names_view AS SELECT name FROM "has ""quotes""";
    CREATE TRIGGER names_trigger AFTER INSERT ON parent BEGIN SELECT 1; END;
    INSERT INTO "has ""quotes""" VALUES ${Array.from({ length: 21 }, (_, i) => `(${i + 1}, '<b>файл</b>')`).join(",")}`);
  const replacement = Uint8Array.from(db.export()).buffer;
  db.close();
  files.set(dbPath, replacement);
  await view.onLoadFile(file);
  const { objects } = viewState(view).props;
  const quoted = objects.find(o => o.name === 'has "quotes"');
  assert.equal(quoted.preview.rows.length, 20);
  assert.equal(quoted.preview.hasMore, true);
  assert.equal(quoted.preview.rows[0][1], "<b>файл</b>");
  assert.equal(quoted.foreignKeys[0][1], "parent");
  assert.ok(objects.some(o => o.type === "view" && o.name === "names_view"));
  assert.ok(objects.some(o => o.type === "index" && o.name === "names"));
  assert.ok(objects.some(o => o.type === "trigger" && o.name === "names_trigger"));
  assert.equal(viewState(view).props.workouts, null);
  assert.match(renderToStaticMarkup(viewState(view)), /Для списка тренировок нужна схема SQLite v2/);
  assert.equal(files.get(dbPath), replacement);
});

test("marked main.tmd reports a missing database, while an unmarked main.tmd opens as a workout", async () => {
  const files = new Map([[mainPath, marker]]);
  const { plugin, folders, createView } = loadPlugin(files, ["Тренировки"], await bundleForViews());
  await plugin.onload();
  const view = createView();
  const file = { path: mainPath, name: "main.tmd", extension: "tmd", parent: folders[0] };
  await view.onLoadFile(file);
  assert.match(JSON.stringify(viewState(view).props), /Не найден файл/);
  assert.equal(files.size, 1, "opening is read-only even before first startup");
  files.set(mainPath, "[[Обычная тренировка]]");
  files.set("Тренировки/main.json", "[]");
  await view.onLoadFile(file);
  assert.equal(viewState(view).props.tmd.title, "Обычная тренировка");
});

const sqlFile = file => fs.readFileSync(path.join(__dirname, "../src/sql", file), "utf8");

test("same-day workouts and repeated exercises keep independent ordered sets", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    db.run(`
      INSERT INTO exercises (id, name) VALUES (10, 'Жим лёжа'), (11, 'Тяга');
      INSERT INTO workouts (id, workout_date) VALUES (1, '2026-12-13'), (2, '2026-12-13');
      INSERT INTO workout_exercises (id, workout_id, exercise_id, position)
          VALUES (21, 1, 10, 1), (22, 1, 10, 2), (23, 1, 11, 3), (24, 2, 10, 1);
      INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps, extra_json)
          VALUES (21, 2, 82.5, 6, '{"rpe":8}'), (21, 1, 80, 8, '{}'),
                 (22, 1, NULL, NULL, '{"duration_seconds":45}'), (24, 1, 0, 0, '{}');
    `);
    assert.deepEqual(db.exec(`
      SELECT we.position, s.position, s.weight_kg, s.reps FROM workout_exercises we
        JOIN workout_sets s ON we.id = s.workout_exercise_id
      WHERE we.workout_id = 1 ORDER BY we.position, s.position
    `)[0].values, [[1, 1, 80, 8], [1, 2, 82.5, 6], [2, 1, null, null]]);
    assert.throws(() => db.run("INSERT INTO workout_sets (workout_exercise_id, position) VALUES (21, 1)"), /UNIQUE/);
    assert.throws(() => db.run("INSERT INTO workout_sets (workout_exercise_id, position) VALUES (21, 0)"), /CHECK/);
    assert.throws(() => db.run("INSERT INTO workout_sets (workout_exercise_id, position, extra_json) VALUES (21, 3, '[]')"), /CHECK/);
    assert.throws(() => db.run("INSERT INTO workout_sets (workout_exercise_id, position, reps) VALUES (21, 3, 5.5)"), /INTEGER/);
    assert.throws(() => db.run("INSERT INTO workout_exercises (workout_id, exercise_id, position) VALUES (1, 10, 2)"), /UNIQUE/);
    assert.throws(() => db.run("INSERT INTO workouts (workout_date) VALUES ('2026-02-29')"), /CHECK/);
    assert.throws(() => db.run("DELETE FROM exercises WHERE id=10"), /FOREIGN KEY/);
    db.run("DELETE FROM workouts WHERE id=1");
    assert.deepEqual(db.exec("SELECT workout_exercise_id, weight_kg, reps FROM workout_sets")[0].values, [[24, 0, 0]]);
    assert.deepEqual(db.exec("SELECT id FROM exercises ORDER BY id")[0].values, [[10], [11]]);
    assert.deepEqual(db.exec("PRAGMA foreign_key_check"), []);
  } finally { db.close(); }
});

test("v1 is left unchanged on startup and can be upgraded explicitly with its catalog intact", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  let original;
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(`INSERT INTO muscle_groups (id, name) VALUES (9, 'Грудь');
      INSERT INTO exercises (id, name, muscle_group_id, one_rep_max, aliases_json)
      VALUES (42, 'Жим лёжа', 9, 100, '["Жим штанги"]');`);
    original = Uint8Array.from(db.export()).buffer;
  } finally { db.close(); }

  const { plugin, files, fireReady } = loadPlugin(new Map([[catalogPath, original]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.equal(files.get(catalogPath), original);

  const copy = new SQL.Database(new Uint8Array(original));
  try {
    copy.run(sqlFile("workouts-v2.sql"));
    assert.deepEqual(copy.exec("SELECT id, name, muscle_group_id, one_rep_max, aliases_json FROM exercises")[0].values,
      [[42, "Жим лёжа", 9, 100, '["Жим штанги"]']]);
    assert.deepEqual(copy.exec("SELECT id, name FROM muscle_groups")[0].values, [[9, "Грудь"]]);
    assert.deepEqual(copy.exec("PRAGMA user_version")[0].values, [[2]]);
    assert.throws(() => copy.run(sqlFile("workouts-v2.sql")), /CHECK/);
    copy.run("ROLLBACK");
    assert.deepEqual(copy.exec("PRAGMA foreign_key_check"), []);
  } finally { copy.close(); }
});

test("main.tmd shows all workouts with the current year's months above nested archived years", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const year = new Date().getFullYear();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    const add = (id, when, title) => db.run(
      "INSERT INTO workouts (id, workout_date, title) VALUES (?, ?, ?)", [id, when, title],
    );
    add(1, `${year - 2}-01-01`, "Старая");
    add(2, `${year - 1}-02-01`, "Архив за февраль");
    add(3, `${year - 1}-12-02`, "Архив за декабрь");
    add(4, `${year}-08-02`, null);
    add(5, `${year}-12-02`, "Утренняя");
    add(6, `${year}-12-02`, "Вечерняя");
    for (let i = 0; i < 21; i++) add(i + 100, `${year}-03-01`, "Мартовская " + i);
    const bytes = Uint8Array.from(db.export()).buffer;
    const { plugin, files, folders, fireReady, createView } = loadPlugin(
      new Map([[catalogPath, bytes]]), ["Тренировки"], await bundleForViews(),
    );
    await plugin.onload();
    await fireReady();
    const view = createView();
    await view.onLoadFile({ name: "main.tmd", parent: folders[0], path: mainPath });
    const mounted = viewState(view);
    assert.equal(mounted.props.workouts.length, 27, "the list is not limited by SQL preview");
    assert.equal(mounted.props.workouts[0].id, 6);
    assert.equal(mounted.props.workouts[1].id, 5);
    const markup = renderToStaticMarkup(mounted);
    assert.match(markup, /class="tmd-shadcn"/);
    assert.match(markup, /data-slot="accordion-item"/);
    assert.match(markup, /data-slot="button"/);
    assert.match(markup, /data-slot="badge"/);
    assert.doesNotMatch(markup, /Текущий год|>Архив по годам</);
    const start = markup.indexOf('<section aria-label="Тренировки этого года"');
    const archive = markup.indexOf('aria-label="Архив по годам"');
    assert.ok(start !== -1 && archive > start);
    const currentMarkup = markup.slice(start, markup.indexOf("</section>", start));
    assert.ok(!currentMarkup.includes('>' + year + '<'));
    assert.match(currentMarkup, /aria-expanded="true"[^>]*>.*?<strong[^>]*>Декабрь/);
    assert.ok(currentMarkup.indexOf("Декабрь") < currentMarkup.indexOf("Август"));
    assert.ok(currentMarkup.indexOf("Август") < currentMarkup.indexOf("Март"));
    assert.ok(currentMarkup.indexOf("Вечерняя") < currentMarkup.indexOf("Утренняя"));
    assert.doesNotMatch(currentMarkup, /Мартовская 0</, "collapsed months are not mounted until opened");
    const oldMarkup = markup.slice(archive);
    for (const section of [currentMarkup, oldMarkup]) {
      const items = section.match(/<div[^>]*data-slot="accordion-item"[^>]*>/g) ?? [];
      assert.ok(items.length >= 2);
      for (const item of items) {
        assert.match(item, /\btmd-border-b-0\b/);
        assert.doesNotMatch(item, /\btmd-border-b(?=[ "])/);
      }
    }
    assert.ok(oldMarkup.indexOf(String(year - 1)) < oldMarkup.indexOf(String(year - 2)));
    assert.match(oldMarkup, /aria-expanded="false"/);
    assert.doesNotMatch(oldMarkup, /Архив за декабрь|Архив за февраль|Старая/);
    assert.equal(files.get(catalogPath), bytes);
    assert.equal(files.size, 2, "opening the list must not create companion JSON files");
  } finally { db.close(); }
});


test("shadcn styles use Obsidian variables and all selectors are scoped to main.tmd", async () => {
  const postcss = require("postcss");
  const { buildMainStyles } = await import("../scripts/shadcn-styles.mjs");
  const css = await buildMainStyles();
  assert.match(css, /--tmd-card:\s*var\(--background-primary\)/);
  assert.match(css, /--tmd-secondary:\s*var\(--background-secondary\)/);
  assert.match(css, /--tmd-primary:\s*var\(--interactive-accent\)/);
  assert.match(css, /\.tmd-rounded-xl/);
  assert.match(css, /\.tmd-bg-secondary/);
  postcss.parse(css).walkAtRules("keyframes", rule => {
    assert.match(rule.params, /^tmd-(page-(forward|back)|disclosure-(expand|collapse))$/);
  });
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /--radix-accordion-content-height/);
  assert.match(css, /--radix-collapsible-content-height/);
  postcss.parse(css).walkRules(rule => {
    if (rule.parent.type === "atrule" && rule.parent.name === "keyframes") return;
    for (const selector of rule.selectors) assert.ok(selector.startsWith(".tmd-shadcn"), selector);
  });
});

test("when there are only earlier workouts, main.tmd opens their latest year and month", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    const year = new Date().getFullYear();
    db.run("INSERT INTO workouts (workout_date, title) VALUES (?, ?), (?, ?), (?, ?)", [
      `${year - 1}-11-22`, "Последняя тренировка из архива",
      `${year - 1}-10-17`, "Пока свёрнуто",
      `${year - 2}-12-25`, "Предыдущий год",
    ]);
    const bytes = Uint8Array.from(db.export()).buffer;
    const { plugin, files, folders, fireReady, createView } = loadPlugin(
      new Map([[catalogPath, bytes]]), ["Тренировки"], await bundleForViews(),
    );
    await plugin.onload();
    await fireReady();
    const view = createView();
    await view.onLoadFile({ name: "main.tmd", parent: folders[0], path: mainPath });
    const markup = renderToStaticMarkup(viewState(view));
    assert.doesNotMatch(markup, /Тренировки этого года|>Архив по годам<|Пока свёрнуто|Предыдущий год/);
    const archive = markup.slice(markup.indexOf('aria-label="Архив по годам"'));
    assert.equal((archive.match(/aria-expanded="true"/g) ?? []).length, 2);
    assert.match(archive, /Последняя тренировка из архива/);
    assert.equal(files.get(catalogPath), bytes);
  } finally { db.close(); }
});

test("schedule saves as plugin settings and does not change workouts or SQLite", async () => {
  const files = new Map([["Тренировки/13.12.26.json", "[]"], [catalogPath, "existing bytes"]]);
  const { plugin } = loadPlugin(files, ["Тренировки"]);
  plugin.loadData = async () => ({ showTimer: false });
  await plugin.onload();
  assert.equal(plugin.settings.trainingSchedule, null);
  const plan = {
    startDate: "2026-12-13", mode: "interval", intervalDays: 3, weekdays: [1, 3, 5],
    steps: [{ muscle: "back", intensity: "heavy" }],
  };
  let saved;
  plugin.saveData = async value => { saved = structuredClone(value); };
  await plugin.saveTrainingSchedule(plan);
  assert.deepEqual(saved.trainingSchedule, plan);
  assert.equal(saved.showTimer, false);
  assert.deepEqual([...files], [["Тренировки/13.12.26.json", "[]"], [catalogPath, "existing bytes"]]);
  plugin.loadData = async () => saved;
  await plugin.loadSettings();
  assert.deepEqual(plugin.settings.trainingSchedule, plan);
  plugin.saveData = async () => { throw new Error("storage"); };
  await assert.rejects(plugin.saveTrainingSchedule({ ...plan, intervalDays: 4 }), /storage/);
  assert.deepEqual(plugin.settings.trainingSchedule, plan);
});

test("open main.tmd refreshes on SQLite events or metadata changes without remounting", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const asBytes = () => Uint8Array.from(db.export()).buffer;
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    const year = new Date().getFullYear();
    const initial = asBytes();
    const fixture = loadPlugin(new Map([[mainPath, marker], [catalogPath, initial]]),
      ["Тренировки"], await bundleForViews());
    const { plugin, files, folders } = fixture;
    await plugin.onload();
    const view = fixture.createView();
    await view.onLoadFile({ name: "main.tmd", parent: folders[0], path: mainPath });
    const first = viewState(view);
    assert.equal(first.props.workouts.length, 0);
    assert.doesNotMatch(renderToStaticMarkup(first), /Обновить тренировки/);
    const startReads = fixture.reads();
    await fixture.poll();
    assert.equal(fixture.reads(), startReads, "unchanged file is not reopened");

    db.run("INSERT INTO workouts (workout_date, title) VALUES (?, ?)", [year + "-06-01", "Изменение из события"]);
    const next = asBytes();
    assert.equal(next.byteLength, initial.byteLength, "metadata can be unchanged");
    files.set(catalogPath, next);
    fixture.emit("modify", catalogPath);
    fixture.emit("modify", catalogPath);
    await fixture.flush();
    assert.equal(fixture.reads(), startReads + 1, "burst is debounced");
    assert.equal(viewState(view).props.workouts[0].title, "Изменение из события");
    assert.equal(viewState(view).key, first.key, "open settings and accordion stay mounted");

    db.run("UPDATE workouts SET title = 'Изменение из синхронизации'");
    const synced = asBytes();
    files.set(catalogPath, synced);
    fixture.touch();
    await fixture.poll();
    assert.equal(viewState(view).props.workouts[0].title, "Изменение из синхронизации");

    files.delete(catalogPath);
    fixture.emit("delete", catalogPath);
    await fixture.flush();
    assert.equal(viewState(view).props.workouts[0].title, "Изменение из синхронизации",
      "temporarily unavailable files keep last loaded data");
    assert.match(viewState(view).props.syncError, /Не найден файл/);

    files.set(catalogPath, synced);
    fixture.emit("create", catalogPath);
    await fixture.flush();
    assert.equal(viewState(view).props.syncError, undefined);

    await view.onUnloadFile();
    assert.deepEqual(fixture.watched(), [0, 0]);
    const readsOnUnload = fixture.reads();
    fixture.emit("modify", catalogPath);
    await fixture.poll();
    await fixture.flush();
    assert.equal(fixture.reads(), readsOnUnload, "no reads after leaving main.tmd");
    assert.equal(files.get(catalogPath), synced);
  } finally { db.close(); }
});

test("a missing dashboard database can arrive through sync after the view opens", async () => {
  const fixture = loadPlugin(new Map([[mainPath, marker]]), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  assert.match(viewState(view).props.error, /Не найден файл/);
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    fixture.files.set(catalogPath, Uint8Array.from(db.export()).buffer);
    await fixture.poll();
    assert.equal(viewState(view).props.version, 2);
    assert.equal(viewState(view).props.workouts.length, 0);
  } finally {
    await view.onClose();
    db.close();
  }
});

test("main.tmd loads the selected workout's exercise notes and ordered sets, without writing", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    db.run(`
      INSERT INTO muscle_groups VALUES (2, 'Грудь');
      INSERT INTO exercises (id, name, muscle_group_id) VALUES (4, 'Жим лёжа', 2);
      INSERT INTO workouts VALUES (1, '2026-12-13', 'Грудь', 'Заметка'), (2, '2026-12-13', 'Другая запись', NULL);
      INSERT INTO workout_exercises VALUES (3, 1, 4, 2, NULL), (2, 1, 4, 1, 'С паузой'), (9, 2, 4, 1, NULL);
      INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps)
        VALUES (2, 3, 82.5, 6), (9, 1, 120, 1), (2, 2, NULL, 0), (2, 1, 0, NULL);
    `);
    const bytes = Uint8Array.from(db.export()).buffer;
    const { plugin, files, folders, fireReady, createView } = loadPlugin(
      new Map([[catalogPath, bytes]]), ["Тренировки"], await bundleForViews(),
    );
    await plugin.onload();
    await fireReady();
    const view = createView();
    await view.onLoadFile({ name: "main.tmd", parent: folders[0], path: mainPath });
    const details = await viewState(view).props.loadWorkout(1);
    assert.deepEqual(JSON.parse(JSON.stringify(details)), {
      id: 1, date: "2026-12-13", title: "Грудь", notes: "Заметка", exercises: [
        { id: 2, name: "Жим лёжа", position: 1, notes: "С паузой", muscleGroup: "Грудь", sets: [
          { id: 4, extraJson: "{}", position: 1, weightKg: 0, reps: null },
          { id: 3, extraJson: "{}", position: 2, weightKg: null, reps: 0 },
          { id: 1, extraJson: "{}", position: 3, weightKg: 82.5, reps: 6 },
        ] },
        { id: 3, name: "Жим лёжа", position: 2, notes: null, muscleGroup: "Грудь", sets: [] },
      ],
    });
    assert.equal(await viewState(view).props.loadWorkout(999), null);
    assert.equal(files.get(catalogPath), bytes);
    assert.equal(files.size, 2);
  } finally { db.close(); }
});

test("SQLite set save targets the chosen workout, preserves row IDs and other data, and refuses stale or journaled writes", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    db.run(`
      INSERT INTO exercises (id,name) VALUES (9,'Тяга');
      INSERT INTO workouts (id,workout_date,title) VALUES (1,'2026-12-13','A'),(2,'2026-12-13','B');
      INSERT INTO workout_exercises (id,workout_id,exercise_id,position) VALUES (3,1,9,1),(4,2,9,1);
      INSERT INTO workout_sets (id,workout_exercise_id,position,weight_kg,reps,extra_json) VALUES
        (10,3,1,40,9,'{"rpe":7}'),(11,3,2,42.5,8,'{"rpe":8}'),(12,3,3,45,6,'{}'),(20,4,1,50,5,'{}');
    `);
    const original = Uint8Array.from(db.export()).buffer;
    const { plugin, files, folders, fireReady, createView } = loadPlugin(
      new Map([[catalogPath, original], ["Тренировки/test.json", '["legacy"]']]), ["Тренировки"], await bundleForViews(),
    );
    await plugin.onload();
    await fireReady();
    const view = createView();
    await view.onLoadFile({ name: "main.tmd", parent: folders[0], path: mainPath });
    const { loadWorkout, onSaveSets } = viewState(view).props;
    const baseline = await loadWorkout(1);
    const changes = [{ exerciseId: 3, sets: [
      { id: 11, position: 1, weightKg: 42.5, reps: null },
      { id: 12, position: 2, weightKg: 0, reps: 0 },
      { id: -1, position: 3, weightKg: null, reps: null },
    ] }];
    files.set(catalogPath + "-wal", new ArrayBuffer(16));
    await assert.rejects(onSaveSets(baseline, changes), /открыт журнал/);
    assert.equal(files.get(catalogPath), original);
    files.delete(catalogPath + "-wal");
    await assert.rejects(onSaveSets(baseline, [{...changes[0], exerciseId: 4}]), /Тренировка изменилась/);
    assert.equal(files.get(catalogPath), original);
    const accepted = await onSaveSets(baseline, changes);
    const saved = files.get(catalogPath);
    assert.notEqual(saved, original);
    const pairs = accepted.exercises[0].sets.map(s => [s.id,s.position,s.weightKg,s.reps,s.extraJson]);
    assert.deepEqual(JSON.parse(JSON.stringify(pairs.slice(0,2))), [[11,1,42.5,null,'{"rpe":8}'],[12,2,0,0,'{}']]);
    assert.equal(pairs[2][1], 3);
    assert.equal(pairs[2][2], null);
    assert.equal(pairs[2][3], null);
    assert.equal((await loadWorkout(2)).exercises[0].sets[0].weightKg, 50);
    assert.equal(files.get("Тренировки/test.json"), '["legacy"]');
    await assert.rejects(onSaveSets(baseline, changes), /Тренировка изменилась/);
    assert.equal(files.get(catalogPath), saved);
  } finally { db.close(); }
});

test("SQLite workout saves insertion order, occurrence-only rename and notes, and deletes only the chosen exercise", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    db.run(`
      INSERT INTO exercises (id,name) VALUES (9,'Тяга'),(10,'Жим'),(11,'Присед');
      INSERT INTO workouts (id,workout_date,title) VALUES (1,'2026-12-13','A'),(2,'2026-12-13','B');
      INSERT INTO workout_exercises VALUES (3,1,9,1,NULL),(4,1,10,2,NULL),(5,1,11,3,NULL),(6,2,9,1,NULL);
      INSERT INTO workout_sets (id,workout_exercise_id,position,weight_kg,reps,extra_json) VALUES
        (10,3,1,40,9,'{"rpe":7}'),(11,4,1,42.5,8,'{}'),(12,5,1,45,6,'{}'),(20,6,1,50,5,'{}');
    `);
    const original = Uint8Array.from(db.export()).buffer;
    const { plugin, files, folders, fireReady, createView } = loadPlugin(
      new Map([[catalogPath, original], ["Тренировки/test.json", '["legacy"]']]), ["Тренировки"], await bundleForViews(),
    );
    await plugin.onload();
    await fireReady();
    const view = createView();
    await view.onLoadFile({ name: "main.tmd", parent: folders[0], path: mainPath });
    const { loadWorkout, loadCatalog, onSaveSets } = viewState(view).props;
    const baseline = await loadWorkout(1);
    const requested = [
      { id: 3, name: "Тяга блока", notes: "С паузой" },
      { id: -1, name: "Жим", notes: null },
      { id: 4, name: "Жим", notes: null },
    ];
    await assert.rejects(onSaveSets(baseline, [{exerciseId: 5, sets: []}], requested), /Тренировка изменилась/);
    assert.equal(files.get(catalogPath), original, "failed transaction stays in memory");
    const result = await onSaveSets(baseline, [{
      exerciseId: -1, sets: [{id: -2, position: 1, weightKg: 20, reps: 12}],
    }], requested);
    assert.deepEqual(JSON.parse(JSON.stringify(result.exercises.map(r => [r.position,r.name,r.notes,r.sets[0]?.weightKg]))),
      [[1,"Тяга блока","С паузой",40],[2,"Жим",null,20],[3,"Жим",null,42.5]]);
    assert.equal(result.exercises[0].sets[0].id,10);
    assert.equal(result.exercises[0].sets[0].extraJson,'{"rpe":7}');
    assert.equal((await loadWorkout(2)).exercises[0].name,"Тяга");
    assert.deepEqual(Array.from(await loadCatalog(), x => x.name).sort(), ["Жим","Присед","Тяга","Тяга блока"].sort());
    assert.equal(files.get("Тренировки/test.json"), '["legacy"]');
    const saved = new SQL.Database(new Uint8Array(files.get(catalogPath)));
    try {
      assert.deepEqual(saved.exec("PRAGMA foreign_key_check"), []);
      assert.equal(saved.exec("SELECT count(*) FROM workout_sets WHERE id=12")[0].values[0][0],0);
      assert.equal(saved.exec("SELECT count(*) FROM exercises WHERE name='Жим'")[0].values[0][0],1);
    } finally { saved.close(); }
  } finally { db.close(); }
});
