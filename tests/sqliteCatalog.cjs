const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { build } = require("esbuild");
const initSqlJs = require("sql.js");
const { renderToStaticMarkup } = require("react-dom/server");

function loadPlugin(files = new Map(), folderPaths = [], viewBundle, isMobile = false) {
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
      return { Plugin, Notice, TFile, TFolder, Modal: class {}, PluginSettingTab: class {}, FileView, Platform: { isMobile } };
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
  const provider = view.containerEl.children[1].rendered;
  assert.equal(provider.props.value, view.app, "modal host uses the app for this view");
  return provider.props.children;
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
  assert.equal(viewState(view).props.catalog.groups.length, 0);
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

test("mobile bottom clearance is shared by loading, catalog, and legacy workout screens", async () => {
  const files = new Map();
  const { plugin, folders, createView, fireReady } = loadPlugin(files, ["Тренировки"], await bundleForViews(), true);
  await plugin.onload();
  const view = createView();
  await view.onOpen();

  const mobileContent = () => {
    const [screen, space] = viewState(view).props.children;
    assert.match(renderToStaticMarkup(space), /data-tmd-mobile-toolbar-space="true"/);
    return screen;
  };

  assert.match(renderToStaticMarkup(mobileContent()), /Загрузка/);
  const file = { path: mainPath, name: "main.tmd", extension: "tmd", parent: folders[0] };
  await fireReady();
  await view.onLoadFile(file);
  assert.equal(mobileContent().props.version, 2);

  files.set(mainPath, "[[Обычная тренировка]]");
  files.set("Тренировки/main.json", "[]");
  await view.onLoadFile(file);
  assert.equal(mobileContent().props.tmd.title, "Обычная тренировка");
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

const schedulePlan = {
  startDate: "2026-12-13", mode: "interval", intervalDays: 3, weekdays: [1, 3, 5],
  steps: [{ muscle: "back", intensity: "heavy" }, { muscle: "legs", intensity: "light" }],
};

async function scheduleFixture(files, settings = {}) {
  const fixture = loadPlugin(files, ["Тренировки"], await bundleForViews());
  const writes = [];
  fixture.plugin.loadData = async () => structuredClone(settings);
  fixture.plugin.saveData = async value => writes.push(structuredClone(value));
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  async function open() {
    await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
    return viewState(view).props;
  }
  return { ...fixture, view, open, writes };
}

test("schedule is saved to SQLite only and stale edits cannot overwrite a synced plan", async () => {
  const fixture = await scheduleFixture(new Map(), { showTimer: false });
  const { open, files, writes } = fixture;
  const untouched = files.get(catalogPath);
  const initial = await open();
  assert.equal(initial.schedule, null);
  assert.equal(initial.scheduleError, undefined);
  assert.equal(initial.objects.some(o => o.name === "training_schedule"), false);
  assert.equal(files.get(catalogPath), untouched);
  const draft = { id: 0, date: "2026-12-12", title: "Спина", notes: null, exercises: [] };
  const workout = await initial.onSaveSets(draft, [
    { exerciseId: -1, sets: [{ id: -2, position: 1, weightKg: 50, reps: 12 }] },
  ], [{ id: -1, name: "Тяга", notes: null }]);
  const before = files.get(catalogPath);
  await assert.rejects(initial.onSaveSchedule({ ...schedulePlan, intervalDays: 0 }, null));
  assert.equal(files.get(catalogPath), before);
  await initial.onSaveSchedule(schedulePlan, null);

  const first = await open();
  assert.deepEqual(structuredClone(first.schedule), schedulePlan);
  const second = await scheduleFixture(files);
  const other = await second.open();
  const updated = { ...schedulePlan, mode: "weekdays", weekdays: [2, 4] };
  await other.onSaveSchedule(updated, other.schedule);
  const synced = files.get(catalogPath);
  await assert.rejects(first.onSaveSchedule({ ...schedulePlan, intervalDays: 5 }, first.schedule));
  assert.equal(files.get(catalogPath), synced);
  fixture.emit("modify", catalogPath);
  await fixture.flush();
  assert.deepEqual(structuredClone(viewState(fixture.view).props.schedule), updated);
  const reopened = await open();
  assert.deepEqual(structuredClone(reopened.schedule), updated);
  assert.deepEqual(await reopened.loadWorkout(workout.id), workout);
  assert.deepEqual(writes, []);
  assert.deepEqual(second.writes, []);
  assert.equal(fixture.plugin.settings.showTimer, false);
});

test("legacy schedule is imported once and another device's local settings cannot replace it", async () => {
  const files = new Map([["Тренировки/13.12.26.json", "[]"]]);
  const desktop = await scheduleFixture(files, { trainingSchedule: schedulePlan, showTimer: false });
  const initial = await desktop.open();
  assert.deepEqual(structuredClone(initial.schedule), schedulePlan);
  const migrated = files.get(catalogPath);
  const SQL = await initSqlJs();
  const db = new SQL.Database(new Uint8Array(migrated));
  try {
    assert.equal(db.exec("PRAGMA user_version")[0].values[0][0], 2);
    const rows = db.exec("SELECT id, plan_json FROM training_schedule")[0].values;
    assert.equal(rows.length, 1);
    assert.equal(rows[0][0], 1);
    assert.deepEqual(JSON.parse(rows[0][1]), schedulePlan);
  } finally { db.close(); }
  const phone = await scheduleFixture(files, { trainingSchedule: { ...schedulePlan, intervalDays: 7 } });
  assert.deepEqual(structuredClone((await phone.open()).schedule), schedulePlan);
  assert.equal(files.get(catalogPath), migrated);
  assert.equal(files.get("Тренировки/13.12.26.json"), "[]");
});

test("a corrupt SQLite schedule neither hides workouts nor gets replaced by local settings", async () => {
  const SQL = await initSqlJs();
  for (const invalid of ["{", JSON.stringify({ ...schedulePlan, intervalDays: 0 })]) {
    const db = new SQL.Database();
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    db.run("INSERT INTO workouts (workout_date, title) VALUES ('2026-12-11', 'Спина')");
    db.run("CREATE TABLE training_schedule (id INTEGER PRIMARY KEY, plan_json TEXT NOT NULL)");
    db.run("INSERT INTO training_schedule VALUES (1, ?)", [invalid]);
    const before = Uint8Array.from(db.export()).buffer;
    db.close();
    const files = new Map([[catalogPath, before]]);
    const fixture = await scheduleFixture(files, { trainingSchedule: schedulePlan });
    const props = await fixture.open();
    assert.equal(props.schedule, null);
    assert.ok(props.scheduleError);
    assert.equal(props.workouts[0].title, "Спина");
    await assert.rejects(props.onSaveSchedule(schedulePlan, null));
    assert.equal(files.get(catalogPath), before);
  }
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

test("dashboard lists all muscle groups including unused groups beyond the schema preview", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(sqlFile("catalog-v1.sql"));
    db.run(sqlFile("workouts-v2.sql"));
    const names = Array.from({ length: 25 }, (_, i) => "Группа " + (i + 1));
    for (const name of names) db.run("INSERT INTO muscle_groups (name) VALUES (?)", [name]);
    db.run("INSERT INTO exercises (name, muscle_group_id) VALUES ('Тяга', 1)");
    const bytes = Uint8Array.from(db.export()).buffer;
    const fixture = loadPlugin(new Map([[catalogPath, bytes]]), ["Тренировки"], await bundleForViews());
    await fixture.plugin.onload();
    await fixture.fireReady();
    const view = fixture.createView();
    await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
    assert.deepEqual(Array.from(viewState(view).props.catalog.groups, row => row.name), names.sort());
    assert.equal(fixture.files.get(catalogPath), bytes);
  } finally { db.close(); }
});

test("first explicit save inserts a workout, its exercises and sets together, then edits use the assigned ID", async () => {
  const fixture = loadPlugin(new Map(), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  const { onSaveSets, loadWorkout } = viewState(view).props;
  const before = fixture.files.get(catalogPath);
  const draft = { id: 0, date: "2026-12-13", title: "Спина", notes: null, exercises: [] };
  const exercises = [{ id: -1, name: "Тяга", notes: "С паузой" }];
  const set = { id: -2, position: 1, weightKg: 12.5, reps: 8 };
  const changes = [{ exerciseId: -1, sets: [set] }];
  await assert.rejects(onSaveSets(draft, [], []), /Добавьте упражнение/);
  await assert.rejects(onSaveSets({ ...draft, date: "2026-02-29" }, changes, exercises), /Некорректные данные/);
  await assert.rejects(onSaveSets(draft, [{ exerciseId: -1, sets: [{ ...set, reps: -1 }] }], exercises), /подходов/);
  fixture.files.set(catalogPath + "-wal", new ArrayBuffer(16));
  await assert.rejects(onSaveSets(draft, changes, exercises), /открыт журнал/);
  fixture.files.delete(catalogPath + "-wal");
  assert.equal(fixture.files.get(catalogPath), before);

  const first = await onSaveSets(draft, changes, exercises);
  assert.ok(first.id > 0);
  assert.equal(first.date, draft.date);
  assert.equal(first.title, draft.title);
  assert.equal(first.exercises[0].name, "Тяга");
  assert.equal(first.exercises[0].notes, "С паузой");
  assert.equal(first.exercises[0].sets[0].weightKg, 12.5);
  assert.equal(first.exercises[0].sets[0].reps, 8);
  const occurrence = first.exercises[0];
  const saved = await onSaveSets(first, [{ exerciseId: occurrence.id, sets: [{ ...occurrence.sets[0], reps: 10 }] }]);
  assert.equal(saved.id, first.id);
  const second = await onSaveSets({ ...draft, title: null }, changes, exercises);
  assert.notEqual(second.id, first.id);
  assert.equal(second.title, null);
  assert.equal((await loadWorkout(first.id)).exercises[0].sets[0].reps, 10);
  const SQL = await initSqlJs();
  const db = new SQL.Database(new Uint8Array(fixture.files.get(catalogPath)));
  try {
    assert.deepEqual(db.exec("PRAGMA foreign_key_check"), []);
    assert.deepEqual(db.exec("SELECT (SELECT count(*) FROM workouts), (SELECT count(*) FROM exercises)")[0].values, [[2, 1]]);
  } finally { db.close(); }
});

test("catalog edits preserve aliases, workout references and ordered history across repeated occurrences", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(sqlFile("catalog-v1.sql"));
  db.run(sqlFile("workouts-v2.sql"));
  db.run(`
    INSERT INTO muscle_groups VALUES (2,'Руки'), (5,'Спина');
    INSERT INTO exercises VALUES (4,'Тяга',2,90,'["Тяга блока"]'), (6,'Жим',NULL,NULL,'[]');
    INSERT INTO workouts (id, workout_date) VALUES (10,'2026-02-01'), (20,'2026-02-01'), (30,'2025-11-18');
    INSERT INTO workout_exercises (id, workout_id, exercise_id, position) VALUES
      (1,10,4,2), (2,10,4,1), (3,20,4,1), (4,30,4,1), (5,10,6,3);
    INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps) VALUES
      (1,1,80,5), (2,2,70.5,6), (2,1,0,9), (3,1,NULL,NULL), (3,2,NULL,10), (3,3,200,0), (3,4,300,NULL), (4,1,50,NULL), (5,1,1,5);
  `);
  const original = Uint8Array.from(db.export()).buffer;
  db.close();
  const fixture = loadPlugin(new Map([[catalogPath, original]]), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  const { catalog, loadHistory, onSaveCatalogItem, loadWorkout } = viewState(view).props;
  const item = catalog.exercises.find(row => row.id === 4);
  const group = catalog.groups.find(row => row.id === 5);
  const expected = [
    { id: 10, date: "2026-02-01", sets: [{ weightKg: 0, reps: 9 }, { weightKg: 70.5, reps: 6 }, { weightKg: 80, reps: 5 }] },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(await loadHistory(4))), expected);
  // The other exercise has only one completed set in the same workout.
  assert.equal((await loadHistory(6)).length, 0);
  assert.equal((await loadHistory(99)).length, 0);
  // Preserve all rows in the workout editor, even those excluded from the chart.
  const unfiltered = (await loadWorkout(20)).exercises[0].sets;
  assert.equal(unfiltered.length, 4);
  assert.equal(unfiltered[2].reps, 0);
  assert.equal(unfiltered[3].reps, null);
  assert.equal(unfiltered[3].weightKg, 300);
  assert.equal(fixture.files.get(catalogPath), original);
  await Promise.all([
    onSaveCatalogItem(group, { ...group, name: "Спина и бицепс" }),
    onSaveCatalogItem(item, { ...item, name: "Тяга к поясу", groupId: 5, oneRepMax: 97.5 }),
  ]);
  assert.equal((await loadWorkout(10)).exercises[0].muscleGroup, "Спина и бицепс");
  assert.deepEqual(JSON.parse(JSON.stringify(await loadHistory(4))), expected);
  const saved = new SQL.Database(new Uint8Array(fixture.files.get(catalogPath)));
  try {
    assert.deepEqual(saved.exec("SELECT * FROM exercises WHERE id=4")[0].values,
      [[4, "Тяга к поясу", 5, 97.5, '["Тяга блока"]']]);
    assert.deepEqual(saved.exec("PRAGMA foreign_key_check"), []);
  } finally { saved.close(); }
  const bytes = fixture.files.get(catalogPath);
  await assert.rejects(onSaveCatalogItem(item, item), /изменилась/);
  await assert.rejects(onSaveCatalogItem(group, group), /изменилась/);
  assert.equal(fixture.files.get(catalogPath), bytes);
});

test("create items in an empty catalog and reject duplicates, invalid values and unsafe writes", async () => {
  const fixture = loadPlugin(new Map(), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  const { onSaveCatalogItem, loadCatalog } = viewState(view).props;
  const group = { id: 0, name: "Ноги" };
  const exercise = { id: 0, name: "Выпады", groupId: 1, oneRepMax: null };
  await onSaveCatalogItem(group, group);
  await onSaveCatalogItem(exercise, exercise);
  assert.equal((await loadCatalog())[0].category, "Ноги");
  const bytes = fixture.files.get(catalogPath);
  await assert.rejects(onSaveCatalogItem(group, group), /название уже есть/);
  await assert.rejects(onSaveCatalogItem(exercise, exercise), /название уже есть/);
  await assert.rejects(onSaveCatalogItem(group, exercise), /тип записи/);
  await assert.rejects(onSaveCatalogItem(group, { ...group, name: " " }), /название/);
  await assert.rejects(onSaveCatalogItem(exercise, { ...exercise, name: "Жим", groupId: 7 }), /Группа/);
  await assert.rejects(onSaveCatalogItem(exercise, { ...exercise, name: "Жим", oneRepMax: -1 }), /1RM/);
  fixture.files.set(catalogPath + "-journal", new ArrayBuffer(16));
  await assert.rejects(onSaveCatalogItem(exercise, { ...exercise, name: "Жим" }), /журнал/);
  assert.equal(fixture.files.get(catalogPath), bytes);
});

test("workout date and title edits preserve history and commit atomically with set changes", async () => {
  const fixture = loadPlugin(new Map(), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  const { onSaveSets, loadWorkout, loadHistory } = viewState(view).props;
  const draft = { id: 0, date: "2026-12-13", title: null, notes: null, exercises: [] };
  const initial = { date: "2026-12-12", title: "Спина · тяжёлая" };
  const original = await onSaveSets(draft, [
    { exerciseId: -1, sets: [
      { id: -2, position: 1, weightKg: 35, reps: 12 },
      { id: -3, position: 2, weightKg: 40, reps: 8 },
    ] },
  ], [{ id: -1, name: "Тяга", notes: "С паузой" }], initial);
  assert.equal(original.date, initial.date);
  assert.equal(original.title, initial.title);

  const update = { date: "2027-01-03", title: "Спина · лёгкая" };
  const edited = await onSaveSets(original, [], undefined, update);
  assert.equal(edited.id, original.id);
  assert.equal(edited.date, update.date);
  assert.equal(edited.title, update.title);
  assert.deepEqual(edited.exercises, original.exercises);
  assert.equal((await loadHistory(1))[0].date, update.date);

  const before = fixture.files.get(catalogPath);
  await assert.rejects(onSaveSets(original, [], undefined, initial), /Тренировка изменилась/);
  for (const invalid of [{ date: "2027-02-29" }, { title: " " }, { title: "A\nB" }]) {
    await assert.rejects(onSaveSets(edited, [], undefined, { ...update, ...invalid }), /Некорректные данные/);
  }
  const exercise = edited.exercises[0];
  const change = reps => [{ exerciseId: exercise.id, sets: [{ ...exercise.sets[0], reps }] }];
  await assert.rejects(onSaveSets(edited, change(-1), undefined, initial), /подходов/);
  assert.equal(fixture.files.get(catalogPath), before);
  const saved = await onSaveSets(edited, change(10), undefined, { ...initial, title: null });
  assert.equal(saved.date, initial.date);
  assert.equal(saved.title, null);
  assert.equal(saved.exercises[0].sets[0].reps, 10);
  assert.equal((await loadHistory(1)).length, 0);
  assert.deepEqual(await loadWorkout(original.id), saved);
});

test("delete just the selected workout and its rows, preserving the shared catalog and same-day history", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(sqlFile("catalog-v1.sql"));
  db.run(sqlFile("workouts-v2.sql"));
  db.run(`
    INSERT INTO muscle_groups VALUES (2,'Руки');
    INSERT INTO exercises VALUES (4,'Тяга',2,90,'[]');
    INSERT INTO workouts (id, workout_date) VALUES (10,'2026-02-01'), (20,'2026-02-01');
    INSERT INTO workout_exercises (id, workout_id, exercise_id, position) VALUES
      (1,10,4,1), (2,10,4,2), (3,20,4,1);
    INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps) VALUES
      (1,1,80,5), (2,1,75,NULL), (3,1,70,6);
  `);
  const original = Uint8Array.from(db.export()).buffer;
  db.run("CREATE TABLE ratings (workout INTEGER REFERENCES workouts(id) ON DELETE CASCADE); INSERT INTO ratings VALUES (10)");
  const extended = Uint8Array.from(db.export()).buffer;
  db.close();

  const fixture = loadPlugin(new Map([[catalogPath, original]]), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  const { loadWorkout, loadHistory, onDeleteWorkout, onSaveSets } = viewState(view).props;
  const first = await loadWorkout(10);
  const second = await loadWorkout(20);

  fixture.files.set(catalogPath, extended);
  await assert.rejects(onDeleteWorkout(first), /Нестандартные связи/);
  assert.equal(fixture.files.get(catalogPath), extended);
  fixture.files.set(catalogPath, original);
  await assert.rejects(onDeleteWorkout({ ...first, id: 0 }), /изменилась/);
  const updated = await onSaveSets(first, [], undefined, { title: "Тяга", date: first.date });
  const changed = fixture.files.get(catalogPath);
  await assert.rejects(onDeleteWorkout(first), /изменилась/);
  assert.equal(fixture.files.get(catalogPath), changed);

  await onDeleteWorkout(updated);
  assert.equal(await loadWorkout(10), null);
  assert.deepEqual(await loadWorkout(20), second);
  assert.equal((await loadHistory(4)).length, 0);
  await assert.rejects(onDeleteWorkout(updated), /изменилась/);
  const saved = new SQL.Database(new Uint8Array(fixture.files.get(catalogPath)));
  try {
    assert.deepEqual(saved.exec("PRAGMA foreign_key_check"), []);
    for (const table of ["workouts", "workout_exercises", "workout_sets", "exercises", "muscle_groups"]) {
      assert.equal(saved.exec(`SELECT count(*) FROM ${table}`)[0].values[0][0], 1, table);
    }
  } finally { saved.close(); }
});

test("set hints use the last eligible earlier workout per exercise and intensity with original positions", async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(sqlFile("catalog-v1.sql"));
  db.run(sqlFile("workouts-v2.sql"));
  db.run(`
    INSERT INTO exercises (id, name) VALUES (1,'Тяга'), (2,'Брусья');
    INSERT INTO workouts (id, workout_date, title) VALUES
      (1,'2026-03-01','Лёгкая'), (2,'2026-03-02','Утро · Спина, бицепс · ЛЕГКАЯ'),
      (3,'2026-03-03','Спина · тяжёлая'), (4,'2026-03-04','Спина'),
      (5,'2026-03-05','Лёгкая'), (6,'2026-03-06','Грудь · лёгкая'),
      (7,'2026-03-07','Спина · лёгкая'), (8,'2026-03-08','Лёгкая');
    INSERT INTO workout_exercises (id, workout_id, exercise_id, position) VALUES
      (1,1,1,1), (2,1,2,2), (3,2,1,2), (4,2,1,1), (5,3,1,1), (6,4,1,1),
      (7,5,1,1), (8,6,1,1), (9,7,1,1), (10,8,1,1);
    INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps) VALUES
      (1,1,15,12), (1,2,20,12), (2,1,NULL,10), (2,2,0,9),
      (4,1,25,10), (4,2,60,0), (4,4,70,NULL), (3,2,30,8),
      (5,1,50,5), (5,2,55,4), (6,1,60,5), (6,2,65,4),
      (7,1,40,9), (7,2,45,NULL), (8,1,75,8), (8,2,80,6),
      (9,1,90,2), (9,2,95,2), (10,1,100,2), (10,2,110,1);
  `);
  const original = Uint8Array.from(db.export()).buffer;
  db.close();
  const fixture = loadPlugin(new Map([[catalogPath, original]]), ["Тренировки"], await bundleForViews());
  await fixture.plugin.onload();
  await fixture.fireReady();
  const view = fixture.createView();
  await view.onLoadFile({ name: "main.tmd", parent: fixture.folders[0], path: mainPath });
  const { loadPreviousSets } = viewState(view).props;
  const before = fixture.reads();
  const light = await loadPreviousSets("2026-03-07", "light", 6);
  assert.equal(fixture.reads(), before + 1);
  assert.deepEqual(JSON.parse(JSON.stringify(light)), {
    1: [{ position: 1, weightKg: 25, reps: 10 }, { position: 6, weightKg: 30, reps: 8 }],
    2: [{ position: 1, weightKg: null, reps: 10 }, { position: 2, weightKg: 0, reps: 9 }],
  });
  const heavy = await loadPreviousSets("2026-03-07", "heavy", 0);
  assert.deepEqual(JSON.parse(JSON.stringify(heavy)), {
    1: [{ position: 1, weightKg: 50, reps: 5 }, { position: 2, weightKg: 55, reps: 4 }],
  });
  assert.equal(Object.keys(await loadPreviousSets("2026-03-01", "light", 0)).length, 0);
  assert.equal(fixture.files.get(catalogPath), original);
});
