import { usesMobileToolbar } from "./mobileToolbar";

// On iOS the keyboard can shrink the visible viewport without resizing the
// layout viewport. Keep the dialog inside the visible part and scroll locally.
export function fitDialogAroundKeyboard(dialog: HTMLElement, scrollArea: HTMLElement = dialog) {
  if (!usesMobileToolbar()) return;
  const win = dialog.ownerDocument.defaultView;
  if (!win) return;
  const viewport = win.visualViewport;
  const gap = 12;
  const visibleHeight = () => Math.min(win.innerHeight, viewport?.height || win.innerHeight);
  let restingHeight = visibleHeight();
  let sawKeyboardResize = false;
  let frame = 0;

  const reset = () => {
    dialog.removeAttribute("data-tmd-keyboard");
    dialog.style.removeProperty("--tmd-keyboard-top");
    dialog.style.removeProperty("--tmd-keyboard-height");
  };
  const update = () => {
    frame = 0;
    const visible = visibleHeight();
    const active = dialog.ownerDocument.activeElement;
    const canType = active?.matches("input, textarea") && !active.matches(":disabled, [readonly], [inputmode=none]");
    const textControl = active && canType && (active.tagName === "TEXTAREA" ||
      /^(text|search|number|url|email|tel|password)$/.test((active as HTMLInputElement).type));
    const field = textControl && scrollArea.contains(active) ? active : null;
    const shrunk = restingHeight - visible > 70;
    // Keep the window in place while focus moves to a button and the
    // keyboard is still closing, so the button can't jump under the tap.
    if (!field && !(shrunk && sawKeyboardResize)) {
      restingHeight = visible;
      sawKeyboardResize = false;
      reset();
      return;
    }
    if (shrunk) sawKeyboardResize = true;
    if (!shrunk && sawKeyboardResize) {
      reset();
      return;
    }

    // Some hosts briefly report the full height while the keyboard animates in.
    const height = shrunk ? visible : Math.min(visible, restingHeight * 0.5);
    dialog.dataset.tmdKeyboard = "";
    dialog.style.setProperty("--tmd-keyboard-top", `${Math.max(0, viewport?.offsetTop ?? 0) + gap}px`);
    dialog.style.setProperty("--tmd-keyboard-height", `${Math.max(1, height - 2 * gap)}px`);

    if (!field) return;
    const box = scrollArea.getBoundingClientRect();
    const input = field.getBoundingClientRect();
    if (input.top < box.top + gap) scrollArea.scrollTop += input.top - box.top - gap;
    else if (input.bottom > box.bottom - gap) scrollArea.scrollTop += input.bottom - box.bottom + gap;
  };
  const queue = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  dialog.addEventListener("focusin", queue);
  dialog.addEventListener("focusout", queue);
  viewport?.addEventListener("resize", queue);
  viewport?.addEventListener("scroll", queue);
  win.addEventListener("resize", queue);
  queue();
  return () => {
    win.cancelAnimationFrame(frame);
    dialog.removeEventListener("focusin", queue);
    dialog.removeEventListener("focusout", queue);
    viewport?.removeEventListener("resize", queue);
    viewport?.removeEventListener("scroll", queue);
    win.removeEventListener("resize", queue);
    reset();
  };
}
