const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadPlugin(files = new Map()) {
  const commands = [];
  const notices = [];
  class Plugin {
    app = {
      vault: {
        adapter: { exists: async file => files.has(file) },
        createBinary: async (name, data) => {
          assert.equal(files.has(name), false, "refuse to overwrite");
          files.set(name, data);
          return { path: name };
        },
        readBinary: async file => files.get(file.path),
      },
      workspace: { on: () => ({}) },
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
      return { Plugin, Notice, PluginSettingTab: class {}, FileView: class {} };
    },
    atob,
    TextDecoder,
    TextEncoder,
    console,
    // Any runtime fetch for SQLite/WASM would fail this smoke test.
    fetch: () => { throw new Error("offline"); },
  });
  const plugin = new module.exports.default();
  return { plugin, commands, notices, files };
}

test("built plugin registers a manual SQLite command; reads back the two saved rows offline", async () => {
  const original = "[[13.12.26]]";
  const { plugin, commands, notices, files } = loadPlugin(new Map([["13.12.26.tmd", original]]));
  await plugin.onload();
  assert.equal(files.size, 1, "plugin startup must not write");
  const demo = commands.find(command => command.id === "create-sqlite-test");
  assert.ok(demo);
  await Promise.all([demo.callback(), demo.callback()]);
  assert.equal(files.size, 2);
  assert.equal(files.get("13.12.26.tmd"), original);
  const bytes = files.get("TMD-SQLite-test.sqlite");
  assert.ok(bytes);
  assert.equal(Buffer.from(bytes).subarray(0, 16).toString(), "SQLite format 3\0");
  assert.match(notices[0], /test_exercises, 2 строки/);
  await demo.callback();
  assert.equal(files.get("TMD-SQLite-test.sqlite"), bytes);
  assert.match(notices[1], /уже есть.*не изменён/);
});

test("existing demo path is left alone even if it is not a database", async () => {
  const { plugin, commands, notices, files } = loadPlugin(new Map([["TMD-SQLite-test.sqlite", "keep"]]));
  await plugin.onload();
  await commands.find(command => command.id === "create-sqlite-test").callback();
  assert.equal(files.get("TMD-SQLite-test.sqlite"), "keep");
  assert.match(notices[0], /не изменён/);
});
