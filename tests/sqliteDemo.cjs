const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { build } = require("esbuild");
const initSqlJs = require("sql.js");

function loadPlugin(files = new Map(), folderPaths = [], bundle = fs.readFileSync(path.join(__dirname, "../dist/main.js"), "utf8")) {
  class TFolder {
    constructor(path) {
      this.path = path;
      this.name = path.split("/").at(-1);
    }
  }
  const folders = folderPaths.map(path => new TFolder(path));
  const ready = [];
  const commands = [];
  const views = new Map();
  const notices = [];
  class Plugin {
    app = {
      vault: {
        adapter: {
          exists: async file => files.has(file),
          read: async file => files.get(file),
          readBinary: async file => files.get(file),
        },
        read: async file => files.get(file.path),
        getAllLoadedFiles: () => folders,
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
      assert.equal(name, "obsidian", "no external runtime modules except Obsidian");
      return { Plugin, Notice, TFolder, PluginSettingTab: class {}, FileView };
    },
    atob,
    TextDecoder,
    TextEncoder,
    console,
    // Any runtime fetch for SQLite/WASM would fail this smoke test.
    fetch: () => { throw new Error("offline"); },
  });
  const plugin = new module.exports.default();
  return {
    plugin, commands, notices, files, folders,
    fireReady: () => Promise.all(ready.map(fn => fn())),
    createView: () => views.get("tmd-view")({ app: plugin.app }),
  };
}

const filename = "TMD-SQLite-test.sqlite";
const demoPath = `Тренировки/${filename}`;
const mainPath = "Тренировки/main.tmd";
const marker = "<!-- tmd-editor:sqlite-dashboard:v1 -->\n";

test("built plugin creates and reads the SQLite demo offline after layout is ready", async () => {
  const workout = "Тренировки/13.12.26.tmd";
  const original = "[[13.12.26]]";
  const { plugin, commands, notices, files, fireReady } = loadPlugin(
    new Map([[workout, original]]), ["Тренировки"],
  );
  await plugin.onload();
  assert.equal(files.size, 1, "no writes before workspace readiness");
  const demo = commands.find(command => command.id === "create-sqlite-test");
  assert.ok(demo);
  await Promise.all([fireReady(), demo.callback()]);
  assert.equal(files.size, 3);
  assert.equal(files.get(mainPath), marker);
  assert.equal(files.get(workout), original);
  const bytes = files.get(demoPath);
  assert.ok(bytes);
  assert.equal(Buffer.from(bytes).subarray(0, 16).toString(), "SQLite format 3\0");
  assert.match(notices[0], /test_exercises, 2 строки/);
  await demo.callback();
  assert.equal(files.get(demoPath), bytes);
  assert.match(notices.at(-1), /уже есть.*не изменён/);
});

test("existing demo bytes are untouched when the dashboard is missing", async () => {
  const { plugin, notices, files, fireReady } = loadPlugin(new Map([[demoPath, "keep"]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.equal(files.get(demoPath), "keep");
  assert.equal(files.get(mainPath), marker);
  assert.match(notices[0], /main.tmd.*обзор/);
});

test("existing nested folder is used and the old root demo is not touched", async () => {
  const { plugin, files, folders, fireReady } = loadPlugin(new Map([[filename, "old"]]), ["Спорт/Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.ok(files.has(`Спорт/Тренировки/${filename}`));
  assert.equal(files.get("Спорт/Тренировки/main.tmd"), marker);
  assert.equal(files.get(filename), "old");
  assert.equal(folders.length, 1);
});

test("absent workout folder is created in the vault root", async () => {
  const { plugin, files, folders, fireReady } = loadPlugin();
  await plugin.onload();
  await fireReady();
  assert.equal(folders[0].path, "Тренировки");
  assert.ok(files.has(demoPath));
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
  assert.ok(files.has(demoPath));
});

test("when both files are already present, startup has no writes or notices", async () => {
  const { plugin, files, notices, fireReady } = loadPlugin(new Map([[mainPath, marker], [demoPath, "keep"]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.deepEqual([...files], [[mainPath, marker], [demoPath, "keep"]]);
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
    external: ["obsidian"],
    loader: { ".wasm": "base64" },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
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
  assert.equal(props.objects[0].name, "test_exercises");
  assert.match(props.objects[0].ddl, /name TEXT NOT NULL/);
  assert.equal(JSON.stringify(props.objects[0].preview.rows), '[[1,"Жим лёжа"],[2,"Присед со штангой"]]');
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
