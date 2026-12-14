const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { buildSync } = require("esbuild");

function fakeElement() {
  const attrs = new Map(), classes = new Set();
  return {
    attrs, classes, isConnected: false, classList: { add: entry => classes.add(entry) },
    setAttribute: (name, value) => attrs.set(name, value),
    focus() { this.focused = true; },
  };
}

class Modal {
  constructor(app) {
    this.app = app;
    for (const key of ["containerEl", "modalEl", "titleEl", "contentEl"]) this[key] = fakeElement();
    this.closes = 0;
  }
  open() { this.containerEl.isConnected = true; this.onOpen(); }
  close() {
    this.closes++;
    this.containerEl.isConnected = false;
    this.onClose();
  }
}

const js = buildSync({
  absWorkingDir: path.join(__dirname, ".."), entryPoints: ["src/components/TmdModal.tsx"],
  external: ["obsidian", "react", "react-dom"], bundle: true, write: false, platform: "node",
}).outputFiles[0].text;
const mod = { exports: {} };
vm.runInNewContext(js, {
  module: mod, exports: mod.exports, require: name => name === "obsidian" ? { Modal } : require(name),
});
const { TmdHostModal } = mod.exports;

test("the Obsidian shell holds the labeled React portal and focuses the title first", () => {
  const app = {};
  let host, callbackCount = 0;
  const modal = new TmdHostModal(app, "Изменить тренировку", "label", el => {
    host = el;
    assert.equal(modal.titleEl.focused, true);
  }, () => { callbackCount++; }, () => true);
  modal.open();
  assert.equal(modal.app, app);
  assert.equal(host, modal.contentEl);
  assert.equal(modal.modalEl.attrs.get("aria-labelledby"), modal.titleEl.id);
  assert.equal(modal.titleEl.textContent, "Изменить тренировку");
  assert.ok(host.classes.has("tmd-shadcn"));
  modal.close(); // app's own close action
  modal.dispose(); // React teardown after dismissal
  assert.equal(callbackCount, 1);
  assert.equal(modal.closes, 1);
});

test("host dismissal is ignored during a pending mutation, but view teardown can close", () => {
  let callbackCount = 0;
  const modal = new TmdHostModal({}, "Удалить тренировку?", "label", () => {},
    () => { callbackCount++; }, () => false);
  modal.open();
  modal.close();
  assert.equal(modal.closes, 0);
  modal.dispose();
  assert.equal(modal.closes, 1);
  assert.equal(callbackCount, 0);
});

test("a late mobile onOpen after view teardown never mounts the form", () => {
  let mounted = false;
  const modal = new TmdHostModal({}, "Примечание", "label", () => { mounted = true; },
    () => assert.fail("cleanup isn't user dismissal"), () => true);
  modal.dispose();
  modal.containerEl.isConnected = true;
  modal.onOpen(); // animation finished after the React view was removed
  assert.equal(mounted, false);
  assert.equal(modal.closes, 1);
});
