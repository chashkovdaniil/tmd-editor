const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadPlugin(files = new Map(), folderPaths = []) {
  class TFolder {
    constructor(path) {
      this.path = path;
      this.name = path.split("/").at(-1);
    }
  }
  const folders = folderPaths.map(path => new TFolder(path));
  const ready = [];
  const commands = [];
  const notices = [];
  class Plugin {
    app = {
      vault: {
        adapter: { exists: async file => files.has(file) },
        getAllLoadedFiles: () => folders,
        createFolder: async name => {
          assert.equal(folders.some(folder => folder.path === name), false);
          const folder = new TFolder(name);
          folders.push(folder);
          return folder;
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
    registerView() {}
    registerExtensions() {}
    registerEvent() {}
    addCommand(command) { commands.push(command); }
  }
  class Notice { constructor(message) { notices.push(message); } }
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../dist/main.js"), "utf8"), {
    module,
    exports: module.exports,
    require: name => {
      assert.equal(name, "obsidian", "no external runtime modules except Obsidian");
      return { Plugin, Notice, TFolder, PluginSettingTab: class {}, FileView: class {} };
    },
    atob,
    TextDecoder,
    TextEncoder,
    console,
    // Any runtime fetch for SQLite/WASM would fail this smoke test.
    fetch: () => { throw new Error("offline"); },
  });
  const plugin = new module.exports.default();
  return { plugin, commands, notices, files, folders, fireReady: () => Promise.all(ready.map(fn => fn())) };
}

const filename = "TMD-SQLite-test.sqlite";
const demoPath = `Тренировки/${filename}`;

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
  assert.equal(files.size, 2);
  assert.equal(files.get(workout), original);
  const bytes = files.get(demoPath);
  assert.ok(bytes);
  assert.equal(Buffer.from(bytes).subarray(0, 16).toString(), "SQLite format 3\0");
  assert.match(notices[0], /test_exercises, 2 строки/);
  await demo.callback();
  assert.equal(files.get(demoPath), bytes);
  assert.match(notices[1], /уже есть.*не изменён/);
});

test("existing demo bytes are untouched on startup and no notice is shown", async () => {
  const { plugin, notices, files, fireReady } = loadPlugin(new Map([[demoPath, "keep"]]), ["Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.equal(files.get(demoPath), "keep");
  assert.equal(notices.length, 0);
});

test("existing nested folder is used and the old root demo is not touched", async () => {
  const { plugin, files, folders, fireReady } = loadPlugin(new Map([[filename, "old"]]), ["Спорт/Тренировки"]);
  await plugin.onload();
  await fireReady();
  assert.ok(files.has(`Спорт/Тренировки/${filename}`));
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
