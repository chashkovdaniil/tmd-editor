import { usesMobileToolbar } from "./mobileToolbar";

const keyboardGap = 12;
const statusBarClearance = 52;

export function modalKeyboardGeometry(visibleTop: number, visibleHeight: number, naturalTop: number, modalHeight: number) {
  const top = Math.max(statusBarClearance, visibleTop + keyboardGap);
  const bottom = visibleTop + visibleHeight - keyboardGap;
  const room = Math.max(0, bottom - top);
  const shift = Math.max(top - naturalTop, Math.min(0, bottom - naturalTop - modalHeight));
  return { top, bottom, room, shift };
}

// Obsidian still owns the modal and backdrop. Some iOS hosts leave the
// native modal centered in the layout viewport while the keyboard covers it.
export function fitHostModalForKeyboard(shell: HTMLElement, content: HTMLElement) {
  if (!usesMobileToolbar()) return;
  const win = shell.ownerDocument?.defaultView;
  if (!win) return;
  const viewport = win.visualViewport;
  const visibleHeight = () => Math.min(win.innerHeight, viewport?.height || win.innerHeight);
  let restingHeight = win.innerHeight;
  let shift = 0;
  let fitted = false;
  let frame = 0;
  const reset = () => {
    fitted = false;
    shift = 0;
    shell.removeAttribute("data-tmd-keyboard-fit");
    shell.style.removeProperty("--tmd-modal-room");
    shell.style.removeProperty("--tmd-modal-shift");
  };

  const update = () => {
    frame = 0;
    const visible = visibleHeight();
    const active = shell.ownerDocument.activeElement;
    const field = active && content.contains(active) &&
      !active.matches(":disabled, [readonly], [inputmode=none]") &&
      (active.matches("textarea") || (active.matches("input") &&
        /^(text|search|number|email|tel|url|password)$/.test((active as HTMLInputElement).type))) ? active : null;
    const keyboardOpen = restingHeight - visible > 70;
    if (!keyboardOpen || (!field && !fitted)) {
      if (!field && !fitted) restingHeight = win.innerHeight;
      if (fitted) reset();
      return;
    }
    const offset = Math.max(0, viewport?.offsetTop ?? 0);
    const original = shell.getBoundingClientRect();
    const before = modalKeyboardGeometry(offset, visible, original.top - shift, original.height);
    if (!fitted && before.shift === 0 && original.height <= before.room) return;

    fitted = true;
    shell.setAttribute("data-tmd-keyboard-fit", "");
    shell.style.setProperty("--tmd-modal-room", `${before.room}px`);
    const sized = shell.getBoundingClientRect();
    shift = modalKeyboardGeometry(offset, visible, sized.top - shift, sized.height).shift;
    shell.style.setProperty("--tmd-modal-shift", `${shift}px`);

    if (!field) return; // Hold the layout steady until the keyboard is gone.
    const scroller = field.closest<HTMLElement>(".tmd-modal-fields") ?? content;
    const bounds = scroller.getBoundingClientRect();
    const input = field.getBoundingClientRect();
    if (input.top < bounds.top + 6) scroller.scrollTop += input.top - bounds.top - 6;
    else if (input.bottom > bounds.bottom - 6) scroller.scrollTop += input.bottom - bounds.bottom + 6;
  };
  const queue = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  shell.addEventListener("focusin", queue);
  shell.addEventListener("focusout", queue);
  viewport?.addEventListener("resize", queue);
  viewport?.addEventListener("scroll", queue);
  win.addEventListener("resize", queue);
  queue();

  return () => {
    win.cancelAnimationFrame(frame);
    shell.removeEventListener("focusin", queue);
    shell.removeEventListener("focusout", queue);
    viewport?.removeEventListener("resize", queue);
    viewport?.removeEventListener("scroll", queue);
    win.removeEventListener("resize", queue);
    reset();
  };
}
