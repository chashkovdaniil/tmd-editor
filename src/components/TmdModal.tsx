import * as React from "react";
import { createPortal } from "react-dom";
import { Modal, type App } from "obsidian";
import { fitHostModalForKeyboard } from "../modalKeyboardFit";

export const TmdModalApp = React.createContext<App | null>(null);

// The Obsidian shell owns its overlay, mobile positioning and close gestures.
// React keeps ownership of the form (including state and context) via a portal.
export class TmdHostModal extends Modal {
  private opened = false;
  private disposing = false;
  private dismissed = false;
  private stopKeyboardFit?: () => void;

  constructor(app: App, title: string, titleId: string, private mount: (el: HTMLElement) => void,
    private dismiss: () => void, private canDismiss: () => boolean) {
    super(app);
    this.modalEl.classList.add("tmd-native-modal", "tmd-shadcn");
    this.modalEl.setAttribute("role", "dialog");
    this.modalEl.setAttribute("aria-modal", "true");
    this.modalEl.setAttribute("aria-labelledby", titleId);
    this.titleEl.textContent = title;
    this.titleEl.id = titleId;
    this.titleEl.tabIndex = -1;
    this.contentEl.classList.add("tmd-shadcn");
  }

  onOpen() {
    this.opened = true;
    if (this.disposing) {
      if (this.containerEl.isConnected) super.close();
      return;
    }
    // Focus the title before mounting the form so its first control (possibly
    // a system date picker) does not take initial focus.
    this.titleEl.focus({ preventScroll: true });
    this.stopKeyboardFit = fitHostModalForKeyboard(this.modalEl, this.contentEl);
    this.mount(this.contentEl);
  }

  close() {
    if (this.disposing || this.canDismiss()) super.close();
  }

  onClose() {
    this.opened = false;
    this.stopKeyboardFit?.();
    this.stopKeyboardFit = undefined;
    if (!this.disposing && !this.dismissed) {
      this.dismissed = true;
      this.dismiss();
    }
  }

  dispose() {
    this.disposing = true;
    // Calling close during the mobile opening animation must also close the
    // host shell, even before its onOpen callback has run.
    if (this.opened || this.containerEl.isConnected) super.close();
  }
}

export function TmdModal({ title, onDismiss, busy = false, children }: React.PropsWithChildren<{
  title: string;
  onDismiss: () => void;
  busy?: boolean;
}>) {
  const app = React.useContext(TmdModalApp);
  const titleId = React.useId();
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  const latest = React.useRef({ onDismiss, busy });
  latest.current = { onDismiss, busy };

  React.useEffect(() => {
    if (!app) return;
    const modal = new TmdHostModal(app, title, titleId, setHost, () => latest.current.onDismiss(),
      () => !latest.current.busy);
    modal.open();
    return () => modal.dispose();
  }, [app, title, titleId]);

  return host ? createPortal(children, host) : null;
}
