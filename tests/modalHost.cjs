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
  absWorkingDir: path.join(__dirname, ".."), stdin: { contents: "export * from \"./src/components/TmdModal\"; export * from \"./src/modalKeyboardFit\"; export * from \"./src/components/DateInput\";", resolveDir: path.join(__dirname, ".."), loader: "ts" },
  external: ["obsidian", "react", "react-dom"], bundle: true, write: false, platform: "node",
}).outputFiles[0].text;
const mod = { exports: {} };
const platform = { isMobile: false };
vm.runInNewContext(js, {
  module: mod, exports: mod.exports, require: name => name === "obsidian" ? { Modal, Platform: platform } : require(name),
});
const { TmdHostModal, modalKeyboardGeometry, fitHostModalForKeyboard, DateInput } = mod.exports;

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

function keyboardHarness() {
  const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
  const pending = new Map(), css = new Map(), attrs = new Map();
  let nextFrame = 0;
  const win = Object.assign(new EventTarget(), {
    visualViewport: viewport, innerHeight: 844,
    requestAnimationFrame(fn) { pending.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { pending.delete(id); },
  });
  const scroller = { getBoundingClientRect: () => ({ top: 100, bottom: 450 }), scrollTop: 0 };
  const input = {
    type: "text",
    matches: selector => selector === "input",
    closest: () => scroller,
    getBoundingClientRect: () => ({ top: 490, bottom: 520 }),
  };
  const doc = { defaultView: win, activeElement: null };
  const content = { contains: el => el === input };
  const shell = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    setAttribute: (name, value) => attrs.set(name, value),
    removeAttribute: name => attrs.delete(name),
    style: { setProperty: (name, value) => css.set(name, value), removeProperty: name => css.delete(name) },
    getBoundingClientRect: () => ({
      top: 200 + (parseInt(css.get("--tmd-modal-shift")) || 0),
      height: Math.min(447, parseInt(css.get("--tmd-modal-room")) || 447),
    }),
  });
  platform.isMobile = true;
  let stop;
  try { stop = fitHostModalForKeyboard(shell, content); }
  finally { platform.isMobile = false; }
  const flush = () => {
    const queue = [...pending.values()];
    pending.clear();
    for (const fn of queue) fn();
  };
  const fire = (type, props = {}, target = win) => {
    target.dispatchEvent(Object.assign(new Event(type), props));
    flush();
  };
  flush();
  return { win, viewport, attrs, css, doc, input, scroller, stop, fire };
}

test("Capacitor keyboard fits the modal even if iOS reports no viewport resize", () => {
  const h = keyboardHarness();
  h.fire("keyboardWillShow", { keyboardHeight: 315 });
  assert.equal(h.attrs.size, 0, "ignore a keyboard from another form");
  h.doc.activeElement = h.input;
  h.fire("keyboardWillShow", { keyboardHeight: 315 });
  assert.ok(h.attrs.has("data-tmd-keyboard-fit"));
  assert.equal(h.css.get("--tmd-modal-room"), "465px");
  assert.equal(h.css.get("--tmd-modal-shift"), "-130px");
  assert.ok(h.scroller.scrollTop > 0);
  h.fire("keyboardDidShow", { detail: { keyboardHeight: 355 } });
  assert.equal(h.css.get("--tmd-modal-room"), "425px");
  h.doc.activeElement = null;
  h.fire("resize");
  assert.ok(h.attrs.has("data-tmd-keyboard-fit"), "keep actions steady when text loses focus");
  h.fire("keyboardWillHide");
  assert.equal(h.attrs.size, 0);
  assert.equal(h.css.size, 0);
  h.stop();
  h.doc.activeElement = h.input;
  h.fire("keyboardDidShow", { keyboardHeight: 315 });
  assert.equal(h.attrs.size, 0, "closing the modal removes keyboard listeners");
});

test("viewport fallback doesn't double subtract the keyboard or mistake zoom for typing", () => {
  const h = keyboardHarness();
  h.doc.activeElement = h.input;
  h.viewport.height = 529;
  h.viewport.scale = 1.6;
  h.fire("resize", {}, h.viewport);
  assert.equal(h.attrs.size, 0);
  h.viewport.scale = 1;
  h.fire("resize", {}, h.viewport);
  assert.equal(h.css.get("--tmd-modal-room"), "465px", "visualViewport-only hosts still work");
  h.fire("keyboardDidShow", { keyboardHeight: 315 });
  assert.equal(h.css.get("--tmd-modal-room"), "465px", "both signals describe the same space");
  h.stop();
});

test("mobile date renders a centered-format label while retaining a real date input", () => {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const markup = value => renderToStaticMarkup(createElement(DateInput, { id: "date", value, readOnly: true }));
  assert.doesNotMatch(markup("2026-12-14"), /14\.12\.2026/);
  platform.isMobile = true;
  try {
    assert.match(markup("2026-12-14"), /aria-hidden="true">14\.12\.2026/);
    assert.match(markup("2026-12-14"), /<input[^>]*type="date"[^>]*value="2026-12-14"/);
    assert.match(markup(""), /ДД\.ММ\.ГГГГ/);
  } finally { platform.isMobile = false; }
});
