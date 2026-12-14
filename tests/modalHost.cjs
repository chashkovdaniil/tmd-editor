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
  absWorkingDir: path.join(__dirname, ".."), stdin: { contents: "export * from \"./src/components/TmdModal\"; export * from \"./src/modalKeyboardFit\";", resolveDir: path.join(__dirname, ".."), loader: "ts" },
  external: ["obsidian", "react", "react-dom"], bundle: true, write: false, platform: "node",
}).outputFiles[0].text;
const mod = { exports: {} };
vm.runInNewContext(js, {
  module: mod, exports: mod.exports, require: name => name === "obsidian" ? { Modal, Platform: { isMobile: false } } : require(name),
});
const { TmdHostModal, modalKeyboardGeometry } = mod.exports;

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

test("keyboard fit leaves an already visible window alone and shifts an overlapping one only as far as needed", () => {
  const within = modalKeyboardGeometry(0, 529, 84, 400);
  assert.equal(within.shift, 0);
  const partlyCovered = modalKeyboardGeometry(0, 529, 200, 447);
  assert.equal(partlyCovered.room, 465);
  assert.equal(partlyCovered.shift, -130);
  assert.equal(200 + 447 + partlyCovered.shift, partlyCovered.bottom);
  assert.ok(200 + partlyCovered.shift >= partlyCovered.top);
});

test("in a short panned viewport a tall modal has a bounded scroll area above the keyboard", () => {
  const { top, bottom, room, shift } = modalKeyboardGeometry(22, 255, 160, 213);
  assert.equal(top, 52);
  assert.equal(bottom, 265);
  assert.equal(room, 213);
  assert.equal(160 + shift, top);
  assert.equal(160 + room + shift, bottom);
});
